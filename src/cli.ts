#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { DEFAULT_LOBBY_PORT, resolveLobbyHome } from './constants.js';
import { runDemoWalkthrough } from './demo.js';
import { helpText, versionText } from './helptext.js';
import { ProcessManager } from './lifecycle.js';
import { startMcpServer } from './mcp.js';
import { findFreePort } from './ports.js';
import { startLobbyServer } from './server.js';
import { scanWorkspace } from './scanner.js';
import { installSkill, readBundledSkillMd } from './skill.js';
import { checkModulePreflight, getModule, loadModules, removeModule, upsertModule } from './store.js';

interface ParsedCli {
  positionals: string[];
  flags: Record<string, string | boolean>;
}

const VALUE_FLAGS = new Set([
  'home',
  'port',
  'id',
  'name',
  'category',
  'icon',
  'description',
  'url',
  'extra-ports',
  'cmd',
  'args',
  'cwd',
  'from',
  'to',
  'target',
  'dest',
  'tail',
  'shutdown-url',
  'dir',
  'depth',
]);

const BOOLEAN_FLAGS = new Set(['help', 'version', 'demo', 'json', 'open', 'allow-lifecycle', 'dry-run', 'no-ports']);

function parseCliArgs(argv: string[]): ParsedCli {
  const positionals: string[] = [];
  const flags: Record<string, string | boolean> = {};

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i] ?? '';
    if (token === '-h') {
      flags.help = true;
      continue;
    }
    if (token === '-v') {
      flags.version = true;
      continue;
    }
    if (token.startsWith('--')) {
      const name = token.slice(2);
      if (BOOLEAN_FLAGS.has(name)) {
        flags[name] = true;
        continue;
      }
      if (VALUE_FLAGS.has(name)) {
        const next = argv[i + 1];
        if (!next || next.startsWith('--')) {
          throw new Error(`Option --${name} requires a value.`);
        }
        flags[name] = next;
        i += 1;
        continue;
      }
      throw new Error(`Unknown option: ${token}`);
    }
    positionals.push(token);
  }

  return { positionals, flags };
}

function getStr(flags: Record<string, string | boolean>, key: string): string | undefined {
  const v = flags[key];
  return typeof v === 'string' ? v : undefined;
}

function openBrowserUrl(port: number): void {
  if (!Number.isInteger(port) || port < 1 || port > 65535) return;
  const url = `http://127.0.0.1:${port}/`;
  try {
    if (process.platform === 'win32') {
      const child = spawn('explorer.exe', [url], {
        detached: true,
        stdio: 'ignore',
        shell: false,
      });
      child.unref();
    } else if (process.platform === 'darwin') {
      const child = spawn('open', [url], { detached: true, stdio: 'ignore', shell: false });
      child.unref();
    } else {
      const child = spawn('xdg-open', [url], { detached: true, stdio: 'ignore', shell: false });
      child.unref();
    }
  } catch {
    // Non-fatal if running in headless environment
  }
}

