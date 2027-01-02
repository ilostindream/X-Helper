/* X-Helper · 3-second toolbar popup controller (auto light/dark, zero deps) */
// 当前版本：'v0.0.1'（CHANGELOG / README 同步用）
(function () {
  'use strict';

  const t = (s) => {
    try {
      const f = typeof XAM !== 'undefined' && XAM.t;
      return f ? f(s) : s;
    } catch (e) {
      return s;
    }
  };

  const $ = (sel) => document.querySelector(sel);
  const DATA_KEY = 'xam_data_v1';

  let toastTimer = null;
  function flashToast(msg, isErr) {
    const el = $('#saveToast');
    if (!el) return;
    clearTimeout(toastTimer);
    el.textContent = msg || t('已保存 ✓');
    el.style.color = isErr ? '#ef4444' : '#10b981';
    toastTimer = setTimeout(() => { el.textContent = ''; }, 1600);
  }

  function safeSave(patch) {
    if (typeof XAM === 'undefined' || !XAM.settings || !XAM.settings.saveSettings) return;
    XAM.settings.saveSettings(patch, (_now, err) => {
      if (err) flashToast(typeof err === 'string' ? err : t('保存失败'), true);
      else flashToast(t('已保存 ✓'), false);
    });
  }

  // Manifest version
  const verEl = $('#qVer');
  try {
    if (verEl && chrome.runtime && chrome.runtime.getManifest) {
      verEl.textContent = chrome.runtime.getManifest().version || '0.0.1';
    }
  } catch (e) {}

  // Live identified count from local storage
  const statsEl = $('#stats');
  function paintStats() {
    if (!statsEl) return;
    try {
      chrome.storage.local.get(DATA_KEY, (res) => {
        const db = (res && res[DATA_KEY]) || {};
        const count = Object.keys(db.users || db || {}).length;
        statsEl.textContent = t('已识别 ') + count.toLocaleString() + t(' 人 · 数据存本机');
      });
    } catch (e) {
      statsEl.textContent = t('数据存本机');
    }
  }
  paintStats();

  // Map 6 high-frequency switches to settings keys
  const BINDINGS = [
    ['#qOnlyUnfollowed', 'onlyUnfollowed', false],
    ['#qHideAds', 'hideAds', false],
    ['#qRateFilter', 'rateFilter', false],
    ['#qShowHeat', 'showHeat', true],
    ['#qPanelEnabled', 'panelEnabled', true],
    ['#qXRank', 'xRankEnabled', false],
  ];

  function paintSettings(s) {
    if (!s) return;
    for (const [sel, key, def] of BINDINGS) {
      const el = $(sel);
      if (!el) continue;
      if (key === 'panelEnabled') {
        // 弹窗里这一项是整个动态速览面板的总开关：任一页签开着就算开
        el.checked = (typeof s.panelEnabled === 'boolean' ? s.panelEnabled : true) || (s.showRank !== false);
      } else {
        el.checked = typeof s[key] === 'boolean' ? s[key] : def;
      }
    }
  }

  if (typeof XAM !== 'undefined' && XAM.settings) {
    if (XAM.settings.loadSettings) XAM.settings.loadSettings(paintSettings);
    if (XAM.settings.onSettings) XAM.settings.onSettings(paintSettings);
  }

  for (const [sel, key] of BINDINGS) {
    const el = $(sel);
    if (!el) continue;
    el.addEventListener('change', () => {
      if (key === 'panelEnabled') {
        // 关掉就整个面板不显示（两个页签一起关），打开则两页签一起恢复
        safeSave({ panelEnabled: el.checked, showRank: el.checked });
      } else {
        safeSave({ [key]: el.checked });
      }
    });
  }

  // Bottom quick actions
  const openOpts = (hash) => {
    try {
      const url = chrome.runtime.getURL('src/options.html' + (hash || ''));
      chrome.tabs.create({ url });
    } catch (e) {
      window.open('options.html' + (hash || ''), '_blank', 'noopener');
    }
  };

  const btnOpts = $('#openOptions');
  if (btnOpts) btnOpts.addEventListener('click', () => openOpts(''));

  const btnMutual = $('#qOpenMutual');
  if (btnMutual) btnMutual.addEventListener('click', () => openOpts('#mutual'));

  const btnResetPos = $('#qRankResetPos');
  if (btnResetPos) {
    btnResetPos.addEventListener('click', () => {
      safeSave({ panelPos: null, rankPos: null });
      flashToast(t('已重置位置 ✓'), false);
    });
  }
})();
