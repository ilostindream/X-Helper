/* X-Helper · Native Ctrl/Cmd+K command palette (zero deps, <4KB) */
(function (root) {
  'use strict';

  let overlay = null;
  let inputEl = null;
  let listEl = null;
  let activeIdx = 0;
  let currentItems = [];
  let commands = [];

  function defaultCommands() {
    return [
      { id: 'open-options', label: '打开全部设置', hint: 'options', run: () => openPage('src/options.html') },
      { id: 'open-mutual', label: '打开互关清理', hint: 'mutual', run: () => openPage('src/options.html#mutual') },
      { id: 'open-rate-filter', label: '调整流速过滤阈值', hint: 'filter', run: () => openPage('src/options.html#rate-filter') },
      { id: 'toggle-unfollowed', label: '切换：只看未关注', hint: 'toggle', run: () => toggleSetting('onlyUnfollowed') },
      { id: 'toggle-ads', label: '切换：广告过滤', hint: 'toggle', run: () => toggleSetting('hideAds') },
      { id: 'toggle-heat', label: '切换：显示流速热度', hint: 'toggle', run: () => toggleSetting('showHeat') },
      { id: 'toggle-panel', label: '切换：动态速览', hint: 'toggle', run: () => toggleSetting('panelEnabled') },
      { id: 'reset-pos', label: '重置面板位置', hint: 'reset', run: () => saveSetting({ panelPos: null, rankPos: null }) },
    ];
  }

  function openPage(path) {
    try {
      const url = chrome.runtime.getURL(path);
      window.open(url, '_blank', 'noopener');
    } catch (e) {}
  }

  function saveSetting(patch) {
    try {
      if (root.XAM && root.XAM.settings && root.XAM.settings.saveSettings) {
        root.XAM.settings.saveSettings(patch);
      }
    } catch (e) {}
  }

  function toggleSetting(key) {
    try {
      if (root.XAM && root.XAM.settings && root.XAM.settings.loadSettings) {
        root.XAM.settings.loadSettings((s) => saveSetting({ [key]: !(s && s[key]) }));
      }
    } catch (e) {}
  }

  function ensureUI() {
    if (overlay) return;
    const style = document.createElement('style');
    style.textContent = [
      '.xhk-mask{position:fixed;inset:0;z-index:2147483000;background:rgba(15,23,42,.38);backdrop-filter:blur(6px);display:none;align-items:flex-start;justify-content:center;padding-top:14vh}',
      '.xhk-mask.open{display:flex}',
      '.xhk-box{width:min(460px,92vw);background:#fff;color:#111827;border-radius:16px;box-shadow:0 24px 60px rgba(0,0,0,.28);border:1px solid #e5e7eb;overflow:hidden;font:14px/1.4 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif}',
      '@media(prefers-color-scheme:dark){.xhk-box{background:#161e29;color:#f3f4f6;border-color:#2c3643}.xhk-in{color:#f3f4f6!important}.xhk-item:hover,.xhk-item.on{background:#233042!important}}',
      '.xhk-in{width:100%;border:0;outline:0;padding:14px 16px;font:15px/1.4 inherit;background:transparent;color:#111827;border-bottom:1px solid rgba(148,163,184,.25);box-sizing:border-box}',
      '.xhk-list{max-height:320px;overflow-y:auto;padding:6px}',
      '.xhk-item{display:flex;align-items:center;justify-content:space-between;padding:10px 12px;border-radius:10px;cursor:pointer}',
      '.xhk-item:hover,.xhk-item.on{background:#eff6ff}',
      '.xhk-hint{font-size:11px;color:#64748b}',
    ].join('');
    document.head.appendChild(style);

    overlay = document.createElement('div');
    overlay.className = 'xhk-mask';
    overlay.innerHTML = '<div class="xhk-box" role="dialog" aria-label="X-Helper 命令面板"><input class="xhk-in" placeholder="输入命令…（↑↓ 选择，Enter 执行，Esc 关闭）" /><div class="xhk-list"></div></div>';
    document.body.appendChild(overlay);
    inputEl = overlay.querySelector('.xhk-in');
    listEl = overlay.querySelector('.xhk-list');

    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
    inputEl.addEventListener('input', () => { activeIdx = 0; render(); });
    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); activeIdx = Math.min(currentItems.length - 1, activeIdx + 1); render(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); activeIdx = Math.max(0, activeIdx - 1); render(); }
      else if (e.key === 'Enter' && currentItems[activeIdx]) {
        e.preventDefault();
        const item = currentItems[activeIdx];
        close();
        try { item.run(); } catch (err) {}
      }
    });
  }

  function render() {
    const q = (inputEl ? inputEl.value : '').trim().toLowerCase();
    currentItems = commands.filter((c) => !q || c.label.toLowerCase().includes(q) || (c.hint || '').toLowerCase().includes(q));
    if (activeIdx >= currentItems.length) activeIdx = Math.max(0, currentItems.length - 1);
    listEl.innerHTML = '';
    for (let i = 0; i < currentItems.length; i++) {
      const c = currentItems[i];
      const div = document.createElement('div');
      div.className = 'xhk-item' + (i === activeIdx ? ' on' : '');
      const span = document.createElement('span');
      span.textContent = c.label;
      const hint = document.createElement('span');
      hint.className = 'xhk-hint';
      hint.textContent = c.hint || '';
      div.appendChild(span);
      div.appendChild(hint);
      div.addEventListener('click', () => { close(); try { c.run(); } catch (err) {} });
      listEl.appendChild(div);
    }
  }

  function open(customList) {
    commands = Array.isArray(customList) && customList.length ? customList : defaultCommands();
    ensureUI();
    inputEl.value = '';
    activeIdx = 0;
    render();
    overlay.classList.add('open');
    inputEl.focus();
  }

  function close() {
    if (overlay) overlay.classList.remove('open');
  }

  function bindGlobalShortcut() {
    window.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && !e.shiftKey && !e.altKey) {
        const tag = (document.activeElement && document.activeElement.tagName) || '';
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        if (overlay && overlay.classList.contains('open')) close();
        else open();
      }
    });
  }

  const api = { open, close, bindGlobalShortcut, defaultCommands };
  root.XAM = root.XAM || {};
  root.XAM.cmdk = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
