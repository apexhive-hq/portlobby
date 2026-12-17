import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ProcessManager } from '../src/lifecycle.js';
import { handleMcpRequest } from '../src/mcp.js';
import { probePort } from '../src/ports.js';
import { auditScriptContent, scanWorkspace } from '../src/scanner.js';
import { checkModulePreflight, loadModules, upsertModule, validateModuleInput } from '../src/store.js';
import { UI_APP_JS } from '../src/ui-assets.js';

test('auditScriptContent detects all 5 launcher script hazard rules', () => {
  const batSample = [
    '@echo off',
    'powershell -Command "Start-Process cmd -Verb RunAs"',
    'pip install -r requirements.txt',
    'taskkill /F /IM python.exe',
    'start "" http://127.0.0.1:4100',
    'pause',
  ].join('\n');

  const hazards = auditScriptContent('launch.bat', batSample);
  const codes = new Set(hazards.map((h) => h.code));
  assert.equal(codes.has('uac_or_sudo'), true);
  assert.equal(codes.has('blocking_pause'), true);
  assert.equal(codes.has('wildcard_kill'), true);
  assert.equal(codes.has('install_on_boot'), true);
  assert.equal(codes.has('force_browser_open'), true);

  const shSample = ['#!/usr/bin/env bash', 'sudo systemctl restart foo', 'killall -9 node', 'read -p "Press key"'].join(
    '\n',
  );
  const shCodes = new Set(auditScriptContent('launch.sh', shSample).map((h) => h.code));
  assert.equal(shCodes.has('uac_or_sudo'), true);
  assert.equal(shCodes.has('wildcard_kill'), true);
  assert.equal(shCodes.has('blocking_pause'), true);
});

