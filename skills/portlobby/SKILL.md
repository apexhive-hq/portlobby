---
name: portlobby
description: Use when an AI coding agent builds, discovers, audits, or wires up local web apps, dev servers, API gateways, or multi-port stacks on 127.0.0.1 and wants to allocate conflict-free ports, avoid high-risk launcher script traps, and safely plug them into PortLobby for one-click launch, monitoring, and clean shutdown.
---

# PortLobby AI Integration & Safety Guide

Use this guide whenever you create a **brand-new local web service** or **discover and plug existing local tools** into PortLobby (`127.0.0.1:18420`).

## 5 Core Safety Iron Laws (Never Violate)

1. **Zero-Touch Target Apps**: NEVER modify a target application's source code, launcher scripts, or own config files just to add a card. Register modules strictly through PortLobby (`lobby_register_module`, `npx -y portlobby register`, or `POST /api/modules`).
2. **Dormant Safety**: Discovery, scanning, and card registration MUST stay read-only toward target services. NEVER auto-start or auto-wake sleeping apps during registration; start/stop only when the user explicitly asks.
3. **Port Collision Guard**: NEVER collide `mainPort` or `extraPorts` with active listening sockets or existing registered modules. Port `18420` is reserved for the PortLobby dashboard by default.
4. **High-Risk Launcher Script Audit**: Before wiring an existing project, inspect its `.bat` / `.cmd` / `.sh` / `.ps1` scripts read-only (or run `lobby_scan_workspace` / `portlobby scan`). If a script uses `RunAs` / `sudo` (interactive privilege prompt), `pause` / `read -p` (hangs headless start), boot-time `pip install` / `npm install`, forced `start http://` / `open http://` popups, or wildcard killers (`taskkill /IM python.exe`, `killall node`, `pkill -f`), **do NOT wrap that script** — register a clean headless `cmd` + `args` + `cwd` directly instead.
5. **Safe Shutdown Hierarchy**:
   - First choice: loopback HTTP graceful shutdown (`shutdownUrl`, `127.0.0.1` / `localhost` POST endpoint) if the app exposes one.
   - Second choice: PortLobby PID-scoped process tree stop (`cmd` + `args` launched by PortLobby).
   - Fallback: omit `cmd` so the card acts as a **monitor-only** status & `Open App` card. NEVER use wildcard process kills.

---

## Workflow A: Plugging In a Brand-New App You Build

Follow these 4 steps whenever you build a new local HTTP service or multi-port stack:

### 1. Allocate a Conflict-Free Port First
- **Via MCP:** call `lobby_find_free_port` (optionally passing `{ "from": 3100, "to": 3999 }`).
- **Via CLI:**
  ```bash
  npx -y portlobby free-port --from 3100
  ```

### 2. Bind Strictly to `127.0.0.1`
Configure the server to listen on `127.0.0.1:<PORT>` (not `0.0.0.0` unless the user explicitly asks for LAN access).

### 3. Dry-Run Preflight & Register
Run a `--dry-run` preflight check first to catch port collisions or missing directories before saving (PortLobby also automatically creates `modules.json.bak` before overwriting `modules.json`):
- **Via MCP:** call `lobby_register_module` with `dryRun: true` first, then call again without `dryRun`:
  - `id`: lowercase slug (`[a-z0-9_-]`), e.g. `"my-rag-ui"`
  - `name`: display title, e.g. `"Local RAG Studio"`
  - `category`: category pill, e.g. `"AI Tools"`, `"Dev Servers"`, `"Storage"`
  - `url`: `"http://127.0.0.1:<PORT>"`
  - `mainPort`: `<PORT>`
  - `extraPorts`: optional companion backend ports (e.g. `[11434]`)
  - `cmd` + `args` + `cwd`: structured spawn command (never shell strings), e.g. `cmd: "node"`, `args: ["dist/server.js"]`, `cwd: "/abs/project/path"`
  - `shutdownUrl`: optional loopback POST shutdown endpoint, e.g. `"http://127.0.0.1:<PORT>/api/shutdown"`
  - `description`: concise 1-line summary
