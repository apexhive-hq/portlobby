import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_LOBBY_PORT, MAX_ARGS, MAX_EXTRA_PORTS } from './constants.js';
import type { ModuleConfig, ModuleInput } from './types.js';

export const MODULE_ID_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/;
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

export function isLoopbackHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}

function assertPort(val: unknown, label: string): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isInteger(num) || num < 1 || num > 65535) {
    throw new Error(`${label} must be an integer between 1 and 65535.`);
  }
  return num;
}

function validateUrl(raw: unknown): string {
  const str = typeof raw === 'string' ? raw.trim() : '';
  if (!str) throw new Error('url is required.');
  let parsed: URL;
  try {
    parsed = new URL(str);
  } catch {
    throw new Error(`Invalid url: ${str}`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Unsupported url protocol "${parsed.protocol}". Only http: and https: are allowed.`);
  }
  return parsed.toString().replace(/\/$/, '') === str ? str : parsed.toString();
}

function validateNoControlChars(val: string, label: string): string {
  if (/[\0\r\n]/.test(val)) {
    throw new Error(`${label} must not contain NUL or newline characters.`);
  }
  return val;
}

function validateLoopbackShutdownUrl(raw: unknown): string | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== 'string') throw new Error('shutdownUrl must be a string.');
  const str = raw.trim();
  if (!str) return undefined;
  validateNoControlChars(str, 'shutdownUrl');
  let parsed: URL;
  try {
    parsed = new URL(str);
  } catch {
    throw new Error(`Invalid shutdownUrl: ${str}`);
  }
  if (!isLoopbackHttpUrl(str)) {
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error(`Unsupported shutdownUrl protocol "${parsed.protocol}". Only http: and https: are allowed.`);
    }
    throw new Error(`shutdownUrl host "${parsed.hostname}" rejected: only 127.0.0.1, localhost, or [::1] is allowed.`);
  }
  return parsed.toString();
}

export function validateModuleInput(
  input: ModuleInput,
  existingCreatedAt?: string,
): ModuleConfig {
  const id = typeof input.id === 'string' ? input.id.trim().toLowerCase() : '';
  if (!MODULE_ID_RE.test(id)) {
    throw new Error('id must match /^[a-z0-9][a-z0-9_-]{0,47}$/.');
  }

  const name = typeof input.name === 'string' ? validateNoControlChars(input.name.trim(), 'name') : '';
  if (!name || name.length > 80) {
    throw new Error('name must be 1..80 characters.');
  }

  const category =
    typeof input.category === 'string' ? validateNoControlChars(input.category.trim(), 'category') : '';
  if (!category || category.length > 40) {
    throw new Error('category must be 1..40 characters.');
  }

  const icon =
    typeof input.icon === 'string' && input.icon.trim()
      ? validateNoControlChars(input.icon.trim(), 'icon').slice(0, 8)
      : '🧩';

  const description =
    typeof input.description === 'string'
      ? validateNoControlChars(input.description.trim(), 'description').slice(0, 240)
      : '';

  const url = validateUrl(input.url);
  const mainPort = assertPort(input.mainPort, 'mainPort');

  const extraSet = new Set<number>();
  if (input.extraPorts !== undefined) {
    if (!Array.isArray(input.extraPorts)) {
      throw new Error('extraPorts must be an array of port numbers.');
    }
    for (const rawPort of input.extraPorts) {
      const p = assertPort(rawPort, 'extraPorts entry');
      if (p !== mainPort) extraSet.add(p);
    }
  }
  if (extraSet.size > MAX_EXTRA_PORTS) {
    throw new Error(`extraPorts supports at most ${MAX_EXTRA_PORTS} companion ports.`);
  }

  let cmd: string | undefined;
  if (typeof input.cmd === 'string' && input.cmd.trim()) {
    cmd = validateNoControlChars(input.cmd.trim(), 'cmd');
  }

  let args: string[] | undefined;
  if (input.args !== undefined) {
    if (!Array.isArray(input.args)) throw new Error('args must be an array of strings.');
    if (input.args.length > MAX_ARGS) throw new Error(`args supports at most ${MAX_ARGS} entries.`);
    args = input.args.map((a, idx) => {
      if (typeof a !== 'string') throw new Error(`args[${idx}] must be a string.`);
      return validateNoControlChars(a, `args[${idx}]`);
    });
  }

  let cwd: string | undefined;
  if (typeof input.cwd === 'string' && input.cwd.trim()) {
    cwd = validateNoControlChars(input.cwd.trim(), 'cwd');
  }

  const shutdownUrl = validateLoopbackShutdownUrl(input.shutdownUrl);

  let env: Record<string, string> | undefined;
  if (input.env !== undefined) {
    if (!input.env || typeof input.env !== 'object' || Array.isArray(input.env)) {
      throw new Error('env must be a key-value object.');
    }
    env = {};
    for (const [k, v] of Object.entries(input.env)) {
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(k)) {
        throw new Error(`Invalid env variable name: ${k}`);
      }
      if (typeof v !== 'string') throw new Error(`env.${k} must be a string.`);
      env[k] = validateNoControlChars(v, `env.${k}`);
    }
  }

  let startupTimeoutMs: number | undefined;
  if (input.startupTimeoutMs !== undefined) {
    const ms = Number(input.startupTimeoutMs);
    if (!Number.isInteger(ms) || ms < 500 || ms > 120000) {
      throw new Error('startupTimeoutMs must be 500..120000 ms.');
    }
    startupTimeoutMs = ms;
  }

  const now = new Date().toISOString();
  return {
    id,
    name,
    category,
    icon,
    description,
    url,
    mainPort,
    extraPorts: [...extraSet],
    ...(cmd ? { cmd } : {}),
    ...(args ? { args } : {}),
    ...(cwd ? { cwd } : {}),
    ...(shutdownUrl ? { shutdownUrl } : {}),
    ...(env ? { env } : {}),
    ...(startupTimeoutMs ? { startupTimeoutMs } : {}),
    createdAt: existingCreatedAt ?? now,
    updatedAt: now,
  };
}

export function modulesFilePath(lobbyHome: string): string {
  return join(lobbyHome, 'modules.json');
}

export function loadModules(lobbyHome: string): ModuleConfig[] {
  const filePath = modulesFilePath(lobbyHome);
  if (!existsSync(filePath)) return [];
  const raw = readFileSync(filePath, 'utf8').trim();
  if (!raw) return [];
  const parsed = JSON.parse(raw) as unknown;
  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { modules?: unknown[] }).modules)
      ? (parsed as { modules: unknown[] }).modules
      : [];
  return list as ModuleConfig[];
}

export function saveModules(lobbyHome: string, modules: ModuleConfig[]): void {
  mkdirSync(lobbyHome, { recursive: true });
  const target = modulesFilePath(lobbyHome);
  if (existsSync(target)) {
    copyFileSync(target, `${target}.bak`);
  }
  const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmp, `${JSON.stringify({ schemaVersion: 1, modules }, null, 2)}\n`, 'utf8');
  renameSync(tmp, target);
}

export interface ModuleCollision {
  port: number;
  conflictWithId: string;
}

export interface ModulePreflightResult {
  ok: boolean;
  module: ModuleConfig;
  collisions: ModuleCollision[];
  warnings: string[];
}

export function checkModulePreflight(lobbyHome: string, input: ModuleInput): ModulePreflightResult {
  const current = loadModules(lobbyHome);
  const idNorm = typeof input.id === 'string' ? input.id.trim().toLowerCase() : '';
  const existing = current.find((m) => m.id === idNorm);
  const validated = validateModuleInput(input, existing?.createdAt);

  const collisions: ModuleCollision[] = [];
  const warnings: string[] = [];
  const candidatePorts = [validated.mainPort, ...validated.extraPorts];

  for (const mod of current) {
    if (mod.id === validated.id) continue;
    const modPorts = new Set<number>([mod.mainPort, ...mod.extraPorts]);
    for (const p of candidatePorts) {
      if (modPorts.has(p)) {
        collisions.push({ port: p, conflictWithId: mod.id });
      }
    }
  }

  if (candidatePorts.includes(DEFAULT_LOBBY_PORT)) {
    warnings.push(`Port ${DEFAULT_LOBBY_PORT} is reserved as the default PortLobby dashboard port.`);
  }
  if (validated.cwd && !existsSync(validated.cwd)) {
    warnings.push(`Working directory does not exist: ${validated.cwd}`);
  }

  return {
    ok: collisions.length === 0,
    module: validated,
    collisions,
    warnings,
  };
}

export function getModule(lobbyHome: string, id: string): ModuleConfig | null {
  return loadModules(lobbyHome).find((m) => m.id === id) ?? null;
}

export function upsertModule(lobbyHome: string, input: ModuleInput): ModuleConfig {
  const current = loadModules(lobbyHome);
  const existingIdx = current.findIndex((m) => m.id === input.id.trim().toLowerCase());
  const validated = validateModuleInput(input, existingIdx >= 0 ? current[existingIdx]?.createdAt : undefined);
  if (existingIdx >= 0) {
    current[existingIdx] = validated;
  } else {
    current.push(validated);
  }
  saveModules(lobbyHome, current);
  return validated;
}

export function removeModule(lobbyHome: string, id: string): boolean {
  const current = loadModules(lobbyHome);
  const filtered = current.filter((m) => m.id !== id);
  if (filtered.length === current.length) return false;
  saveModules(lobbyHome, filtered);
  return true;
}
