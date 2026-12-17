export const UI_STYLES = `
:root,
[data-theme="obsidian-gold"] {
  --bg: #0c0a0f;
  --bg-glow-1: rgba(190, 24, 60, 0.14);
  --bg-glow-2: rgba(212, 165, 58, 0.11);
  --panel: rgba(22, 19, 28, 0.92);
  --card: #16131c;
  --card-hover: #1c1824;
  --line: rgba(255, 255, 255, 0.08);
  --line-accent: linear-gradient(90deg, rgba(215, 52, 74, 0.85), rgba(228, 179, 76, 0.85));
  --text: #f3eff7;
  --muted: #9c94a8;
  --gold-grad: linear-gradient(135deg, #e5ba5c, #c8912e);
  --gold-text: #1b1304;
  --crimson-grad: linear-gradient(135deg, #cf2648, #9b1835);
  --crimson-outline: rgba(207, 38, 72, 0.45);
  --crimson-soft: rgba(207, 38, 72, 0.14);
  --green: #38d984;
  --green-soft: rgba(56, 217, 132, 0.14);
  --pill-active-bg: rgba(229, 186, 92, 0.16);
  --pill-active-border: rgba(229, 186, 92, 0.55);
  --pill-active-text: #f3cb6c;
  --shadow: 0 18px 42px rgba(0, 0, 0, 0.45);
}

[data-theme="midnight-studio"] {
  --bg: #090e1a;
  --bg-glow-1: rgba(56, 189, 248, 0.12);
  --bg-glow-2: rgba(99, 102, 241, 0.14);
  --panel: rgba(15, 23, 42, 0.92);
  --card: #111b2e;
  --card-hover: #17233b;
  --line: rgba(148, 163, 184, 0.14);
  --line-accent: linear-gradient(90deg, rgba(56, 189, 248, 0.85), rgba(129, 140, 248, 0.85));
  --text: #f1f5f9;
  --muted: #94a3b8;
  --gold-grad: linear-gradient(135deg, #38bdf8, #3b82f6);
  --gold-text: #041527;
  --crimson-grad: linear-gradient(135deg, #6366f1, #4f46e5);
  --crimson-outline: rgba(99, 102, 241, 0.45);
  --crimson-soft: rgba(99, 102, 241, 0.14);
  --green: #34d399;
  --green-soft: rgba(52, 211, 153, 0.14);
  --pill-active-bg: rgba(56, 189, 248, 0.16);
  --pill-active-border: rgba(56, 189, 248, 0.55);
  --pill-active-text: #7dd3fc;
  --shadow: 0 18px 42px rgba(2, 6, 23, 0.55);
}

[data-theme="daylight-ivory"] {
  --bg: #f6f4ef;
  --bg-glow-1: rgba(212, 165, 58, 0.08);
  --bg-glow-2: rgba(59, 130, 246, 0.07);
  --panel: rgba(255, 255, 255, 0.94);
  --card: #ffffff;
  --card-hover: #fcfbf8;
  --line: rgba(15, 23, 42, 0.1);
  --line-accent: linear-gradient(90deg, #b45309, #2563eb);
  --text: #18181b;
  --muted: #64748b;
  --gold-grad: linear-gradient(135deg, #d97706, #b45309);
  --gold-text: #ffffff;
  --crimson-grad: linear-gradient(135deg, #be123c, #9f1239);
  --crimson-outline: rgba(190, 18, 60, 0.35);
  --crimson-soft: rgba(190, 18, 60, 0.09);
  --green: #16a34a;
  --green-soft: rgba(22, 163, 74, 0.12);
  --pill-active-bg: rgba(217, 119, 6, 0.12);
  --pill-active-border: rgba(217, 119, 6, 0.45);
  --pill-active-text: #92400e;
  --shadow: 0 10px 28px rgba(15, 23, 42, 0.08);
}

* { box-sizing: border-box; }
html, body { min-height: 100%; }
body {
  margin: 0;
  font-family: Inter, "Segoe UI", system-ui, -apple-system, sans-serif;
  color: var(--text);
  background:
    radial-gradient(880px 460px at 8% -4%, var(--bg-glow-1), transparent 65%),
    radial-gradient(760px 460px at 94% 100%, var(--bg-glow-2), transparent 65%),
    var(--bg);
}

.topbar {
  position: sticky;
  top: 0;
  z-index: 20;
  backdrop-filter: blur(14px);
  background: var(--panel);
  border-bottom: 1px solid var(--line);
  padding: 12px 24px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 220px;
}

.brand-icon {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: var(--crimson-soft);
  border: 1px solid var(--crimson-outline);
  display: grid;
  place-items: center;
  font-size: 20px;
}

.brand-title { font-weight: 700; font-size: 16px; letter-spacing: 0.01em; }
.brand-sub { font-size: 12px; color: var(--muted); display: flex; align-items: center; gap: 6px; margin-top: 2px; }

.dot { width: 8px; height: 8px; border-radius: 999px; display: inline-block; background: var(--muted); }
.dot.live { background: var(--green); box-shadow: 0 0 8px var(--green); }

.search-wrap { flex: 1; min-width: 240px; max-width: 460px; }
.search-input {
  width: 100%;
  background: rgba(127, 127, 127, 0.08);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 10px 14px;
  color: var(--text);
  font-size: 14px;
  outline: none;
}
.search-input:focus { border-color: var(--pill-active-border); }

.actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-left: auto; }

button, select {
  font-family: inherit;
  font-size: 13px;
  font-weight: 600;
  border-radius: 10px;
  padding: 8px 13px;
  border: 1px solid var(--line);
  background: rgba(127, 127, 127, 0.08);
  color: var(--text);
  cursor: pointer;
  transition: transform 0.12s ease, opacity 0.12s ease, background 0.15s ease;
}
button:hover { transform: translateY(-1px); }
button:disabled { opacity: 0.55; cursor: not-allowed; transform: none; }

.btn-gold { background: var(--gold-grad); color: var(--gold-text); border: none; }
.btn-crimson { background: var(--crimson-grad); color: #fff; border: none; }
.btn-stop { background: var(--crimson-soft); border-color: var(--crimson-outline); color: #fb7185; }
[data-theme="daylight-ivory"] .btn-stop { color: #be123c; }

.shell { max-width: 1320px; margin: 0 auto; padding: 22px 24px 64px; }

.filter-bar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 20px;
}

.pills { display: flex; flex-wrap: wrap; gap: 8px; }
.pill {
  padding: 7px 14px;
  border-radius: 999px;
  font-size: 13px;
  background: rgba(127, 127, 127, 0.08);
  border: 1px solid var(--line);
  color: var(--muted);
}
.pill.active {
  background: var(--pill-active-bg);
  border-color: var(--pill-active-border);
  color: var(--pill-active-text);
}

.telemetry { font-size: 13px; color: var(--muted); display: flex; gap: 14px; flex-wrap: wrap; }

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(460px, 1fr));
  gap: 18px;
}

.card {
  position: relative;
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: 16px;
  padding: 18px 20px;
  box-shadow: var(--shadow);
  overflow: hidden;
  transition: background 0.15s ease, transform 0.15s ease;
}
.card::before {
  content: "";
  position: absolute;
  top: 0; left: 0; right: 0; height: 2px;
  background: var(--line-accent);
  opacity: 0.72;
}
.card:hover { background: var(--card-hover); transform: translateY(-1px); }

.card-head { display: flex; align-items: flex-start; gap: 14px; }
.card-icon {
  width: 46px; height: 46px;
  border-radius: 13px;
  background: rgba(127, 127, 127, 0.1);
  border: 1px solid var(--line);
  display: grid; place-items: center;
  font-size: 22px; flex-shrink: 0;
}
.card-title-row { flex: 1; min-width: 0; }
.card-title { font-size: 17px; font-weight: 700; margin: 0 0 6px; word-break: break-word; }

.tags { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.tag {
  font-size: 12px; font-weight: 600;
  padding: 3px 9px; border-radius: 999px;
  border: 1px solid var(--line);
  color: var(--pill-active-text);
  background: var(--pill-active-bg);
}
.state-pill {
  font-size: 12px; font-weight: 600;
  padding: 3px 9px; border-radius: 999px;
  display: inline-flex; align-items: center; gap: 5px;
  border: 1px solid var(--line);
  color: var(--muted);
}
.state-pill.active {
  color: var(--green);
  background: var(--green-soft);
  border-color: rgba(56, 217, 132, 0.35);
}

.card-tools { display: flex; gap: 6px; flex-shrink: 0; }
.card-tools button { padding: 6px 10px; font-size: 12px; }

.card-desc {
  margin: 14px 0;
  color: var(--muted);
  font-size: 13.5px;
  line-height: 1.5;
  min-height: 20px;
}

.port-strip { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
.port-chip {
  font-family: ui-monospace, Consolas, monospace;
  font-size: 12px;
  padding: 5px 10px;
  border-radius: 8px;
  background: rgba(127, 127, 127, 0.08);
  border: 1px solid var(--line);
  display: inline-flex; align-items: center; gap: 6px;
}

.card-cta { display: flex; gap: 10px; }
.card-cta .grow { flex: 1; padding: 10px 14px; font-size: 14px; border-radius: 11px; }

.empty {
  border: 1px dashed var(--line);
  border-radius: 16px;
  padding: 40px 24px;
  text-align: center;
  color: var(--muted);
}

.modal-backdrop {
  position: fixed; inset: 0; z-index: 50;
  background: rgba(0, 0, 0, 0.65);
  backdrop-filter: blur(4px);
  display: grid; place-items: center;
  padding: 18px;
}
.modal-backdrop.hidden { display: none; }
.modal {
  width: 100%; max-width: 580px;
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: 16px;
  padding: 22px;
  box-shadow: var(--shadow);
  max-height: 90vh;
  overflow-y: auto;
}
.modal h2 { margin: 0 0 14px; font-size: 18px; }
.field { margin-bottom: 12px; }
.field label { display: block; font-size: 12px; color: var(--muted); margin-bottom: 4px; font-weight: 600; }
.field input, .field textarea, .field select {
  width: 100%; padding: 9px 11px; border-radius: 10px;
  border: 1px solid var(--line); background: rgba(127, 127, 127, 0.08);
  color: var(--text); font-size: 13.5px;
}
.row-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.modal-foot { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
pre.log-box {
  background: rgba(0, 0, 0, 0.35);
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 12px;
  font-family: ui-monospace, Consolas, monospace;
  font-size: 12px;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 360px;
  overflow-y: auto;
}

@media (max-width: 640px) {
  .grid { grid-template-columns: 1fr; }
  .row-2 { grid-template-columns: 1fr; }
}
`;