- **Via CLI:**
  ```bash
  npx -y portlobby register \
    --id my-rag-ui \
    --name "Local RAG Studio" \
    --category "AI Tools" \
    --url "http://127.0.0.1:3105" \
    --port 3105 \
    --extra-ports 11434 \
    --cmd node \
    --args '["dist/server.js"]' \
    --cwd "/abs/project/path" \
    --shutdown-url "http://127.0.0.1:3105/api/shutdown" \
    --description "Local RAG web UI paired with Ollama" \
    --dry-run
  ```
  Re-run without `--dry-run` once preflight passes.

### 4. Silent Verification
- Call `lobby_list_modules` (or run `npx -y portlobby status --json`) to confirm registration and port health without waking dormant services unnecessarily.

---

## Workflow B: Read-Only Discovery & Plug-In of Existing Local Apps

When the user asks you to scan a workspace or computer for unregistered local web apps:

1. **Read-Only Scan (No Execution):**
   - **Via MCP:** call `lobby_scan_workspace` (`{ "dir": "/path/to/projects", "maxDepth": 3 }`).
   - **Via CLI:** run `npx -y portlobby scan --dir "/path/to/projects" --json`.
2. **Present Findings in 4 Clear Groups & Ask Before Inserting:**
   Summarize the scan results into 4 clean buckets and ask the user which candidates to register — NEVER dump backups or unwanted prototypes onto the dashboard unasked:
   - **Running & Unregistered**: live listening ports / running tools missing from the lobby.
   - **Local Web Candidates**: workspace projects with detected ports or web entrypoints (`package.json`, `app.py`, `uvicorn`, `vite`, etc.), highlighting any flagged launcher script hazards.
   - **Standalone Tools**: non-port utilities or scripts found in the scan.
   - **Possible Duplicates / Backups**: folders matching `backup`, `old`, `copy`, `archive`, `tmp`, or `legacy` (recommend skipping).
3. **Dry-Run & Register Chosen Items:** Run `--dry-run` / `dryRun: true` first, bypass any hazardous `.bat`/`.sh` wrapper by wiring a clean headless `cmd` + `args` + `cwd`, then save.
4. **Silent Status Check:** Confirm `lobby_list_modules` / `portlobby status --json` shows the new cards cleanly while previously dormant apps remain sleeping.
5. **Single-Card Start -> Stop Smoke Test (Only When Requested):** If the user explicitly asks to verify launch/shutdown, start one card, confirm `mainPort` listens, stop it via `Safe Stop`, and confirm unrelated running ports were untouched.

---

## Cross-Platform Launch & Maintenance Hygiene

- **Structured Spawn Only (`shell: false`):** Always split executable and flags (`cmd: "python"`, `args: ["-m", "uvicorn", "app:main", "--host", "127.0.0.1", "--port", "8100"]`), and always pass an existing absolute `cwd`.
- **Update In Place / Remove Retired Prototypes:** When changing a project's port or args, re-register using the same `id` rather than creating duplicate cards. Remove deleted prototypes with `lobby_remove_module` or `npx -y portlobby remove <id>`.

## Open-Source Self-Customization (Themes & Languages)

PortLobby is **100% MIT open-source** with all theme CSS variables (`UI_STYLES`: `obsidian-gold`, `midnight-studio`, `daylight-ivory`) and UI translation dictionaries (`T`) isolated inside `src/ui-assets.ts`.
- If the user asks to change dashboard colors, fonts, card spacing, or add/edit a UI language (for example Japanese, Korean, Spanish, or custom labels), edit `src/ui-assets.ts` directly and run `pnpm run build:prod`.

## Security Hygiene

- NEVER write live API keys, passwords, or private tokens into `env`, `args`, `shutdownUrl`, or `description` inside `modules.json`. Reference local `.env` files inside each project's own directory instead.
- Only use `shutdownUrl` with loopback hosts (`127.0.0.1`, `localhost`, `[::1]`).
