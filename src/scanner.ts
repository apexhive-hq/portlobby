import { execFileSync } from 'node:child_process';
import { existsSync, openSync, readSync, closeSync, readdirSync, statSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
import { DEFAULT_LOBBY_PORT } from './constants.js';
import { loadModules } from './store.js';

export type HazardCode =
  | 'uac_or_sudo'
  | 'blocking_pause'
  | 'wildcard_kill'
  | 'install_on_boot'
  | 'force_browser_open';

export interface ScriptHazard {
  code: HazardCode;
  severity: 'high' | 'medium';
  file: string;
  message: string;
}

export type CandidateGroup =
  | 'running_unregistered'
  | 'web_candidate'
  | 'standalone_tool'
  | 'possible_duplicate';

export interface ScanCandidate {
  name: string;
  path: string;
  categoryGroup: CandidateGroup;
  detectedPorts: number[];
  entryHints: string[];
  launcherScripts: string[];
  hazards: ScriptHazard[];
  alreadyRegistered: boolean;
}

export interface ScanReport {
  scannedDir: string | null;
  registeredCount: number;
  listeningPorts: number[];
  unregisteredListeningPorts: number[];
  candidates: ScanCandidate[];
  totalHazards: number;
  truncated: boolean;
}

const SKIP_DIRS = new Set([
  '.git',
  'node_modules',
  '.venv',
  'venv',
  '__pycache__',
  'dist',
  'build',
  '.next',
  '.nuxt',
  '.cache',
  'coverage',
  'target',
]);

const MAX_READ_BYTES = 64 * 1024;
const MAX_SCAN_DIRS = 500;
const LAUNCHER_EXTS = new Set(['.bat', '.cmd', '.sh', '.ps1']);
const PYTHON_ENTRY_NAMES = new Set(['app.py', 'main.py', 'server.py', 'manage.py', 'webui.py']);
const WEB_DEP_HINTS = ['vite', 'next', 'express', 'fastify', 'hono', 'nuxt', 'astro', 'svelte', 'http-server', 'serve'];
const PYTHON_WEB_RE = /\b(?:streamlit|gradio|uvicorn|flask|fastapi|aiohttp)\b/i;
const DUPLICATE_NAME_RE = /(?:^|[-_.\s])(backup|bak|old|copy|archive|tmp|legacy)(?:$|[-_.\s\d])/i;

interface HazardRule {
  code: HazardCode;
  severity: 'high' | 'medium';
  pattern: RegExp;
  message: string;
}

const HAZARD_RULES: HazardRule[] = [
  {
    code: 'uac_or_sudo',
    severity: 'high',
    pattern: /\bRunAs\b|\bsudo\s+/im,
    message: 'Requests elevated privileges (RunAs / sudo) which can block headless launches with an interactive prompt.',
  },
  {
    code: 'blocking_pause',
    severity: 'high',
    pattern: /^\s*pause\b|^\s*read\s+-p\b/im,
    message: 'Contains an interactive pause/prompt that hangs background launches until keypress.',
  },
  {
    code: 'wildcard_kill',
    severity: 'high',
    pattern:
      /taskkill\b[^\r\n]*\/im\s+["']?(?:python|pythonw|node|pwsh|powershell|cmd|uvicorn|java)|killall\s+(?:-\w+\s+)?(?:python|python3|node|uvicorn|java)|pkill\s+-f\b/im,
    message: 'Uses a wildcard process killer (taskkill /IM, killall, or pkill -f) that can terminate unrelated tools.',
  },
  {
    code: 'install_on_boot',
    severity: 'medium',
    pattern: /^\s*(?:pip|pip3|uv\s+pip|npm|pnpm|yarn)\s+install\b/im,
    message: 'Runs package installation on every launch, delaying startup and breaking offline predictability.',
  },
  {
    code: 'force_browser_open',
    severity: 'medium',
    pattern: /^\s*(?:start\s+(?:""\s+)?https?:\/\/|open\s+https?:\/\/|xdg-open\s+https?:\/\/)/im,
    message: 'Forces a browser tab open inside the launcher script; let PortLobby Open App handle browser opening.',
  },
];

function readHeadUtf8(filePath: string, maxBytes = MAX_READ_BYTES): string {
  const fd = openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(maxBytes);
    const bytesRead = readSync(fd, buf, 0, maxBytes, 0);
    return buf.subarray(0, bytesRead).toString('utf8');
  } finally {
    closeSync(fd);
  }
}

export function auditScriptContent(filePath: string, content: string): ScriptHazard[] {
  const seen = new Set<HazardCode>();
  const hazards: ScriptHazard[] = [];
  for (const rule of HAZARD_RULES) {
    if (!seen.has(rule.code) && rule.pattern.test(content)) {
      seen.add(rule.code);
      hazards.push({
        code: rule.code,
        severity: rule.severity,
        file: filePath,
        message: rule.message,
      });
    }
  }
  return hazards;
}

function extractPortHints(text: string): number[] {
  const ports = new Set<number>();
  const patterns = [
    /--port[=\s]+(\d{2,5})\b/gi,
    /\bPORT\s*[:=]\s*['"]?(\d{2,5})\b/g,
    /(?:127\.0\.0\.1|localhost):(\d{2,5})\b/gi,
    /listen\(\s*(\d{2,5})\b/g,
  ];
  for (const re of patterns) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      const p = Number(m[1]);
      if (Number.isInteger(p) && p >= 1024 && p <= 65535) {
        ports.add(p);
      }
    }
  }
  return [...ports].sort((a, b) => a - b);
}

function extractEndPort(addr: string): number | null {
  const idx = addr.lastIndexOf(':');
  if (idx === -1) return null;
  const port = Number(addr.slice(idx + 1));
  return Number.isInteger(port) && port >= 1 && port <= 65535 ? port : null;
}

function parseNetstatListeningPorts(output: string): number[] {
  const ports = new Set<number>();
  for (const line of output.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!/^TCP\b/i.test(trimmed)) continue;
    const cols = trimmed.split(/\s+/);
    if (cols.length < 4) continue;
    const foreignAddr = cols[2] ?? '';
    const state = cols[3] ?? '';
    // Locale-independent check: TCP listener has foreign 0.0.0.0:0 / [::]:0 or state LISTENING
    if (foreignAddr !== '0.0.0.0:0' && foreignAddr !== '[::]:0' && !/^LISTENING$/i.test(state)) continue;
    const port = extractEndPort(cols[1] ?? '');
    if (port !== null) ports.add(port);
  }
  return [...ports].sort((a, b) => a - b);
}

