import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { getModule, loadModules, removeModule, upsertModule, validateModuleInput } from '../src/store.js';

test('store CRUD atomic writes and strict schema validation', () => {
  const root = mkdtempSync(join(tmpdir(), 'portlobby-store-'));
  try {
    const saved = upsertModule(root, {
      id: 'ai-stack',
      name: 'Local AI Stack',
      category: 'AI Tools',
      icon: '🧠',
      description: 'Main WebUI plus backend worker port',
      url: 'http://127.0.0.1:4200',
      mainPort: 4200,
      extraPorts: [4201, 4200, 4202],
      cmd: 'node',
      args: ['server.js', '--port', '4200'],
    });
    assert.equal(saved.id, 'ai-stack');
    assert.deepEqual(saved.extraPorts, [4201, 4202]);
    assert.equal(existsSync(join(root, 'modules.json')), true);

    const updated = upsertModule(root, {
      id: 'ai-stack',
      name: 'Local AI Stack v2',
      category: 'AI Tools',
      url: 'http://127.0.0.1:4200',
      mainPort: 4200,
    });
    assert.equal(updated.createdAt, saved.createdAt);
    assert.equal(getModule(root, 'ai-stack')?.name, 'Local AI Stack v2');
    assert.equal(loadModules(root).length, 1);

    assert.equal(removeModule(root, 'ai-stack'), true);
    assert.equal(removeModule(root, 'ai-stack'), false);
    assert.equal(loadModules(root).length, 0);
  } finally {
    rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});

test('rejects invalid IDs, dangerous URL schemes, invalid ports, and newline injection', () => {
  assert.throws(
    () =>
      validateModuleInput({
        id: 'Bad Space!',
        name: 'App',
        category: 'Dev',
        url: 'http://127.0.0.1:3100',
        mainPort: 3100,
      }),
    /id must match/,
  );

  assert.throws(
    () =>
      validateModuleInput({
        id: 'xss-app',
        name: 'App',
        category: 'Dev',
        url: 'javascript:alert(1)',
        mainPort: 3100,
      }),
    /Only http: and https:/,
  );

  assert.throws(
    () =>
      validateModuleInput({
        id: 'bad-port',
        name: 'App',
        category: 'Dev',
        url: 'http://127.0.0.1:3100',
        mainPort: 99999,
      }),
    /1 and 65535/,
  );

  assert.throws(
    () =>
      validateModuleInput({
        id: 'bad-cmd',
        name: 'App',
        category: 'Dev',
        url: 'http://127.0.0.1:3100',
        mainPort: 3100,
        cmd: "node\nrm -rf /",
      }),
    /NUL or newline/,
  );
});
