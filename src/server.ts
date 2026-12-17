import { randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { DEFAULT_LOBBY_PORT } from './constants.js';
import { ProcessManager } from './lifecycle.js';
import { findFreePort } from './ports.js';
import { BUILTIN_PRESETS } from './presets.js';
import { readBundledSkillMd } from './skill.js';
import { getModule, loadModules, removeModule, upsertModule } from './store.js';
import type { ModuleInput } from './types.js';
import { buildLobbyHtml, UI_APP_JS, UI_STYLES } from './ui-assets.js';

function applySecurityHeaders(res: ServerResponse, contentType: string): void {
  res.setHeader('Content-Type', contentType);
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'",
  );
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  applySecurityHeaders(res, 'application/json; charset=utf-8');
  res.statusCode = status;
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > 128 * 1024) {
      throw new Error('Request body too large.');
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  const parsed = JSON.parse(raw) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('JSON body must be an object.');
  }
  return parsed as Record<string, unknown>;
}

function isAllowedHost(hostHeader: string | undefined, port: number): boolean {
  if (!hostHeader) return false;
  const h = hostHeader.trim().toLowerCase();
  return h === `127.0.0.1:${port}` || h === `localhost:${port}` || h === `[::1]:${port}`;
}

function isLoopbackOrigin(originHeader: string | undefined, port: number): boolean {
  if (!originHeader) return true;
  const o = originHeader.trim().toLowerCase();
  return o === `http://127.0.0.1:${port}` || o === `http://localhost:${port}` || o === `http://[::1]:${port}`;
}

function tokensMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

export interface StartedLobbyServer {
  server: Server;
  url: string;
  port: number;
  csrfToken: string;
  processManager: ProcessManager;
  close: () => Promise<void>;
}