async function main(): Promise<number> {
  const rawArgv = process.argv.slice(2);
  if (rawArgv.length === 0) {
    process.stdout.write(helpText());
    return 0;
  }

  let parsed: ParsedCli;
  try {
    parsed = parseCliArgs(rawArgv);
  } catch (err) {
    process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`);
    return 2;
  }

  const { positionals, flags } = parsed;
  if (flags.help) {
    process.stdout.write(helpText());
    return 0;
  }
  if (flags.version) {
    process.stdout.write(`${versionText()}\n`);
    return 0;
  }

  const asJson = flags.json === true;
  const lobbyHome = resolveLobbyHome(getStr(flags, 'home'));

  if (flags.demo) {
    const res = await runDemoWalkthrough();
    if (asJson) process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
    else {
      process.stdout.write(
        [
          'portlobby --demo',
          `1) Multi-port probe: running=${res.runningDetected}, sleeping=${res.sleepingDetected}`,
          `2) Conflict-free port allocator: port=${res.freePortAllocated} (avoided reserved=${res.allocatedAvoidedReserved})`,
          `3) Lifecycle Start -> Stop: started=${res.startedManagedEcho}, stopped=${res.stoppedManagedEcho}`,
          `4) Security CSRF guard: blocked=${res.csrfBlockedUnauthorized}, SKILL.md bundled=${res.bundledSkillPresent}`,
          `Demo result: ${res.ok ? 'PASS' : 'FAIL'}`,
        ].join('\n') + '\n',
      );
    }
    return res.ok ? 0 : 1;
  }

  const cmd = positionals[0];
  if (!cmd) {
    process.stderr.write('Error: missing command. Run `portlobby --help`.\n');
    return 2;
  }

  let pm: ProcessManager | null = null;
  const getPm = () => {
    if (!pm) pm = new ProcessManager(lobbyHome);
    return pm;
  };

  try {
    switch (cmd) {
      case 'serve': {
        const port = getStr(flags, 'port') ? Number(getStr(flags, 'port')) : DEFAULT_LOBBY_PORT;
        let resolveDone!: () => void;
        const done = new Promise<void>((r) => {
          resolveDone = r;
        });
        const started = await startLobbyServer({
          lobbyHome,
          port,
          onShutdownRequested: resolveDone,
        });
        process.stdout.write(`PortLobby listening on ${started.url} (127.0.0.1 only, PID ${process.pid})\n`);
        if (flags.open) openBrowserUrl(started.port);

        const sigHandler = () => {
          void started.close().finally(() => resolveDone());
        };
        process.once('SIGINT', sigHandler);
        process.once('SIGTERM', sigHandler);
        await done;
        process.off('SIGINT', sigHandler);
        process.off('SIGTERM', sigHandler);
        return 0;
      }

      case 'register': {
        const id = getStr(flags, 'id');
        const name = getStr(flags, 'name');
        const category = getStr(flags, 'category') ?? 'Local Apps';
        const url = getStr(flags, 'url');
        const portStr = getStr(flags, 'port');
        if (!id || !name || !url || !portStr) {
          process.stderr.write(
            'Error: `register` requires --id, --name, --url, and --port.\n',
          );
          return 2;
        }
        const extraRaw = getStr(flags, 'extra-ports');
        const extraPorts = extraRaw
          ? extraRaw
              .split(',')
              .map((s) => Number(s.trim()))
              .filter((n) => Number.isInteger(n) && n > 0)
          : undefined;
        let argsArr: string[] | undefined;
        const argsRaw = getStr(flags, 'args');
        if (argsRaw) {
          const parsedArgs = JSON.parse(argsRaw) as unknown;
          if (!Array.isArray(parsedArgs)) throw new Error('--args must be a JSON string array.');
          argsArr = parsedArgs.map(String);
        }
        const moduleInput = {
          id,
          name,
          category,
          icon: getStr(flags, 'icon'),
          description: getStr(flags, 'description'),
          url,
          mainPort: Number(portStr),
          extraPorts,
          cmd: getStr(flags, 'cmd'),
          args: argsArr,
          cwd: getStr(flags, 'cwd'),
          shutdownUrl: getStr(flags, 'shutdown-url'),
        };
        const preflight = checkModulePreflight(lobbyHome, moduleInput);
        if (flags['dry-run'] === true) {
          if (asJson) {
            process.stdout.write(`${JSON.stringify({ dryRun: true, ...preflight }, null, 2)}\n`);
          } else {
            process.stdout.write(
              `[DRY-RUN] "${preflight.module.id}" (${preflight.module.name}) -> ${preflight.module.url} (:${preflight.module.mainPort})\n`,
            );
            for (const c of preflight.collisions) {
              process.stdout.write(`  Collision: port ${c.port} conflicts with module "${c.conflictWithId}"\n`);
            }
            for (const w of preflight.warnings) {
              process.stdout.write(`  Warning: ${w}\n`);
            }
            process.stdout.write(`Dry-run result: ${preflight.ok ? 'PASS' : 'FAIL (collision detected)'}\n`);
          }
          return preflight.ok ? 0 : 1;
        }
        if (!asJson) {
          for (const c of preflight.collisions) {
            process.stderr.write(`Warning: port ${c.port} conflicts with module "${c.conflictWithId}".\n`);
          }
          for (const w of preflight.warnings) {
            process.stderr.write(`Warning: ${w}\n`);
          }
        }
        const saved = upsertModule(lobbyHome, moduleInput);
        if (asJson) process.stdout.write(`${JSON.stringify(saved, null, 2)}\n`);
        else process.stdout.write(`Registered "${saved.id}" (${saved.name}) at ${saved.url}\n`);
        return 0;
      }

      case 'scan': {
        const depthStr = getStr(flags, 'depth');
        const report = scanWorkspace({
          lobbyHome,
          dir: getStr(flags, 'dir'),
          maxDepth: depthStr ? Number(depthStr) : undefined,
          includeListeningPorts: flags['no-ports'] !== true,
        });
        if (asJson) {
          process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
          return 0;
        }
        process.stdout.write(
          `PortLobby Read-Only Scan (registered=${report.registeredCount}, listeningPorts=${report.listeningPorts.length}, hazards=${report.totalHazards})\n`,
        );
        if (report.unregisteredListeningPorts.length > 0) {
          process.stdout.write(`Unregistered listening ports: ${report.unregisteredListeningPorts.join(', ')}\n`);
        }
        const groups: Array<{ key: string; title: string }> = [
          { key: 'running_unregistered', title: '1) Running & Unregistered' },
          { key: 'web_candidate', title: '2) Local Web Candidates' },
          { key: 'standalone_tool', title: '3) Standalone Tools / Scripts' },
          { key: 'possible_duplicate', title: '4) Possible Duplicates / Backups' },
        ];
        for (const g of groups) {
          const items = report.candidates.filter((c) => c.categoryGroup === g.key);
          process.stdout.write(`\n${g.title} (${items.length}):\n`);
          if (items.length === 0) {
            process.stdout.write('  (none)\n');
            continue;
          }
          for (const item of items) {
            const ports = item.detectedPorts.length > 0 ? ` ports=[${item.detectedPorts.join(',')}]` : '';
            const reg = item.alreadyRegistered ? ' [ALREADY_REGISTERED]' : '';
            process.stdout.write(`  - ${item.name} (${item.path})${ports}${reg}\n`);
            for (const h of item.hazards) {
              process.stdout.write(`      [HAZARD:${h.severity}] ${h.code} in ${h.file}: ${h.message}\n`);
            }
          }
        }
        return 0;
      }

      case 'remove': {
        const id = positionals[1];
        if (!id) {
          process.stderr.write('Error: `remove <id>` requires a module id.\n');
          return 2;
        }
        const ok = removeModule(lobbyHome, id);
        if (!ok) {
          process.stderr.write(`Module "${id}" not found.\n`);
          return 1;
        }
        if (asJson) process.stdout.write(`${JSON.stringify({ removed: true, id })}\n`);
        else process.stdout.write(`Removed module "${id}".\n`);
        return 0;
      }

      case 'list': {
        const mods = loadModules(lobbyHome);
        if (asJson) process.stdout.write(`${JSON.stringify({ modules: mods }, null, 2)}\n`);
        else if (mods.length === 0) process.stdout.write('No modules registered yet.\n');
        else {
          for (const m of mods) {
            const ports = [m.mainPort, ...m.extraPorts].join(', :');
            process.stdout.write(`${m.id} [${m.category}] -> ${m.url} (:${ports})\n`);
          }
        }
        return 0;
      }

      case 'status': {
        const mods = loadModules(lobbyHome);
        const statuses = await Promise.all(mods.map((m) => getPm().getRuntimeStatus(m)));
        if (asJson) {
          process.stdout.write(
            `${JSON.stringify({ total: statuses.length, running: statuses.filter((s) => s.mainActive).length, modules: statuses }, null, 2)}\n`,
          );
        } else if (statuses.length === 0) {
          process.stdout.write('No modules registered yet.\n');
        } else {
          for (const s of statuses) {
            const pList = s.ports.map((p) => `:${p.port}=${p.active ? 'UP' : 'DOWN'}`).join(' ');
            process.stdout.write(
              `${s.mainActive ? '[RUNNING]' : '[SLEEPING]'} ${s.module.id} (${s.module.name}) -> ${pList}\n`,
            );
          }
        }
        return 0;
      }

      case 'start': {
        const id = positionals[1];
        if (!id) {
          process.stderr.write('Error: `start <id>` requires a module id.\n');
          return 2;
        }
        const mod = getModule(lobbyHome, id);
        if (!mod) {
          process.stderr.write(`Module "${id}" not found.\n`);
          return 1;
        }
        const res = await getPm().startModule(mod);
        if (asJson) process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
        else process.stdout.write(`${res.message}\n`);
        return 0;
      }

      case 'stop': {
        const id = positionals[1];
        if (!id) {
          process.stderr.write('Error: `stop <id>` requires a module id.\n');
          return 2;
        }
        const mod = getModule(lobbyHome, id);
        if (!mod) {
          process.stderr.write(`Module "${id}" not found.\n`);
          return 1;
        }
        const res = await getPm().stopModule(mod);
        if (asJson) process.stdout.write(`${JSON.stringify(res, null, 2)}\n`);
        else process.stdout.write(`${res.message}\n`);
        return 0;
      }

      case 'logs': {
        const id = positionals[1];
        if (!id) {
          process.stderr.write('Error: `logs <id>` requires a module id.\n');
          return 2;
        }
        const mod = getModule(lobbyHome, id);
        if (!mod) {
          process.stderr.write(`Module "${id}" not found.\n`);
          return 1;
        }
        const tail = getStr(flags, 'tail') ? Number(getStr(flags, 'tail')) : 100;
        const lines = getPm().getLogs(mod.id, tail);
        if (asJson) process.stdout.write(`${JSON.stringify({ id: mod.id, lines }, null, 2)}\n`);
        else process.stdout.write(lines.length > 0 ? `${lines.join('\n')}\n` : '(No logs recorded)\n');
        return 0;
      }

      case 'free-port': {
        const mods = loadModules(lobbyHome);
        const reserved = new Set<number>();
        for (const m of mods) {
          reserved.add(m.mainPort);
          for (const ep of m.extraPorts) reserved.add(ep);
        }
        const port = await findFreePort({
          from: getStr(flags, 'from') ? Number(getStr(flags, 'from')) : undefined,
          to: getStr(flags, 'to') ? Number(getStr(flags, 'to')) : undefined,
          reservedPorts: reserved,
        });
        if (asJson) process.stdout.write(`${JSON.stringify({ port, url: `http://127.0.0.1:${port}` })}\n`);
        else process.stdout.write(`${port}\n`);
        return 0;
      }

      case 'skill': {
        process.stdout.write(readBundledSkillMd());
        return 0;
      }

      case 'install-skill': {
        const rawTarget = getStr(flags, 'target') ?? 'agents';
        if (rawTarget !== 'agents' && rawTarget !== 'claude' && rawTarget !== 'gemini') {
          process.stderr.write('Error: --target must be agents, claude, or gemini.\n');
          return 2;
        }
        const out = installSkill({ target: rawTarget, dest: getStr(flags, 'dest') });
        if (asJson) process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
        else process.stdout.write(`Installed PortLobby AI skill to ${out.writtenPath} (${out.bytes} bytes)\n`);
        return 0;
      }

      case 'mcp': {
        await startMcpServer({
          lobbyHome,
          processManager: getPm(),
          allowLifecycle: flags['allow-lifecycle'] === true,
        });
        return 0;
      }

      default:
        process.stderr.write(`Error: unknown command "${cmd}". Run \`portlobby --help\`.\n`);
        return 2;
    }
  } catch (err) {
    process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`);
    return 1;
  }
}

void main().then((code) => {
  process.exitCode = code;
});
