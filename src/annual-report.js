/* 对齐 XGuru 0.1.29 src/store/annual-report/index.js：照搬为基线，命名空间 XP→XAM、品牌换 X助手；与原版的偏离点见文件内注，勿整文件覆盖。 */
/*
 * 2026 年度数据报告插件入口：
 * 通过 window.XAM.panelTools 自动装配到主面板生命周期，零改动 main.js 与开源公共模块。
 */
(function (root) {
  'use strict';

  const DATA = () => (root.XAM && root.XAM.annualReportData) || null /* 依赖由 manifest 顺序装配，Node 单测须先装配 global.XAM */;
  const PEEK = () => (root.XAM && root.XAM.annualReportPeek) || null /* 依赖由 manifest 顺序装配，Node 单测须先装配 global.XAM */;
  const MODAL = () => (root.XAM && root.XAM.annualReportModal) || null /* 依赖由 manifest 顺序装配，Node 单测须先装配 global.XAM */;

  function create(api) {
    let peekCtrl = null;
    const dismissedKeys = new Set();
    const checkedKeys = new Set();
    let latestModel = null;
    let rowWrap = null;
    let entryBtn = null;
    let rowObserver = null;
    let observedParent = null;
    let syncingRow = false;
    let lastResizeBound = false;

    const dismissKey = (handle, year) => `annualPeekDismiss:${String(handle || 'x').toLowerCase()}:${year}`;

    const BANNER_CSS = `
      .ar-banner-row {
        display: flex;
        align-items: stretch;
        gap: 6px;
        margin: 6px 11px 8px;
        flex: none;
      }
      .ar-panel-entry {
        flex: 1 1 0;
        min-width: 0;
        min-height: 42px;
        margin: 0;
        padding: 0 12px 0 9px;
        border-radius: 9px;
        display: flex;
        align-items: center;
        justify-content: flex-start;
        gap: 6px;
        background: linear-gradient(100deg, #e6f4ff, #f2f9ff 48%, #dff1ff);
        color: #0c1829;
        font-size: 12px;
        font-weight: 500;
        cursor: pointer;
        border: 0;
        box-sizing: border-box;
        white-space: nowrap;
        overflow: hidden;
      }
      .dark .ar-panel-entry {
        background: #17314b;
        color: #f3f7ff;
        border: 0;
      }
      .ar-panel-entry:hover { filter: brightness(.97); }
      .dark .ar-panel-entry:hover { filter: brightness(1.08); }
      .ar-entry-ic {
        width: 22px;
        height: 22px;
        flex: none;
        display: block;
      }
      .ar-entry-main {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        min-width: 0;
        overflow: hidden;
      }
      .ar-entry-yr {
        font-weight: 700;
        color: #0089ed;
        flex: none;
      }
      .dark .ar-entry-yr { color: #59baff; }
      .ar-entry-lbl-full,
      .ar-entry-lbl-short {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .ar-entry-lbl-short { display: none; }
      .ar-entry-action {
        margin-left: auto;
        display: inline-flex;
        align-items: center;
        gap: 1px;
        color: #0089ed;
        font-size: 12px;
        font-weight: 500;
        flex: none;
      }
      .dark .ar-entry-action { color: #59baff; }
      .ar-entry-arrow {
        display: block;
        width: 13px;
        height: 13px;
        flex: none;
      }

      .ar-banner-row.ar-split { gap: 5px; }
      .ar-banner-row.ar-split .st-entry {
        flex: 1 1 0;
        min-width: 0;
        margin: 0 !important;
        padding: 0 6px;
        min-height: 40px;
        justify-content: center;
        gap: 3.5px;
        font-size: 10.5px;
        letter-spacing: -0.01em;
        white-space: nowrap;
        overflow: hidden;
        box-sizing: border-box;
      }
      .ar-banner-row.ar-split .st-entry > svg {
        width: 15px;
        height: 15px;
        flex: none;
      }
      .ar-banner-row.ar-split .st-entry.active > svg,
      .ar-banner-row.ar-split .st-entry.is-active > svg {
        width: 15px;
        height: 15px;
      }
      .ar-banner-row.ar-split .st-entry .st-spirit {
        width: 22px;
        height: 24px;
        flex: none;
      }
      .ar-banner-row.ar-split .st-entry .st-action {
        margin-left: 0;
        font-size: 0;
        gap: 0;
        flex: none;
      }
      .ar-banner-row.ar-split .st-entry .st-action svg {
        width: 11px;
        height: 11px;
      }
      .ar-banner-row.ar-split .st-entry.has-dot .st-action:after,
      .ar-banner-row.ar-split .st-entry.ready .st-action:after {
        right: -2px;
        top: -3px;
      }
      .ar-banner-row.ar-split .ar-panel-entry {
        flex: 1 1 0;
        min-height: 40px;
        justify-content: center;
        padding: 0 6px;
        gap: 3.5px;
        font-size: 10.5px;
        letter-spacing: -0.01em;
      }
      .ar-banner-row.ar-split .ar-entry-ic { width: 15px; height: 15px; }
      .ar-banner-row.ar-split .ar-entry-main { gap: 2.5px; }
      .ar-banner-row.ar-split .ar-entry-action { margin-left: 0; }
      .ar-banner-row.ar-split .ar-entry-arrow { width: 11px; height: 11px; }
      .ar-banner-row.ar-split .ar-entry-lbl-full { display: none; }
      .ar-banner-row.ar-split .ar-entry-lbl-short { display: inline; }
      .ar-banner-row.ar-split .ar-entry-act-txt { display: none; }
      @media (min-width: 344px) {
        .ar-banner-row.ar-split .st-entry.zh,
        .ar-banner-row.ar-split .ar-panel-entry { font-size: 11.5px; }
      }
    `;

    const parentOf = (n) => n && (n.parentElement || n.parentNode);

    function syncBannerRow(shadow, tabs) {
      if (syncingRow || !shadow || !rowWrap || !shadow.contains(rowWrap)) return;
      syncingRow = true;
      try {
        const tabsParent = parentOf(tabs);
        const nextEl = tabs.nextElementSibling || (tabsParent?.children ? tabsParent.children[tabsParent.children.indexOf(tabs) + 1] : null);
        if (tabs && tabsParent && nextEl !== rowWrap) {
          tabs.after(rowWrap);
        }
        const stEntry = shadow.querySelector('.st-entry');
        if (stEntry) {
          const first = rowWrap.firstElementChild || rowWrap.children?.[0] || rowWrap.firstChild;
          if (parentOf(stEntry) !== rowWrap || first !== stEntry) {
            rowWrap.prepend(stEntry);
          }
          if (entryBtn && parentOf(entryBtn) !== rowWrap) {
            rowWrap.appendChild(entryBtn);
          }
          rowWrap.classList.toggle('ar-split', true);
        } else {
          if (entryBtn && parentOf(entryBtn) !== rowWrap) {
            rowWrap.appendChild(entryBtn);
          }
          rowWrap.classList.toggle('ar-split', false);
        }
      } finally {
        syncingRow = false;
      }
    }

    function teardownEntryRow() {
      rowObserver?.disconnect();
      rowObserver = null;
      observedParent = null;
      if (rowWrap) {
        const stEntry = rowWrap.querySelector?.('.st-entry');
        const rowParent = parentOf(rowWrap);
        if (stEntry && rowParent) {
          rowParent.insertBefore(stEntry, rowWrap);
        }
        rowWrap.remove();
        rowWrap = null;
      }
      entryBtn?.remove();
      entryBtn = null;
    }

    function ensureEntryRow(shadow, lang, year, onOpen) {
      if (!shadow) return;
      const tabs = shadow.querySelector('.panel-tabs, .xwb-tabs');
      const meActive = tabs && tabs.querySelector('[data-v="me"].on, [data-tab="me"].on');
      if (!tabs || !meActive) {
        teardownEntryRow();
        return;
      }

      let style = shadow.getElementById?.('xam-annual-entry-css') || shadow.querySelector('#xam-annual-entry-css');
      if (!style) {
        style = document.createElement('style');
        style.id = 'xam-annual-entry-css';
        style.textContent = BANNER_CSS;
        shadow.appendChild(style);
      }

      if (!rowWrap || !shadow.contains(rowWrap)) {
        rowWrap = document.createElement('div');
        rowWrap.className = 'ar-banner-row';
        rowWrap.setAttribute('data-ar-banner-row', '1');
        tabs.after(rowWrap);
      }

      if (!entryBtn || !shadow.contains(entryBtn) || parentOf(entryBtn) !== rowWrap) {
        entryBtn?.remove();
        entryBtn = document.createElement('button');
        entryBtn.type = 'button';
        entryBtn.className = 'ar-panel-entry';
        entryBtn.setAttribute('data-ar-entry', '1');
        entryBtn.addEventListener('click', () => onOpen());
        rowWrap.appendChild(entryBtn);
      }

      const fullLbl = lang === 'en' ? 'X Year in Review' : '年度数据报告';
      const shortLbl = lang === 'en' ? 'Wrap' : '年度报告';
      const actLbl = lang === 'en' ? 'Get Wrap' : '领取报告';
      entryBtn.innerHTML = `
        <svg class="ar-entry-ic" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#1d9bf0"/>
          <path d="M12 6.4l1.45 4.15L17.6 12l-4.15 1.45L12 17.6l-1.45-4.15L6.4 12l4.15-1.45z" fill="#fff"/>
        </svg>
        <span class="ar-entry-main">
          <span class="ar-entry-yr">${year}</span>
          <span class="ar-entry-lbl-full">${fullLbl}</span>
          <span class="ar-entry-lbl-short">${shortLbl}</span>
        </span>
        <span class="ar-entry-action">
          <span class="ar-entry-act-txt">${actLbl}</span>
          <svg class="ar-entry-arrow" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3.5L10.5 8 6 12.5"/></svg>
        </span>
      `;

      syncBannerRow(shadow, tabs);

      const tabsParent = parentOf(tabs);
      if (typeof MutationObserver === 'function' && tabsParent && observedParent !== tabsParent) {
        rowObserver?.disconnect();
        observedParent = tabsParent;
        rowObserver = new MutationObserver(() => syncBannerRow(shadow, tabs));
        rowObserver.observe(observedParent, { childList: true });
        rowObserver.observe(rowWrap, { childList: true });
      }
    }

    function openReport() {
      const cur = api.current();
      const D = DATA();
      const M = MODAL();
      if (!cur?.acct || !M) return;
      const stats = D.collectAnnualData(cur.acct, latestModel || {}, Date.now());
      peekCtrl?.hide();
      M.open(cur.acct, latestModel || {}, {
        stats,
        dark: api.isDark(),
        proActive: Boolean(api.membership?.active?.() || cur.settings?.proActive),
        membership: api.membership,
        valid: () => (typeof api.valid === 'function' ? api.valid(cur.acct?.handle) : true),
        onClose: () => {
          api.refresh?.();
        },
      });
    }

    function onReposition() {
      const cur = api.current();
      const host = cur?.shadow?.host;
      if (host) peekCtrl?.reposition(host);
    }

    function paint(model) {
      latestModel = model;
      const cur = api.current();
      const { acct, settings, shadow, ui } = cur || {};
      if (!acct || !shadow || !ui) return;

      const D = DATA();
      const eligible = D && typeof D.canShowAnnualReport === 'function'
        ? D.canShowAnnualReport(acct, model, model?.now)
        : !model?.analyticsLocked;
      if (!eligible) {
        teardownEntryRow();
        peekCtrl?.hide();
        return;
      }

      const lang = model?.lang === 'en' ? 'en' : 'zh';
      const year = D?.reportYear ? D.reportYear(model) : String(new Date(model?.now || Date.now()).getUTCFullYear()); // 商店版 0.1.31 annual-report/index.js DATA().reportYear，D 缺席回退旧口径防崩
      ensureEntryRow(shadow, lang, year, openReport);

      if (!lastResizeBound && typeof root.addEventListener === 'function') {
        lastResizeBound = true;
        root.addEventListener('resize', onReposition);
        root.addEventListener('scroll', onReposition, true);
      }

      const P = PEEK();
      if (!P) return;
      if (!peekCtrl) {
        peekCtrl = P.createController({
          onOpen: openReport,
          onDismiss: () => {
            const curAcct = api.current()?.acct;
            const curYr = DATA()?.reportYear ? DATA().reportYear(latestModel) : String(new Date(latestModel?.now || Date.now()).getUTCFullYear());
            const dk = dismissKey(curAcct?.handle, curYr);
            dismissedKeys.add(dk);
            checkedKeys.add(dk);
            peekCtrl?.hide();
            try {
              chrome.storage?.local?.set({ [dk]: true }).catch(() => {});
            } catch (_) {}
          },
        });
      }

      const dk = dismissKey(acct.handle, year);
      const M = MODAL();
      const modalOpen = Boolean(M && M.isOpen());
      const meTab = !settings?.panelTab || settings.panelTab === 'me';
      const busy = typeof api.busy === 'function' ? api.busy() : false;
      const canShow = Boolean(
        !dismissedKeys.has(dk) &&
        !ui.collapsed &&
        !ui.showSettings &&
        !ui.showPro &&
        !ui.onboardModal &&
        !ui.celebrateModal &&
        !modalOpen &&
        !busy &&
        meTab &&
        (typeof document === 'undefined' || !document.hidden)
      );

      if (!canShow) {
        peekCtrl.hide();
        return;
      }

      // 异步检查本地是否曾经收起过年度报告探出挂件（每个账号年度仅查一次）
      if (!checkedKeys.has(dk)) {
        checkedKeys.add(dk);
        try {
          chrome.storage?.local?.get?.([dk]).then((res) => {
            if (res && res[dk]) {
              dismissedKeys.add(dk);
              peekCtrl?.hide();
            }
          }).catch(() => {});
        } catch (_) {}
      }

      const hostEl = shadow.host;
      const pill = lang === 'en' ? 'Get Wrap' : '点击生成';
      peekCtrl.sync({
        visible: true,
        dark: api.isDark(),
        lang,
        year,
        pill,
        hostEl,
      });
    }

    function hide() {
      peekCtrl?.hide();
      teardownEntryRow();
    }

    function posted() {}

    function showing() {
      const M = MODAL();
      return Boolean(M && M.isOpen());
    }

    return { paint, hide, posted, showing };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { create };
  else (root.XAM.panelTools ||= []).push(create);
})(typeof globalThis !== 'undefined' ? globalThis : this);