test('scanWorkspace classifies Node/Python web candidates, duplicates, and launcher hazards read-only', () => {
  const root = mkdtempSync(join(tmpdir(), 'portlobby-scan-'));
  const lobbyHome = join(root, '.lobby');
  const workspace = join(root, 'projects');
  try {
    const nodeApp = join(workspace, 'my-vite-app');
    const pyApp = join(workspace, 'rag-api');
    const dupApp = join(workspace, 'rag-api-old-backup');
    const sideEffectSentinel = join(root, 'should-not-exist.txt');

    mkdirSync(nodeApp, { recursive: true });
    mkdirSync(pyApp, { recursive: true });
    mkdirSync(dupApp, { recursive: true });

    writeFileSync(
      join(nodeApp, 'package.json'),
      JSON.stringify({
        name: 'my-vite-app',
        scripts: { dev: 'vite --port 4123' },
        dependencies: { vite: '^6.0.0' },
      }),
      'utf8',
    );

    writeFileSync(
      join(pyApp, 'app.py'),
      'from fastapi import FastAPI\n# listens on http://127.0.0.1:4124\napp = FastAPI()\n',
      'utf8',
    );
    writeFileSync(
      join(pyApp, 'start.bat'),
      `@echo off\necho nope > "${sideEffectSentinel}"\npause\ntaskkill /IM python.exe\n`,
      'utf8',
    );

    writeFileSync(
      join(dupApp, 'app.py'),
      'import uvicorn\n# PORT=4125\n',
      'utf8',
    );

    const report = scanWorkspace({
      lobbyHome,
      dir: workspace,
      maxDepth: 2,
      includeListeningPorts: false,
    });

    assert.equal(existsSync(sideEffectSentinel), false, 'scanner must never execute scripts');
    assert.equal(report.candidates.length, 3);
    assert.ok(report.totalHazards >= 2);

    const foundNode = report.candidates.find((c) => c.name === 'my-vite-app');
    const foundPy = report.candidates.find((c) => c.name === 'rag-api');
    const foundDup = report.candidates.find((c) => c.name === 'rag-api-old-backup');

    assert.equal(foundNode?.categoryGroup, 'web_candidate');
    assert.deepEqual(foundNode?.detectedPorts, [4123]);
    assert.equal(foundPy?.categoryGroup, 'web_candidate');
    assert.deepEqual(foundPy?.detectedPorts, [4124]);
    assert.ok((foundPy?.hazards.length ?? 0) >= 2);
    assert.equal(foundDup?.categoryGroup, 'possible_duplicate');
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});

test('checkModulePreflight catches collisions/missing cwd without writing, and saveModules writes modules.json.bak', () => {
  const root = mkdtempSync(join(tmpdir(), 'portlobby-preflight-'));
  try {
    const first = checkModulePreflight(root, {
      id: 'first-app',
      name: 'First App',
      category: 'Dev Servers',
      url: 'http://127.0.0.1:4501',
      mainPort: 4501,
    });
    assert.equal(first.ok, true);
    assert.equal(existsSync(join(root, 'modules.json')), false, 'preflight must not create modules.json');

    upsertModule(root, {
      id: 'first-app',
      name: 'First App',
      category: 'Dev Servers',
      url: 'http://127.0.0.1:4501',
      mainPort: 4501,
    });
    assert.equal(existsSync(join(root, 'modules.json')), true);
    assert.equal(existsSync(join(root, 'modules.json.bak')), false);

    const collisionCheck = checkModulePreflight(root, {
      id: 'second-app',
      name: 'Second App',
      category: 'Dev Servers',
      url: 'http://127.0.0.1:4501',
      mainPort: 4501,
      cwd: join(root, 'missing-dir'),
    });
    assert.equal(collisionCheck.ok, false);
    assert.equal(collisionCheck.collisions[0]?.port, 4501);
    assert.equal(collisionCheck.collisions[0]?.conflictWithId, 'first-app');
    assert.ok(collisionCheck.warnings.some((w) => w.includes('does not exist')));
    assert.equal(loadModules(root).length, 1);

    upsertModule(root, {
      id: 'second-app',
      name: 'Second App',
      category: 'Dev Servers',
      url: 'http://127.0.0.1:4502',
      mainPort: 4502,
    });
    assert.equal(existsSync(join(root, 'modules.json.bak')), true);
    const backupParsed = JSON.parse(readFileSync(join(root, 'modules.json.bak'), 'utf8')) as {
      modules: Array<{ id: string }>;
    };
    assert.equal(backupParsed.modules.length, 1);
    assert.equal(backupParsed.modules[0]?.id, 'first-app');
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});

test('shutdownUrl rejects non-loopback hosts and gracefully shuts down a loopback HTTP server', async () => {
  assert.throws(
    () =>
      validateModuleInput({
        id: 'ssrf-guard',
        name: 'SSRF Guard',
        category: 'Dev',
        url: 'http://127.0.0.1:4600',
        mainPort: 4600,
        shutdownUrl: 'http://example.com/shutdown',
      }),
    /only 127\.0\.0\.1, localhost, or \[::1\]/,
  );

  const root = mkdtempSync(join(tmpdir(), 'portlobby-shutdown-'));
  const pm = new ProcessManager(root);
  const srv = createServer((req, res) => {
    if (req.method === 'POST' && req.url === '/api/shutdown') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end('{"ok":true}');
      setImmediate(() => srv.close());
      return;
    }
    res.end('alive');
  });

  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', () => r()));
  const addr = srv.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;

  try {
    const mod = upsertModule(root, {
      id: 'graceful-app',
      name: 'Graceful App',
      category: 'Dev Servers',
      url: `http://127.0.0.1:${port}`,
      mainPort: port,
      shutdownUrl: `http://127.0.0.1:${port}/api/shutdown`,
    });

    assert.equal(await probePort(port), true);
    const res = await pm.stopModule(mod);
    assert.equal(res.stopped, true);
    assert.equal(res.active, false);
    assert.match(res.message, /gracefully via shutdownUrl/i);
    assert.equal(await probePort(port), false);

    // Must not follow 307 off-loopback redirects (redirect: 'error')
    const redirectSrv = createServer((_req, res) => {
      res.writeHead(307, { Location: 'https://example.invalid/steal' });
      res.end();
    });
    await new Promise<void>((r) => redirectSrv.listen(0, '127.0.0.1', () => r()));
    const redirAddr = redirectSrv.address();
    const redirPort = typeof redirAddr === 'object' && redirAddr ? redirAddr.port : 0;
    try {
      const redirMod = upsertModule(root, {
        id: 'redir-app',
        name: 'Redirect App',
        category: 'Dev Servers',
        url: `http://127.0.0.1:${redirPort}`,
        mainPort: redirPort,
        shutdownUrl: `http://127.0.0.1:${redirPort}/api/shutdown`,
      });
      const redirStop = await pm.stopModule(redirMod);
      assert.equal(redirStop.stopped, false);
      assert.equal(redirStop.active, true);
    } finally {
      await new Promise<void>((r) => redirectSrv.close(() => r()));
    }
  } finally {
    try {
      srv.close();
    } catch {
      // Ignore if already closed
    }
    rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});

test('MCP exposes lobby_scan_workspace and lobby_register_module dryRun over JSON-RPC', async () => {
  const root = mkdtempSync(join(tmpdir(), 'portlobby-mcp-scan-'));
  const workspace = join(root, 'apps');
  const appDir = join(workspace, 'demo-ui');
  mkdirSync(appDir, { recursive: true });
  writeFileSync(
    join(appDir, 'package.json'),
    JSON.stringify({ name: 'demo-ui', scripts: { dev: 'vite --port 4711' }, dependencies: { vite: '6.0.0' } }),
    'utf8',
  );

  const pm = new ProcessManager(root);
  try {
    const listRes = await handleMcpRequest(
      { jsonrpc: '2.0', id: 1, method: 'tools/list' },
      { lobbyHome: root, processManager: pm },
    );
    const tools = ((listRes?.result as { tools?: Array<{ name: string }> })?.tools ?? []).map((t) => t.name);
    assert.ok(tools.includes('lobby_scan_workspace'));

    const scanRes = await handleMcpRequest(
      {
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: {
          name: 'lobby_scan_workspace',
          arguments: { dir: workspace, includeListeningPorts: false },
        },
      },
      { lobbyHome: root, processManager: pm },
    );
    const scanText = (scanRes?.result as { content?: Array<{ text: string }> })?.content?.[0]?.text ?? '{}';
    const scanPayload = JSON.parse(scanText) as { candidates: Array<{ name: string }> };
    assert.equal(scanPayload.candidates[0]?.name, 'demo-ui');

    const dryRes = await handleMcpRequest(
      {
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: {
          name: 'lobby_register_module',
          arguments: {
            id: 'demo-ui',
            name: 'Demo UI',
            category: 'Dev Servers',
            url: 'http://127.0.0.1:4711',
            mainPort: 4711,
            dryRun: true,
          },
        },
      },
      { lobbyHome: root, processManager: pm },
    );
    const dryText = (dryRes?.result as { content?: Array<{ text: string }> })?.content?.[0]?.text ?? '{}';
    const dryPayload = JSON.parse(dryText) as { dryRun: boolean; ok: boolean };
    assert.equal(dryPayload.dryRun, true);
    assert.equal(dryPayload.ok, true);
    assert.equal(loadModules(root).length, 0);
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});

test('UI_APP_JS T.zh has complete 1:1 key parity with T.en', () => {
  const extractDictKeys = (block: string): string[] => {
    const keys: string[] = [];
    for (const line of block.split(/\r?\n/)) {
      const m = /^\s{6}([A-Za-z0-9_]+)\s*:/.exec(line);
      if (m?.[1]) keys.push(m[1]);
    }
    return keys.sort();
  };

  const enStart = UI_APP_JS.indexOf('en: {');
  const zhStart = UI_APP_JS.indexOf('zh: {', enStart);
  const endObj = UI_APP_JS.indexOf('\n  };', zhStart);
  assert.ok(enStart >= 0 && zhStart > enStart && endObj > zhStart);

  const enKeys = extractDictKeys(UI_APP_JS.slice(enStart, zhStart));
  const zhKeys = extractDictKeys(UI_APP_JS.slice(zhStart, endObj));
  assert.deepEqual(zhKeys, enKeys);
});
