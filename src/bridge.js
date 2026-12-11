/* X助手 —— 网站联动 · 页面会话层（v1.9.126 新增）
 *
 * 本文件注入 X 页面，只做两件「只有在登录会话里才能做」的事，供设置页经
 * chrome.tabs.sendMessage 指挥（xam_bridge_cmd），页面上不显示任何 UI：
 *  · analytics：站在本人主页上读粉丝/关注数，拼成每日快照 payload；
 *  · shadowban：用会话内的搜索建议与搜索接口给本人做限流自查，拼 payload。
 * 拼好的 payload 回给设置页，由设置页经 background 推给网站（令牌不在本层出现）。
 * 判定口径全在 bridge-core.js（PURE），本层只负责取数与发请求。
 * 推断不可靠的项目一律 unknown 并说明原因，不许装测过（见 core 的 ghostUnknown）。
 */
(() => {
  'use strict';
  const t = (s) => { try { const g = (typeof window !== 'undefined' && window) || (typeof globalThis !== 'undefined' && globalThis); const f = g && g.XAM && g.XAM.t; return f ? f(s) : s; } catch (e) { return s; } }; // i18n v1.9.127：实时查当前语言，未加载 i18n-core 时恒等回退
  if (window.__xamBridge) return;
  window.__xamBridge = true;
  const BC = window.XAM && window.XAM.BridgeCore;
  if (!BC) return;

  // X 网页端公开 bearer（与 inject.js 的兜底常量同一个，网页客户端公开使用，
  // 只配合本页登录态的 ct0 使用，不涉及任何账号密钥）。
  const WEB_BEARER = 'Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';
  const API_TIMEOUT = 20000;

  function selfHandle() {
    const S = (window.XAM.settings && window.XAM.settings.DEFAULTS) || {};
    const manual = String(S.selfHandle || '').trim().replace(/^@/, '');
    if (manual) return manual;
    const a = document.querySelector('a[data-testid="AppTabBar_Profile_Link"]');
    if (a) {
      const h = (a.getAttribute('href') || '').replace(/^\//, '').split(/[/?]/)[0];
      if (h) return h;
    }
    const btn = document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"]');
    if (btn) {
      const span = btn.querySelector('span');
      const t = span ? (span.textContent || '').trim() : '';
      if (t.charAt(0) === '@') return t.slice(1);
    }
    return '';
  }

  function ct0() {
    const m = document.cookie.match(/(?:^|;\s*)ct0=([^;]+)/);
    return m ? decodeURIComponent(m[1]) : '';
  }

  async function apiGet(path) {
    const ctl = new AbortController();
    const to = setTimeout(() => ctl.abort(), API_TIMEOUT);
    try {
      const r = await fetch('https://x.com' + path, {
        headers: { 'authorization': WEB_BEARER, 'x-csrf-token': ct0() },
        signal: ctl.signal
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } finally { clearTimeout(to); }
  }

  /* ---------- 账号快照：本人粉丝/关注精确数 ----------
   * v1.9.128 修复：主页锚点文本是缩写显示（≥1万只显示「1万」），
   * 旧版直接 parseXCount 记账，粉丝/关注双双记成 10000 的假精确值。
   * 现优先走会话内接口拿本人用户对象的精确计数；DOM 只作兜底，
   * 且兜底文本带缩写时拒绝生成快照（宁缺勿错，不污染趋势）。 */
  async function fetchExactCounts(handle) {
    const paths = [
      '/i/api/1.1/account/verify_credentials.json?skip_status=true&include_entities=false',
      '/i/api/1.1/users/show.json?screen_name=' + encodeURIComponent(handle)
    ];
    for (let i = 0; i < paths.length; i++) {
      try {
        const j = await apiGet(paths[i]);
        const sn = j && (j.screen_name || (j.legacy && j.legacy.screen_name) || (j.core && j.core.screen_name));
        if (sn && String(sn).toLowerCase() !== handle.toLowerCase()) continue;
        const c = BC.exactCountsFromUser(j);
        if (c) return c;
      } catch (e) { /* 换下一条接口 */ }
    }
    return null;
  }
  function countTextFromAnchor(a) {
    if (!a) return '';
    return String(a.textContent || '').trim().split(/\s+/)[0] || '';
  }
  function readProfileCountTexts(handle) {
    const fol = countTextFromAnchor(document.querySelector('a[href="/' + handle + '/following"]'));
    let fan = countTextFromAnchor(document.querySelector('a[href="/' + handle + '/followers"]'));
    if (!fan) fan = countTextFromAnchor(document.querySelector('a[href="/' + handle + '/verified_followers"]'));
    return { following: fol, followers: fan };
  }
  async function doAnalytics() { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    const handle = selfHandle();
    if (!handle) return { ok: false, error: t('没认出当前登录账号，请确认 X 已登录后重试') };
    const seg = String(location.pathname || '').split('/').filter(Boolean)[0] || '';
    if (seg.toLowerCase() !== handle.toLowerCase()) {
      return { ok: false, error: t('请先打开你自己的主页（x.com/') + handle + t('），停在主页上再点同步') };
    }
    let c = await fetchExactCounts(handle);
    if (!c) {
      const txt = readProfileCountTexts(handle);
      if (!txt.followers || !txt.following) {
        return { ok: false, error: t('主页上的粉丝/关注数没读到，请等页面加载完再试') };
      }
      if (BC.isAbbreviatedCount(txt.followers) || BC.isAbbreviatedCount(txt.following)) {
        return { ok: false, error: t('主页上显示的是缩写数字（如「1万」），接口也没拿到精确数，为避免记错账本次不生成快照，请稍后重试') };
      }
      const fan = BC.parseXCount(txt.followers);
      const fol = BC.parseXCount(txt.following);
      if (fan == null || fol == null) {
        return { ok: false, error: t('主页上的粉丝/关注数没读到，请等页面加载完再试') };
      }
      c = { followers: fan, following: fol };
    }
    const payload = BC.buildAnalyticsPayload(handle, BC.localDateStr(Date.now()), c.followers, c.following);
    if (!payload) return { ok: false, error: t('快照数据不完整，没能生成同步内容') };
    return { ok: true, payload: payload };
  }

  /* ---------- 限流自查：只查本人，会话内推断 ---------- */
  async function doShadowban() { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    const handle = selfHandle();
    if (!handle) return { ok: false, error: t('没认出当前登录账号，请确认 X 已登录后重试') };
    let suggestion, search;
    try {
      const j = await apiGet('/i/api/1.1/search/typeahead.json?q=' + encodeURIComponent(handle) +
        '&src=search_box&result_type=users&count=10');
      suggestion = BC.judgeTypeahead(j, handle);
    } catch (e) {
      suggestion = { status: 'unknown', msg: t('搜索建议接口请求失败（') + String((e && e.message) || e) + t('），无法判断') };
    }
    try {
      const j = await apiGet('/i/api/2/search/adaptive.json?q=' + encodeURIComponent('from:' + handle) +
        '&tweet_search_mode=live&count=5&query_source=typed_query&pc=1&spelling_corrections=0');
      search = BC.judgeSearchAdaptive(j, handle);
    } catch (e) {
      search = { status: 'unknown', msg: t('搜索接口请求失败（') + String((e && e.message) || e) + t('），无法判断') };
    }
    const payload = BC.buildShadowbanPayload(handle, {
      search: search, ghost: BC.ghostUnknown(), search_suggestion: suggestion
    }, Date.now());
    if (!payload) return { ok: false, error: t('自查结果不完整，没能生成同步内容') };
    return { ok: true, payload: payload };
  }

  /* ---------- 设置页指令 ---------- */
  try {
    chrome.runtime.onMessage.addListener((msg, sender, reply) => {
      if (!msg || msg.type !== 'xam_bridge_cmd') return;
      if (msg.cmd === 'ping') {
        if (reply) reply({ ok: true, path: String(location.pathname || '') });
        return;
      }
      if (msg.cmd === 'analytics') {
        doAnalytics().then((r) => { if (reply) reply(r); })
          .catch((e) => { if (reply) reply({ ok: false, error: String((e && e.message) || e) }); });
        return true;
      }
      if (msg.cmd === 'shadowban') {
        doShadowban().then((r) => { if (reply) reply(r); })
          .catch((e) => { if (reply) reply({ ok: false, error: String((e && e.message) || e) }); });
        return true;
      }
    });
  } catch (e) {}
})();