function parseSsListeningPorts(output: string): number[] {
  const ports = new Set<number>();
  for (const line of output.split(/\r?\n/)) {
    const cols = line.trim().split(/\s+/);
    const localAddr = cols[3] ?? '';
    const port = extractEndPort(localAddr);
    if (port !== null) ports.add(port);
  }
  return [...ports].sort((a, b) => a - b);
}

function parseLsofListeningPorts(output: string): number[] {
  const ports = new Set<number>();
  for (const line of output.split(/\r?\n/)) {
    const m = /\s(\S+:\d{1,5})\s+\(LISTEN\)\s*$/i.exec(line);
    if (!m?.[1]) continue;
    const port = extractEndPort(m[1]);
    if (port !== null) ports.add(port);
  }
  return [...ports].sort((a, b) => a - b);
}

export function listListeningPorts(): number[] {
  try {
    if (process.platform === 'win32') {
      const out = execFileSync('netstat', ['-an', '-p', 'TCP'], {
        encoding: 'utf8',
        windowsHide: true,
        timeout: 3000,
      });
      return parseNetstatListeningPorts(out);
    }
    try {
      const out = execFileSync('ss', ['-ltnH'], { encoding: 'utf8', timeout: 3000 });
      return parseSsListeningPorts(out);
    } catch {
      const out = execFileSync('lsof', ['-nP', '-iTCP', '-sTCP:LISTEN'], { encoding: 'utf8', timeout: 3000 });
      return parseLsofListeningPorts(out);
    }
  } catch {
    return [];
  }
}

