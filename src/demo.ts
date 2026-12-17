import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findFreePort } from './ports.js';
import { startLobbyServer } from './server.js';
import { readBundledSkillMd } from './skill.js';
import { upsertModule } from './store.js';

function startEphemeralMockServer(): Promise<{ server: Server; port: number }> {
  return new Promise((resolve, reject) => {
    const srv = createServer((_req, res) => {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ ok: true }));
    });
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      resolve({ server: srv, port: typeof addr === 'object' && addr ? addr.port : 0 });
    });
  });
}

export interface DemoRunResult {
  ok: boolean;
  lobbyPort: number;
  runningDetected: number;
  sleepingDetected: number;
  freePortAllocated: number;
  allocatedAvoidedReserved: boolean;
  startedManagedEcho: boolean;
  stoppedManagedEcho: boolean;
  csrfBlockedUnauthorized: boolean;
  bundledSkillPresent: boolean;
}

export async function runDemoWalkthrough(): Promise<DemoRunResult> {
  const workDir = mkdtempSync(join(tmpdir(), 'portlobby-demo-'));
  const lobbyHome = join(workDir, 'home');
  const mockServers: Server[] = [];
  let lobby: Awaited<ReturnType<typeof startLobbyServer>> | null = null;

  try {
    const s1 = await startEphemeralMockServer();
    const s1Extra = await startEphemeralMockServer();
    const s2 = await startEphemeralMockServer();
    mockServers.push(s1.server, s1Extra.server, s2.server);

    const reserved = new Set<number>([s1.port, s1Extra.port, s2.port]);
    const echoPort = await findFreePort({ from: 3200, to: 3999, reservedPorts: reserved });
    reserved.add(echoPort);

    const echoScript = join(workDir, 'echo-app.mjs');
    writeFileSync(
      echoScript,
      `import { createServer } from 'node:http';
const s = createServer((_q, r) => { r.end('ok'); });
s.listen(${echoPort}, '127.0.0.1', () => { console.log('echo listening on ${echoPort}'); });
`,
      'utf8',
    );

    upsertModule(lobbyHome, {
      id: 'local-rag-ui',
      name: 'Local RAG Studio',
      category: 'AI Tools',
      icon: '🧠',
      description: 'Unified local workspace UI paired with companion embedding engine.',
      url: `http://127.0.0.1:${s1.port}`,
      mainPort: s1.port,
      extraPorts: [s1Extra.port],
    });

    upsertModule(lobbyHome, {
      id: 'api-gateway',
      name: 'Local API Gateway',
      category: 'Gateways',
      icon: '🛡️',
      description: 'Loopback request guard & telemetry endpoint.',
      url: `http://127.0.0.1:${s2.port}`,
      mainPort: s2.port,
    });

    upsertModule(lobbyHome, {
      id: 'echo-worker',
      name: 'Sleepable Echo Service',
      category: 'Dev Servers',
      icon: '🚀',
      description: 'Starts & stops on demand with one click inside PortLobby.',
      url: `http://127.0.0.1:${echoPort}`,
      mainPort: echoPort,
      cmd: process.execPath,
      args: [echoScript],
      cwd: workDir,
    });

    lobby = await startLobbyServer({ lobbyHome, port: 0 });

    // 1. Check initial status (2 running, 1 sleeping)
    const status1 = (await (await fetch(`${lobby.url}/api/status`)).json()) as {
      modules: Array<{ module: { id: string }; mainActive: boolean }>;
    };
    const runningDetected = status1.modules.filter((m) => m.mainActive).length;
    const sleepingDetected = status1.modules.filter((m) => !m.mainActive).length;

    // 2. Verify CSRF rejects missing token on POST
    const unauth = await fetch(`${lobby.url}/api/modules/echo-worker/start`, { method: 'POST' });
    const csrfBlockedUnauthorized = unauth.status === 403;

    // 3. Allocate next free port (must avoid echoPort)
    const fpRes = (await (await fetch(`${lobby.url}/api/free-port?from=${echoPort}`)).json()) as {
      port: number;
    };
    const allocatedAvoidedReserved = fpRes.port > echoPort;

    // 4. Start & stop echo-worker cleanly through authenticated API
    const startRes = (await (
      await fetch(`${lobby.url}/api/modules/echo-worker/start`, {
        method: 'POST',
        headers: { 'x-portlobby-csrf': lobby.csrfToken },
      })
    ).json()) as { started: boolean; active: boolean };

    const stopRes = (await (
      await fetch(`${lobby.url}/api/modules/echo-worker/stop`, {
        method: 'POST',
        headers: { 'x-portlobby-csrf': lobby.csrfToken },
      })
    ).json()) as { stopped: boolean; active: boolean };

    const skillText = readBundledSkillMd();
    const bundledSkillPresent = skillText.includes('name: portlobby') && skillText.includes('lobby_register_module');

    const ok =
      runningDetected === 2 &&
      sleepingDetected === 1 &&
      csrfBlockedUnauthorized &&
      allocatedAvoidedReserved &&
      startRes.started &&
      startRes.active &&
      stopRes.stopped &&
      !stopRes.active &&
      bundledSkillPresent;

    return {
      ok,
      lobbyPort: lobby.port,
      runningDetected,
      sleepingDetected,
      freePortAllocated: fpRes.port,
      allocatedAvoidedReserved,
      startedManagedEcho: startRes.started && startRes.active,
      stoppedManagedEcho: stopRes.stopped && !stopRes.active,
      csrfBlockedUnauthorized,
      bundledSkillPresent,
    };
  } finally {
    if (lobby) await lobby.close();
    for (const s of mockServers) {
      await new Promise<void>((resolve) => s.close(() => resolve()));
    }
    rmSync(workDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
}
