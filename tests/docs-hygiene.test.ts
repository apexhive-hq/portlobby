import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { helpText } from '../src/helptext.js';

const root = join(import.meta.dirname, '..', '..');

test('package metadata, server.json, SKILL.md, LICENSE, SECURITY.md, and CHANGELOG.md match v1.0.0', () => {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as Record<string, unknown>;
  const srv = JSON.parse(readFileSync(join(root, 'server.json'), 'utf8')) as Record<string, unknown>;
  assert.equal(pkg.name, 'portlobby');
  assert.equal(pkg.version, '1.0.0');
  assert.equal(pkg.license, 'MIT');
  assert.equal(pkg.dependencies, undefined);
  assert.equal(srv.name, 'io.github.apexhive-hq/portlobby');
  assert.equal(srv.version, '1.0.0');
  assert.ok(String(srv.description ?? '').length <= 100, 'server.json description must be <= 100 chars');

  for (const doc of [
    'LICENSE',
    'README.md',
    'SECURITY.md',
    'CHANGELOG.md',
    'skills/portlobby/SKILL.md',
    '.github/workflows/ci.yml',
  ]) {
    assert.equal(existsSync(join(root, doc)), true, `missing ${doc}`);
  }
  const security = readFileSync(join(root, 'SECURITY.md'), 'utf8');
  assert.match(security, /apexhive\.hq@proton\.me/);
});

test('README CLI block matches helpText() 1:1 with CRLF normalization', () => {
  const readme = readFileSync(join(root, 'README.md'), 'utf8').replace(/\r\n/g, '\n');
  const cliIdx = readme.indexOf('## CLI');
  assert.ok(cliIdx >= 0);
  const start = readme.indexOf('```\n', cliIdx);
  const end = readme.indexOf('\n```', start + 4);
  assert.ok(start >= 0 && end > start);
  const fenced = readme.slice(start + 4, end);
  assert.equal(fenced, helpText().replace(/\r\n/g, '\n').replace(/\n$/, ''));
});

test('public docs and source contain zero hardcoded user paths, rundll32, or unlocalized English doc CJK', () => {
  const collectFiles = (dir: string): string[] => {
    const out: string[] = [];
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, e.name);
      if (e.isDirectory()) out.push(...collectFiles(full));
      else if (e.isFile()) out.push(full);
    }
    return out;
  };
  const englishDocs = [
    join(root, 'README.md'),
    join(root, 'SECURITY.md'),
    join(root, 'CHANGELOG.md'),
    join(root, 'skills', 'portlobby', 'SKILL.md'),
  ];
  const allAuditedFiles = [...englishDocs, ...collectFiles(join(root, 'src'))];
  const genericForbidden = [
    /[A-Z]:\\Users\\/i,
    /\/Users\/[A-Za-z0-9._-]+\//,
    /\/home\/[A-Za-z0-9._-]+\//,
    /\brundll32\b/i,
  ];
  for (const file of englishDocs) {
    const txt = readFileSync(file, 'utf8');
    assert.equal(/[\u4e00-\u9fff]/.test(txt), false, `Unexpected CJK text in English doc ${file}`);
  }
  for (const file of allAuditedFiles) {
    const txt = readFileSync(file, 'utf8');
    for (const pat of genericForbidden) {
      assert.equal(pat.test(txt), false, `Forbidden pattern ${pat} found in ${file}`);
    }
  }
});

test('npm pack --dry-run ships dist/src, skills, and clean docs only', () => {
  const raw =
    process.platform === 'win32'
      ? execFileSync('cmd.exe', ['/d', '/s', '/c', 'npm pack --dry-run --json'], { cwd: root, encoding: 'utf8' })
      : execFileSync('npm', ['pack', '--dry-run', '--json'], { cwd: root, encoding: 'utf8' });
  const parsed = JSON.parse(raw);
  const files = (Array.isArray(parsed) ? parsed[0]?.files : parsed?.files) ?? [];
  const names = files.map((f: { path: string }) => f.path);
  assert.ok(names.includes('dist/src/cli.js'));
  assert.ok(names.includes('dist/src/mcp-bin.js'));
  assert.ok(names.includes('skills/portlobby/SKILL.md'));
  assert.equal(
    names.some((n: string) => n.startsWith('tests/') || n.startsWith('scripts/') || n.startsWith('.github/')),
    false,
  );
});
