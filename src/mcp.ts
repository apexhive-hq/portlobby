import { PACKAGE_NAME, PACKAGE_VERSION } from './constants.js';
import type { ProcessManager } from './lifecycle.js';
import { findFreePort } from './ports.js';
import { scanWorkspace } from './scanner.js';
import { readBundledSkillMd } from './skill.js';
import { checkModulePreflight, getModule, loadModules, removeModule, upsertModule } from './store.js';

interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

const BASE_TOOLS = [
  {
    name: 'lobby_list_modules',
    description:
      'List all registered local web services in PortLobby along with live per-port active/sleeping status.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        category: { type: 'string', description: 'Optional category filter.' },
      },
    },
  },
  {
    name: 'lobby_find_free_port',
    description:
      'Find a conflict-free 127.0.0.1 TCP port avoiding both live sockets and all ports reserved in PortLobby.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        from: { type: 'integer', minimum: 1024, maximum: 65535 },
        to: { type: 'integer', minimum: 1024, maximum: 65535 },
      },
    },
  },
  {
    name: 'lobby_register_module',
    description:
      'Register or update a local web app/service card in PortLobby so the user can launch, monitor, and manage it with one click.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['id', 'name', 'category', 'url', 'mainPort'],
      properties: {
        id: { type: 'string', description: 'Lowercase slug [a-z0-9_-].' },
        name: { type: 'string', description: 'Display name on card.' },
        category: { type: 'string', description: 'Category pill label.' },
        icon: { type: 'string', description: 'Optional emoji/short icon.' },
        description: { type: 'string', description: 'Short 1-line summary.' },
        url: { type: 'string', description: 'http(s) URL (typically http://127.0.0.1:<PORT>).' },
        mainPort: { type: 'integer', minimum: 1, maximum: 65535 },
        extraPorts: { type: 'array', items: { type: 'integer', minimum: 1, maximum: 65535 } },
        cmd: { type: 'string', description: 'Executable name/path (no shell interpolation).' },
        args: { type: 'array', items: { type: 'string' } },
        cwd: { type: 'string', description: 'Working directory for launching cmd.' },
        shutdownUrl: { type: 'string', description: 'Optional 127.0.0.1 HTTP POST graceful shutdown URL.' },
        dryRun: { type: 'boolean', description: 'If true, validate & check collisions without writing modules.json.' },
      },
    },
  },
  {
    name: 'lobby_scan_workspace',
    description:
      'Read-only scan of a local workspace folder and listening TCP ports to discover unregistered web apps and audit launcher scripts for UAC/pause/wildcard-kill traps without waking dormant services.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        dir: { type: 'string', description: 'Directory path to scan (optional; omits folder walk if unset).' },
        maxDepth: { type: 'integer', minimum: 1, maximum: 6, description: 'Max recursion depth (default 3).' },
        includeListeningPorts: { type: 'boolean', description: 'Include active OS TCP listening ports (default true).' },
      },
    },
  },
  {
    name: 'lobby_remove_module',
    description: 'Unregister a module card from PortLobby by id.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['id'],
      properties: {
        id: { type: 'string' },
      },
    },
  },
  {
    name: 'lobby_module_logs',
    description: 'Read redacted recent stdout/stderr log lines for a registered module.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['id'],
      properties: {
        id: { type: 'string' },
        tail: { type: 'integer', minimum: 1, maximum: 250 },
      },
    },
  },
  {
    name: 'lobby_skill_guide',
    description: 'Return the official agentskills.io SKILL.md guide showing how AI agents should plug new services into PortLobby.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {},
    },
  },
];

const LIFECYCLE_TOOLS = [
  {
    name: 'lobby_start_module',
    description: 'Start a registered module (enabled only when MCP server is started with --allow-lifecycle).',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['id'],
      properties: { id: { type: 'string' } },
    },
  },
  {
    name: 'lobby_stop_module',
    description: 'Safely stop a PortLobby-managed module (enabled only with --allow-lifecycle).',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['id'],
      properties: { id: { type: 'string' } },
    },
  },
];

function asToolText(payload: unknown, isError = false): Record<string, unknown> {
  return {
    content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
    ...(isError ? { isError: true } : {}),
  };
}

export interface LobbyMcpOptions {
  lobbyHome: string;
  processManager: ProcessManager;
  allowLifecycle?: boolean;
}

