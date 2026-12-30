/* 互关标记快捷弹窗：设置读写复用 settings.js，统计读 xam_data_v1 */
(function () {
  'use strict';
  const t = (s) => { try { const g = (typeof window !== 'undefined' && window) || (typeof globalThis !== 'undefined' && globalThis); const f = g && g.XAM && g.XAM.t; return f ? f(s) : s; } catch (e) { return s; } }; // i18n v1.9.127：实时查当前语言，未加载 i18n-core 时恒等回退

  const L3 = (zh, en, ja) => { try { const l = (typeof XAM !== 'undefined' && XAM.I18n && XAM.I18n.getLang()); return l === 'en' ? en : l === 'ja' ? ja : zh; } catch (e) { return zh; } }; // 第二十四轮 E：同 options L3
  const DATA_KEY = 'xam_data_v1';
  const REL_DEFS = [
    { k: 'mutual', label: '互关' },
    { k: 'nofb', label: '未回关' },
    { k: 'followme', label: '关注我' },
    { k: 'none', label: '无关注' },
    { k: 'self', label: '本尊' },
    { k: 'partial', label: '部分已知' },
    { k: 'unknown', label: '未识别' }
  ];

  const $ = (sel) => document.querySelector(sel);
  const rowsEl = document.getElementById('rows');

  // 语言切换（v1.9.127）：与设置页写同一 settings.lang，切换后重载弹窗生效；
  // auto 时高亮按浏览器语言解析出的实际语言
  const langSwitchEl = document.getElementById('langSwitch');
  let paintLang = null; // 第二十六轮 B：供 onSettings 全量回填同步语言高亮（此前只打开时读一次）
  if (langSwitchEl && typeof XAM !== 'undefined' && XAM.settings) {
    // 高亮只认所选档位本身：选 auto 就亮 auto，不亮解析出的实际语言
    const LANG_CHOICES = new Set(['auto', 'zh', 'en', 'ja']);
    paintLang = (lang) => {
      const eff = LANG_CHOICES.has(lang) ? lang : 'auto';
      langSwitchEl.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.lang === eff));
    };
    langSwitchEl.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      XAM.settings.saveSettings({ lang: b.dataset.lang }, (now, err) => { if (err) flashSaved(now, err); else location.reload(); });
    }));
  }

  let flashTimer = null;
  function flashSaved(now, err) {
    const toastEl = document.getElementById('saveToast');
    if (!toastEl) return;
    // 失败提示不被成功提示的防重入吞掉：err 时强制覆盖显示
    if (toastEl.dataset.on && !err) return;
    toastEl.dataset.on = '1';
    // 第十八轮 B：err 可为自定义文案字符串（如未授予榜单站点访问），如实明示不假装保存成功
    toastEl.textContent = err ? (typeof err === 'string' ? err : t('保存失败，请重试')) : t('已保存 ✓');
    toastEl.style.opacity = '1';
    // 第三十二轮 E：清旧计时——成功提示后紧跟失败时，旧 1200ms 计时
    // 此前会把失败提示提前熄掉
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => { toastEl.style.opacity = '0'; delete toastEl.dataset.on; }, err ? 2600 : 1200);
  }

  /* ---------- 标签页（aria-selected + data-active） ---------- */

  const TAB_KEY = 'xam_popup_tab';

  function activateTab(name) {
    document.querySelectorAll('.tab-btn').forEach((b) => {
      const on = b.dataset.tab === name;
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1; // 第十九轮 C：roving，Tab 只停选中页签
    });
    document.querySelectorAll('[data-tab-panel]').forEach((p) => {
      p.setAttribute('data-active', p.dataset.tabPanel === name ? '1' : '0');
    });
  }

  const tabBtns = Array.prototype.slice.call(document.querySelectorAll('.tab-btn'));
  tabBtns.forEach((b) => {
    b.addEventListener('click', () => {
      activateTab(b.dataset.tab);
      try { chrome.storage.local.set({ [TAB_KEY]: b.dataset.tab }); } catch (e) {}
    });
    b.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      const i = tabBtns.indexOf(document.activeElement);
      if (i < 0) return;
      const j = e.key === 'Home' ? 0 : e.key === 'End' ? tabBtns.length - 1
        : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabBtns.length) % tabBtns.length;
      e.preventDefault();
      tabBtns[j].click();
      tabBtns[j].focus();
    });
  });

  /* ---------- 过滤快捷开关（详细阈值仍在设置页） ---------- */

  const FILTERS = [
    { id: 'qRateFilter', key: 'rateFilter', sub: 'on' },
    { id: 'qContentFilter', key: 'contentFilter', sub: 'on' },
    { id: 'qHideAds', key: 'hideAds' },
    { id: 'qOnlyUnfollowed', key: 'onlyUnfollowed' }
  ];

  function renderFilters(s) {
    FILTERS.forEach((f) => {
      const el = document.getElementById(f.id);
      if (!el) return;
      el.checked = f.sub ? !!(s[f.key] && s[f.key][f.sub] === true) : s[f.key] === true; // 第三十七轮 E：默认关开关显示只认 true，与 norm/注释口径一致（此前 !! 与注释不符，raw 绕过 norm 时 'false' 显示开）
    });
  }

  FILTERS.forEach((f) => {
    const el = document.getElementById(f.id);
    if (!el) return;
    el.addEventListener('change', () => {
      const patch = f.sub ? { [f.key]: { [f.sub]: el.checked } } : { [f.key]: el.checked };
      XAM.settings.saveSettings(patch, flashSaved);
    });
  });

  /* ---------- 流速勋章：三档固定 1k/10k（S2-22-2 删可调阈值，图例写死） ---------- */
  function renderHeat(s) { $('#qShowHeat').checked = s.showHeat !== false; }
  $('#qShowHeat').addEventListener('change', (e) => {
    XAM.settings.saveSettings({ showHeat: e.target.checked }, flashSaved);
  });

  /* ---------- X 榜单（右栏全站热点）快捷开关，v1.9.52 ---------- */
  function renderXRank(s) {
    const on = $('#qXRank'), src = $('#qXRankSource');
    if (on) on.checked = s.xRankEnabled !== false;
    if (src) src.value = s.xRankSource === 'website' ? 'website' : 'summary';
  }
  if ($('#qXRank')) {
    $('#qXRank').addEventListener('change', (e) => {
      const on = e.target.checked;
      XAM.settings.saveSettings({ xRankEnabled: on }, flashSaved);
      // 与设置页一致：让已打开的 X 页面立刻重新读取设置
      try { chrome.storage.local.set({ xam_xrank_bust: Date.now() }, () => {}); } catch (err) {}
      // 第十八轮 B：同设置页，开启手势内申请榜单两域名（用户撤销站点访问后
      // 只重开开关恢复不了）；已授权不弹窗，拒绝如实提示不假装已启用。
      if (on && chrome.permissions && chrome.permissions.request) {
        try {
          chrome.permissions.request(
            { origins: ['https://raw.githubusercontent.com/*', 'https://xbangdan.com/*'] },
            (granted) => { if (!granted || chrome.runtime.lastError) flashSaved(null, t('未授予榜单站点访问权限，X 榜单不会更新')); });
        } catch (err) { flashSaved(null, t('未授予榜单站点访问权限，X 榜单不会更新')); }
      }
    });
  }
  if ($('#qXRankSource')) {
    $('#qXRankSource').addEventListener('change', (e) => {
      XAM.settings.saveSettings({ xRankSource: e.target.value }, flashSaved);
    });
  }

  /* ---------- 流速榜：开关 / 条数 / 显示列（拖拽排序）/ 贴边 / 重置位置 ---------- */

  const COL_LABELS = { rank: '排名', icon: '头像', user: '用户名', preview: '推文预览', views: '浏览量', vel: '流速' };
  let colOrder = ['rank', 'icon', 'user', 'preview', 'views', 'vel'];
  let dragCol = null;
  let lastColSig = null;   // 第十二轮 C：列清单重建签名（见 renderRankTab）
  /* 第十六轮 C：列重排纯逻辑。旧 drop 恒插到目标之前：向下拖相邻一格
   * 是空操作（A 拖到 B 上仍 [A,B]）、末位永远拖不到。按落点在目标
   * 中点上下决定插前/插后，首尾都可达。 */
  function reorderCols(order, from, to, after) {
    const arr = (order || []).slice();
    const fi = arr.indexOf(from);
    if (fi < 0 || from === to) return arr;
    arr.splice(fi, 1);
    let ti = arr.indexOf(to);
    if (ti < 0) return (order || []).slice();
    if (after) ti += 1;
    arr.splice(ti, 0, from);
    return arr;
  }
  function saveColOrder(arr, focusKey) {
    colOrder = arr;
    XAM.settings.saveSettings({ rankColOrder: arr }, (ns, err) => {
      if (!err) {
        renderColList(ns);
        // 键盘移动后焦点还给同一列握把（重建会丢焦点，连续移动不断链）
        if (focusKey) {
          const g = document.querySelector('#qColList .col-item[data-col="' + focusKey + '"] .grip');
          if (g) g.focus();
        }
      }
      flashSaved(ns, err);
    });
  }

  function renderColList(s) {
    lastColSig = JSON.stringify(s.rankCols || {}) + '|' + (s.rankColOrder || []).join(',');
    colOrder = (s.rankColOrder && s.rankColOrder.length) ? s.rankColOrder.slice() : ['rank', 'icon', 'user', 'preview', 'views', 'vel'];
    const ul = $('#qColList');
    ul.textContent = '';
    colOrder.forEach((k) => {
      const li = document.createElement('li');
      li.className = 'col-item';
      li.dataset.col = k;
      const grip = document.createElement('span');
      grip.className = 'grip';
      grip.textContent = '⋮⋮';
      // 拖拽只认握把：整个 li 可 draggable 会让 Chromium 吞掉复选框的点击
      grip.draggable = true;
      grip.title = t('按住拖动排序，或聚焦后用上下方向键移动');
      // 第十六轮 C：HTML5 拖拽触屏/键盘都用不了，握把可聚焦+方向键替代
      grip.tabIndex = 0;
      grip.setAttribute('role', 'button');
      grip.setAttribute('aria-label', t(COL_LABELS[k] || k) + ' · ' + t('按住拖动排序，或聚焦后用上下方向键移动'));
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.id = 'qcol-' + k;
      cb.checked = s.rankCols ? s.rankCols[k] !== false : k !== 'user'; // 第三十九轮 E：rankCols 缺失时按 DEFAULTS（user 默认关），此前缺失整组全显开、与设置页/面板不一致
      const lbl = document.createElement('label');
      lbl.className = 'lbl';
      lbl.setAttribute('for', cb.id);        // 点文字也能切换勾选
      lbl.textContent = t(COL_LABELS[k] || k);
      li.appendChild(grip); li.appendChild(cb); li.appendChild(lbl);

      cb.addEventListener('change', () => {
        const others = Array.prototype.some.call(ul.querySelectorAll('input'), (x) => x !== cb && x.checked);
        if (!others && !cb.checked) { cb.checked = true; return; }   // 至少保留一列
        XAM.settings.saveSettings({ rankCols: { [k]: cb.checked } }, flashSaved);
      });
      const clearDragOver = () => ul.querySelectorAll('.drag-over,.drag-after')
        .forEach((x) => x.classList.remove('drag-over', 'drag-after'));
      const dropAfter = (e) => {
        const r = li.getBoundingClientRect();
        return e.clientY > r.top + r.height / 2;
      };
      grip.addEventListener('dragstart', (e) => {
        dragCol = k;
        e.dataTransfer.effectAllowed = 'move';
        try { e.dataTransfer.setData('text/plain', k); } catch (err) {}
        try { e.dataTransfer.setDragImage(li, 12, 12); } catch (err) {} // 拖影整行，不只小握把
      });
      // 第十六轮 C：拖出容器松手/Esc 时 drag-over 高亮残留（旧 dragend 只清 dragCol）
      grip.addEventListener('dragend', () => { dragCol = null; clearDragOver(); });
      grip.addEventListener('keydown', (e) => {
        if (e.isTrusted === false || e.isComposing || e.keyCode === 229) return;
        const i = colOrder.indexOf(k);
        let arr = null;
        if (e.key === 'ArrowUp' && i > 0) arr = reorderCols(colOrder, k, colOrder[i - 1], false);
        else if (e.key === 'ArrowDown' && i >= 0 && i < colOrder.length - 1) arr = reorderCols(colOrder, k, colOrder[i + 1], true);
        else if (e.key === 'Home' && i > 0) arr = reorderCols(colOrder, k, colOrder[0], false);
        else if (e.key === 'End' && i >= 0 && i < colOrder.length - 1) arr = reorderCols(colOrder, k, colOrder[colOrder.length - 1], true);
        if (!arr) return;
        e.preventDefault();
        saveColOrder(arr, k);
      });
      li.addEventListener('dragover', (e) => {
        if (!dragCol) return;                    // 只有从握把发起的拖动才响应
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        clearDragOver();
        li.classList.add('drag-over');
        li.classList.toggle('drag-after', dropAfter(e));
      });
      li.addEventListener('dragleave', (e) => {
        if (e.relatedTarget && li.contains(e.relatedTarget)) return; // 行内子元素间移动不闪烁
        li.classList.remove('drag-over', 'drag-after');
      });
      li.addEventListener('drop', (e) => {
        const from = dragCol;
        const after = dropAfter(e);
        dragCol = null;
        clearDragOver();
        if (!from) return;
        e.preventDefault();
        if (from === k) return;
        saveColOrder(reorderCols(colOrder, from, k, after), null);
      });
      ul.appendChild(li);
    });
  }

  function renderRankTab(s) {
    $('#qPanelEnabled').checked = s.panelEnabled !== false;
    $('#qPanelDefaultTab').value = ['last', 'active', 'hot'].indexOf(s.panelDefaultTab) >= 0 ? s.panelDefaultTab : 'last';
    // 第十二轮 C：徽章/账号行/隐藏自己与设置页口径一致（此前弹窗无此三控件，
    // 只能去设置页改，双向同步缺一面）
    $('#qPanelTabBadge').checked = s.panelTabBadge !== false;
    $('#qPanelHeadId').checked = s.panelHeadId !== false;
    $('#qPanelHideSelf').checked = s.panelHideSelf === true;
    $('#qShowRank').checked = s.showRank !== false;
    // 第十二轮 C：onSettings 回填不抢正在输入的数字框（同透明度/快捷键守卫）
    if (document.activeElement !== $('#qRankLimit')) $('#qRankLimit').value = String((() => { const n = (typeof s.rankLimit === 'number' ? s.rankLimit : (typeof s.rankLimit === 'string' && s.rankLimit.trim() !== '' ? Number(s.rankLimit) : NaN)); return isFinite(n) ? Math.min(20, Math.max(3, Math.round(n))) : 8; })()); // 第四十轮 E：同 norm clampInt(3,20,8)，true/'false' 不经 || 显示假条数
    $('#qRankEdgeHide').checked = s.panelEdgeHide !== false;   // 动态速览贴边口径
    if (document.activeElement !== $('#qRankMinViews')) $('#qRankMinViews').value = String(s.rankMinViews || 0);
    $('#qRankRefreshSec').value = String([0, 5, 10, 30, 60].indexOf(s.rankRefreshSec) >= 0 ? s.rankRefreshSec : 0);
    ['Home', 'List', 'Profile', 'Detail'].forEach((k) => {
      $('#qPanelScope' + k).checked = !s.panelScopes || s.panelScopes[k.toLowerCase()] !== false;
    });
    $('#qPanelSkin').value = s.panelSkin === 'blue' ? 'blue' : 'warm';
    if (document.activeElement !== $('#qPanelOpacity')) {
      $('#qPanelOpacity').value = String(s.panelOpacity || 100);
      $('#qPanelOpacityV').textContent = (s.panelOpacity || 100) + '%'; // 第二十六轮 B：拖动中标签随滑杆走，不被回填打回存量值
    }
    $('#qPanelCompact').checked = s.panelCompact === true;
    $('#qPanelAutoCollapse').checked = s.panelAutoCollapse === true;
    if (document.activeElement !== $('#qPanelHotkey')) $('#qPanelHotkey').value = s.panelHotkey || '';
    // 第十二轮 C：列清单只在列开关/顺序真变时重建——onSettings 每次回填都
    // 重建会丢复选框焦点、打断拖拽排序。
    const colSig = JSON.stringify(s.rankCols || {}) + '|' + (s.rankColOrder || []).join(',');
    if (colSig !== lastColSig) { lastColSig = colSig; renderColList(s); }
  }

  $('#qPanelEnabled').addEventListener('change', (e) => {
    XAM.settings.saveSettings({ panelEnabled: e.target.checked }, flashSaved);
  });
  $('#qPanelDefaultTab').addEventListener('change', (e) => {
    XAM.settings.saveSettings({ panelDefaultTab: e.target.value }, flashSaved);
  });
  $('#qPanelTabBadge').addEventListener('change', (e) => {
    XAM.settings.saveSettings({ panelTabBadge: e.target.checked }, flashSaved);
  });
  $('#qPanelHeadId').addEventListener('change', (e) => {
    XAM.settings.saveSettings({ panelHeadId: e.target.checked }, flashSaved);
  });
  $('#qPanelHideSelf').addEventListener('change', (e) => {
    XAM.settings.saveSettings({ panelHideSelf: e.target.checked }, flashSaved);
  });
  $('#qShowRank').addEventListener('change', (e) => {
    XAM.settings.saveSettings({ showRank: e.target.checked }, flashSaved);
  });
  $('#qRankLimit').addEventListener('change', (e) => {
    const rn = Number(String(e.target.value == null ? '' : e.target.value).trim()); // 第三十四轮 E：全串解析，1e1 不洗成 1（同 heatNum）
    const n = isFinite(rn) && rn > 0 ? Math.min(20, Math.max(3, Math.round(rn))) : 8;
    e.target.value = String(n);
    XAM.settings.saveSettings({ rankLimit: n }, flashSaved);
  });
  $('#qRankEdgeHide').addEventListener('change', (e) => {
    XAM.settings.saveSettings({ rankEdgeHide: e.target.checked, panelEdgeHide: e.target.checked }, flashSaved);
  });
  $('#qRankMinViews').addEventListener('change', (e) => {
    const rn = Number(String(e.target.value == null ? '' : e.target.value).trim());
    const n = isFinite(rn) && rn > 0 ? Math.min(100000000, Math.round(rn)) : 0;
    e.target.value = String(n);
    XAM.settings.saveSettings({ rankMinViews: n }, flashSaved);
  });
  $('#qRankRefreshSec').addEventListener('change', (e) => {
    XAM.settings.saveSettings({ rankRefreshSec: Number(e.target.value) || 0 }, flashSaved);
  });
  ['Home', 'List', 'Profile', 'Detail'].forEach((k) => {
    // 第十二轮 C：只 patch 改动的一类（settings 深合并 panelScopes），
    // 不再读全量回写串掉设置页刚改的另一类（同 options 口径）。
    $('#qPanelScope' + k).addEventListener('change', (e) => {
      XAM.settings.saveSettings({ panelScopes: { [k.toLowerCase()]: e.target.checked } }, flashSaved);
    });
  });
  $('#qPanelSkin').addEventListener('change', (e) => {
    XAM.settings.saveSettings({ panelSkin: e.target.value }, flashSaved);
  });
  $('#qPanelOpacity').addEventListener('input', (e) => { $('#qPanelOpacityV').textContent = e.target.value + '%'; });
  $('#qPanelOpacity').addEventListener('change', (e) => {
    XAM.settings.saveSettings({ panelOpacity: Number(e.target.value) || 100 }, flashSaved);
  });
  $('#qPanelCompact').addEventListener('change', (e) => {
    XAM.settings.saveSettings({ panelCompact: e.target.checked }, flashSaved);
  });
  $('#qPanelAutoCollapse').addEventListener('change', (e) => {
    XAM.settings.saveSettings({ panelAutoCollapse: e.target.checked }, flashSaved);
  });
  // 快捷键录制口径同设置页：需含 Ctrl/Alt/⌘，Esc/清除清空
  $('#qPanelHotkey').addEventListener('keydown', (e) => {
    if (e.key === 'Tab') return;   // 第十二轮 C：Tab 放行移焦（同设置页）
    e.preventDefault();
    if (e.key === 'Escape') { $('#qPanelHotkey').value = ''; XAM.settings.saveSettings({ panelHotkey: '' }, flashSaved); $('#qPanelHotkeyClear').focus(); return; } // 第十九轮 C：同设置页，退出录制回焦清除钮
    // 第二十五轮 B：macOS Option+P 的 e.key 是 'π'、美式 Shift+1 是 '!'，
    // 只认 e.key 时这类组合录不进也触发不了（死键）；e.key 非字母数字时
    // 回退物理键位 e.code（KeyP/Digit1），录制与触发同口径。AZERTY 等
    // e.key 本身是字母的布局仍以 e.key 为准，不改既有习惯。
    const key0 = String(e.key || '').toLowerCase();
    const codeM = /^(?:Key([A-Z])|Digit([0-9]))$/.exec(String(e.code || ''));
    const key = /^[a-z0-9]$/.test(key0) ? key0 : (codeM ? (codeM[1] || codeM[2]).toLowerCase() : '');
    if (!key) return;
    if (!e.ctrlKey && !e.altKey && !e.metaKey) return;
    const parts = [];
    if (e.ctrlKey) parts.push('ctrl');
    if (e.altKey) parts.push('alt');
    if (e.metaKey) parts.push('meta');
    if (e.shiftKey) parts.push('shift');
    parts.push(key);
    $('#qPanelHotkey').value = parts.join('+');
    XAM.settings.saveSettings({ panelHotkey: parts.join('+') }, flashSaved);
    $('#qPanelHotkeyClear').focus();
  });
  $('#qPanelHotkeyClear').addEventListener('click', () => {
    $('#qPanelHotkey').value = '';
    XAM.settings.saveSettings({ panelHotkey: '' }, flashSaved);
  });
  $('#qRankResetPos').addEventListener('click', () => {
    XAM.settings.saveSettings({ rankPosFree: null, rankHiddenEdge: null, panelPosFree: null, panelHiddenEdge: null }, flashSaved);   // 动态速览位置一并复位
  });

  /* ---------- 流速过滤完整设置：短推/长文子页签 + 双阈值 + 作用域 ---------- */

  const RF_DEFAULTS = Object.assign({}, XAM.settings.DEFAULTS.rateFilter); // round8 改读 settings.DEFAULTS 防漂移
  let lastS = null;
  let rfSide = 'short';

  function renderRf(s) {
    const rf = s.rateFilter || {};
    // 第二十六轮 B：同 renderHeat，正在输入的阈值框不回填
    if (document.activeElement !== $('#qRfRate')) $('#qRfRate').value = String(rfSide === 'short' ? rf.shortRate : rf.longRate);
    if (document.activeElement !== $('#qRfAbs')) $('#qRfAbs').value = String(rfSide === 'short' ? rf.shortAbs : rf.longAbs);
    $('#qRfHome').checked = rf.scopeHome === true;
    $('#qRfList').checked = rf.scopeList === true;
    $('#qRfProfile').checked = rf.scopeProfile === true;
    $('#qRfDetail').checked = rf.scopeDetail === true;
  }

  // 第十九轮 C：子页签组统一 aria-pressed + roving + 方向键
  // （此前只有 .on 类，读屏不知选中态、键盘逐个 Tab）。
  const wireSubtabs = (sel) => {
    const btns = Array.prototype.slice.call(document.querySelectorAll(sel));
    const sync = () => btns.forEach((x) => {
      const on = x.classList.contains('on');
      x.setAttribute('aria-pressed', on ? 'true' : 'false');
      x.tabIndex = on ? 0 : -1;
    });
    btns.forEach((b) => {
      b.addEventListener('click', () => requestAnimationFrame(sync));
      b.addEventListener('keydown', (e) => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
        const i = btns.indexOf(document.activeElement);
        if (i < 0) return;
        const j = e.key === 'Home' ? 0 : e.key === 'End' ? btns.length - 1
          : (i + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length;
        e.preventDefault();
        btns[j].click();
        btns[j].focus();
      });
    });
    sync();
    return sync;
  };
  const syncRfSubtabs = wireSubtabs('#rfSubtab .subtab-btn');
  document.querySelectorAll('#rfSubtab .subtab-btn').forEach((b) => {
    b.addEventListener('click', () => {
      rfSide = b.dataset.rf;
      document.querySelectorAll('#rfSubtab .subtab-btn').forEach((x) => {
        x.classList.toggle('on', x === b);
      });
      syncRfSubtabs();
      if (lastS) renderRf(lastS);
    });
  });

  function saveRfThresholds() {
    // 第十四轮 E：空值回默认（与 options rfRead 同口径）、上限与 norm rfInt
    // 钳制（1e6）一致并回填；此前清空即存 0，流速过滤阈值被静默打没
    const rfNum = (v, def) => { const n = Number(String(v == null ? '' : v).trim()); return (isFinite(n) && n >= 0 && String(v).trim() !== '') ? Math.min(1000000, Math.round(n)) : def; }; // 第三十四轮 E：全串解析+取整（同 options rfRead/settings rfInt），1e6 不洗成 1
    const rate = rfNum($('#qRfRate').value, 1000);
    const abs = rfNum($('#qRfAbs').value, 10000);
    $('#qRfRate').value = String(rate);
    $('#qRfAbs').value = String(abs);
    const patch = rfSide === 'short'
      ? { shortRate: rate, shortAbs: abs }
      : { longRate: rate, longAbs: abs };
    XAM.settings.saveSettings({ rateFilter: patch }, flashSaved);
  }
  $('#qRfRate').addEventListener('change', saveRfThresholds);
  $('#qRfAbs').addEventListener('change', saveRfThresholds);
  [['qRfHome', 'scopeHome'], ['qRfList', 'scopeList'], ['qRfProfile', 'scopeProfile'], ['qRfDetail', 'scopeDetail']]
    .forEach(([id, key]) => {
      document.getElementById(id).addEventListener('change', (e) => {
        XAM.settings.saveSettings({ rateFilter: { [key]: e.target.checked } }, flashSaved);
      });
    });
  $('#qRfReset').addEventListener('click', () => {
    XAM.settings.saveSettings({ rateFilter: Object.assign({}, RF_DEFAULTS) }, (s, err) => { if (!err) { lastS = s; renderRf(s); } flashSaved(s, err); });
  });

  /* ---------- 内容屏蔽：强度 / 白名单 / 黑名单 / 自定义规则 ---------- */

  let lastCfRulesSig = null; // 第二十六轮 B：规则清单签名（同 renderRankTab 列清单口径）
  function renderCf(s) {
    const cf = s.contentFilter || {};
    document.querySelectorAll('#cfLevelBar .subtab-btn').forEach((b) => {
      const on = b.dataset.lv === (cf.level || 'standard');
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    });
    $('#qCfWlFollowing').checked = cf.whitelistFollowing !== false;
    // 第二十六轮 B：正在编辑的黑白名单不回填（整包回写本就以输入框为准，
    // 回填抢掉未保存编辑等于静默丢名单）；规则清单只在真变时重建，
    // 免 onSettings 每次回填丢删除钮焦点
    if (document.activeElement !== $('#qCfWl')) $('#qCfWl').value = (cf.whitelistHandles || []).join(', ');
    if (document.activeElement !== $('#qCfBl')) $('#qCfBl').value = (cf.blacklistHandles || []).join(', ');
    const cfSig = JSON.stringify(cf.customRules || []);
    if (cfSig !== lastCfRulesSig) { lastCfRulesSig = cfSig; renderCfRules(cf.customRules || []); }
  }

  function renderCfRules(rules) {
    const ul = $('#qCfRules');
    ul.textContent = '';
    if (!rules.length) {
      const li = document.createElement('li');
      li.className = 'empty-rule';
      li.textContent = t('暂无自定义规则');
      ul.appendChild(li);
      return;
    }
    rules.forEach((r, i) => {
      const li = document.createElement('li');
      const sp = document.createElement('span');
      // 与设置页 renderCfRules 同口径译名（此前弹窗直出 keyword/content/medium 英文原值）
      const sevName = { high: t('高'), medium: t('中'), block: t('必屏蔽'), low: t('低') };
      const typeName = { keyword: t('关键词'), regex: t('正则'), domain: t('域名'), 'short-symbol': t('短符号') };
      const fieldName = { content: t('内容'), name: t('昵称'), screen_name: t('用户名'), bio: t('简介'), url: t('链接') };
      sp.textContent = (typeName[r.type] || r.type || t('关键词')) + '/' + (fieldName[r.field] || r.field || t('内容')) + '/' +
        (sevName[r.severity] || r.severity || t('中')) + '：' + (r.value || '');
      const del = document.createElement('button');
      del.type = 'button';
      del.textContent = '×';
      del.title = t('删除这条规则');
      del.addEventListener('click', () => {
        // 第三十二轮 E：按 id 对新鲜设置删除——此前用渲染时闭包 rules，
        // 别处（设置页）刚加的规则会被整包覆盖丢掉
        XAM.settings.getSettings((s) => {
          const cur = ((s.contentFilter && s.contentFilter.customRules) || []);
          const next = r.id ? cur.filter((x) => x.id !== r.id) : cur.filter((_, idx) => idx !== i);
          XAM.settings.saveSettings({ contentFilter: { customRules: next } }, (ns, err) => { if (!err) renderCf(ns); flashSaved(ns, err); });
        });
      });
      li.appendChild(sp);
      li.appendChild(del);
      ul.appendChild(li);
    });
  }

  const syncCfSubtabs = wireSubtabs('#cfLevelBar .subtab-btn');
  document.querySelectorAll('#cfLevelBar .subtab-btn').forEach((b) => {
    b.addEventListener('click', () => {
      document.querySelectorAll('#cfLevelBar .subtab-btn').forEach((x) => x.classList.toggle('on', x === b));
      syncCfSubtabs();
      XAM.settings.saveSettings({ contentFilter: { level: b.dataset.lv } }, flashSaved);
    });
  });
  $('#qCfWlFollowing').addEventListener('change', (e) => {
    XAM.settings.saveSettings({ contentFilter: { whitelistFollowing: e.target.checked } }, flashSaved);
  });
  function parseHandles(v) {
    // 第十六/十九轮 E：与 options cfParseHandles/settings norm cfList
    // 同口径——主页 URL 剥成 handle（原版 benchmarks.normalizeHandle）、
    // 只留合法 handle、去重、封顶 200；此前粘贴主页 URL 被整串丢弃
    const out = [];
    String(v || '').split(/[\n,，\s]+/).forEach((s) => {
      const h = s.trim().replace(/^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\//i, '')
        .split(/[/?#]/)[0].replace(/^@+/, '').trim().toLowerCase(); // 第二十八轮 E：同 settings cfList，只剥首部 @
      if (/^[a-z0-9_]{1,15}$/.test(h) && out.indexOf(h) < 0 && out.length < 200) out.push(h);
    });
    return out;
  }
  $('#qCfWl').addEventListener('change', (e) => {
    XAM.settings.saveSettings({ contentFilter: { whitelistHandles: parseHandles(e.target.value) } }, flashSaved);
  });
  $('#qCfBl').addEventListener('change', (e) => {
    XAM.settings.saveSettings({ contentFilter: { blacklistHandles: parseHandles(e.target.value) } }, flashSaved);
  });
  $('#qCfAdd').addEventListener('click', () => {
    const type = $('#qCfType').value;
    const field = $('#qCfField').value;
    const severity = $('#qCfSev').value;
    const value = $('#qCfValue').value.trim();
    if (!value) return;
    if (type === 'regex') {
      // 第二十轮 E：与 options 添加校验、content cfMatchRule 同用 'iu'；
      // 此前无旗校验放行 u 模式下非法的转义，落盘成永不命中的死规则
      try { new RegExp(value, 'iu'); } catch (err) { $('#qCfValue').style.borderColor = '#b14a2a'; return; }
      // 第二十四轮 E：与 settings norm/options 同拒灾难回溯形状，防落盘被静默丢弃
      if (/\([^)]*(?:[+*]|\|)[^)]*\)(?:[+*]|\{\d+,?\d*\})/.test(value) ||
          (/\(\?[:=!]/.test(value) && value.length > 120)) { $('#qCfValue').style.borderColor = '#b14a2a'; return; }
    }
    $('#qCfValue').style.borderColor = '';
    XAM.settings.getSettings((s) => {
      const list = ((s.contentFilter && s.contentFilter.customRules) || []).slice();
      if (list.length >= 100) { // 第三十二轮 E：达上限不再静默无反应
        const toastEl = document.getElementById('saveToast');
        if (toastEl) { toastEl.dataset.on = '1'; toastEl.textContent = t('自定义规则已达上限（100 条）'); toastEl.style.opacity = '1'; clearTimeout(flashTimer); flashTimer = setTimeout(() => { toastEl.style.opacity = '0'; delete toastEl.dataset.on; }, 2600); }
        return;
      }
      list.push({ id: 'c' + Date.now() + '-' + list.length, type: type, field: field, severity: severity, value: value }); // 第二十八轮 E：与 options 同带 id，norm 唯一化兜底
      XAM.settings.saveSettings({ contentFilter: { customRules: list } }, (ns, err) => {
        if (!err) { renderCf(ns); $('#qCfValue').value = ''; }
        flashSaved(ns, err);
      });
    });
  });

  /* ---------- 关于：主题 / 附加功能开关 / 更新说明 ---------- */

  // 只保留最近 3 版（弹窗只展开 3 版，完整历史在 CHANGELOG.md；r9 瘦身删旧版死数据，升版时在此 prepend 新版并删最旧一版）
  const CHANGELOG = [
    'v0.0.1',
    '· 首版发布：看数据、认关系、写内容、存归档，一个扩展装完',
    '· 小推常驻前台：五款皮肤可换（默认小机器人），也可上传自己的 SVG；分时段冒泡、最小化停靠，折叠迷你卡只看成长不看金额',
    '· 数据与关系：创作者工作台、动态速览、起势热帖探头；互关七种标记、账号情报、作者洞察、深度解读',
    '· 写作与对标：AI 回复草稿八种风格、仿写/翻译/校对、文章 Markdown 导入、评论巡检批量起草（发送恒需你点击）；对标账号、热点池、原创归档、多账号隔离',
    '· AI 全免费：自备 Key（BYOK）不限量，也可切 X Grok 引擎；数据主要存本机，联网默认开可关，无遥测',
    'v1.9.283',
    '· 动态速览六项设置：生效范围/热点门槛/配色透明度/自动收起/快捷键/定时刷新，贴边按就近边隐藏',
    '· 对齐 0.1.42 巡检防注入、0.1.45 老帖新互动提醒与追踪本地趋势，多轮深挖修复',
    'v1.9.282',
    '· 修复通知页点回复页面自动滚动、文字叠加',
    '· 深度解读、通知升级、分享高光、粉丝洞察上线（免费默认折叠）',
    '· 引用帖专属风格、发布后直达详情、通知卡粉丝在前等八项跟进',
    '· 年度报告移除，海报模板保留两套，互关标记默认头像上方',
    '· 日语缺译不再裸露中文，Esc 分层与焦点回退补齐',
  ].join('\n');

  /* CHANGELOG-PURE-START —— 纯函数，供 tests 用 vm 切片执行 */
  // 完整历史保留在 CHANGELOG.md；弹窗只展开最近 N 版，避免几百行滚动
  function recentChangelog(text, n) {
    const lines = String(text || '').split('\n');
    const out = [];
    let sections = 0;
    const limit = n > 0 ? n : 3;
    for (let i = 0; i < lines.length; i++) {
      if (/^v\d+\.\d+\.\d+/.test(lines[i])) {
        sections++;
        if (sections > limit) break;
      }
      out.push(t(lines[i]));
    }
    return out.join('\n').replace(/\s+$/, '') + t('\n\n—— 完整更新历史见扩展包内 CHANGELOG.md');
  }
  /* CHANGELOG-PURE-END */

  function applyPopupTheme(t) {
    const v = t === 'dark' ? 'dark' : 'light';
    document.body.setAttribute('data-theme', v);
    document.querySelectorAll('#qThemeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
  }

  function renderAbout(s) {
    applyPopupTheme(s.popupTheme);
    $('#qMutual').checked = s.mutualTracker === true;
    $('#qBkFolders').checked = s.bookmarkFolders === true; // 第三十九轮 E：注释口径落到代码（同 options fill，此前 !! 使 'false' 显示开）
    $('#qPasteFormat').checked = s.pasteKeepFormat !== false;
    $('#qBmCount').checked = s.bookmarkCount === true;
    $('#qEnterReply').checked = s.enterReply === true;
  }

  document.querySelectorAll('#qThemeSeg button').forEach((b) => {
    b.addEventListener('click', () => {
      applyPopupTheme(b.dataset.v);
      XAM.settings.saveSettings({ popupTheme: b.dataset.v }, flashSaved);
    });
  });
  [['qMutual', 'mutualTracker'], ['qBkFolders', 'bookmarkFolders'], ['qPasteFormat', 'pasteKeepFormat'], ['qBmCount', 'bookmarkCount'], ['qEnterReply', 'enterReply']].forEach(([id, key]) => {
    document.getElementById(id).addEventListener('change', (e) => {
      XAM.settings.saveSettings({ [key]: e.target.checked }, flashSaved);
    });
  });
  $('#qOpenMutual').addEventListener('click', () => {
    // v1.9.71：关系梳理（原关系手帐）改为纯后台，入口只在设置页；从弹窗直接打开设置页并定位到该分组
    try {
      const url = chrome.runtime.getURL('src/options.html') + '#g-rel';
      if (chrome.tabs && chrome.tabs.create) chrome.tabs.create({ url: url });
      else window.location.href = url;
    } catch (e) { try { window.location.href = 'options.html#g-rel'; } catch (e2) {} }
    try { window.close(); } catch (e) {}
  });
  $('#qChangelogBtn').addEventListener('click', () => {
    const pre = $('#qChangelog');
    if (pre.hidden) { pre.textContent = recentChangelog(CHANGELOG, 3); pre.hidden = false; }
    else { pre.hidden = true; }
  });
  try { $('#qVer').textContent = chrome.runtime.getManifest().version; } catch (e) {}

  /* ---------- 渲染设置 ---------- */

  function renderPos(v) {
    document.querySelectorAll('#posSeg button').forEach((b) => {
      b.classList.toggle('on', b.dataset.v === v);
    });
  }

  function renderRows(s) {
    for (let i = 0; i < REL_DEFS.length; i++) {
      const d = REL_DEFS[i];
      const row = rowsEl.querySelector('.row[data-k="' + d.k + '"]');
      const it = (s.relItems && s.relItems[d.k]) || { on: true, color: '#888888' };
      // 第二十六轮 B：取色器开着时不回填颜色值，免选到一半被存量值打回
      if (document.activeElement !== row.querySelector('.color')) row.querySelector('.color').value = it.color;
      row.querySelector('.tag').style.background = it.color;
      row.querySelector('input[type="checkbox"]').checked = it.on !== false; // 第三十九轮 E：同 options fillRel
      row.style.opacity = it.on !== false ? '' : '.45';
    }
  }

  /* ---------- 事件 ---------- */

  document.querySelectorAll('#posSeg button').forEach((b) => {
    b.addEventListener('click', () => {
      renderPos(b.dataset.v);
      XAM.settings.saveSettings({ relPos: b.dataset.v }, flashSaved);
    });
  });

  REL_DEFS.forEach((d) => {
    const row = rowsEl.querySelector('.row[data-k="' + d.k + '"]');
    row.querySelector('input[type="checkbox"]').addEventListener('change', (e) => {
      renderRowsPatch(d.k, { on: e.target.checked });
      XAM.settings.saveSettings({ relItems: { [d.k]: { on: e.target.checked } } }, flashSaved);
    });
    row.querySelector('.color').addEventListener('change', (e) => {
      renderRowsPatch(d.k, { color: e.target.value });
      XAM.settings.saveSettings({ relItems: { [d.k]: { color: e.target.value } } }, flashSaved);
    });
  });

  function renderRowsPatch(k, patch) {
    const row = rowsEl.querySelector('.row[data-k="' + k + '"]');
    if (patch.on !== undefined) row.style.opacity = patch.on ? '' : '.45';
    if (patch.color) row.querySelector('.tag').style.background = patch.color;
  }

  $('#openOptions').addEventListener('click', (e) => {
    e.preventDefault();
    try { chrome.runtime.openOptionsPage(); } catch (err) { window.close(); }
  });

  /* ---------- 已识别计数（meta.rel 权威源，authors 兜底） ---------- */

  function renderStats() {
    try {
      chrome.storage.local.get(['xam_meta_v1', 'xam_rel_v1', DATA_KEY], (res) => {
        const d = res && res[DATA_KEY];
        const relMap = Object.assign(
          {},
          (d && d.authors) ? authorsRel(d.authors) : {},
          (res && (res.xam_rel_v1 || (res.xam_meta_v1 && res.xam_meta_v1.rel))) || {}
        );
        const c = { mutual: 0, nofb: 0, followme: 0, none: 0, partial: 0 };
        let known = 0;
        for (const h in relMap) {
          const r = relMap[h];
          if (!r) continue;
          const hasF = typeof r.f === 'boolean', hasFb = typeof r.fb === 'boolean';
          if (!hasF && !hasFb) continue;   // 两侧都缺：显示「未识别」，不计入已识别
          known++;
          if (!hasF || !hasFb) { c.partial++; continue; }
          if (r.f === true && r.fb === true) c.mutual++;
          else if (r.f === true) c.nofb++;
          else if (r.fb === true) c.followme++;
          else c.none++;
        }
        const el = $('#stats');
        if (!known) {
          el.innerHTML = '<span class="empty">' + t('已识别：暂无数据 · 刷几屏时间线后自动积累') + '</span>'; // 第三十五轮 E：t() 只包文本不包 HTML（整段作键词典查不到）
          return;
        }
        el.innerHTML = t('已识别：<b>互关 ') + c.mutual + t('</b> · 未回关 <b>') + c.nofb +
          t('</b> · 关注我 <b>') + c.followme + '</b>' + (c.none ? t(' · 无关注 <b>') + c.none + '</b>' : '') +
          t(' · 部分已知 <b>') + c.partial + '</b>';
      });
    } catch (e) {
      $('#stats').textContent = t('已识别：读取失败');
    }
  }

  function authorsRel(authors) {
    const out = {};
    for (const h in authors) {
      if (authors[h] && authors[h].rel) out[h] = authors[h].rel;
    }
    return out;
  }

  /* ---------- 启动 ---------- */

  const applyLangDom = () => {
    if (window.XAM.I18n) { XAM.I18n.applyDom(document.body);
      const dn = document.getElementById('popDataNote'); // 第二十四轮 E：页脚绝对化文案修正（同 options optDataNote）
      if (dn) dn.textContent = L3('数据主要存本机，AI/网站联动按配置外发',
        'Data is mainly stored locally; AI/site sync sends only as configured',
        'データは主にローカル保存、AI／サイト連携は設定時のみ送信');
      document.title = t('X助手'); document.documentElement.lang = { en: 'en', ja: 'ja', zh: 'zh-CN' }[XAM.I18n.getLang()]; }
  };
  // round12 词典懒加载：词典就绪后补跑静态翻译并重渲染动态行
  if (window.XAM.I18n && XAM.I18n.onReady) XAM.I18n.onReady(() => { applyLangDom(); if (lastS) { renderRows(lastS); renderAbout(lastS); } });
  // 第二十六轮 B：全页签回填单一入口，启动读与 onSettings 共用
  function renderAllSettings(s) {
    lastS = s;
    if (paintLang) paintLang(s.lang || 'auto');
    renderPos(s.relPos || 'avatar');
    renderRows(s);
    renderFilters(s);
    renderHeat(s);
    renderXRank(s);
    renderRankTab(s);
    renderRf(s);
    renderCf(s);
    renderAbout(s);
  }
  XAM.settings.getSettings((s) => { applyLangDom(); renderAllSettings(s); });
  // 第十二轮 C：双向同步——设置页/面板齿轮改了动态速览设置，弹窗开着时
  // 即时回填（此前弹窗只有打开时读一次，设置页却能跟随弹窗，单向）。
  // 第二十六轮 B：由只回填动态速览页签扩到全页签——此前过滤/流速/
  // 内容屏蔽/关于/互关标记/语言/主题在别处（设置页导入、工作台、
  // 面板齿轮）改了弹窗仍显旧值，且双阈值与黑白名单是整包回写，
  // 拿旧值保存会把别处刚改的另一半冲掉。抢输入的顾虑改由各 render
  // 的焦点守卫承担（同 options fill 的 setV 口径）。
  XAM.settings.onSettings(renderAllSettings);
  renderStats();
  // 第二十六轮 B：已识别计数随数据落盘刷新（此前只打开时读一次，
  // 时间线在后台持续积累时弹窗计数陈旧）；300ms 合并，持续写入
  // 也不逐条重算
  let statsTimer = null;
  try {
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area !== 'local' || !(ch.xam_meta_v1 || ch.xam_rel_v1 || ch[DATA_KEY])) return;
      if (statsTimer) return;
      statsTimer = setTimeout(() => { statsTimer = null; renderStats(); }, 300);
    });
  } catch (e) {}
  try {
    chrome.storage.local.get([TAB_KEY], (r) => {
      let t = r && r[TAB_KEY];
      if (t === 'heat') t = 'rank';   // v1.9.28 流速勋章并入流速榜页签，旧记忆迁移
      if (['rel', 'rank', 'filter', 'about'].indexOf(t) >= 0) activateTab(t);
    });
  } catch (e) {}
})();
