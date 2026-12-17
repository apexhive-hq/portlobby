import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { startLobbyServer } from '../src/server.js';
import { upsertModule } from '../src/store.js';

test('HTTP server enforces security headers, CSRF token, Origin check, and module CRUD API', async () => {
  const root = mkdtempSync(join(tmpdir(), 'portlobby-http-'));
  const lobby = await startLobbyServer({ lobbyHome: root, port: 0 });
  try {
    const homeRes = await fetch(`${lobby.url}/`);
    assert.equal(homeRes.status, 200);
    assert.equal(homeRes.headers.get('x-frame-options'), 'DENY');
    assert.equal(homeRes.headers.get('x-content-type-options'), 'nosniff');
    assert.match(homeRes.headers.get('content-security-policy') ?? '', /script-src 'self'/);
    const html = await homeRes.text();
    assert.match(html, /PortLobby/);

    const cssRes = await fetch(`${lobby.url}/styles.css`);
    assert.equal(cssRes.status, 200);
    assert.match(await cssRes.text(), /obsidian-gold/);

    const jsRes = await fetch(`${lobby.url}/app.js`);
    assert.equal(jsRes.status, 200);

    // Unauthenticated POST rejected (403)
    const unauthPost = await fetch(`${lobby.url}/api/modules`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        id: 'mod-1',
        name: 'Mod One',
        category: 'AI',
        url: 'http://127.0.0.1:4555',
        mainPort: 4555,
      }),
    });
    assert.equal(unauthPost.status, 403);

    // Non-loopback Origin rejected even with CSRF token (403)
    const evilOrigin = await fetch(`${lobby.url}/api/modules`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-portlobby-csrf': lobby.csrfToken,
        origin: 'https://evil.example.invalid',
      },
      body: JSON.stringify({
        id: 'mod-1',
        name: 'Mod One',
        category: 'AI',
        url: 'http://127.0.0.1:4555',
        mainPort: 4555,
      }),
    });
    assert.equal(evilOrigin.status, 403);

    // Valid CSRF + loopback Origin succeeds
    const okPost = await fetch(`${lobby.url}/api/modules`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-portlobby-csrf': lobby.csrfToken,
        origin: lobby.url,
      },
      body: JSON.stringify({
        id: 'mod-1',
        name: 'Mod One',
        category: 'AI Tools',
        url: 'http://127.0.0.1:4555',
        mainPort: 4555,
        extraPorts: [4556],
      }),
    });
    assert.equal(okPost.status, 200);

    // Non-loopback Host header rejected (403 DNS-rebinding guard)
    const evilHostStatus = await new Promise<number>((resolve, reject) => {
      const req = httpRequest(
        {
          hostname: '127.0.0.1',
          port: lobby.port,
          path: '/api/status',
          method: 'GET',
          headers: { host: 'evil.example:18420' },
        },
        (res) => resolve(res.statusCode ?? 0),
      );
      req.on('error', reject);
      req.end();
    });
    assert.equal(evilHostStatus, 403);

    // Wrong-port loopback Origin rejected (403)
    const crossPortOrigin = await fetch(`${lobby.url}/api/modules`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-portlobby-csrf': lobby.csrfToken,
        origin: 'http://127.0.0.1:9999',
      },
      body: JSON.stringify({
        id: 'mod-1',
        name: 'Mod One',
        category: 'AI',
        url: 'http://127.0.0.1:4555',
        mainPort: 4555,
      }),
    });
    assert.equal(crossPortOrigin.status, 403);

    // Store module with env map and verify /api/status strips env
    upsertModule(root, {
      id: 'mod-env',
      name: 'Env App',
      category: 'AI Tools',
      url: 'http://127.0.0.1:4557',
      mainPort: 4557,
      env: { MY_VAR_NAME: 'demo-value' },
    });

    const statusJson = (await (await fetch(`${lobby.url}/api/status`)).json()) as {
      modules: Array<{ module: { id: string; env?: Record<string, string> }; ports: unknown[] }>;
      presets: unknown[];
      skillMd: string;
    };
    const envMod = statusJson.modules.find((m) => m.module.id === 'mod-env');
    assert.equal(envMod?.module.env, undefined);
    assert.equal(statusJson.modules.length, 2);
    assert.equal(statusJson.modules[0]?.ports.length, 2);
    assert.ok(statusJson.presets.length >= 5);
    assert.match(statusJson.skillMd, /name: portlobby/);

    const delOk = await fetch(`${lobby.url}/api/modules/mod-1`, {
      method: 'DELETE',
      headers: { 'x-portlobby-csrf': lobby.csrfToken },
    });
    assert.equal(delOk.status, 200);
  } finally {
    await lobby.close();
    rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});
