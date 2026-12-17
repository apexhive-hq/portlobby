import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function resolvePackageRoot(): string {
  let cursor = dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 4; i += 1) {
    if (existsSync(join(cursor, 'package.json'))) return cursor;
    cursor = dirname(cursor);
  }
  return resolve(dirname(fileURLToPath(import.meta.url)), '..');
}

export function bundledSkillPath(): string {
  return join(resolvePackageRoot(), 'skills', 'portlobby', 'SKILL.md');
}

export function readBundledSkillMd(): string {
  const path = bundledSkillPath();
  if (!existsSync(path)) {
    throw new Error(`Bundled SKILL.md not found at ${path}`);
  }
  return readFileSync(path, 'utf8');
}

export function installSkill(options?: {
  target?: 'agents' | 'claude' | 'gemini';
  dest?: string;
  cwd?: string;
}): { writtenPath: string; bytes: number } {
  const content = readBundledSkillMd();
  let targetFile: string;

  if (options?.dest && options.dest.trim()) {
    const absDest = resolve(options.dest.trim());
    targetFile = absDest.toLowerCase().endsWith('.md')
      ? absDest
      : join(absDest, 'portlobby', 'SKILL.md');
  } else {
    const target = options?.target ?? 'agents';
    if (target === 'claude') {
      targetFile = join(homedir(), '.claude', 'skills', 'portlobby', 'SKILL.md');
    } else if (target === 'gemini') {
      targetFile = join(homedir(), '.gemini', 'skills', 'portlobby', 'SKILL.md');
    } else {
      const baseDir = options?.cwd ? resolve(options.cwd) : process.cwd();
      targetFile = join(baseDir, '.agents', 'skills', 'portlobby', 'SKILL.md');
    }
  }

  mkdirSync(dirname(targetFile), { recursive: true });
  writeFileSync(targetFile, content, 'utf8');
  return { writtenPath: targetFile, bytes: Buffer.byteLength(content, 'utf8') };
}
