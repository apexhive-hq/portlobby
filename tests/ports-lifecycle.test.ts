import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ProcessManager } from '../src/lifecycle.js';
import { findFreePort, probeModulePorts, probePort } from '../src/ports.js';
import { upsertModule } from '../src/store.js';

test('probes active & sleeping ports, allocates conflict-free ports, and manages lifecycle + log redaction', async () => {
  const root = mkdtempSync(join(tmpdir(), 'portlobby-life-'));
  const extServer = createServer((_req, res) => res.end('external'));
  await new Promise<void>((r) => extServer.listen(0, '127.0.0.1', () => r()));
  const extAddr = extServer.address();
  const extPort = typeof extAddr === 'object' && extAddr ? extAddr.port : 0;

  const pm = new ProcessManager(root);
  try {
    const free1 = await findFreePort({ from: 4300, to: 4450, reservedPorts: new Set([extPort]) });
    assert.ok(free1 >= 4300 && free1 !== extPort);

    const free2 = await findFreePort({ from: free1, to: 4450, reservedPorts: new Set([free1]) });
    assert.notEqual(free2, free1);

    const srvScript = join(root, 'worker.mjs');
    writeFileSync(
      srvScript,
      `import { createServer } from 'node:http';
console.log('BOOT Authorization: Bearer sk-live_demo9988776655443322');
console.log('QUERY password=mysecret123&foo=bar api_key=abc123456');
const srv = createServer((_req, res) => res.end('worker ok'));
srv.listen(${free1}, '127.0.0.1', () => console.log('LISTENING ${free1}'));
`,
      'utf8',
    );

    const mod = upsertModule(root, {
      id: 'worker-svc',
      name: 'Worker Service',
      category: 'Dev Servers',
      url: `http://127.0.0.1:${free1}`,
      mainPort: free1,
      extraPorts: [extPort, 65530],
      cmd: process.execPath,
      args: [srvScript],
      cwd: root,
    });

    const before = await probeModulePorts(mod);
    assert.equal(before.mainActive, false);
    assert.equal(before.ports[1]?.active, true);
    assert.equal(before.ports[2]?.active, false);

    const started = await pm.startModule(mod);
    assert.equal(started.started, true);
    assert.equal(started.active, true);
    assert.ok(started.pid && started.pid > 0);
    assert.equal(await probePort(free1), true);

    const logs = pm.getLogs('worker-svc', 50).join('\n');
    assert.match(logs, /LISTENING/);
    assert.match(logs, /\[REDACTED(?:_TOKEN)?\]/);
    assert.doesNotMatch(logs, /demo9988776655443322/);
    assert.doesNotMatch(logs, /mysecret123/);
    assert.doesNotMatch(logs, /abc123456/);
    assert.match(logs, /&foo=bar/);
    assert.throws(() => pm.getLogs('../../evil', 10), /Invalid module id/);

    const stopped = await pm.stopModule(mod);
    assert.equal(stopped.stopped, true);
    assert.equal(stopped.active, false);
    assert.equal(await probePort(free1), false);

    // Refuses to kill external unmanaged service
    const extMod = upsertModule(root, {
      id: 'external-svc',
      name: 'External Service',
      category: 'Dev Servers',
      url: `http://127.0.0.1:${extPort}`,
      mainPort: extPort,
    });
    const extStop = await pm.stopModule(extMod);
    assert.equal(extStop.stopped, false);
    assert.equal(extStop.active, true);
    assert.match(extStop.message, /running externally/i);
  } finally {
    await pm.stopAllManaged();
    await new Promise<void>((r) => extServer.close(() => r()));
    rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});
