import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const cliPath = join(root, 'dist', 'src', 'cli.js');

function runCliSync(args, cwd = root) {
  return execFileSync(process.execPath, [cliPath, ...args], {
    cwd,
    encoding: 'utf8',
    windowsHide: true,
  });
}

// 1. --help & --version
const helpOut = runCliSync(['--help']);
assert.match(helpOut, /portlobby 1\.0\.0/);
assert.match(helpOut, /install-skill/);
assert.equal(runCliSync(['--version']).trim(), '1.0.0');

// 2. --demo from an empty directory leaves 0 leftover files
const emptyDir = mkdtempSync(join(tmpdir(), 'portlobby-empty-'));
try {
  const demoJson = JSON.parse(runCliSync(['--demo', '--json'], emptyDir));
  assert.equal(demoJson.ok, true);
  assert.equal(demoJson.startedManagedEcho, true);
  assert.equal(demoJson.stoppedManagedEcho, true);
  assert.equal(demoJson.csrfBlockedUnauthorized, true);
  assert.equal(demoJson.bundledSkillPresent, true);
  assert.equal(readdirSync(emptyDir).length, 0, 'emptyDir must have zero leftovers after --demo');
} finally {
  rmSync(emptyDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
}

// 3. Real CLI lifecycle: free-port -> register -> status -> install-skill -> remove -> live mcp
const workDir = mkdtempSync(join(tmpdir(), 'portlobby-e2e-'));
try {
  const home = join(workDir, 'home');
  const skillDest = join(workDir, 'agent-skills');

  const fpOut = JSON.parse(runCliSync(['free-port', '--home', home, '--from', '4100', '--to', '4199', '--json']));
  assert.ok(fpOut.port >= 4100 && fpOut.port <= 4199);

  runCliSync([
    'register',
    '--home',
    home,
    '--id',
    'demo-ui',
    '--name',
    'Demo UI',
    '--category',
    'Dev Servers',
    '--url',
    fpOut.url,
    '--port',
    String(fpOut.port),
  ]);

  const statusOut = JSON.parse(runCliSync(['status', '--home', home, '--json']));
  assert.equal(statusOut.total, 1);
  assert.equal(statusOut.modules[0].module.id, 'demo-ui');

  const fpNext = JSON.parse(runCliSync(['free-port', '--home', home, '--from', String(fpOut.port), '--to', '4199', '--json']));
  assert.notEqual(fpNext.port, fpOut.port);

  const skillRes = JSON.parse(runCliSync(['install-skill', '--dest', skillDest, '--json']));
  assert.equal(existsSync(skillRes.writtenPath), true);

  // Live stdio MCP roundtrip
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cliPath, 'mcp', '--home', home], {
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let out = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (d) => {
      out += d;
    });
    child.on('error', reject);
    child.on('close', (code) => {
      try {
        assert.equal(code, 0);
        const lines = out.trim().split(/\r?\n/).map((l) => JSON.parse(l));
        assert.equal(lines.length, 3);
        const text = lines[2].result.content[0].text;
        assert.match(text, /demo-ui/);
        resolve();
      } catch (e) {
        reject(e);
      }
    });
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })}\n`);
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} })}\n`);
    child.stdin.write(
      `${JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'lobby_list_modules', arguments: {} } })}\n`,
    );
    child.stdin.end();
  });

  runCliSync(['remove', 'demo-ui', '--home', home]);
  const emptyStatus = JSON.parse(runCliSync(['status', '--home', home, '--json']));
  assert.equal(emptyStatus.total, 0);
} finally {
  rmSync(workDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
}

process.stdout.write('portlobby E2E passed cleanly.\n');
