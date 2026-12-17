#!/usr/bin/env node
import { resolveLobbyHome } from './constants.js';
import { ProcessManager } from './lifecycle.js';
import { startMcpServer } from './mcp.js';

function parseMcpArgs(argv: string[]): { lobbyHome: string; allowLifecycle: boolean } {
  let home: string | undefined;
  let allowLifecycle = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--home' && argv[i + 1]) {
      home = argv[i + 1];
      i += 1;
    } else if (arg === '--allow-lifecycle') {
      allowLifecycle = true;
    }
  }
  return { lobbyHome: resolveLobbyHome(home), allowLifecycle };
}

const parsed = parseMcpArgs(process.argv.slice(2));
const pm = new ProcessManager(parsed.lobbyHome);
void startMcpServer({ ...parsed, processManager: pm });
