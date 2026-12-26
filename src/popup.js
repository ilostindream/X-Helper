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
    // auto 档自带高亮（对齐商店版 view.js renderSettings seg on 判定 lang===v），不再高亮解析出的实际语言
    paintLang = (lang) => {
      const eff = ['auto', 'zh', 'en', 'ja'].indexOf(lang) >= 0 ? lang : 'auto';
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

  /* ---------- 流速勋章：阈值 + 徽章样式（与流速榜同页签） ---------- */

  const HEAT_DEFAULTS = (() => { const d = XAM.settings.DEFAULTS; return { showHeat: d.showHeat, heatRise: d.heatRise, heatHot: d.heatHot }; })(); // round8 改读 settings.DEFAULTS 防漂移

  // 阈值缩写（< 1k/h、1k ~ 10k/h、≥ 10k/h）：对齐商店版 0.1.26
  // src/content/view.js fmtVelocity/truncScale1（≥1e6 用 M、≥1000 用 k，
  // 向零截断一位）；此前 ≥10000 用中文万进制 w，与原版三档图例不一致
  function fmtTh(n) {
    if (n >= 1000000) return (Math.floor((n + 1e-9) / 100000) / 10).toFixed(1).replace(/\.0$/, '') + 'M';
    if (n >= 1000) return (Math.floor((n + 1e-9) / 100) / 10).toFixed(1).replace(/\.0$/, '') + 'k';
    return String(n);
  }

  function renderHeatLegend(s) {
    // 第三十五轮 E：图例与 saveHeatThresholds 同全串解析，parseInt 不再把 1e6 洗成 1
    // 第四十轮 E：同 settings strictNum/clampInt 只认数字/数字串并钳 1e8，
    // true/[1000]/Infinity 不再洗成图例阈值，hot<=rise 反压同 norm 不冲破上限
    const heatStrict = (v, def) => { const n = (typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN)); return isFinite(n) && n > 0 ? Math.min(100000000, Math.max(1, Math.round(n))) : def; };
    let rise = heatStrict(s && s.heatRise, 1000);
    let hot = heatStrict(s && s.heatHot, 10000);
    if (hot <= rise) { hot = Math.min(100000000, rise * 10); if (hot <= rise) rise = Math.floor(hot / 10); }
    $('#lgNormal').textContent = '< ' + fmtTh(rise) + '/h';
    $('#lgRise').textContent = fmtTh(rise) + ' ~ ' + fmtTh(hot) + '/h';
    $('#lgHot').textContent = '≥ ' + fmtTh(hot) + '/h';
  }

  function renderHeat(s) {
    $('#qShowHeat').checked = s.showHeat !== false;
    // 第二十六轮 B：onSettings 全量回填不抢正在输入的阈值框（同 options setV）；
    // 图例随输入框走，聚焦时不按存量值重画免与未保存输入对不上
    if (document.activeElement !== $('#qHeatRise')) $('#qHeatRise').value = String(s.heatRise);
    if (document.activeElement !== $('#qHeatHot')) $('#qHeatHot').value = String(s.heatHot);
    if (document.activeElement !== $('#qHeatRise') && document.activeElement !== $('#qHeatHot')) renderHeatLegend(s);
  }

  $('#qShowHeat').addEventListener('change', (e) => {
    XAM.settings.saveSettings({ showHeat: e.target.checked }, flashSaved);
  });
  function saveHeatThresholds() {
    // 第十四轮 E：上限与 settings norm clamp（1e8）同口径，回填/图例显示钳后值，
    // 此前超限值图例按原值画、落盘被 norm 钳掉，重开弹窗数字对不上
    // 第三十四轮 E：数值全串解析（同 settings strictNum/options bindNum）——
    // parseInt 把手输 1e6 洗成 1、1.9 截成 1，与设置页同控件口径不一致
    const heatNum = (v, def) => { const n = Number(String(v == null ? '' : v).trim()); return isFinite(n) && n > 0 ? Math.min(100000000, Math.max(1, Math.round(n))) : def; };
    let rise = heatNum($('#qHeatRise').value, 1000);
    let hot = heatNum($('#qHeatHot').value, 10000);
    if (hot <= rise) { hot = Math.min(100000000, rise * 10); if (hot <= rise) rise = Math.floor(hot / 10); }   // 爆款档必须高于飙升档（与 norm 同式）
    $('#qHeatRise').value = String(rise);
    $('#qHeatHot').value = String(hot);
    XAM.settings.saveSettings({ heatRise: rise, heatHot: hot }, flashSaved);
    renderHeatLegend({ heatRise: rise, heatHot: hot });
  }
  $('#qHeatRise').addEventListener('change', saveHeatThresholds);
  $('#qHeatHot').addEventListener('change', saveHeatThresholds);
  $('#qHeatReset').addEventListener('click', () => {
    XAM.settings.saveSettings(Object.assign({}, HEAT_DEFAULTS), (s, err) => { if (!err) renderHeat(s); flashSaved(s, err); });
  });
  // 「保存」按钮：改动本就即时生效，这里兜底再存一次并给出反馈
  $('#qHeatSave').addEventListener('click', () => {
    saveHeatThresholds();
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

  const COL_LABELS = { rank: '排名', icon: '等级图标', user: '用户名', preview: '推文预览', views: '浏览量', vel: '流速' };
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
    $('#qRankEdgeHide').checked = s.panelEdgeHide !== false;   // 整合面板贴边口径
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
    XAM.settings.saveSettings({ rankPosFree: null, rankHiddenEdge: null, panelPosFree: null, panelHiddenEdge: null }, flashSaved);   // 整合面板位置一并复位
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

  const CHANGELOG = [
    'v1.9.283',
    '· 整合面板六项设置：生效范围/热点门槛/配色透明度/自动收起/快捷键/定时刷新，贴边按就近边隐藏',
    '· 对齐 0.1.42 巡检防注入、0.1.45 老帖新互动提醒与追踪本地趋势，多轮深挖修复',
    'v1.9.282',
    '· 修复通知页点回复页面自动滚动、文字叠加',
    '· 对齐商店版 0.1.38：深度解读、通知升级、分享高光、粉丝洞察（免费默认折叠）',
    '· 引用帖专属风格、发布后直达详情、通知卡粉丝在前等八项跟进',
    '· 年度报告移除，海报模板保留两套，互关标记默认头像上方',
    '· 日语缺译不再裸露中文，Esc 分层与焦点回退补齐',
    'v1.9.281',
    '· 文章导入面板加收起/展开按钮，移除身份卡模块',
    '· 修复时间线停滚后页面上下跳动',
    'v1.9.280',
    '· 修复设置页发帖工具之后分组空白、创作者收益 esc 未定义报错',
    'v1.9.279',
    '· 对齐商店版 0.1.29–0.1.31：帖子追踪、时区口径统一',
    '· i18n 词典拆分懒加载，后台与注入开销大幅下降；安全与无障碍多轮审计',
    '· 媒体备份不恢复，推文归档保留；Pro 服务端未上线诚实降级',
    'v1.9.278',
    '· 对齐商店版 0.1.26 三十八轮深度排查（第三至四十轮）',
    '· 私密对话文本通道接通，合成事件守卫整簇',
    '· 媒体备份不恢复，推文归档保留',
    'v1.9.277',
    '· 对齐商店版 0.1.26：更新提示与刷新重连提示',
    '· 一键全部点赞、评论巡检升级、分享/Grok 适配',
    '· 媒体备份不恢复，推文归档保留',
    'v1.9.259',
    '· 本期曝光卡对齐原版：日历徽章/字号/行业均值标注',
    '· 涨跌幅按收益周期窗口对比，区间日期不再错位',
    '· 移除蓝V洞察与下一期累计黄条，曲线悬停加吸附线',
    '· 趋势解读/拆解/巡查加载恢复小精灵施法动效',
    '· 面板头部对齐原版，评论巡检识别/超时修复',
    'v1.9.258',
    '· 全面对齐原版：分身注入/巡查persona/一键发布回复',
    '· 收益状态标签/Premium锁定卡/热点三档/时区自动',
    '· Grok与Pro云端引擎、分享海报、引导聚光灯',
    '· 小精灵去dock改探头气泡贴工作台左侧',
    '· UI全面对齐：配色尺寸深色/弹窗居中/头部图标行',
    '· Esc关闭/偏好存扩展存储/清空全清/好评去商店',
    'v1.9.256',
    '· 0.1.22对齐：AI账号评论默认跳过不弹探头',
    '· 回复提示对齐：感谢一句、真好奇才追问',
    '· 引用帖背景注入，视角规则禁CTA硬凑追问',
    '· 发帖框填入三级兜底校验落框，不模拟发布',
    '· 面板布局错乱修复，悬浮文案不再挤进版面',
    'v1.9.254',
    '· 巡检探头尺寸坐标对齐，缩小版摘要卡可拖动展开',
    '· 精灵菜单气泡大小字号对齐，解读动效最短5秒',
    '· 悬浮右上角图标补齐放大，热帖四按钮对齐',
    '· 起势弹窗坐标尺寸对齐，左下角显示热帖个数',
    '· 底部回复占比逻辑对齐，选题悬浮动效对齐',
    '· 浏览量放解释图标左侧，解释图标位置不变',
    'v1.9.253',
    '· 热点解读动效最短展示5秒，秒回不一闪而过',
    '· 热点自动刷新15分钟对齐，可选间隔设置',
    '· 刷新热点雷达盘与扫描线动效对齐',
    '· 全部悬浮面板宽高字号颜色按原数值对齐',
    '· 本期曝光像素对齐，删多余计入发放行',
    '· 发放贴纸坐标倒计时对齐，不挡问号',
    'v1.9.252',
    '· 距收益发放贴纸自绘翻角，最小化胶囊头像用户名',
    '· 最小化含今日实时与本期预估，浏览量官方位置样式',
    '· 三柱悬浮文案分别对齐，热帖按钮行像素对齐',
    '· 底部回复占比行逻辑对齐，全部悬浮框像素对齐',
    '· 今日曝光气泡贴精灵，实时数字绿升红降动效',
    '· 巡检探头UI像素对齐，审计竞态与日文补译',
    'v1.9.251',
    '· 趋势解读星粒子流入，审查游龙飞入与扫描两阶段动态',
    '· 生成海报功能移除，精灵菜单只剩帮我写稿与帮我分析',
    '· 自动同步默认3分钟可选档位，同步中文字与动效对齐',
    '· 三柱与整期预估问号悬浮面板对齐，图标文案分别对齐',
    '· 贴纸与本期曝光字体像素对齐，蓝V洞察收紧只显最强一条',
    '· 底部回复占比行逻辑对齐，曲线悬浮当日发帖排行修复',
    'v1.9.250',
    '· 明细弹窗与爆款公式解读对齐，图标补齐',
    '· 趋势解读加载动态与自动更新对齐，热帖按钮像素对齐',
    '· 时间线主页详情页补浏览量，官方位置官方样式',
    '· 精灵菜单补生成海报，回复框占位竖排修复',
    '· 巡检探头账号识别兜底，Markdown复制导出移除',
    'v1.9.249',
    '· 面板头部字号对齐：名字粉丝数字与三按钮高度锁定',
    '· 收益区逐像素：柱高比例、字号柱色与精灵气泡对齐',
    '· 本期曝光逐像素：数值占比条曲线与发放贴纸对齐',
    '· 今日发布明细正文修复，不再整列无文字',
    '· 面板自愈看门狗：被摘除或双隐藏自动恢复显示',
    'v1.9.248',
    '· 数据页底部对齐：分享横幅、排行与回复占比收尾',
    '· 收益区对齐：精灵气泡、柱形贴纸与紫色7天前线',
    '· 热点刷新链修复：握手重试、模板捕获与筛选口径',
    '· 热点状态行与趋势倒计时对齐，缩略图点开原帖',
    '· 回复框排版修复：按钮不再挤窄编辑框占位',
    'v1.9.247',
    '· AI趋势解读改单段短摘要与精灵加载动画，来源帖2-3条',
    '· 面板头部逐像素对齐，数据页底部排行与回复占比对齐',
    '· 评论回复围栏残留净化，巡检探头握手与重试修复',
    '· 回复框按钮快通道秒加载，审查弹窗动态与滚动保持',
    '· 今日曝光气泡贴面板旁，收益曲线公式卡全面对齐',
    '· 今日发布与近7天明细弹窗对齐，详情页Markdown复制导出',
    '· 商店包新鲜度守卫，部分加载不再清空对标与创作台',
    'v1.9.246',
    '· 润色改名去Pro图标，悬浮提示全站统一黑底小气泡',
    '· 面板头部认证账号徽章，粉丝单行与Pro胶囊对齐',
    '· 收益柱精灵气泡与金额取整，图例顺序对齐',
    '· 本期曝光贴纸倾斜与涨跌幅，蓝V洞察改紧凑小条',
    '· 曲线悬浮百分点双列与Top5排行对齐',
    '· 计数与时间修复：量级进位、DST、时区与无效日守卫',
    'v1.9.245',
    '· 评论巡检自动探头：首页定时查未回复，草拟后左下角提醒',
    '· 四按钮图标加文字，面板头部徽章与分享/巡检/同步行跟进',
    '· 曲线悬浮双列对比与双日排行，资格条只给没开通用户',
    '· 距发放整合进本期曝光，今日实时取数纪律对齐清旧桶',
    '· 流速卡势头句与藏赞比，互动率不计收藏',
    '· 结构四项：换仓事务、删除墓碑、pending账本、claim续租',
    'v1.9.244',
    '· README生成段修复：本地独有文件不再进tree，远端测试不再误报过期',
    '· 今日实时口径对齐：逐小时Displayed求和，昨日同期对比',
    '· 今日发布只数数据分析同步的本人帖子，不再凑回复数',
    '· 今日实时悬浮黑卡重做：大数字、昨日同期、发布三格与Top5',
    '· AI润色归位输入框，蓝V洞察改自动信号小卡无信号不显示',
    'v1.9.243',
    '· 热点页对齐：趋势解读卡、为你推荐/高流速、引用卡与理由徽标',
    '· 创作技能架：文章创作技能免费装配，个人 Skill 导入预览确认',
    '· 今日实时与7天曲线口径对齐，引导不再混入数据页',
    '· 数据三状态与双进度条，创作三屏互斥，精选包面板与限流分型',
    '· 四按钮归位权限行，收益柱横滚与波形均值线/双日悬停',
    '· 填入替换分型重试，脏数据归一化与提示词定界补齐',
    'v1.9.242',
    '· 面板变形修复：外壳类名纠正，340px固定宽与拖拽恢复',
    '· 收益对比跟进：图例顺序、曝光涨跌幅、7天前对照线',
    '· 文档一致性：README/STORE/隐私页与实现对齐并加守卫',
    '· 盲区回归：分身包往返、账号情报解析、接线守卫补齐',
    'v1.9.241',
    '· 深度排查多轮：升级不删数据、zip打包修复、后台保活与移动适配',
    '· 权限最小化：AI与网站域名改按需授权，必需权限只剩4条',
    '· 图标与界面对齐：27个小图标、巡检探头、审查已回复区',
    '· 起势热帖探头：匹配理由与转赞比真实计算，换一条三级降级',
    '· 今日实时黑卡与数据提醒气泡锚定数据行，计数口径再修正',
    '· DOM容错与性能：浏览量未知不污染、增量刷盘、扫描脏集调度',
    '· AI净化全入口：思考链与risk元数据不再漏进草稿，流速卡跟进',
    'v1.9.240',
    '· 创作台上线：选题库/草稿箱/已发布、写作技能、写文章与对比试写',
    '· 多账号隔离：切号数据整批换仓不再串号，备份导入白名单更安全',
    '· 界面截图对齐：探头递稿、精灵菜单、分析弹窗、曝光明细与公式黑卡',
    '· 计数修正：今日蓝V估算改本期占比，时区与近7天对比口径修正',
    '· 深度排查补齐：深色跟X主题、防重复扣费、撤销恢复、离线与焦点陷阱',
    'v1.9.239',
    '· AI 润色四模板：保留原味/精简表达/突出重点/调整语气',
    '· 数据提醒：曝光里程碑/蓝V占比/预估/涨粉变化主动提醒',
    '· 蓝V洞察四主题 AI 分析，首次三步引导看板',
    '· Markdown导出/图库灯箱/趋势解读/诊断导出补齐',
    'v1.9.238',
    '· 评论审查单卡可发送此条，连发保留随机间隔',
    '· 收益图例改当前估算，已发放柱换柔和蓝灰',
    'v1.9.237',
    '· 评论巡检扫描根治：有未回复不再误报暂无，超时重试、报错人话',
    '· 巡检设置对齐参考，顶部图标提示统一黑底',
    '· 累计收益小眼睛显隐金额，语言蓝底贴合，完整设置接通后台页',
    '· 小精灵弹出气泡缩小',
    'v1.9.236',
    '· 清理过期测试断言，全套测试真实失败清零',
    'v1.9.235',
    '· 小精灵自动弹出：高匹配热点主动探头递稿，换一条/借势写/免打扰',
    '· 巡检提示挪到页面上部对齐参考，审查弹窗精灵动画不再破图',
    '· 时间线双胶囊移到三个点下方悬浮，用户名不再被挤压截断',
    '· 爆款公式卡底行补纯文字篇数/集中时段/字数对比真实分析',
    '· 新增评论区巡检设置弹窗：时间范围/卡片数/频率/风格分身/黑名单',
    'v1.9.234',
    '· 写作面板滚动条隐藏，主面板到位后平滑贴左侧跟随',
    '· 近期爆款整段对齐参考，回复曝光占比真实计算',
    '· 对标译文优先、推荐博主横滚卡、分享/导入分身包对齐',
    '· 曝光明细补未分认证行，巡检提示与时间线双入口对齐',
    'v1.9.233',
    '· 面板新增通用/小精灵设置与会员页，激活码接注册许可',
    '· 小精灵写作面板对齐参考，五种模式规则真注入，13 变装状态全生效',
    '· 爆款公式三段解读与建议选题；新增小精灵回复风格设置',
    'v1.9.232',
    '· 热点高匹配修复、池子保留高流速头部，版式对齐参考',
    '· 对标详情补头像，添加/刷新拉取链路根治，失败显示具体原因',
    '· 我的爆款公式 AI 解读与建议选题一键填入写稿；小精灵不再跑丢',
    'v1.9.231',
    '· 小精灵工作台紧靠面板左侧随拖拽跟随，草稿按分身/风格缓存不丢失',
    'v1.9.230',
    '· 对标爆款解读：公式提炼、单条拆解、借势写带配方，风格卡已生效',
    'v1.9.229',
    '· 曝光弹窗对齐原版：每页5条常驻分页，近7天只算当前模式防卡死',
    'v1.9.225',
    '· 对标候选博主：刷推发现高浏览作者，一键对标或忽略',
    'v1.9.224',
    '· 小精灵完整形态：13 变体换装，施法飞到加载区挥魔法棒，结束飞回',
    'v1.9.223',
    '· 对标自动保鲜与被动归档：添加即拉取、过期自动刷新、头像昵称自动合并',
    'v1.9.222',
    '· 对标页对齐参考：推荐博主抽屉、已关注分身行、同步进度',
    'v1.9.221',
    '· 热点排除本人帖、按流速排序，缩略图右置小图，版式对齐参考',
    'v1.9.220',
    '· 热点 24h 缓存打开即有，外文热帖自动显示中文译文',
    'v1.9.219',
    '· 小精灵改极简版：圆润云朵身形戴小巫师帽骑扫把，只保留轻漂浮、眨眼与偶尔挥手',
    'v1.9.218',
    '· 小精灵升级为自有形象「星尘信使」：墨滴身形、月牙触角、翅膀与星羽笔，新增悬停探头与施法星光动画',
    'v1.9.216',
    '· 修复热点超过流速阈值后列表渲染失败，并恢复 24 小时过滤规则',
    '· 修复对标首次抓取依赖主页模板的问题；工作台改用原版精灵 SVG 动画与变体',
    'v1.9.215',
    '· 工作台挂载异常现在会重试；重新打开时直接修复缺失的时间线节点',
    'v1.9.214',
    '· 把工作台依赖缺失或启动异常写入扩展错误记录，便于定位注入失败',
    'v1.9.213',
    '· X 重建页面后由 document_idle 入口重新挂载工作台',
    'v1.9.212',
    '· 增加 document_idle 工作台兜底初始化，避免 X 启动早期跳过面板',
    'v1.9.211',
    '· 修复设置读取或 X 启动占位状态延迟时，工作台一直不挂载的问题',
    'v1.9.210',
    '· 修复热点捕获时 clean 未定义导致的时间线运行错误',
    '· 忽略旧版残留的工作台隐藏值，避免时间线面板永久消失',
    'v1.9.209',
    '· 修复小精灵模块不可用时工作台首屏渲染失败，保证热点与对标面板安全降级显示',
    '· 热点榜仅保留近 24 小时推文，修复刷新失败仍被记为成功的问题',
    '· 对标解析兼容 X 新版 GraphQL 长文与发布时间字段',
    '· 小精灵移植原版内联 SVG 与待机/施法动画；加入博士帽、Pro 皇冠和热点流速火焰形态',
    'v1.9.206',
    '· 账号头布局逐项对齐参考版：姓名/认证标签间距与字号、工具图标形状和尺寸、Pro 与设置按钮排列',
    '· 隐藏参考版没有的独立小精灵头部按钮，避免挤压认证标签和工具图标',
    'v1.9.205',
    '· 评论区待回复审查按参考扩展重写：5 列卡片、头像与风险标注、蓝色可编辑回复区、胶囊决策、免打扰菜单与批量发送进度',
    '· 支持仅选正常评论、全跳过、逐条自然间隔发送、停止发送与失败手动收尾；三语同步',
    'v1.9.204',
    '· 收益区像素级对齐参考版：累计收益标签并入数字、图例与问号按钮、5 天字号与配色、曝光数字层级',
    '· 近期爆款筛选改为参考版分段控件；顶部工具栏同步图标改双弧箭头，Pro 徽章补吉祥物位',
    'v1.9.203',
    '· 修复本期总曝光不自动增长：对齐参考版把今日实时回填计入本期，并按查询时间窗滚动更新',
    '· 今日实时改为按本地时区汇总逐小时回填，不再取昨日尾部（对齐参考版数值）',
    '· 「距下次发放 N 天」的 N 天改为黑色默认字色（原为蓝色）',
    '· 「距下次发放 ⓘ」悬浮改为参考版「估算依据」简表；「整期预估 ⓘ」三步算式保持不变',
    'v1.9.202',
    '· 收益自动同步：默认每 3 分钟重放本页只读查询，本期曝光数字自动更新，可在设置关闭或调间隔',
    '· 整期预估问号提示移植参考版三步算式：公式、逐期单价、日均外推与已赚/区间明细',
    'v1.9.201',
    '· 对标全量移植：预设包/归档抓取/爆款摘要/风格卡/分身包',
    '· 写作分身参与发帖、借势写、小精灵与评论回复的 AI 创作',
    'v1.9.200',
    '· 收益柱改整期预估金额，已发放实心灰、预估虚线框，对齐参考配色',
    'v1.9.199',
    '· X 启动页期间不再提前显示面板，等主内容加载完成后再出现',
    '· 评论区巡检改为页面内只读抓取，不再跳转通知页，补齐召唤/扫描/空态三段界面',
    '· 头部刷新按钮对齐参考版「立即同步」，重放收益概览与帖子数据两类只读查询',
    'v1.9.198',
    '· 双卡字号/颜色改用参考扩展 CSS 数值，并修掉头像上残留的 @ 占位符',
    '· 底栏同步改小绿点、去掉开源，关注作者/好评改圆角小框',
    'v1.9.197',
    '· 收益柱与本期曝光卡悬浮明细对齐参考版，真实数据反推单价，零额外请求',
    'v1.9.196',
    '· 巡检按钮新增未读小蓝点：有待审查草稿时亮起，打开审查页后熄灭',
    'v1.9.195',
    '· 占比卡图例改为可换行，修复窄面板下图例显示不全',
    'v1.9.194',
    '· 今日实时/近7天双卡像素级对齐参考图，认证图标统一用 X 官方徽标',
    'v1.9.193',
    '· 今日实时卡悬浮明细；点击弹出今日/近7天曝光明细，含归因、走势、筛选排行',
    'v1.9.192',
    '· 占比卡像素级对齐：进度条通栏、日期回两侧、10% 写回填充内；图例独立一行、曲线调低',
    'v1.9.191',
    '· 本期曝光补蓝V认证图标，日期截到本周期最后有数据的一天，行业均值标签跟随游标',
    '· 恢复今日实时卡，收益与归档一落库就自动刷新面板',
    '· 近期我的爆款读取本地推文归档，会话内没刷到也能出内容',
    'v1.9.190',
    '· 爆款筛选器改为参考版两行布局：标题/短帖文章同行，日期与排序第二行左右分列',
    'v1.9.189',
    '· 占比曲线与滑块日期对齐：只画当前收益周期，悬停不再出现窗口外日期',
    '· 曲线左侧补上 25% / 0% 刻度，与参考图一致',
    '· 本期曝光改为浅灰圆角卡片，标题/数字/图例字号按参考图对齐',
    '· 实时双卡统一参考版：只留今日实时/近7天认证曝光，补绿点与右箭头',
    'v1.9.188',
    '· 修复点击「我的」后只有标签高亮、正文仍停留在「热点」的问题',
    'v1.9.187',
    '· 每日蓝V占比改为真实数据曲线，悬停看当天明细与发帖排行；修「每日」漏字',
    'v1.9.186',
    '· 固定扩展 ID：以后换加载目录也不会丢配置，旧配置已自动迁移',
    'v1.9.185',
    '· 评论巡检「一键回复」改为就地回复：当前页面填入草稿并直接发送，不再新开窗口、不再发成主帖',
    '· 填入失败自动退到剪贴板+官方回复端点，由你手动收尾',
    'v1.9.184',
    '· 修复认证徽标「图标与文字分成两行」错位，不再压住粉丝行',
    '· 流速情报卡左上角显示档位图标（正常🌱/飙升🚀/爆款🔥）',
    'v1.9.183',
    '· 时间线 AI 回复移植巡检审查措辞：接话、同语言、不空洞客套',
    '· 带父级原帖语境，换一条去重与极简字数约束不变',
    'v1.9.182',
    '· 写作面板改为参考版式：写作分身 / 四张风格卡 / 选题与思路 / 开始写稿',
    '· 面板从工作台左侧弹出；精灵骑扫把飞过去，原位留虚线占位可飞回',
    'v1.9.181',
    '· 气泡改成参考截图的白底描边样式与 5 句原文',
    '· 悬停小精灵弹出蓝色「+ 帮我写稿」胶囊',
    'v1.9.180',
    '· 小精灵按原动图改成右手招手、左手摇笔',
    '· 替我写改为精灵气泡，文案轮换不常驻',
    'v1.9.179',
    '· 认证胶囊收紧，不再撑高账号头',
    '· 评论按钮直达待回复审查弹窗',
    'v1.9.178',
    '· 小精灵换成轻量 SVG 版：蓝色毛团、',
    '  星星魔杖、眨眼挥手，包体积大降',
    'v1.9.177',
    '· 刷新订阅页不再清空已确认的 Verified 数据，',
    '  预估柱与已赚图例保持显示',
    '· 回复分类补顶层 in_reply_to/parent 字段，',
    '  已确认回复不会再被洗回主贴',
    'v1.9.176',
    '· 工作台 CSS 级对齐参考面板：认证徽章、Pro 标、',
    '  Tab 角标、预估柱、行业均值刻度、双折线',
    '· 修复粉丝数 0、发放日期错乱、预估柱缺失',
    'v1.9.175',
    '· 新增完整前台工作台：我的/热点/对标，',
    '  小精灵升级为面板上的一个按钮',
    'v1.9.174',
    '· 评论巡检新增「现在巡检」按钮，',
    '  点一下立即巡检，不受自动频率限制',
    '· 工作台可拖动，补双折线/估算依据/',
    '  实时双卡与近期我的爆款',
    'v1.9.173',
    '· 前台面板重做：风格卡、任务卡、',
    '  三方向草稿与主动提醒菜单',
    'v1.9.172',
    '· 小精灵形象换成巫师小猫机器人，',
    '  待命显示动态图，飞行时仍有扫把',
    'v1.9.171',
    'v1.9.170',
    'v1.9.169',
    '· 新增 AI 小精灵：点蓝色骑扫把图标',
    '  飞到统一工作台，写作/润色等七类任务',
    'v1.9.168',
    '· 定价改档：月付/季付/年付，',
    '  取消终身版；保留巡检与收益等最新功能',
    'v1.9.167',
    '· 评论巡检设置集中到后台：自动开关、',
    '  今日暂停、回看时间、每批数量与黑名单；',
    '  黑名单支持手动添加，免打扰可提前恢复',
    'v1.9.166',
    '· 评论巡检频率可在设置页调整：',
    '  间隔 15 分钟至 6 小时，每日 1 至 12 次；',
    '  默认每小时、每天 4 次，仅通知页打开时触发',
    'v1.9.165',
    '· 修复账号备注在个人主页重复平铺，',
    '  不再拉成大片紫色底；本页热点不变',
    '· 巡检草稿可编辑/重生成，一键回复',
    '  打开 X 回复框，仍需手动发送',
    'v1.9.164',
    '· 评论巡检自动弹出：通知页发现未回复提及，',
    '  AI 草拟后页面内审查，只复制不自动发送；',
    '  收益页补周期进度/实时曝光/迷你折线',
    'v1.9.163',
    '· 预估对齐个人实发单价：自动补齐',
    '  90 天曝光，多期加权反推单价；',
    '  本期曝光 × 单价得出整期预估',
    'v1.9.162',
    '· 个人单价反推全透明：悬停已发放',
    '  柱子看当期每千次蓝V单价；',
    '  预估柱看校准依据与区间',
    'v1.9.161',
    '· 悬停卡换卡片式布局：头部/',
    '  势能进度条/三列数值网格；',
    '  预估改为按曝光单价校准',
    'v1.9.160',
    '· 预估模式精细口径：整期预估/',
    '  目前已赚/区间/对应曝光期',
    '  /预计整期曝光 + 三步算式',
    'v1.9.159',
    '· 移除收益组里的 Top 帖子洞察',
    '  卡片（统计不可信、归类',
    '  不合适），同步通路一并清理',
    'v1.9.158',
    '· 修复收益页数据抓不到：',
    '  Jetfuel 二进制帧解码，',
    '  每期实发与下次预估可用',
    'v1.9.157',
    '· 收益估算前置：下次预估、',
    '  本期蓝V曝光、累计收益三个',
    '  主数字；移除首页右下角浮层',
    'v1.9.156',
    '· 收益总览仪表盘：累计到账、',
    '  每期实发、今日与近7天曝光',
    '  趋势、整期预估区间；纯本地',
    'v1.9.155',
    '· 评论巡检：AI 起草+人工审查，',
    '  风险分类与决策记录；只复制',
    '  草稿，绝不替你发送',
    '· 收益估算补全：RPM 区间/滚动',
    '  达标天数/算式浮层；不再自动',
    '  重放请求，零额外网络请求',
    '· 设计语言升级+本地竖版海报',
    'v1.9.154',
    '· 收益自动同步：打开数据分析页',
    '  自动读取，不用手填',
    '· 侧栏收益卡/打款时间线/蓝V占比',
    'v1.9.153',
    '· 创作者收益：资格进度免费，',
    '  RPM 校准/Top 洞察 Pro',
    '· 首次使用三步引导，设置页',
    '  设计语言升级',
    'v1.9.152',
    '· 贴边收起不再露裁剪残字，peek 条',
    '  只留干净边条',
    'v1.9.151',
    '· 左上角残留浮层修复：锚点失效的',
    '  菜单/提示不再夹到左上角',
    'v1.9.150',
    '· 语气/场景预设+母语化仿写，提示词',
    '  只读可见（免费）',
    'v1.9.149',
    '· 输入框翻译加母语化档：直译/母语化',
    '  模式切换，目标语言英/日/韩共用',
    'v1.9.148',
    '· 账号备注修复：主页/列表也显示，',
    '  名字行拥挤时不再被徽标挤掉',
    'v1.9.147',
    '· 前台时间线三语补全：徽标/悬浮卡/',
    '  面板/排行榜/AI 菜单随界面语言',
    'v1.9.146',
    '· 质量标签判定说明：八个标签逐项',
    '  写清阈值，设置页两列小字列表',
    'v1.9.145',
    '· logo 字标修正：去掉误加的蓝点，',
    '  按网站同款 𝕏-Helper',
    'v1.9.144',
    '· 英日动态文案补译：预览标签、通知徽标、',
    '  关系梳理状态与日期框语言跟随',
    'v1.9.143',
    '· 「许可证」改名「注册许可」：设置页/',
    '  弹窗/三语同步，功能与数据不变',
    'v1.9.142',
    '· 英文/日文界面补译：许可证页与各卡标题',
    '  等中文残留全部译完，动态文案同步',
    'v1.9.141',
    '· 账号情报五卡整合为一张大卡，卡内',
    '  小选项卡切换五节，功能与数据不变',
    'v1.9.140',
    'v1.9.139',
    '· 设置重组：互关标记与账号情报移入',
    '  时间线组，「关注关系」组改名关系梳理',
    'v1.9.138',
    '· 「关系手帐」改名「关系梳理」：设置页/',
    '  弹窗/三语同步，功能与数据不变',
    'v1.9.137',
    '· 账号情报改名完成：设置页/弹窗/',
    '  弹窗/悬停卡三语同步，功能不变',
    '· 质量标签加判定说明：新号=注册不足',
    '  90 天，老号=注册超过 8 年',
    '· 账号情报卡字段可逐项开关：粉丝/关注/',
    '  比/推文数/注册/互动率/变化/方向',
    'v1.9.136',
    '· 时间线情报卡的作者动态/流速热度两节',
    '  加浅色背景块，与其他设置明显区分',
    'v1.9.135',
    '· 时间线徽章与流速勋章整合为「时间线',
    '  情报卡」：设置页合并为一张卡，开关不变',
    'v1.9.134',
    '· 修复文章导入前几段标题/加粗丢失：粘贴排版',
    '  接管不再误剥富文本，编号列表合并不断号',
    'v1.9.133',
    '· 修复今日活跃行提示仍显示旧整句：旧页面行',
    '  自动拆标题+说明两行，粉丝数不再抢占提示',
    'v1.9.132',
    '· 徽章光标统一：纯信息徽章一律普通箭头，',
    '  去掉流速徽章的问号光标；提示卡脚注加分隔线',
    'v1.9.131',
    '· 修复今日活跃面板行提示断行：标题与说明拆两行，',
    '  不再在词中间断开；提示框最大宽度放宽',
    'v1.9.130',
    '· 时间线悬浮提示统一：账号卡/帖子数据卡/今发昨发',
    '  与各面板说明同一套样式，不再有原生黑框提示',
    'v1.9.129',
    '· 新增 Pro 许可证（设置页「许可证」）：离线验签，',
    '  年付/终身两档；免费版额度：手帐每类 10 条、',
    '  批量取关 10/天，AI 全免费',
    '· 推文海报进 ··· 菜单；免费版海报带署名，Pro 去除',
    'v1.9.128',
    '· 修复账号快照计数：改走接口拿精确粉丝/关注数，',
    '  主页缩写数字（如「1万」）不再被当精确值记账',
    'v1.9.127',
    '· 界面新增 English / 日本語 语言支持：设置页可选',
    '  自动（跟随浏览器）/ 简体中文 / English / 日本語',
    'v1.9.126',
    '· 新增「网站联动」：与 X-Helper 工作台配对后，可手动同步',
    '  回关结果、限流自查与每日账号快照（设置页「其他设置」）',
    'v1.9.125',
    '· 新图标：深青绿底 + 白色 X + 琥珀火花，小尺寸也清晰',
    '· 修复文章导入在第一张图后停摆：图片后的段落被误判',
    '  已放宽校验，并加了光标脱困路线',
    'v1.9.119',
    '· 设置页重新分组：时间线 / 排行榜 / 关注关系 / 发帖工具',
    '  三个榜归一处，关系类设置归一处，找设置更快',
    'v1.9.118',
    '· 修复撤销按钮一次退回好几步：改为按扩展自己的历史精确回退一步',
    '· 键盘撤销只在没有历史时兜底；恢复失败会复原历史指针',
    '· 修复恢复后光标下移：清空时只留一个空段落，并去掉首尾空行',
    'v1.9.106',
    '· 发帖框「草稿」旁新增 ↶ 撤销按钮，误删内容点一下即可恢复',
    '· 编辑历史只存内存、不发请求；设置页可关闭该按钮',
    'v1.9.105',
    '· 取关倒计时改为只写运行态小 key，不再每 2 秒整包写盘',
    '· 设置页心跳只更新状态文字，名单变化才重算，取关不再拖慢电脑',
    'v1.9.104',
    '· 修复取关中途退出后「取关中 20/25」永久卡住：90 秒无进展自动清除残留',
    '· 「停止取关」改为幂等且必回执，X 标签页关掉也能本地清状态并给反馈',
    'v1.9.103',
    '· 关注页标签改为「对方未回关」，与粉丝页「未回关对方」区分方向',
    '· 操作通知栏改为醒目的状态面板（操作通知标签 + 分色提示）',
    'v1.9.102',
    '· 关系标签统一配色：互关绿底、未回关红底，粉丝页与关注页一致',
    '· 查询时段增加命中数反馈，点击后能立刻看到「近N天 X/总数」',
    'v1.9.101',
    '· 「注册超过 10 年」改为「注册不足 3 年」；与不足 1 年同勾取 3 年',
    '· 修复「保护近 48 小时」把所有账号误判成新记录、列表被清空',
    '· 查询时段改为按真实首次出现时间算，不再每次扫描重置',
    '· 疑似封号补读 v1.1 / 顶层受限标记；X 列表不返回时仍可能 0 命中',
    'v1.9.100',
    '· 认证徽章改到 @ID 后面，关注/粉丝/所有筛选列表都能看到蓝V',
    '  修复「未回关/已取关」等页签因提前返回而看不到认证标志',
    'v1.9.99',
    '· 原创推文归档独立成「推文归档」分区',
    '  侧栏直接可达，两者不再混在同一分组',
    'v1.9.98',
    '· 关系手帐粉丝筛选阈值下调：5000→1000、2000→500',
    '  选项文字同步更新，多选仍取最严格',
    'v1.9.97',
    '· 原创推文归档移到设置页后台操作，X 页面不再有归档按钮',
    '· 后台一键收集/停止/导出 HTML/MD/CSV，进度实时显示',
    'v1.9.96',
    '· 新增原创推文归档：滚动收录本人原创主贴（含纯文字），导出 HTML/MD/CSV',
    '· 单文件自带样式，转推不收录，回复可选；全程本地、不上传',
    'v1.9.95',
    '· 悬浮说明改成面板式浮层（替代难看的原生 tip）',
    '· 设置页与弹窗统一，长说明自动折行',
    'v1.9.94',
    '· 修粉丝页仍无蓝V：补上 v1.1 的 ext_is_blue_verified / verified_type',
    '· 关注与粉丝同一账号的认证状态互相补全（零额外请求）',
    '· 新增「自动补查本页」：翻到哪页就补哪页的最后发推时间与互动次数',
    'v1.9.93',
    '· 修「最后发推时间 / 互动次数全空」：features 补全 40 项 + v1.1 备用通道',
    '· 粉丝列表也标蓝V（补上 verification 嵌套字段的识别）',
    '· 蓝V 换成 X 官方徽章图形',
    'v1.9.92',
    '· 修「粉丝列表全显示互关」：关系标签的兜底不再无条件当互关',
    '· 粉丝/关注页签逐行标真实关系，未知就写未知',
    '· 蓝V 与关系并排显示，不再互相顶掉',
    '· 批量取关按随机顺序执行（不打乱你勾选的人）',
    'v1.9.91',
    '· 批量取关间隔改随机：默认 5–15 秒、温和 8–20 秒，不再固定节拍',
    '· 等待时显示倒计时，点停止立刻生效',
    '· 确认框给出预估耗时',
    'v1.9.90',
    '· 页签口径：关注 / 粉丝 各占一栏，不再是「全部」并集',
    '· 修「曾互关」恒 0：新旧快照比对重建历史池，并显示池子条目数',
    '· 新增「温和模式」：放慢请求节奏，尽量不撞 X 限流',
    'v1.9.88',
    '· 修「我未回关 / 曾互关」恒为 0：X 已换前端，接口编号发现重写',
    '· 编号失效自动换候选，再不行改走 v1.1 备用通道',
    '· 粉丝列表没读到时显示「—」，不再把 0 当结论',
    'v1.9.87',
    '· 修「我未回关/曾互关」恒为0：截断判定不再依赖读不到的总数',
    '  新增「只补读粉丝列表」，滚动补齐改抖动推进（原来滚到底不动）',
    '  诊断行直接给出下一步：先打开粉丝页，再点只补读',
    'v1.9.86',
    '· 关系手帐：点头像/昵称打开对方 X 主页',
    '  悬停 0.3 秒弹出简介卡（简介/关注/粉丝/注册/最后更新）',
    '  简介卡纯本地数据，不发任何请求',
    'v1.9.85',
    '· 诊断写明「列表为什么停」：到底 / 第 N 页起返回空（疑似限流）',
    '  空页退避 1→4→12 秒（原来 1.6 秒就放弃）',
    '  截断时出现「打开我的粉丝页」，滚动补齐才真的能用',
    'v1.9.84',
    '· 分页新增「跳至第 N 页」与「尾页」，百页列表不用一路点',
    'v1.9.83',
    '· 结果行在注册时间后标出「最后更新」（未查过的不显示）',
    '  分页栏新增「补查本页更新」，只查当前页 20 个，几秒完成',
    '  去掉「特别关注」页签与 ★ 按钮',
    'v1.9.82',
    '· 修复「我未回关 / 曾互关」恒为 0（翻页游标取错 + 截断被当成读完）',
    '  截断时显示「—」并说明，不再给假的 0',
    '  新增「回复往来」统计与筛选（互动 >10 次 / =0 次）',
    'v1.9.81',
    '· 筛选新增「超过 1 年未更新」（深度检测）',
    '  每页底部新增「全选本页」，可跨页批量取关',
    '  新增读取诊断，看清列表是否读全',
    'v1.9.80',
    '· 筛选新增「注册超过 10 年 / 15 年」',
    '  查询时段新增「30天」按钮',
    '  互斥条件会说明原因，不给空白',
    'v1.9.79',
    '· 关系手帐筛选新增「疑似封号/受限」',
    '  只认 X 的受限标记，不误伤关注数0的新号',
    '  受限标记在所有页签可见',
    'v1.9.78',
    '· 关系手帐筛选新增「注册不足 1 年」',
    '  注册时间随列表返回，零额外请求',
    '  列表行显示注册年月，可组合筛选',
    'v1.9.77',
    '· 关系手帐筛选新增粉丝数：少于 1万/5000/2000',
    '  多选自动取最严格阈值，粉丝数未知的排除',
    'v1.9.76',
    '· 修「粉丝列表读取卡死」：接口失效不再死锁',
    '  任何异常都会回传结果并复位状态',
    '  重定位接口限时 12 秒，失败给出明确指引',
    'v1.9.75',
    '· 修「点停止没反应」与僵尸检测状态',
    '  限流等待每 5 秒报剩余秒数，可随时停',
    '  90 秒无进展自动判定中断',
    'v1.9.74',
    '· 修掉读取卡几分钟：自身 id 走 twid cookie',
    '  不再为找接口编号下载 client-web 大文件',
    '  每页显示第 N 页 + 已读/总数',
    'v1.9.73',
    '· 关系手帐读取提速：进度显示已读/总数',
    '  features 正确传参 + 缺参自动补',
    '  受阻自动滚动兜底，限流显示倒计时',
    'v1.9.72',
    '· 修复关系手帐「找不到 X 标签页」',
    '  明明开着 X 却提示找不到——读不到标签页 URL 所致',
    '  改为向已注入助手的页面广播探测，零新增权限',
    'v1.9.71',
    '· 关系手帐改为纯后台：X 页面零按钮零浮窗',
    '  入口/检测/结果全部收进设置页侧栏',
    '  「关系手帐」分组；弹窗「设置」直达',
    '  检测在 X 标签页静默执行，进度回显设置页',
    'v1.9.70',
    '· 关系手帐重做：一次扫描就出全部关系',
    '  同时读关注+粉丝，无需基线等待、不依赖时间线',
    '  6 页签：全部/互关/对方未回关我/我未回关对方/',
    '  曾互关现已取关/特别关注',
    '  查询时段1/3/7天/全部/自定义 + 蓝V等认证筛选',
    '  · 仍默认关、仅手动检测发请求、数据只存本地',
    'v1.9.69',
    '· 新增「关系手帐」（默认关，在设置页开启）',
    '  谁取关了我 / 互关 / 未回关，自动区分账号受限',
    '  首次检测只建基线，隔几天再测才能发现取关',
    '  · 需手动点「开始检测」才会读 X 的关注列表',
    '    带登录态、可能触发限流，数据只存本地',
    '  · 批量取关为写操作：二次确认+限速+随时可停',
    'v1.9.68',
    '· 「转发到微博」支持带首图',
    '  点按钮自动带上该推文第一张图（pic= 传公开直链）',
    '  多图只带首图，视频仍不支持',
    '  · 按钮改为单色图标，与 X 操作栏图标同款',
    '  · 切深浅色即时跟随按钮配色（无需刷新页面）',
    '  · 修订 3：修复日文推文被误判「已是中文」而不翻译',
    '    桌面 + 手机同修，中文早退行为不变',
    '  · 修订 2：网络请求加超时/退避/幂等，补键盘焦点环，',
    '    设置页写入改为串行，观察器忽略规则通用化',
    'v1.9.67',
    '· 新增「转发到微博」：时间线推文操作栏加微博按钮',
    '  一键把正文发到新浪微博（官方分享弹窗，再点发布）',
    'v1.9.66',
    '· 修复扩展更新后旧页面翻译报英文错的问题',
    '  Extension context invalidated 现改为中文刷新指引',
    'v1.9.65',
    '· 修复刷时间线时头像偶尔没有任何关系标记',
    '  补关系入库通道 + 半边关系按已知侧显示',
    '  完全无数据显示「未识别」，不推断 false',
    'v1.9.64',
    '· 修复下拉评论时左侧堆出几十行粉丝徽标',
    '  徽标行改挂推文内部 + 每轮清理孤儿节点',
    'v1.9.63',
    '· 修复 bio/推文改内容后旧译文一直显示',
    '  译文缓存按原文校验，失效自动作废并收起',
    'v1.9.62',
    '· 修复已关注/互关的人被误标「无关注」',
    '  关系只信显式数据 + 清理历史脏数据',
    'v1.9.61',
    '· 「中译英」发帖框也支持：中文草稿',
    '  一键转英文再发布（双账号运营）',
    'v1.9.60',
    '· 「中译英」按钮 UI 与「AI」按钮',
    '  统一：同款实心胶囊、随主题换色',
    'v1.9.59',
    '· 回复框旁新增「中译英」按钮（贴 AI',
    '  按钮左侧），一键把中文草稿换成英文',
    '· 原文自动复制到剪贴板，可粘回还原',
    '· 与推文 / bio 翻译共用同一套引擎，',
    '  设置里换引擎三处同时生效',
    'v1.9.58',
    '· profile 页 bio 也支持翻译：按钮挂在',
    '  bio 下方，缓存 key 为 bio:用户名',
    '· 切换用户自动重建，与推文翻译共用',
    '  引擎 / 缓存 / 译文块样式',
    'v1.9.57',
    '· 修复点「译」等很久：语言包未就绪时',
    '  不再死等几十 MB 下载，直接走 AI',
    '· 复用本地翻译实例，不再每次重建',
    '· 输出预算按原文长度估算（不再固定 1500）',
    '· 中转站转发 DeepSeek 也会关闭思考模式',
    'v1.9.56',
    '· 新增推文内联翻译：正文下方「🌐 译」',
    '  按钮，点一下才译，双语对照插在下方',
    '· 双通道引擎：Chrome 本地翻译优先，',
    '  不支持时用你配置的 AI；结果本地缓存',
    '· 设置页新增「推文翻译」：开关 / 引擎 /',
    '  目标语言（简繁英日韩）',
    'v1.9.55',
    '· 今发/昨发徽标悬停提示改自定义卡片',
    '  加粗标题 @handle + 标签左/数值右对齐',
    '· 去掉冗余粉丝数，口径降为底部脚注',
    'v1.9.54',
    '· X 榜单四个页签统一加上图标：',
    '  💬 话题 / 📈 增速 / 🔥 热贴 / 🌍 海外榜',
    '· 「海外」页签改名「海外榜」，设置页',
    '  与说明文案同步统一',
    'v1.9.53',
    '· X 榜单新增「🌍 海外榜」页签：英文',
    '  热推 + 中文机翻，可按分类与排序筛选',
    '· 切换「启用 X 榜单」后会立刻刷新',
    '  已打开的 X 页面，开关旁显示实时状态',
    'v1.9.52',
    '· 新增右栏「X 榜单」：话题榜 / 增速榜',
    '  / 热贴榜，可筛选分类与时间窗',
    '· 数据来自第三方公开只读榜单，',
    '  不请求 X API、不上传本机数据',
    '· 10 分钟缓存 + 失败回退；设置页可',
    '  开关、切来源、清空缓存',
    'v1.9.51',
    '· 自定义 AI 接口（自建代理 / OpenRouter /',
    '  本地 Ollama）保存时自动申请域名权限',
    '· 备份导出补全账号情报历史、面板布局',
    '  与媒体池；可导入手机精简版配置文本',
    '· 弹窗更新说明只展开最近 3 版，',
    '  完整历史移入 CHANGELOG.md',
    '· 横幅与社交预览图换成定稿图标；',
    '  新增桌面版商店上架材料 STORE.md',
    '· 新增桌面版运行时冒烟测试；',
    '  粘贴保留排版已真机确认生效',
    'v1.9.50',
    '· 页脚版权 @lostindream 可点击',
    '  在新标签打开 X 主页',
    'v1.9.49',
    '· 「全部设置」入口从左下角',
    '  移到弹窗右上角（关于页签',
    '  上方），页脚不再重复',
    '· 打开方式不变，仍是完整设置页',
    'v1.9.48',
    '· 弹窗「过滤」页签把「只看未关注」',
    '  移到最顶部，打开即见',
    '· 其余开关只改位置，功能与',
    '  设置完全不变',
    'v1.9.47',
    '· 弹窗「过滤」与「互关标记」',
    '  两个页签互换位置',
    '· 页签按 data-tab 关联面板，',
    '  默认页签与记忆均不变',
    'v1.9.46',
    '· 复制 X 长文后粘贴自动',
    '  保留换行分段（默认开）',
    '· 分享菜单可选「复制原文',
    '  （保留排版）」，默认关',
    '· 两项都在设置页 / 关于页',
    '  可单独关闭',
    'v1.9.45',
    '· 扩展图标换成火星橙红纹理',
    '  白 X 图标，工具栏 / 弹窗 /',
    '  设置页同步生效',
    'v1.9.44',
    '· AI 报错提示按状态码分类：',
    '  500 等服务端故障不再误报成',
    '  Key / 余额问题，并自动退避',
    '  重试最多 2 次',
    'v1.9.43',
    '· 时间线徽章「今发 / 昨发 / 评」',
    '  各段之间拉开间距，数字不再',
    '  挤在一起；设置页预览同步',
    'v1.9.42',
    '· 徽章悬停提示写明统计口径：',
    '  数字是「你刷到的」，不是该账号',
    '  全站发帖数；设置页 / 文档补手',
    '  动用高级搜索查全站发帖的方法',
    'v1.9.41',
    '· 时间线徽章加 📝 小图标，与流速',
    '  勋章的 emoji 前缀统一；今发改蓝',
    '  字、昨发改紫字加粗，两个数字一',
    '  眼可分；深色主题自动提亮紫色',
    'v1.9.40',
    '· 时间线徽章新增「昨发」：显示为',
    '  「今发 N 昨发 M」，一眼对比推友',
    '  今 / 昨两天的发帖量；与今日同口',
    '  径，设置页「时间线徽章」可关闭',
    'v1.9.39',
    '· 新增「只看未关注」：首页时间线',
    '  只保留未关注账号的推文，设置页',
    '  与弹窗过滤页签均可一键开关',
    'v1.9.38',
    '· 修复：上一版对回复弹窗的修复在',
    '  右侧抽屉式回复框下不生效——弹层',
    '  里被回复推文的 article 是可见的，',
    '  误判为「时间线未被遮挡」；现把',
    '  弹层（#layers）推文彻底排除出判',
    '  定与榜单，并补 inert 隐藏判定',
    'v1.9.37',
    '· 修复：点回复弹出回复框后，本页热',
    '  点被清成「本页还没有可排行的推',
    '  文」；弹窗遮挡期间沿用上一份榜',
    '  单，关闭后自动刷新',
    'v1.9.36',
    '· 修复：本页热点首条混入不在时间线',
    '  的幽灵推文，点击跳不过去、连线',
    '  画到屏幕外；进榜/跳转/连线三处',
    '  均过滤隐藏与零尺寸节点',
    'v1.9.35',
    '· 修复：流速勋章悬停卡里点赞/转推',
    '  /回复/书签显示为 —（X 精简响应只给',
    '  views 时互动数取不到）；counts 多源',
    '  取值 + DOM 互动按钮兜底补齐',
    'v1.9.34',
    '· 修复：时间线个别推文不显示流速勋章',
    '  的 bug（GraphQL 响应未带 views 字段',
    '  时改用 DOM 兜底读取浏览量，热榜',
    '  DOM 兜底同步修复）',
    'v1.9.33',
    '· 新增「账号情报」：',
    '  信息流 / 关注列表 / 粉丝列表每个账号',
    '  旁直接显示粉丝数徽标（按量级配色，',
    '  可附粉丝/关注比）',
    '· 质量标签：互关/关注了你/大V/高互动/',
    '  低活跃/疑似互粉号/新号/老号，各自',
    '  独立开关；列表里可淡化低质账号',
    '· 内容方向标签：按简介+推文判断博主',
    '  主要做什么（AI编程/智能体/AI视频…），',
    '  每种方向一种颜色，词典可在设置页自定义',
    '· 悬停详情卡：精确粉丝数/关注数/比/推文',
    '  数/注册时间/互动率/近 7 天粉丝变化',
    '· 后台设置页新增「账号情报」分组，',
    '  每项功能均可单独开关',
    '',
    'v1.9.32',
    '· 「今日活跃」面板复用本页热点骨架',
    '  全套骨架：标题栏拖动、贴边',
    '  隐藏（悬停展开）、四边拉伸、',
    '  › 贴边开关与 ✕ 关闭按钮，',
    '  UI 同款；设置页新增贴边开关',
    '',
    'v1.9.31',
    '· 面板 UI 全面重做：标题改',
    '  「本页热点」，去掉计数/折叠/底部',
    '  说明，新增 › 贴边开关按钮，底部',
    '  小条移进面板内，列表固定高度',
    '· 修复数据覆盖：引用推文/转推原文',
    '  现在也会入库；浏览量更新不再被',
    '  去重拦截 —— 榜单条数完整',
    '',
    'v1.9.30',
    '· 修复：↺ 返回 / ⚙ / ✕ 按钮点了没反应',
    '  （换 SVG 图标后点击落在 <path> 上，',
    '  委托读不到 data-act，改 closest 上溯）',
    '',
    'v1.9.29',
    '· 热榜数据管道全量重写：',
    '  速度下限 0.5h→0.1h（新帖不再被砍速），',
    '  API 截获为主 + DOM 兜底（analytics），',
    '  修复引用推文串号/负浏览量，',
    '  滚动 250ms + 每 2s 兜底刷新',
    '· 数字格式：16.3k/h（原 1.6w/h）',
    '· 新增「返回之前的滚动位置」按钮 ↺',
    '  （跳转榜单推文后出现）',
    '· 滚出屏幕的推文：按记忆坐标滚回 +',
    '  最多等 12s 重新连线',
    '',
    'v1.9.28',
    '· 「流速勋章」并入「流速榜」页签',
    '  （徽章阈值与样式 + 流速榜',
    '  详情两张卡片，含档位图例框）',
    '· 档位图标：🌱 正常 /',
    '  🚀 飙升 / 🔥 爆款（原 🚀🔥 对调）',
    '',
    'v1.9.27',
    '· 修复：回复/发帖弹窗一开本页热门',
    '  就整块消失（X 浮层路由不再误判',
    '  为「不在生效范围」，沿用底层页面）',
    '· 修复：弹窗勾选显示列后面板可能',
    '  不刷新（设置热更新各分支加异常',
    '  隔离，热榜刷新不再被拖累）',
    '· 热榜滚动条改为悬停浮现的 4px 细条',
    '',
    'v1.9.26',
    '· 新增「书签文件夹菜单」：悬停推文书签按钮',
    '  可勾选/取消各书签文件夹、查看已保存位置、',
    '  输入名字回车新建文件夹并保存（默认开）',
    '· 弹窗显示列改为拖拽握把排序，点文字也能勾选',
    '',
    'v1.9.25',
    '· 本页热门 / 今日活跃面板改暖沙奶油底',
    '· 弹窗新增「流速勋章」「流速榜」「关于」页签',
    '· 流速勋章阈值、徽章样式可调',
    '· 流速过滤：短推/长文双阈值 + 四种作用域',
    '· 内容屏蔽：强度 / 白名单 / 黑名单 / 自定义规则',
    '· 新增：复制为 Markdown、显示书签数、回车发送回复',
    '',
    'v1.9.24 弹窗改标签页布局，过滤页签一键开关',
    'v1.9.23 修热榜贴边误判与悬停闪屏'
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
    $('#qWeiboFwd').checked = s.weiboForward === true;
  }

  document.querySelectorAll('#qThemeSeg button').forEach((b) => {
    b.addEventListener('click', () => {
      applyPopupTheme(b.dataset.v);
      XAM.settings.saveSettings({ popupTheme: b.dataset.v }, flashSaved);
    });
  });
  [['qMutual', 'mutualTracker'], ['qBkFolders', 'bookmarkFolders'], ['qPasteFormat', 'pasteKeepFormat'], ['qBmCount', 'bookmarkCount'], ['qEnterReply', 'enterReply'], ['qWeiboFwd', 'weiboForward']].forEach(([id, key]) => {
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
  // 第十二轮 C：双向同步——设置页/面板齿轮改了整合面板设置，弹窗开着时
  // 即时回填（此前弹窗只有打开时读一次，设置页却能跟随弹窗，单向）。
  // 第二十六轮 B：由只回填整合面板页签扩到全页签——此前过滤/流速/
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