export function buildLobbyHtml(csrfToken: string, port: number, pid: number): string {
  return `<!doctype html>
<html lang="en" data-theme="obsidian-gold">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="portlobby-csrf" content="${csrfToken}" />
  <title>PortLobby — Local Multi-Port Service Console</title>
  <link rel="stylesheet" href="/styles.css" />
</head>
<body>
  <header class="topbar">
    <div class="brand">
      <div class="brand-icon" aria-hidden="true">&#x1F3DB;</div>
      <div>
        <div class="brand-title" id="brand-title">PortLobby</div>
        <div class="brand-sub"><span class="dot live"></span><span>127.0.0.1:${port} &middot; PID ${pid}</span></div>
      </div>
    </div>
    <div class="search-wrap">
      <input id="search-input" class="search-input" type="search" placeholder="Search module name, category, or port (press / to focus)..." />
    </div>
    <div class="actions">
      <button type="button" id="btn-refresh">Refresh</button>
      <button type="button" id="btn-add" class="btn-gold">+ Add Module</button>
      <button type="button" id="btn-skill">AI Skill</button>
      <select id="theme-select" title="Theme">
        <option value="obsidian-gold">Obsidian Gold</option>
        <option value="midnight-studio">Midnight Studio</option>
        <option value="daylight-ivory">Daylight Ivory</option>
      </select>
      <button type="button" id="btn-lang">EN / 繁中</button>
      <button type="button" id="btn-shutdown" class="btn-stop">Shutdown Lobby</button>
    </div>
  </header>

  <main class="shell">
    <div class="filter-bar">
      <div id="category-pills" class="pills"></div>
      <div class="telemetry">
        <span id="count-text">0 modules &middot; 0 running</span>
        <span id="sync-text">Synced --:--:-- &middot; 5s auto-poll</span>
      </div>
    </div>
    <div id="cards-grid" class="grid"></div>
  </main>

  <div id="modal-backdrop" class="modal-backdrop hidden">
    <div class="modal" id="modal-box"></div>
  </div>

  <script src="/app.js"></script>
</body>
</html>`;
}