export async function handleMcpRequest(
  req: JsonRpcRequest,
  opts: LobbyMcpOptions,
): Promise<Record<string, unknown> | null> {
  if (req.id === undefined && req.method.startsWith('notifications/')) {
    return null;
  }

  const respond = (result: unknown) => ({ jsonrpc: '2.0', id: req.id ?? null, result });
  const fail = (code: number, message: string) => ({
    jsonrpc: '2.0',
    id: req.id ?? null,
    error: { code, message },
  });

  if (req.method === 'initialize') {
    return respond({
      protocolVersion: '2024-11-05',
      capabilities: { tools: {} },
      serverInfo: { name: PACKAGE_NAME, version: PACKAGE_VERSION },
    });
  }

  if (req.method === 'ping') {
    return respond({});
  }

  if (req.method === 'tools/list') {
    return respond({
      tools: opts.allowLifecycle ? [...BASE_TOOLS, ...LIFECYCLE_TOOLS] : BASE_TOOLS,
    });
  }

  if (req.method === 'tools/call') {
    const params = req.params ?? {};
    const name = typeof params.name === 'string' ? params.name : '';
    const args = (typeof params.arguments === 'object' && params.arguments !== null
      ? params.arguments
      : {}) as Record<string, unknown>;

    try {
      switch (name) {
        case 'lobby_list_modules': {
          const cat = typeof args.category === 'string' ? args.category.trim().toLowerCase() : '';
          const mods = loadModules(opts.lobbyHome).filter((m) =>
            cat ? m.category.toLowerCase() === cat : true,
          );
          const statuses = await Promise.all(mods.map((m) => opts.processManager.getRuntimeStatus(m)));
          return respond(
            asToolText({
              total: statuses.length,
              running: statuses.filter((s) => s.mainActive).length,
              modules: statuses.map((s) => ({
                id: s.module.id,
                name: s.module.name,
                category: s.module.category,
                url: s.module.url,
                mainActive: s.mainActive,
                managedByLobby: s.managedByLobby,
                ports: s.ports,
                description: s.module.description,
              })),
            }),
          );
        }

        case 'lobby_find_free_port': {
          const mods = loadModules(opts.lobbyHome);
          const reserved = new Set<number>();
          for (const m of mods) {
            reserved.add(m.mainPort);
            for (const ep of m.extraPorts) reserved.add(ep);
          }
          const port = await findFreePort({
            from: typeof args.from === 'number' ? args.from : undefined,
            to: typeof args.to === 'number' ? args.to : undefined,
            reservedPorts: reserved,
          });
          return respond(asToolText({ port, url: `http://127.0.0.1:${port}` }));
        }

        case 'lobby_register_module': {
          const moduleInput = {
            id: String(args.id ?? ''),
            name: String(args.name ?? ''),
            category: String(args.category ?? ''),
            icon: typeof args.icon === 'string' ? args.icon : undefined,
            description: typeof args.description === 'string' ? args.description : undefined,
            url: String(args.url ?? ''),
            mainPort: Number(args.mainPort),
            extraPorts: Array.isArray(args.extraPorts) ? (args.extraPorts as number[]) : undefined,
            cmd: typeof args.cmd === 'string' ? args.cmd : undefined,
            args: Array.isArray(args.args) ? (args.args as string[]) : undefined,
            cwd: typeof args.cwd === 'string' ? args.cwd : undefined,
            shutdownUrl: typeof args.shutdownUrl === 'string' ? args.shutdownUrl : undefined,
          };
          if (args.dryRun === true) {
            const preflight = checkModulePreflight(opts.lobbyHome, moduleInput);
            return respond(asToolText({ dryRun: true, ...preflight }, !preflight.ok));
          }
          const created = upsertModule(opts.lobbyHome, moduleInput);
          return respond(asToolText({ registered: true, module: created }));
        }

        case 'lobby_scan_workspace': {
          const report = scanWorkspace({
            lobbyHome: opts.lobbyHome,
            dir: typeof args.dir === 'string' ? args.dir : undefined,
            maxDepth: typeof args.maxDepth === 'number' ? args.maxDepth : undefined,
            includeListeningPorts:
              typeof args.includeListeningPorts === 'boolean' ? args.includeListeningPorts : true,
          });
          return respond(asToolText(report));
        }

        case 'lobby_remove_module': {
          const id = String(args.id ?? '');
          const removed = removeModule(opts.lobbyHome, id);
          return respond(asToolText({ removed, id }, !removed));
        }

        case 'lobby_module_logs': {
          const id = String(args.id ?? '');
          const tail = typeof args.tail === 'number' ? args.tail : 100;
          const mod = getModule(opts.lobbyHome, id);
          if (!mod) {
            return respond(asToolText({ error: `Module "${id}" not found.` }, true));
          }
          return respond(asToolText({ id, lines: opts.processManager.getLogs(id, tail) }));
        }

        case 'lobby_skill_guide': {
          return respond(asToolText({ markdown: readBundledSkillMd() }));
        }

        case 'lobby_start_module': {
          if (!opts.allowLifecycle) {
            return respond(
              asToolText(
                { error: 'Lifecycle control disabled. Restart MCP server with --allow-lifecycle to enable.' },
                true,
              ),
            );
          }
          const mod = getModule(opts.lobbyHome, String(args.id ?? ''));
          if (!mod) return respond(asToolText({ error: 'Module not found.' }, true));
          const res = await opts.processManager.startModule(mod);
          return respond(asToolText(res));
        }

        case 'lobby_stop_module': {
          if (!opts.allowLifecycle) {
            return respond(
              asToolText(
                { error: 'Lifecycle control disabled. Restart MCP server with --allow-lifecycle to enable.' },
                true,
              ),
            );
          }
          const mod = getModule(opts.lobbyHome, String(args.id ?? ''));
          if (!mod) return respond(asToolText({ error: 'Module not found.' }, true));
          const res = await opts.processManager.stopModule(mod);
          return respond(asToolText(res));
        }

        default:
          return fail(-32601, `Unknown tool: ${name}`);
      }
    } catch (err) {
      return respond(asToolText({ error: err instanceof Error ? err.message : String(err) }, true));
    }
  }

  return fail(-32601, `Method not found: ${req.method}`);
}

