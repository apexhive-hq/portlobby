import net from 'node:net';
import type { ModuleConfig, PortStatus } from './types.js';

export function probePort(port: number, host = '127.0.0.1', timeoutMs = 350): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      socket.removeAllListeners();
      socket.destroy();
      resolve(ok);
    };

    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    try {
      socket.connect(port, host);
    } catch {
      finish(false);
    }
  });
}

export async function probeModulePorts(
  mod: ModuleConfig,
): Promise<{ mainActive: boolean; ports: PortStatus[] }> {
  const portNumbers = [mod.mainPort, ...mod.extraPorts];
  const results = await Promise.all(
    portNumbers.map(async (port, idx) => ({
      port,
      isMain: idx === 0,
      active: await probePort(port),
    })),
  );
  const mainActive = results[0]?.active ?? false;
  return { mainActive, ports: results };
}

function canBindPort(port: number, host = '127.0.0.1'): Promise<boolean> {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.unref();
    srv.once('error', () => {
      resolve(false);
    });
    srv.listen(port, host, () => {
      srv.close(() => resolve(true));
    });
  });
}

export async function findFreePort(options?: {
  from?: number;
  to?: number;
  reservedPorts?: Set<number>;
}): Promise<number> {
  const from = Math.max(1024, Math.min(options?.from ?? 3100, 65535));
  const to = Math.max(from, Math.min(options?.to ?? 3999, 65535));
  const reserved = options?.reservedPorts ?? new Set<number>();

  for (let p = from; p <= to; p += 1) {
    if (reserved.has(p)) continue;
    const isInUse = await probePort(p, '127.0.0.1', 120);
    if (isInUse) continue;
    const bindable = await canBindPort(p, '127.0.0.1');
    if (bindable) return p;
  }
  throw new Error(`No free bindable port found in range ${from}..${to}.`);
}
