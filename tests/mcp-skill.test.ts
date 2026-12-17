import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ProcessManager } from '../src/lifecycle.js';
import { handleMcpRequest } from '../src/mcp.js';
import { installSkill } from '../src/skill.js';

test('MCP tools allocate free ports, register modules, block lifecycle by default, and install SKILL.md', async () => {
  const root = mkdtempSync(join(tmpdir(), 'portlobby-mcp-'));
  const pm = new ProcessManager(root);
  try {
    const opts = { lobbyHome: root, processManager: pm, allowLifecycle: false };

    const listTools = await handleMcpRequest({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, opts);
    assert.equal((listTools?.result as { tools: unknown[] }).tools.length, 7);

    const fpReply = await handleMcpRequest(
      {
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: { name: 'lobby_find_free_port', arguments: { from: 4600, to: 4699 } },
      },
      opts,
    );
    const fpObj = JSON.parse(
      (fpReply?.result as { content: Array<{ text: string }> }).content[0]?.text ?? '{}',
    ) as { port: number; url: string };
    assert.ok(fpObj.port >= 4600 && fpObj.port <= 4699);

    const regReply = await handleMcpRequest(
      {
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: {
          name: 'lobby_register_module',
          arguments: {
            id: 'agent-app',
            name: 'Agent Built App',
            category: 'AI Tools',
            url: fpObj.url,
            mainPort: fpObj.port,
            cmd: 'node',
            args: ['app.js'],
          },
        },
      },
      opts,
    );
    assert.match(
      (regReply?.result as { content: Array<{ text: string }> }).content[0]?.text ?? '',
      /"registered": true/,
    );

    // Next free port avoids already-registered port
    const fpReply2 = await handleMcpRequest(
      {
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: { name: 'lobby_find_free_port', arguments: { from: fpObj.port, to: 4699 } },
      },
      opts,
    );
    const fpObj2 = JSON.parse(
      (fpReply2?.result as { content: Array<{ text: string }> }).content[0]?.text ?? '{}',
    ) as { port: number };
    assert.notEqual(fpObj2.port, fpObj.port);

    // Lifecycle start disabled by default (fail-closed)
    const startDenied = await handleMcpRequest(
      {
        jsonrpc: '2.0',
        id: 5,
        method: 'tools/call',
        params: { name: 'lobby_start_module', arguments: { id: 'agent-app' } },
      },
      opts,
    );
    assert.equal((startDenied?.result as { isError?: boolean }).isError, true);

    // Skill guide tool + installSkill helper
    const skillReply = await handleMcpRequest(
      { jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'lobby_skill_guide', arguments: {} } },
      opts,
    );
    assert.match(
      (skillReply?.result as { content: Array<{ text: string }> }).content[0]?.text ?? '',
      /lobby_register_module/,
    );

    const installed = installSkill({ cwd: root, target: 'agents' });
    assert.equal(existsSync(installed.writtenPath), true);
    assert.match(readFileSync(installed.writtenPath, 'utf8'), /name: portlobby/);

    // Verify Content-Length framing against mcp-bin
    const binPath = join(import.meta.dirname, '..', 'src', 'mcp-bin.js');
    const framed = JSON.stringify({ jsonrpc: '2.0', id: 9, method: 'initialize', params: {} });
    const packet = `Content-Length: ${Buffer.byteLength(framed, 'utf8')}\r\n\r\n${framed}`;
    const rawOut = await new Promise<string>((resolve, reject) => {
      const child = spawn(process.execPath, [binPath, '--home', root], {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      });
      let out = '';
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', (d) => {
        out += d;
      });
      child.on('error', reject);
      child.on('close', () => resolve(out));
      child.stdin.end(packet);
    });
    assert.match(rawOut, /^Content-Length: \d+\r\n\r\n\{/);
    assert.match(rawOut, /"name":"portlobby"/);
  } finally {
    await pm.stopAllManaged();
    rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});
