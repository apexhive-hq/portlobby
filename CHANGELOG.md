# Changelog

## 1.0.0 — 2026-12-18

Initial local MIT release of `portlobby`.

- Added `127.0.0.1` multi-port Service Lobby web console (`portlobby serve --open`) with 3 switchable themes (`Obsidian Gold`, `Midnight Studio`, `Daylight Ivory`), full 100% `EN / Traditional Chinese` localization, live 5s TCP port auto-polling, category filters, `/` search shortcut, and one-click `Open App` / `Start & Open` / `Safe Stop` / `Logs` controls.
- Added read-only workspace & listening-port scanner (`portlobby scan` and MCP `lobby_scan_workspace`) to classify unregistered local apps into 4 clear groups and flag dangerous launcher script traps (`RunAs`/`sudo`, blocking `pause`, boot-time package installs, forced browser opens, wildcard kills).
- Added `--dry-run` / `dryRun` preflight collision checker, automatic `modules.json.bak` rolling backup before writes, and loopback-only `shutdownUrl` graceful HTTP POST shutdown support.
- Added conflict-free local port allocator (`free-port`) avoiding both active sockets and reserved module ports, PID-scoped process lifecycle manager (`shell: false`), strict CSRF & Origin validation, and secret-redacted log viewer.
- Added official `agentskills.io` skill (`skills/portlobby/SKILL.md`) with 5 Safety Iron Laws, dual workflows (new apps + existing app discovery), and open-source AI self-customization guide (`src/ui-assets.ts`), plus `install-skill` CLI helper and 7-tool `stdio` MCP server (`--allow-lifecycle` opt-in for process start/stop).
- Security and vulnerability reports: ApexHive Labs `<apexhive.hq@proton.me>`.