export const UI_APP_JS = `
(() => {
  const csrfToken = document.querySelector('meta[name="portlobby-csrf"]')?.getAttribute('content') || '';
  let state = { modules: [], presets: [], skillMd: '', lobby: {} };
  let activeCategory = 'ALL';
  let searchQuery = '';
  let lang = localStorage.getItem('portlobby_lang') || 'en';
  let theme = localStorage.getItem('portlobby_theme') || 'obsidian-gold';
  document.documentElement.setAttribute('data-theme', theme);

  const T = {
    en: {
      all: 'All',
      running: 'Running',
      sleeping: 'Sleeping',
      refresh: 'Refresh',
      add: '+ Add Module',
      skill: 'AI Skill',
      shutdown: 'Shutdown Lobby',
      searchPlaceholder: 'Search module name, category, or port (press / to focus)...',
      openApp: 'Open App',
      safeStop: 'Safe Stop',
      startOpen: 'Start & Open',
      edit: 'Edit',
      logs: 'Logs',
      del: 'Delete',
      mainPort: 'Main',
      empty: 'No local services registered yet. Click "+ Add Module" or install the AI Skill so agents plug apps in automatically.',
      countFmt: (tot, run) => tot + ' module(s) · ' + run + ' running',
      syncFmt: (t) => 'Last sync ' + t + ' · 5s auto-poll',
      modalAddTitle: 'Register Service Module',
      modalEditTitle: 'Edit Service Module',
      presetLabel: 'Quick Preset Template (optional)',
      presetNone: '-- Custom Module --',
      allocPort: 'Find Free Port',
      save: 'Save Module',
      cancel: 'Cancel',
      close: 'Close',
      skillTitle: 'AI Agent Integration (SKILL.md)',
      skillHint: 'Install this skill into Claude Code, Gemini, Cursor, or .agents/skills so your AI automatically allocates free ports and registers new web apps here:',
      copy: 'Copy',
      copied: 'Copied to clipboard!',
      confirmShutdown: 'Shut down PortLobby server cleanly?',
      confirmDelete: 'Remove this module card from PortLobby?',
      noCmdHint: 'No start command configured for this module.',
      themeObsidian: 'Obsidian Gold',
      themeMidnight: 'Midnight Studio',
      themeDaylight: 'Daylight Ivory',
      fieldId: 'ID (slug)',
      fieldName: 'Name',
      fieldCategory: 'Category',
      fieldIcon: 'Icon',
      fieldUrl: 'URL',
      fieldMainPort: 'Main Port',
      fieldExtraPorts: 'Extra Companion Ports (comma-separated)',
      fieldCmd: 'Start Executable (cmd)',
      fieldArgs: 'Args (space-separated)',
      fieldCwd: 'Working Directory (cwd)',
      fieldShutdownUrl: 'Graceful Shutdown URL (optional, 127.0.0.1 POST)',
      fieldDescription: 'Description',
      externalStopTip: 'Started externally (not managed by PortLobby PID and no shutdownUrl configured)',
      loadingLogs: 'Loading...',
      noLogsYet: '(No log lines recorded yet)',
      shutdownDone: 'PortLobby server shut down cleanly.',
      skillCustomizeHint: '100% MIT open-source: ask your own AI to customize theme colors (UI_STYLES) or add any UI language (T) inside src/ui-assets.ts.',
    },
    zh: {
      all: '全部',
      running: '運行中',
      sleeping: '休眠中',
      refresh: '刷新狀態',
      add: '+ 新增模組',
      skill: 'AI 技能',
      shutdown: '關閉總大廳',
      searchPlaceholder: '搜尋模組名稱、分類或 Port (按 / 快速聚焦)...',
      openApp: '打開頁面',
      safeStop: '安全關閉',
      startOpen: '啟動並開啟',
      edit: '編輯',
      logs: '日誌',
      del: '刪除',
      mainPort: '主',
      empty: '尚未註冊本機服務。請按「+ 新增模組」，或安裝 AI 技能讓 AI 自動將新網頁插入大廳。',
      countFmt: (tot, run) => '共 ' + tot + ' 個模組 · ' + run + ' 個運行中',
      syncFmt: (t) => '上次同步 ' + t + ' · 5 秒自動偵測',
      modalAddTitle: '新增服務模組',
      modalEditTitle: '編輯服務模組',
      presetLabel: '快速常用範本 (可選)',
      presetNone: '-- 自訂模組 --',
      allocPort: '自動找空 Port',
      save: '儲存模組',
      cancel: '取消',
      close: '關閉',
      skillTitle: 'AI 代理自動接入技能 (SKILL.md)',
      skillHint: '將此技能裝入 Claude Code、Gemini 或 .agents/skills，AI 寫完本機網頁就會自動找空端口並插入大廳：',
      copy: '複製',
      copied: '已複製！',
      confirmShutdown: '確定安全關閉 PortLobby 總大廳？',
      confirmDelete: '確定由大廳移除此模組卡？',
      noCmdHint: '此模組未設定啟動指令。',
      themeObsidian: '黑曜金 (Obsidian Gold)',
      themeMidnight: '午夜工作室 (Midnight Studio)',
      themeDaylight: '日光象牙白 (Daylight Ivory)',
      fieldId: 'ID (英數識別碼)',
      fieldName: '模組名稱',
      fieldCategory: '分類標籤',
      fieldIcon: '圖示',
      fieldUrl: '網頁位址 (URL)',
      fieldMainPort: '主埠口 (Port)',
      fieldExtraPorts: '附屬埠口 (逗號分隔，可選)',
      fieldCmd: '啟動執行檔 (cmd)',
      fieldArgs: '啟動參數 (空格分隔)',
      fieldCwd: '工作目錄 (cwd)',
      fieldShutdownUrl: '優雅關機端點 (shutdownUrl，可選)',
      fieldDescription: '簡介說明',
      externalStopTip: '由外部啟動 (非 PortLobby 託管 PID，且未設定 shutdownUrl)',
      loadingLogs: '載入日誌中...',
      noLogsYet: '(尚無日誌紀錄)',
      shutdownDone: 'PortLobby 總大廳已安全關閉。',
      skillCustomizeHint: '100% MIT 全開源：想更換配色或新增其他語言？直接請你的本地 AI 修改 src/ui-assets.ts 即可！',
    },
  };

  const t = () => T[lang === 'zh' ? 'zh' : 'en'];

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };

  async function api(path, method = 'GET', body) {
    const opts = { method, headers: {} };
    if (method !== 'GET') {
      opts.headers['x-portlobby-csrf'] = csrfToken;
    }
    if (body !== undefined) {
      opts.headers['content-type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    const res = await fetch(path, opts);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
    return data;
  }

  function applyStaticLang() {
    const tr = t();
    document.getElementById('search-input').placeholder = tr.searchPlaceholder;
    document.getElementById('btn-refresh').textContent = tr.refresh;
    document.getElementById('btn-add').textContent = tr.add;
    document.getElementById('btn-skill').textContent = tr.skill;
    document.getElementById('btn-shutdown').textContent = tr.shutdown;
    const themeSel = document.getElementById('theme-select');
    if (themeSel && themeSel.options.length >= 3) {
      themeSel.options[0].textContent = tr.themeObsidian;
      themeSel.options[1].textContent = tr.themeMidnight;
      themeSel.options[2].textContent = tr.themeDaylight;
    }
  }

  function render() {
    applyStaticLang();
    const tr = t();
    const categories = ['ALL'];
    for (const item of state.modules) {
      if (!categories.includes(item.module.category)) categories.push(item.module.category);
    }

    const pills = document.getElementById('category-pills');
    pills.replaceChildren();
    for (const cat of categories) {
      const btn = el('button', 'pill' + (activeCategory === cat ? ' active' : ''), cat === 'ALL' ? tr.all : cat);
      btn.type = 'button';
      btn.onclick = () => { activeCategory = cat; render(); };
      pills.appendChild(btn);
    }

    const q = searchQuery.trim().toLowerCase();
    const filtered = state.modules.filter((item) => {
      if (activeCategory !== 'ALL' && item.module.category !== activeCategory) return false;
      if (!q) return true;
      const m = item.module;
      const portsText = [m.mainPort, ...(m.extraPorts || [])].join(' ');
      return (
        m.name.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        (m.description || '').toLowerCase().includes(q) ||
        portsText.includes(q)
      );
    });

    const runningTotal = state.modules.filter((x) => x.mainActive).length;
    document.getElementById('count-text').textContent = tr.countFmt(state.modules.length, runningTotal);
    const nowStr = new Date().toTimeString().slice(0, 8);
    document.getElementById('sync-text').textContent = tr.syncFmt(nowStr);

    const grid = document.getElementById('cards-grid');
    grid.replaceChildren();
    if (filtered.length === 0) {
      grid.appendChild(el('div', 'empty', tr.empty));
      return;
    }

    for (const item of filtered) {
      const m = item.module;
      const card = el('article', 'card');

      const head = el('div', 'card-head');
      head.appendChild(el('div', 'card-icon', m.icon || '🧩'));
      const titleRow = el('div', 'card-title-row');
      titleRow.appendChild(el('h3', 'card-title', m.name));

      const tags = el('div', 'tags');
      tags.appendChild(el('span', 'tag', m.category));
      const statePill = el('span', 'state-pill' + (item.mainActive ? ' active' : ''));
      statePill.appendChild(el('span', 'dot' + (item.mainActive ? ' live' : '')));
      statePill.appendChild(document.createTextNode(item.mainActive ? tr.running : tr.sleeping));
      tags.appendChild(statePill);
      titleRow.appendChild(tags);
      head.appendChild(titleRow);

      const tools = el('div', 'card-tools');
      const editBtn = el('button', '', tr.edit);
      editBtn.type = 'button';
      editBtn.onclick = () => openModuleModal(m);
      const logBtn = el('button', '', tr.logs);
      logBtn.type = 'button';
      logBtn.onclick = () => openLogsModal(m);
      const delBtn = el('button', '', tr.del);
      delBtn.type = 'button';
      delBtn.onclick = async () => {
        if (!confirm(tr.confirmDelete)) return;
        await api('/api/modules/' + encodeURIComponent(m.id), 'DELETE');
        await refresh();
      };
      tools.append(editBtn, logBtn, delBtn);
      head.appendChild(tools);
      card.appendChild(head);

      card.appendChild(el('p', 'card-desc', m.description || m.url));

      const portStrip = el('div', 'port-strip');
      for (const p of item.ports || []) {
        const chip = el('span', 'port-chip');
        chip.appendChild(el('span', 'dot' + (p.active ? ' live' : '')));
        chip.appendChild(document.createTextNode((p.isMain ? tr.mainPort + ' :' : ':') + p.port));
        portStrip.appendChild(chip);
      }
      card.appendChild(portStrip);

      const cta = el('div', 'card-cta');
      if (item.mainActive) {
        const openBtn = el('button', 'btn-gold grow', tr.openApp);
        openBtn.type = 'button';
        openBtn.onclick = () => {
          if (/^https?:\\/\\//i.test(m.url)) window.open(m.url, '_blank', 'noopener,noreferrer');
        };
        cta.appendChild(openBtn);

        const stopBtn = el('button', 'btn-stop', tr.safeStop);
        stopBtn.type = 'button';
        const canStop = item.managedByLobby || Boolean(m.shutdownUrl);
        stopBtn.disabled = !canStop;
        if (!canStop) {
          stopBtn.title = tr.externalStopTip;
        }
        stopBtn.onclick = async () => {
          stopBtn.disabled = true;
          try {
            await api('/api/modules/' + encodeURIComponent(m.id) + '/stop', 'POST');
            await refresh();
          } catch (e) {
            alert(e.message);
          } finally {
            stopBtn.disabled = false;
          }
        };
        cta.appendChild(stopBtn);
      } else {
        const startBtn = el('button', 'btn-crimson grow', tr.startOpen);
        startBtn.type = 'button';
        if (m.cmd) {
          startBtn.title = [m.cmd, ...(m.args || [])].join(' ');
        }
        startBtn.onclick = async () => {
          if (!m.cmd) {
            alert(tr.noCmdHint);
            return;
          }
          startBtn.disabled = true;
          try {
            await api('/api/modules/' + encodeURIComponent(m.id) + '/start', 'POST');
            await refresh();
            if (/^https?:\\/\\//i.test(m.url)) window.open(m.url, '_blank', 'noopener,noreferrer');
          } catch (e) {
            alert(e.message);
          } finally {
            startBtn.disabled = false;
          }
        };
        cta.appendChild(startBtn);
      }

      card.appendChild(cta);
      grid.appendChild(card);
    }
  }

  function closeModal() {
    document.getElementById('modal-backdrop').classList.add('hidden');
  }

  function openModal(contentNode) {
    const box = document.getElementById('modal-box');
    box.replaceChildren(contentNode);
    document.getElementById('modal-backdrop').classList.remove('hidden');
  }

  function makeField(labelText, inputEl) {
    const wrap = el('div', 'field');
    wrap.appendChild(el('label', '', labelText));
    wrap.appendChild(inputEl);
    return wrap;
  }

  function openModuleModal(existing) {
    const tr = t();
    const form = el('form');
    form.appendChild(el('h2', '', existing ? tr.modalEditTitle : tr.modalAddTitle));

    const idIn = el('input'); idIn.required = true; idIn.value = existing?.id || '';
    if (existing) idIn.readOnly = true;
    const nameIn = el('input'); nameIn.required = true; nameIn.value = existing?.name || '';
    const catIn = el('input'); catIn.required = true; catIn.value = existing?.category || 'AI Tools';
    const iconIn = el('input'); iconIn.value = existing?.icon || '🧩';
    const urlIn = el('input'); urlIn.required = true; urlIn.value = existing?.url || 'http://127.0.0.1:3100';
    const portIn = el('input'); portIn.type = 'number'; portIn.required = true; portIn.value = String(existing?.mainPort || 3100);
    const extraIn = el('input'); extraIn.value = (existing?.extraPorts || []).join(', ');
    const cmdIn = el('input'); cmdIn.value = existing?.cmd || '';
    const argsIn = el('input'); argsIn.value = (existing?.args || []).join(' ');
    const cwdIn = el('input'); cwdIn.value = existing?.cwd || '';
    const shutdownUrlIn = el('input'); shutdownUrlIn.value = existing?.shutdownUrl || ''; shutdownUrlIn.placeholder = 'http://127.0.0.1:PORT/api/shutdown';
    const descIn = el('input'); descIn.value = existing?.description || '';

    if (!existing && state.presets?.length) {
      const sel = el('select');
      const noneOpt = el('option', '', tr.presetNone);
      noneOpt.value = '';
      sel.appendChild(noneOpt);
      for (const p of state.presets) {
        const o = el('option', '', p.label + ' (:' + p.mainPort + ')');
        o.value = p.key;
        sel.appendChild(o);
      }
      sel.onchange = () => {
        const preset = state.presets.find((x) => x.key === sel.value);
        if (!preset) return;
        idIn.value = preset.key;
        nameIn.value = preset.name;
        catIn.value = preset.category;
        iconIn.value = preset.icon;
        urlIn.value = preset.url;
        portIn.value = String(preset.mainPort);
        extraIn.value = (preset.extraPorts || []).join(', ');
        cmdIn.value = preset.cmd;
        argsIn.value = (preset.args || []).join(' ');
        descIn.value = preset.description;
      };
      form.appendChild(makeField(tr.presetLabel, sel));
    }

    const r1 = el('div', 'row-2');
    r1.append(makeField(tr.fieldId, idIn), makeField(tr.fieldName, nameIn));
    const r2 = el('div', 'row-2');
    r2.append(makeField(tr.fieldCategory, catIn), makeField(tr.fieldIcon, iconIn));
    const r3 = el('div', 'row-2');
    r3.append(makeField(tr.fieldUrl, urlIn), makeField(tr.fieldMainPort, portIn));

    const freePortBtn = el('button', '', tr.allocPort);
    freePortBtn.type = 'button';
    freePortBtn.style.marginBottom = '10px';
    freePortBtn.onclick = async () => {
      const res = await api('/api/free-port?from=3100');
      portIn.value = String(res.port);
      urlIn.value = res.url;
    };

    const r4 = el('div', 'row-2');
    r4.append(makeField(tr.fieldCmd, cmdIn), makeField(tr.fieldArgs, argsIn));

    form.append(
      r1,
      r2,
      r3,
      freePortBtn,
      makeField(tr.fieldExtraPorts, extraIn),
      r4,
      makeField(tr.fieldCwd, cwdIn),
      makeField(tr.fieldShutdownUrl, shutdownUrlIn),
      makeField(tr.fieldDescription, descIn),
    );

    const foot = el('div', 'modal-foot');
    const cancelBtn = el('button', '', tr.cancel);
    cancelBtn.type = 'button';
    cancelBtn.onclick = closeModal;
    const saveBtn = el('button', 'btn-gold', tr.save);
    saveBtn.type = 'submit';
    foot.append(cancelBtn, saveBtn);
    form.appendChild(foot);

    form.onsubmit = async (e) => {
      e.preventDefault();
      const extraPorts = extraIn.value
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isInteger(n) && n > 0);
      const args = argsIn.value.trim() ? argsIn.value.trim().split(/\\s+/) : [];
      try {
        await api('/api/modules', 'POST', {
          id: idIn.value.trim(),
          name: nameIn.value.trim(),
          category: catIn.value.trim(),
          icon: iconIn.value.trim(),
          url: urlIn.value.trim(),
          mainPort: Number(portIn.value),
          extraPorts,
          cmd: cmdIn.value.trim() || undefined,
          args,
          cwd: cwdIn.value.trim() || undefined,
          shutdownUrl: shutdownUrlIn.value.trim() || undefined,
          description: descIn.value.trim(),
        });
        closeModal();
        await refresh();
      } catch (err) {
        alert(err.message);
      }
    };

    openModal(form);
  }

  async function openLogsModal(mod) {
    const tr = t();
    const wrap = el('div');
    wrap.appendChild(el('h2', '', mod.name + ' — ' + tr.logs));
    const pre = el('pre', 'log-box', tr.loadingLogs);
    wrap.appendChild(pre);
    const foot = el('div', 'modal-foot');
    const closeBtn = el('button', 'btn-gold', tr.close);
    closeBtn.type = 'button';
    closeBtn.onclick = closeModal;
    foot.appendChild(closeBtn);
    wrap.appendChild(foot);
    openModal(wrap);

    try {
      const data = await api('/api/modules/' + encodeURIComponent(mod.id) + '/logs');
      pre.textContent = (data.lines || []).join('\\n') || tr.noLogsYet;
    } catch (e) {
      pre.textContent = e.message;
    }
  }

  function openSkillModal() {
    const tr = t();
    const wrap = el('div');
    wrap.appendChild(el('h2', '', tr.skillTitle));
    wrap.appendChild(el('p', 'card-desc', tr.skillHint));
    wrap.appendChild(el('p', 'card-desc', tr.skillCustomizeHint));

    const cmdPre = el('pre', 'log-box', 'npx -y portlobby install-skill --target agents\\nnpx -y portlobby install-skill --target claude\\nnpx -y portlobby install-skill --target gemini');
    const skillPre = el('pre', 'log-box', state.skillMd || '');
    wrap.append(cmdPre, skillPre);

    const foot = el('div', 'modal-foot');
    const copyBtn = el('button', '', tr.copy + ' SKILL.md');
    copyBtn.type = 'button';
    copyBtn.onclick = async () => {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(state.skillMd || '');
        copyBtn.textContent = tr.copied;
      }
    };
    const closeBtn = el('button', 'btn-gold', tr.close);
    closeBtn.type = 'button';
    closeBtn.onclick = closeModal;
    foot.append(copyBtn, closeBtn);
    wrap.appendChild(foot);
    openModal(wrap);
  }

  async function refresh() {
    try {
      const data = await api('/api/status');
      state = data;
      render();
    } catch {
      // Ignore transient poll errors while shutting down
    }
  }

  document.getElementById('search-input').oninput = (e) => {
    searchQuery = e.target.value || '';
    render();
  };
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.activeElement?.tagName !== 'INPUT') {
      e.preventDefault();
      document.getElementById('search-input').focus();
    } else if (e.key === 'Escape') {
      closeModal();
    }
  });

  document.getElementById('btn-refresh').onclick = refresh;
  document.getElementById('btn-add').onclick = () => openModuleModal(null);
  document.getElementById('btn-skill').onclick = openSkillModal;
  document.getElementById('btn-lang').onclick = () => {
    lang = lang === 'en' ? 'zh' : 'en';
    localStorage.setItem('portlobby_lang', lang);
    render();
  };
  const themeSel = document.getElementById('theme-select');
  themeSel.value = theme;
  themeSel.onchange = () => {
    theme = themeSel.value;
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('portlobby_theme', theme);
  };
  document.getElementById('btn-shutdown').onclick = async () => {
    if (!confirm(t().confirmShutdown)) return;
    await api('/api/shutdown', 'POST');
    document.body.replaceChildren(el('div', 'empty', t().shutdownDone));
  };
  document.getElementById('modal-backdrop').onclick = (e) => {
    if (e.target.id === 'modal-backdrop') closeModal();
  };

  refresh();
  setInterval(refresh, 5000);
})();
`;
