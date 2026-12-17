import { DEFAULT_LOBBY_PORT, PACKAGE_NAME, PACKAGE_VERSION } from './constants.js';

export function helpText(): string {
  return `${PACKAGE_NAME} ${PACKAGE_VERSION}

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
  --port <n>                 Port for serve or register --port (default: ${DEFAULT_LOBBY_PORT})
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
`;
}

export function versionText(): string {
  return PACKAGE_VERSION;
}
