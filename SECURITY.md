# Security Policy

`portlobby` is MIT-licensed local-first software that runs on your own machine to organize, launch, and monitor local services.

## Security Model & Guardrails

- **Loopback-only server binding & DNS-rebinding protection.** `portlobby serve` binds strictly to `127.0.0.1` (`localhost` interface only) and rejects requests whose `Host` header does not match the bound loopback host/port.
- **Per-process CSRF & strict Origin validation.** Every mutating route (`POST`, `PUT`, `DELETE` on `/api/modules`, `/start`, `/stop`, `/api/shutdown`) requires both the timing-safe `x-portlobby-csrf` header token and an exact loopback+port `Origin` match, rejecting cross-site browser requests with `403`.
- **No shell command interpolation.** Managed child processes spawn directly via structured `(cmd, args[])` with `shell: false`, rejecting NUL bytes and newlines across module fields.
- **Strict URL, SSRF, & XSS safety.** Module URLs only accept `http:` or `https:` protocols, `shutdownUrl` is restricted to loopback hosts with `redirect: 'error'` on `POST`, and the web UI constructs all dynamic cards and log views using DOM `textContent` under strict `Content-Security-Policy` (`script-src 'self'`, `style-src 'self'`, `X-Frame-Options: DENY`).
- **PID-scoped safe shutdown & redacted API state.** `stop` only invokes `shutdownUrl` on loopback or terminates child PIDs tracked by PortLobby, `GET /api/status` strips module `env` maps, and hovering `Start & Open` displays the configured `cmd` + `args`.
- **Fail-closed MCP lifecycle.** By default, `portlobby mcp` exposes only discovery (`lobby_scan_workspace`, `lobby_list_modules`), conflict-free port allocation, registration, redacted logs, and the `SKILL.md` guide (`lobby_start_module` and `lobby_stop_module` require explicit `--allow-lifecycle`). Note: `lobby_register_module` can edit `cmd`/`args` in `modules.json`, so users should inspect card tooltips/configs when registering untrusted inputs.
- **Redacted log streaming.** API tokens, `Authorization` headers, and password/secret query/key-value assignments are masked before logs appear in the UI, CLI, or MCP output, with path traversal blocked on module IDs.

## Reporting a Vulnerability

Please report security issues privately to ApexHive Labs at `apexhive.hq@proton.me` with your Node.js version, `portlobby --version`, and reproduction steps.
