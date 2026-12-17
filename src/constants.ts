import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

export const PACKAGE_NAME = 'portlobby';
export const PACKAGE_VERSION = '1.0.0';
export const MCP_NAME = 'io.github.apexhive-hq/portlobby';

export const DEFAULT_LOBBY_PORT = 18420;
export const DEFAULT_POLL_INTERVAL_MS = 5000;
export const MAX_LOG_LINES = 250;
export const MAX_EXTRA_PORTS = 8;
export const MAX_ARGS = 64;

export function resolveLobbyHome(explicitHome?: string): string {
  if (explicitHome && explicitHome.trim()) {
    return resolve(explicitHome.trim());
  }
  const envHome = process.env.PORTLOBBY_HOME;
  if (envHome && envHome.trim()) {
    return resolve(envHome.trim());
  }
  return join(homedir(), '.portlobby');
}
