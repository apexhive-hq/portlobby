# portlobby

[![CI](https://github.com/apexhive-hq/portlobby/actions/workflows/ci.yml/badge.svg)](https://github.com/apexhive-hq/portlobby/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/portlobby)](https://www.npmjs.com/package/portlobby)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Local-first multi-port service lobby dashboard with one-click start/stop, read-only workspace & launcher-script hazard scanner, bundled AI Agent `SKILL.md`, and `stdio` MCP server.

Built for **Node.js `>= 24.0.0`** with zero external runtime dependencies.

## Why `portlobby`?

- **Multi-port live status cards**: Track each app's main web port plus companion backend ports (for example Web UI + Ollama + worker ports) on a single card with automatic 5-second TCP probing.
- **One-click consumer dashboard**: Launch sleeping stacks with `Start & Open`, open running UIs with `Open App`, inspect redacted logs, or cleanly shut down services via loopback `shutdownUrl` or PortLobby-managed process trees (`Safe Stop`).
- **3 switchable themes + `EN / Traditional Chinese` toggle**: Switch between `Obsidian Gold`, `Midnight Studio`, and `Daylight Ivory` in 100% localized English or Traditional Chinese without external CDNs.
- **Read-only workspace scanner + `--dry-run` preflight**: Discover unregistered local web apps and live listening ports without waking sleeping services, flag dangerous launcher traps (`RunAs`/`sudo`, blocking `pause`, boot-time `pip install`, `taskkill /IM`), and write an automatic `modules.json.bak` backup before every update.
- **AI Agent Plug-and-Play (`SKILL.md` + MCP)**: Install the bundled `agentskills.io` skill so Claude Code, Gemini, Cursor, or Codex obey the 5 Safety Iron Laws: zero-touch target apps, dormant safety, conflict-free port allocation, script hazard auditing, and safe shutdown.
- **Fail-closed local security**: Binds `127.0.0.1` only, validates `x-portlobby-csrf` + `Origin` on every mutation, restricts `shutdownUrl` to loopback hosts, spawns with `shell: false`, and disables MCP process start/stop unless `--allow-lifecycle` is passed.

## Customize Colors & Languages With Your Own AI

`portlobby` is **100% MIT open-source** and intentionally isolates every theme CSS variable (`UI_STYLES`) and UI language string (`T`) in one file: [`src/ui-assets.ts`](src/ui-assets.ts).

Don't like the default color palette, or want Japanese / Korean / Spanish / custom wording? Clone or fork the repo and just tell your local AI coding agent:

> *"Open `src/ui-assets.ts`, change the `obsidian-gold` CSS variables to a soft forest-green theme and add a Japanese (`ja`) dictionary to `T`, then run `pnpm run build:prod`."*

## Quick Start

```bash
npx -y portlobby --demo
npx -y portlobby serve --open
```

Scan a local projects folder read-only without waking anything:

```bash
npx -y portlobby scan --dir ./projects
```

Run a collision check before saving a card:

```bash
npx -y portlobby register --id my-app --name "My App" --url http://127.0.0.1:3105 --port 3105 --dry-run
```

## AI Agent Plug-in Workflow

Install the bundled skill into your agent workspace or home skill folder:

```bash
npx -y portlobby install-skill --target agents
npx -y portlobby install-skill --target claude
npx -y portlobby install-skill --target gemini
```

Or connect PortLobby as an MCP server:

```json
{
  "mcpServers": {
    "portlobby": {
      "command": "npx",
      "args": ["-y", "portlobby", "mcp"]
    }
  }
}
```

Tools exposed (`lobby_start_module` & `lobby_stop_module` also available with `--allow-lifecycle`):
- `lobby_list_modules`
- `lobby_find_free_port`
- `lobby_scan_workspace`
- `lobby_register_module` (supports `dryRun` and `shutdownUrl`)
- `lobby_remove_module`
- `lobby_module_logs`
- `lobby_skill_guide`

## CLI

```
portlobby 1.0.0

Local-first multi-port service lobby dashboard with one-click start/stop,
bundled AI Agent SKILL.md, and stdio MCP server. Runs on Node >= 24 with zero
external runtime dependencies.

Usage:
  portlobby <command> [options]
  portlobby --demo
  portlobby --help
  portlobby --version

Commands:
  serve                      Start the 127.0.0.1 service lobby web console
  register                   Register or update a local service module card
  remove <id>                Remove a registered service module by id
  list                       List registered modules and ports
  status                     Probe live TCP status across all module ports
  start <id>                 Start a module and wait until its main port listens
  stop <id>                  Stop a PortLobby-managed module cleanly
  logs <id>                  Show recent redacted stdout/stderr log lines
  scan                       Read-only scan for unregistered local apps & script traps
  free-port                  Allocate a conflict-free 127.0.0.1 port
  skill                      Print the bundled agentskills.io SKILL.md guide
  install-skill              Install SKILL.md for Claude, Gemini, or .agents
  mcp                        Start stdio MCP server for AI coding agents

Options:
  --home <dir>               Lobby config directory (default: ~/.portlobby)
  --port <n>                 Port for serve or register --port (default: 18420)
  --open                     Open lobby URL in default browser (for serve)
  --id <slug>                Module id [a-z0-9_-] (for register)
  --name <title>             Display title (for register)
  --category <label>         Category pill (for register, e.g. "AI Tools")
  --icon <emoji>             Card icon (for register)
  --description <text>       Short 1-line description (for register)
  --url <http-url>           Web app URL (for register)
  --extra-ports <p1,p2>      Comma-separated companion ports (for register)
  --cmd <executable>         Executable for Start & Open (for register)
  --args <json-array>        JSON string array of CLI args (for register)
  --cwd <dir>                Working directory for cmd (for register)
  --shutdown-url <http-url>  Loopback HTTP POST shutdown endpoint (for register)
  --dry-run                  Validate and check port collisions without saving
  --dir <path>               Directory to inspect (for scan)
  --depth <n>                Max folder recursion depth 1..6 (for scan, default: 3)
  --no-ports                 Skip OS listening TCP port lookup (for scan)
  --from <port>              Free-port scan start (default: 3100)
  --to <port>                Free-port scan end (default: 3999)
  --target <agents|claude|gemini>  Skill install destination
  --dest <path>              Custom directory/file path for install-skill
  --tail <n>                 Number of log lines (default: 100)
  --allow-lifecycle          Allow MCP start/stop tools (disabled by default)
  --json                     Print structured JSON output
  --demo                     Run synthetic multi-port start/stop walkthrough
  --help, -h                 Show this help
  --version, -v              Show version

Exit codes:
  0   Command succeeded
  1   Runtime error or verification failure
  2   Usage error (invalid flags or missing required arguments)
```

See [`SECURITY.md`](SECURITY.md) for the security model and [`CHANGELOG.md`](CHANGELOG.md) for release notes.

## Development & Tests

```bash
pnpm install --frozen-lockfile --ignore-scripts
pnpm run typecheck
pnpm run build:prod
pnpm test
pnpm run test:e2e
```

## License

MIT. See [`LICENSE`](LICENSE).
