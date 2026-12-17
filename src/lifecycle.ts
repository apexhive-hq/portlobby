import {
  appendFileSync,
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { join } from 'node:path';
import { MAX_LOG_LINES } from './constants.js';
import { probeModulePorts, probePort } from './ports.js';
import { isLoopbackHttpUrl, MODULE_ID_RE } from './store.js';
import type { ManagedProcessInfo, ModuleConfig, ModuleRuntimeStatus } from './types.js';

const MAX_LOG_READ_BYTES = 256 * 1024;

function redactLogLine(line: string): string {
  return line
    .replace(/\b(?:sk-ant-[A-Za-z0-9_-]{12,}|sk_(?:live|test)_[A-Za-z0-9_-]{10,}|sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{16,}|github_pat_[A-Za-z0-9_]{20,}|npm_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16})\b/g, '[REDACTED_TOKEN]')
    .replace(/\b(Authorization\s*:\s*(?:Bearer|Basic)\s+)([A-Za-z0-9._~+/=-]{6,})/gi, '$1***[REDACTED]')
    .replace(/\b([A-Za-z0-9_]*(?:API_KEY|SECRET|TOKEN|PASSWORD|PASSWD)[A-Za-z0-9_]*\s*[:=]\s*)(['"]?)([^\s'"`,;&]{6,})\2/gi, '$1$2***[REDACTED]$2');
}

interface ManagedEntry {
  child: ChildProcess;
  pid: number;
  startedAt: string;
  logs: string[];
}

export class ProcessManager {
  readonly lobbyHome: string;
  readonly logsDir: string;
  private readonly managed = new Map<string, ManagedEntry>();

  constructor(lobbyHome: string) {
    this.lobbyHome = lobbyHome;
    this.logsDir = join(lobbyHome, 'logs');
  }

  private logFilePath(moduleId: string): string {
    if (!MODULE_ID_RE.test(moduleId)) {
      throw new Error(`Invalid module id: ${moduleId}`);
    }
    return join(this.logsDir, `${moduleId}.log`);
  }

  private pushLog(moduleId: string, line: string): void {
    const clean = redactLogLine(line.trimEnd());
    if (!clean) return;
    const stamped = `[${new Date().toISOString()}] ${clean}`;

    const entry = this.managed.get(moduleId);
    if (entry) {
      entry.logs.push(stamped);
      if (entry.logs.length > MAX_LOG_LINES) {
        entry.logs.splice(0, entry.logs.length - MAX_LOG_LINES);
      }
    }

    try {
      mkdirSync(this.logsDir, { recursive: true });
      appendFileSync(this.logFilePath(moduleId), `${stamped}\n`, 'utf8');
    } catch {
      // Ignore non-fatal log write issues
    }
  }

  getManagedInfo(moduleId: string): ManagedProcessInfo | null {
    const entry = this.managed.get(moduleId);
    if (!entry) return null;
    return { moduleId, pid: entry.pid, startedAt: entry.startedAt };
  }

  async getRuntimeStatus(mod: ModuleConfig): Promise<ModuleRuntimeStatus> {
    const probed = await probeModulePorts(mod);
    const info = this.getManagedInfo(mod.id);
    return {
      module: mod,
      mainActive: probed.mainActive,
      managedByLobby: info !== null,
      managedPid: info?.pid ?? null,
      ports: probed.ports,
    };
  }

  async startModule(mod: ModuleConfig): Promise<{ started: boolean; pid: number | null; active: boolean; message: string }> {
    const alreadyUp = await probePort(mod.mainPort);
    if (alreadyUp) {
      const existing = this.managed.get(mod.id);
      return {
        started: false,
        pid: existing?.pid ?? null,
        active: true,
        message: `Port ${mod.mainPort} is already active.`,
      };
    }

    if (!mod.cmd) {
      throw new Error(`Module "${mod.id}" has no start command configured.`);
    }
    if (mod.cwd && !existsSync(mod.cwd)) {
      throw new Error(`Working directory does not exist: ${mod.cwd}`);
    }

    mkdirSync(this.logsDir, { recursive: true });
    writeFileSync(this.logFilePath(mod.id), '', 'utf8');

    const child = spawn(mod.cmd, mod.args ?? [], {
      cwd: mod.cwd || process.cwd(),
      env: { ...process.env, ...(mod.env ?? {}) },
      shell: false,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    if (!child.pid) {
      throw new Error(`Failed to start "${mod.cmd}" for module "${mod.id}".`);
    }

    const entry: ManagedEntry = {
      child,
      pid: child.pid,
      startedAt: new Date().toISOString(),
      logs: [],
    };
    this.managed.set(mod.id, entry);

    let exitError: string | null = null;
    child.stdout?.setEncoding('utf8');
    child.stderr?.setEncoding('utf8');
    child.stdout?.on('data', (chunk: string) => {
      for (const line of chunk.split(/\r?\n/)) this.pushLog(mod.id, line);
    });
    child.stderr?.on('data', (chunk: string) => {
      for (const line of chunk.split(/\r?\n/)) this.pushLog(mod.id, `[stderr] ${line}`);
    });
    child.once('error', (err) => {
      exitError = err.message;
      this.pushLog(mod.id, `[error] ${err.message}`);
      this.managed.delete(mod.id);
    });
    child.once('exit', (code, signal) => {
      if (exitError === null && code !== 0 && code !== null) {
        exitError = `Exited with code ${code}`;
      } else if (signal) {
        exitError = `Exited with signal ${signal}`;
      }
      this.pushLog(mod.id, `[exit] code=${code ?? 'null'} signal=${signal ?? 'none'}`);
      this.managed.delete(mod.id);
    });

    const timeoutMs = mod.startupTimeoutMs ?? 12000;
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (!this.managed.has(mod.id) && exitError) {
        throw new Error(`Module "${mod.id}" exited before listening on :${mod.mainPort}: ${exitError}`);
      }
      const ok = await probePort(mod.mainPort, '127.0.0.1', 200);
      if (ok) {
        return {
          started: true,
          pid: entry.pid,
          active: true,
          message: `Module "${mod.id}" is live on :${mod.mainPort} (PID ${entry.pid}).`,
        };
      }
      await new Promise((r) => setTimeout(r, 120));
    }

    return {
      started: true,
      pid: entry.pid,
      active: await probePort(mod.mainPort),
      message: `Module "${mod.id}" spawned (PID ${entry.pid}), waiting on :${mod.mainPort}.`,
    };
  }

  async stopModule(mod: ModuleConfig): Promise<{ stopped: boolean; active: boolean; message: string }> {
    if (mod.shutdownUrl && isLoopbackHttpUrl(mod.shutdownUrl) && (await probePort(mod.mainPort))) {
      try {
        await fetch(mod.shutdownUrl, {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(2000),
        });
        const gracefulDeadline = Date.now() + 2000;
        while (Date.now() < gracefulDeadline) {
          if (!(await probePort(mod.mainPort, '127.0.0.1', 120))) {
            this.managed.delete(mod.id);
            return {
              stopped: true,
              active: false,
              message: `Module "${mod.id}" stopped gracefully via shutdownUrl.`,
            };
          }
          await new Promise((r) => setTimeout(r, 100));
        }
      } catch {
        // Fall through to PID-scoped termination if managed
      }
    }

    const entry = this.managed.get(mod.id);
    if (!entry) {
      const stillActive = await probePort(mod.mainPort);
      return {
        stopped: false,
        active: stillActive,
        message: stillActive
          ? `Port ${mod.mainPort} is running externally (not started by PortLobby). Stop it manually to avoid killing unrelated processes.`
          : `Module "${mod.id}" is already stopped.`,
      };
    }

    const pid = entry.pid;
    this.managed.delete(mod.id);

    try {
      if (process.platform === 'win32') {
        if (Number.isInteger(pid) && pid > 0) {
          // /T terminates only this Lobby-managed child PID and its spawned subtree on Windows
          execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], {
            stdio: 'ignore',
            windowsHide: true,
            timeout: 5000,
          });
        }
      } else {
        entry.child.kill('SIGTERM');
        await new Promise((r) => setTimeout(r, 600));
        if (!entry.child.killed) {
          try {
            process.kill(pid, 'SIGKILL');
          } catch {
            // Already exited
          }
        }
      }
    } catch {
      try {
        entry.child.kill();
      } catch {
        // Ignore if already dead
      }
    }

    const deadline = Date.now() + 2500;
    while (Date.now() < deadline) {
      if (!(await probePort(mod.mainPort, '127.0.0.1', 120))) {
        return { stopped: true, active: false, message: `Module "${mod.id}" (PID ${pid}) stopped safely.` };
      }
      await new Promise((r) => setTimeout(r, 100));
    }

    const active = await probePort(mod.mainPort);
    return {
      stopped: !active,
      active,
      message: active
        ? `Sent stop signal to PID ${pid}, but port ${mod.mainPort} is still responding.`
        : `Module "${mod.id}" stopped safely.`,
    };
  }

  getLogs(moduleId: string, tail = 100): string[] {
    const logFile = this.logFilePath(moduleId);
    const entry = this.managed.get(moduleId);
    if (entry && entry.logs.length > 0) {
      return entry.logs.slice(-tail);
    }
    if (!existsSync(logFile)) return [];
    const size = statSync(logFile).size;
    if (size <= 0) return [];
    const readLen = Math.min(size, MAX_LOG_READ_BYTES);
    const offset = size - readLen;
    const fd = openSync(logFile, 'r');
    let raw = '';
    try {
      const buf = Buffer.alloc(readLen);
      const actual = readSync(fd, buf, 0, readLen, offset);
      raw = buf.subarray(0, actual).toString('utf8');
    } finally {
      closeSync(fd);
    }
    const lines = raw
      .split(/\r?\n/)
      .filter((l) => l.length > 0)
      .map((l) => redactLogLine(l));
    return lines.slice(-tail);
  }

  async stopAllManaged(): Promise<void> {
    const ids = [...this.managed.keys()];
    for (const id of ids) {
      const entry = this.managed.get(id);
      if (!entry) continue;
      this.managed.delete(id);
      try {
        if (process.platform === 'win32') {
          if (Number.isInteger(entry.pid) && entry.pid > 0) {
            // /T terminates only this Lobby-managed child PID and its spawned subtree on Windows
            execFileSync('taskkill', ['/PID', String(entry.pid), '/T', '/F'], {
              stdio: 'ignore',
              windowsHide: true,
              timeout: 5000,
            });
          }
        } else {
          entry.child.kill('SIGTERM');
        }
      } catch {
        // Best-effort cleanup
      }
    }
  }
}