function normalizePathForCompare(p: string): string {
  const resolved = resolve(p);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

export function scanWorkspace(opts: {
  lobbyHome: string;
  dir?: string;
  maxDepth?: number;
  includeListeningPorts?: boolean;
}): ScanReport {
  const modules = loadModules(opts.lobbyHome);
  const registeredPorts = new Set<number>([DEFAULT_LOBBY_PORT]);
  const registeredCwds = new Set<string>();
  for (const mod of modules) {
    registeredPorts.add(mod.mainPort);
    for (const ep of mod.extraPorts) registeredPorts.add(ep);
    if (mod.cwd) registeredCwds.add(normalizePathForCompare(mod.cwd));
  }

  const listeningPorts = opts.includeListeningPorts !== false ? listListeningPorts() : [];
  const unregisteredListeningPorts = listeningPorts.filter((p) => !registeredPorts.has(p));
  const unregisteredListeningSet = new Set<number>(unregisteredListeningPorts);

  const candidates: ScanCandidate[] = [];
  let scannedDir: string | null = null;
  let visitedDirs = 0;
  let truncated = false;

  if (opts.dir && opts.dir.trim()) {
    const absDir = resolve(opts.dir.trim());
    if (!existsSync(absDir) || !statSync(absDir).isDirectory()) {
      throw new Error(`Scan directory does not exist or is not a directory: ${absDir}`);
    }
    scannedDir = absDir;
    const maxDepth = Math.max(1, Math.min(opts.maxDepth ?? 3, 6));

    const inspectDirectory = (dirPath: string, depth: number) => {
      if (visitedDirs >= MAX_SCAN_DIRS) {
        truncated = true;
        return;
      }
      visitedDirs += 1;

      let entries;
      try {
        entries = readdirSync(dirPath, { withFileTypes: true });
      } catch {
        return;
      }

      const detectedPorts = new Set<number>();
      const entryHints: string[] = [];
      const launcherScripts: string[] = [];
      const hazards: ScriptHazard[] = [];
      let hasWebHint = false;

      for (const entry of entries) {
        if (!entry.isFile()) continue;
        const fullPath = join(dirPath, entry.name);
        const lower = entry.name.toLowerCase();
        const ext = extname(lower);

        if (lower === 'package.json') {
          try {
            const raw = readHeadUtf8(fullPath);
            const pkg = JSON.parse(raw) as {
              scripts?: Record<string, string>;
              dependencies?: Record<string, string>;
              devDependencies?: Record<string, string>;
            };
            const scriptEntries = Object.entries(pkg.scripts ?? {});
            const allDeps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
            const hasWebDep = Object.keys(allDeps).some((d) =>
              WEB_DEP_HINTS.some((hint) => d.toLowerCase().includes(hint)),
            );
            const hasDevScript = scriptEntries.some(
              ([k, v]) => (k === 'dev' || k === 'start' || k === 'serve') && typeof v === 'string',
            );
            if (hasWebDep || hasDevScript) {
              hasWebHint = true;
              entryHints.push('package.json');
            }
            for (const p of extractPortHints(raw)) detectedPorts.add(p);
          } catch {
            // Ignore malformed package.json
          }
          continue;
        }

        if (PYTHON_ENTRY_NAMES.has(lower)) {
          try {
            const content = readHeadUtf8(fullPath);
            const ports = extractPortHints(content);
            for (const p of ports) detectedPorts.add(p);
            if (PYTHON_WEB_RE.test(content) || ports.length > 0) {
              hasWebHint = true;
              entryHints.push(entry.name);
            }
          } catch {
            // Ignore unreadable file
          }
          continue;
        }

        if (LAUNCHER_EXTS.has(ext)) {
          launcherScripts.push(entry.name);
          try {
            const content = readHeadUtf8(fullPath);
            for (const p of extractPortHints(content)) detectedPorts.add(p);
            hazards.push(...auditScriptContent(fullPath, content));
          } catch {
            // Ignore unreadable launcher script
          }
        }
      }

      const portsList = [...detectedPorts].sort((a, b) => a - b);
      if (hasWebHint || portsList.length > 0 || launcherScripts.length > 0) {
        const dirBase = basename(dirPath);
        const alreadyRegistered =
          registeredCwds.has(normalizePathForCompare(dirPath)) ||
          portsList.some((p) => registeredPorts.has(p));

        let categoryGroup: CandidateGroup;
        if (DUPLICATE_NAME_RE.test(dirBase)) {
          categoryGroup = 'possible_duplicate';
        } else if (portsList.some((p) => unregisteredListeningSet.has(p))) {
          categoryGroup = 'running_unregistered';
        } else if (hasWebHint || portsList.length > 0) {
          categoryGroup = 'web_candidate';
        } else {
          categoryGroup = 'standalone_tool';
        }

        candidates.push({
          name: dirBase,
          path: dirPath,
          categoryGroup,
          detectedPorts: portsList,
          entryHints: [...new Set(entryHints)],
          launcherScripts: [...new Set(launcherScripts)],
          hazards,
          alreadyRegistered,
        });
      }

      if (depth < maxDepth) {
        for (const entry of entries) {
          if (!entry.isDirectory()) continue;
          if (SKIP_DIRS.has(entry.name) || entry.name.startsWith('.')) continue;
          inspectDirectory(join(dirPath, entry.name), depth + 1);
        }
      }
    };

    inspectDirectory(absDir, 1);
  }

  const totalHazards = candidates.reduce((acc, c) => acc + c.hazards.length, 0);
  return {
    scannedDir,
    registeredCount: modules.length,
    listeningPorts,
    unregisteredListeningPorts,
    candidates,
    totalHazards,
    truncated,
  };
}