const MAX_MCP_FRAME_BYTES = 1024 * 1024;

export async function startMcpServer(opts: LobbyMcpOptions): Promise<void> {
  let buffer = Buffer.alloc(0);
  let frameMode: 'content-length' | 'ndjson' = 'ndjson';
  let queue: Promise<void> = Promise.resolve();

  const sendPayload = (payload: Record<string, unknown>) => {
    const json = JSON.stringify(payload);
    if (frameMode === 'content-length') {
      const byteLen = Buffer.byteLength(json, 'utf8');
      process.stdout.write(`Content-Length: ${byteLen}\r\n\r\n${json}`);
    } else {
      process.stdout.write(`${json}\n`);
    }
  };

  const enqueueText = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    queue = queue.then(async () => {
      try {
        const req = JSON.parse(trimmed) as JsonRpcRequest;
        const reply = await handleMcpRequest(req, opts);
        if (reply) sendPayload(reply);
      } catch {
        sendPayload({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
      }
    });
  };

  await new Promise<void>((resolveDone) => {
    process.stdin.on('data', (chunk: Buffer) => {
      if (buffer.length + chunk.length > MAX_MCP_FRAME_BYTES) {
        buffer = Buffer.alloc(0);
        sendPayload({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'MCP frame exceeds 1 MiB limit' } });
        return;
      }
      buffer = Buffer.concat([buffer, chunk]);
      while (buffer.length > 0) {
        const headerText = buffer.subarray(0, Math.min(buffer.length, 64)).toString('utf8');
        if (/^Content-Length:/i.test(headerText)) {
          frameMode = 'content-length';
          const sepIdx = buffer.indexOf('\r\n\r\n');
          if (sepIdx === -1) break;
          const headers = buffer.subarray(0, sepIdx).toString('utf8');
          const match = /Content-Length:\s*(\d+)/i.exec(headers);
          if (!match) {
            buffer = buffer.subarray(sepIdx + 4);
            continue;
          }
          const len = Number(match[1]);
          if (!Number.isInteger(len) || len < 0 || len > MAX_MCP_FRAME_BYTES) {
            buffer = Buffer.alloc(0);
            sendPayload({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Content-Length frame' } });
            break;
          }
          const bodyStart = sepIdx + 4;
          if (buffer.length < bodyStart + len) break;
          const msg = buffer.subarray(bodyStart, bodyStart + len).toString('utf8');
          buffer = buffer.subarray(bodyStart + len);
          enqueueText(msg);
        } else {
          const nlIdx = buffer.indexOf(0x0a);
          if (nlIdx === -1) break;
          const line = buffer.subarray(0, nlIdx).toString('utf8');
          buffer = buffer.subarray(nlIdx + 1);
          if (line.trim()) {
            frameMode = 'ndjson';
            enqueueText(line);
          }
        }
      }
    });

    process.stdin.on('end', () => {
      if (buffer.length > 0 && !/^Content-Length:/i.test(buffer.toString('utf8'))) {
        enqueueText(buffer.toString('utf8'));
      }
      void queue.finally(() => resolveDone());
    });
  });
}