export async function startLobbyServer(params: {
  lobbyHome: string;
  port?: number;
  onShutdownRequested?: () => void;
}): Promise<StartedLobbyServer> {
  const csrfToken = randomBytes(24).toString('hex');
  const processManager = new ProcessManager(params.lobbyHome);
  const requestedPort = params.port ?? DEFAULT_LOBBY_PORT;
  let actualPort = requestedPort;
  let skillMd = '';
  try {
    skillMd = readBundledSkillMd();
  } catch {
    skillMd = '';
  }

  const requireMutationAuth = (req: IncomingMessage, res: ServerResponse): boolean => {
    const hdr = String(req.headers['x-portlobby-csrf'] ?? '');
    if (!hdr || !tokensMatch(hdr, csrfToken)) {
      sendJson(res, 403, { error: 'Forbidden: missing or invalid x-portlobby-csrf header.' });
      return false;
    }
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    if (!isLoopbackOrigin(origin, actualPort)) {
      sendJson(res, 403, { error: 'Forbidden: non-loopback or cross-port Origin rejected.' });
      return false;
    }
    return true;
  };

  const server = createServer(async (req, res) => {
    try {
      if (!isAllowedHost(req.headers.host, actualPort)) {
        sendJson(res, 403, { error: 'Forbidden: invalid Host header.' });
        return;
      }
      const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
      const path = reqUrl.pathname;

      if (req.method === 'GET' && path === '/') {
        applySecurityHeaders(res, 'text/html; charset=utf-8');
        res.end(buildLobbyHtml(csrfToken, actualPort, process.pid));
        return;
      }
      if (req.method === 'GET' && path === '/styles.css') {
        applySecurityHeaders(res, 'text/css; charset=utf-8');
        res.end(UI_STYLES);
        return;
      }
      if (req.method === 'GET' && path === '/app.js') {
        applySecurityHeaders(res, 'application/javascript; charset=utf-8');
        res.end(UI_APP_JS);
        return;
      }

      if (req.method === 'GET' && path === '/api/status') {
        const mods = loadModules(params.lobbyHome);
        const rawStatuses = await Promise.all(mods.map((m) => processManager.getRuntimeStatus(m)));
        const statuses = rawStatuses.map(({ module: mod, ...rest }) => {
          const { env: _omitted, ...safeModule } = mod;
          return { ...rest, module: safeModule };
        });
        sendJson(res, 200, {
          lobby: { host: '127.0.0.1', port: actualPort, pid: process.pid, home: params.lobbyHome },
          modules: statuses,
          presets: BUILTIN_PRESETS,
          skillMd,
        });
        return;
      }

      if (req.method === 'GET' && path === '/api/free-port') {
        const fromParam = reqUrl.searchParams.get('from');
        const toParam = reqUrl.searchParams.get('to');
        const mods = loadModules(params.lobbyHome);
        const reserved = new Set<number>();
        for (const m of mods) {
          reserved.add(m.mainPort);
          for (const ep of m.extraPorts) reserved.add(ep);
        }
        const port = await findFreePort({
          from: fromParam ? Number(fromParam) : undefined,
          to: toParam ? Number(toParam) : undefined,
          reservedPorts: reserved,
        });
        sendJson(res, 200, { port, url: `http://127.0.0.1:${port}` });
        return;
      }

      if ((req.method === 'POST' || req.method === 'PUT') && path === '/api/modules') {
        if (!requireMutationAuth(req, res)) return;
        const body = await readJsonBody(req);
        const saved = upsertModule(params.lobbyHome, body as unknown as ModuleInput);
        sendJson(res, 200, { ok: true, module: saved });
        return;
      }

      const modActionMatch = path.match(/^\/api\/modules\/([a-z0-9][a-z0-9_-]*)(?:\/(start|stop|logs))?$/);
      if (modActionMatch) {
        const id = modActionMatch[1] ?? '';
        const action = modActionMatch[2];

        if ((req.method === 'POST' || req.method === 'PUT') && !action) {
          if (!requireMutationAuth(req, res)) return;
          const body = await readJsonBody(req);
          body.id = id;
          const saved = upsertModule(params.lobbyHome, body as unknown as ModuleInput);
          sendJson(res, 200, { ok: true, module: saved });
          return;
        }

        if (req.method === 'DELETE' && !action) {
          if (!requireMutationAuth(req, res)) return;
          const deleted = removeModule(params.lobbyHome, id);
          if (!deleted) {
            sendJson(res, 404, { error: `Module "${id}" not found.` });
            return;
          }
          sendJson(res, 200, { ok: true, id });
          return;
        }

        if (req.method === 'POST' && action === 'start') {
          if (!requireMutationAuth(req, res)) return;
          const mod = getModule(params.lobbyHome, id);
          if (!mod) {
            sendJson(res, 404, { error: `Module "${id}" not found.` });
            return;
          }
          const result = await processManager.startModule(mod);
          sendJson(res, 200, result);
          return;
        }

        if (req.method === 'POST' && action === 'stop') {
          if (!requireMutationAuth(req, res)) return;
          const mod = getModule(params.lobbyHome, id);
          if (!mod) {
            sendJson(res, 404, { error: `Module "${id}" not found.` });
            return;
          }
          const result = await processManager.stopModule(mod);
          sendJson(res, 200, result);
          return;
        }

        if (req.method === 'GET' && action === 'logs') {
          const mod = getModule(params.lobbyHome, id);
          if (!mod) {
            sendJson(res, 404, { error: `Module "${id}" not found.` });
            return;
          }
          sendJson(res, 200, { id, lines: processManager.getLogs(id, 150) });
          return;
        }
      }

      if (req.method === 'POST' && path === '/api/shutdown') {
        if (!requireMutationAuth(req, res)) return;
        sendJson(res, 200, { ok: true, shuttingDown: true });
        setTimeout(() => {
          void close().then(() => {
            params.onShutdownRequested?.();
          });
        }, 50);
        return;
      }

      sendJson(res, 404, { error: 'Not found' });
    } catch (err) {
      sendJson(res, 400, { error: err instanceof Error ? err.message : String(err) });
    }
  });

  await new Promise<void>((resolveListen, rejectListen) => {
    server.once('error', rejectListen);
    server.listen(requestedPort, '127.0.0.1', () => {
      server.off('error', rejectListen);
      resolveListen();
    });
  });

  const addr = server.address();
  actualPort = typeof addr === 'object' && addr ? addr.port : requestedPort;

  const close = async () => {
    await processManager.stopAllManaged();
    await new Promise<void>((resolveClose) => {
      server.close(() => resolveClose());
    });
  };

  return {
    server,
    url: `http://127.0.0.1:${actualPort}`,
    port: actualPort,
    csrfToken,
    processManager,
    close,
  };
}
