/* X助手 —— 网站联动 · 纯逻辑层（v1.9.126 新增）
 *
 * 把插件在本地算得出、网站自己拿不到的三类数据，推给 X-Helper 工作台
 * （https://xhelper.pages.dev）：回关结果 / 限流自查 / 账号每日快照。
 * 网站侧接口与 payload 形状已冻结（见 x-helper 仓库 FEATURES.md 的桥 schema），
 * 本文件只负责「形状映射与判定」这类纯函数，options 页与 bridge.js 共用；
 * 真正的网络请求统一经 background 的 xam_bridge_* 处理（令牌只存本地、只在
 * background 里进 Authorization 头，任何地方都不打印令牌）。
 */
(function () {
  'use strict';
  window.XAM = window.XAM || {};

  /* PURE:BEGIN */
  function t(s) { try { var f = (typeof window !== 'undefined' && window && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } } // i18n v1.9.127：PURE 区内防御式 t，未加载 i18n-core 时恒等回退
  const BRIDGE_BASE = 'https://xhelper.pages.dev';
  const PAIR_PATH = '/api/bridge/pair/approve';
  const PUSH_PATH = '/api/bridge/push';
  const BRIDGE_KINDS = ['followback', 'shadowban', 'analytics'];
  const NOTBACK_CAP = 10000;
  const capG = (s, n) => { const T = (typeof window !== 'undefined' ? window : globalThis).XAM && (typeof window !== 'undefined' ? window : globalThis).XAM.Text; if (T && T.capGraphemes) return T.capGraphemes(s, n); const str = String(s == null ? '' : s); return str.length <= n ? str : [...str].slice(0, n).join(''); }; // 第十六轮 A：封顶按字素簇，slice 劈 emoji/ZWJ 留 �   // 与网站侧冻结 schema 的上限一致

  // 网站生成的配对码：32 字符的一次性 state（^[A-Za-z0-9_-]{32,128}$）
  function isValidState(s) {
    return typeof s === 'string' && /^[A-Za-z0-9_-]{32,128}$/.test(s.trim());
  }

  // 关系梳理状态（xam_mutual_v1 的整包）→ followback payload。
  // 没跑过检测（lastScanAt 为 0 或两份名单都空）返回 null，调用方据此提示，不许硬推。
  // 计数优先用 diag 里 X 报告的总数（名单被截断时它才是账号的真实规模），
  // 没有 diag 时退回本地名单长度；互关数与未回关名单都按本地名单现算，口径与关系梳理页一致。
  function buildFollowbackPayload(st, fallbackHandle) {
    if (!st || typeof st !== 'object') return null;
    if (!st.lastScanAt) return null;
    const fol = st.following && typeof st.following === 'object' ? Object.keys(st.following).map((k) => st.following[k]) : [];
    const fan = st.followers && typeof st.followers === 'object' ? Object.keys(st.followers).map((k) => st.followers[k]) : [];
    if (!fol.length && !fan.length) return null;
    const handle = (typeof st.me === 'string' ? st.me : typeof fallbackHandle === 'string' ? fallbackHandle : '').replace(/^@/, '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 15);
    if (!handle) return null;
    const diag = st.diag && typeof st.diag === 'object' ? st.diag : {};
    const finC = (v) => Number.isFinite(Number(v)) ? Math.min(1e9, Math.max(0, Math.round(Number(v)))) : 0;
    const folTotal = finC(diag.folTotal);
    const fanTotal = finC(diag.fanTotal);
    let mutual = 0;
    const notback = [];
    for (let i = 0; i < fol.length; i++) {
      const u = fol[i];
      if (!u) continue;
      if (u.followedBy === true) mutual++;
      else if (u.followedBy === false) {
        // 明确未回关才算；followedBy 读不到（null）不猜，与关系梳理分类口径一致
        const h = (typeof u.handle === 'string' ? u.handle : '').replace(/^@/, '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 15);
        if (!h) continue;
        if (notback.length < NOTBACK_CAP) notback.push({ handle: h, name: capG(typeof u.name === 'string' ? u.name : '', 80), avatar_url: (typeof u.avatar === 'string' ? u.avatar : '').slice(0, 500) });
      }
    }
    return {
      handle: handle,
      checked_at: Number.isFinite(Number(st.lastScanAt)) ? Number(st.lastScanAt) : 0,
      following_count: folTotal > 0 ? folTotal : fol.length,
      followers_count: fanTotal > 0 ? fanTotal : fan.length,
      mutual_count: mutual,
      not_following_back: notback.slice(0, NOTBACK_CAP)
    };
  }

  // 本地日期 YYYY-MM-DD（快照按用户本地日界记账，与网站侧 date 字段口径一致）
  function localDateStr(ts) {
    // 第十五轮 A：秒级漂移换毫秒，此前快照日期记成 1970 年。
    const ms = typeof ts === 'number' && ts >= 1e9 && ts < 1e11 ? ts * 1000 : ts;
    const d = new Date(typeof ms === 'number' ? ms : Date.now());
    if (isNaN(d.getTime())) return '';
    const p = (n) => (n < 10 ? '0' + n : String(n));
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  // analytics payload：数字必须是有限非负数，否则返回 null（不许拿猜的数冒充快照）
  function buildAnalyticsPayload(handle, dateStr, followers, following) {
    const h = (typeof handle === 'string' ? handle : '').replace(/^@/, '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 15);
    if (!h) return null;
    const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ''));
    if (!dm) return null;
    const dt = new Date(Date.UTC(+dm[1], +dm[2] - 1, +dm[3]));
    if (dt.getUTCFullYear() !== +dm[1] || dt.getUTCMonth() !== +dm[2] - 1 || dt.getUTCDate() !== +dm[3]) return null;
    const f1 = Number(followers), f2 = Number(following);
    if (!isFinite(f1) || !isFinite(f2) || f1 < 0 || f2 < 0 || f1 > 1e9 || f2 > 1e9) return null;
    return { handle: h, date: String(dateStr), followers: Math.round(f1), following: Math.round(f2) };
  }

  // X 页面上的计数文本 → 整数：「1,234」「1.2万」「3.4K」「1.5M」「2亿」。
  // 读不懂返回 null，调用方据此报「没读到」，绝不猜成 0。
  function parseXCount(text) {
    let s = String(text == null ? '' : text).trim().replace(/[\s\u00a0\u202f]/g, '');
    // 尾随「+」（10万+）是下限显示：数值按字面读，精确性由
    // isAbbreviatedCount 判定（第十四轮 B：旧版读成 null 且不算缩写，
    // 快照兜底报「没读到」而非「缩写不记账」）。
    if (/\+$/.test(s)) s = s.slice(0, -1);
    // locale：12.345 千分位点、1,2万 小数逗号、1,234 千分位逗号
    const core = s.replace(/[万萬亿億천만억KkMmBb]$/, ''); // 商店版 core/parse.js parseCount 单位集含繁体萬；第二十九轮 B 扩韩语 천만억
    if (/^\d{1,3}(\.\d{3})+$/.test(core)) s = s.replace(/\./g, '');
    else if (/^\d{1,3}(,\d{3})+$/.test(core)) s = s.replace(/,/g, '');
    else if (/^\d+,\d+$/.test(core)) s = s.replace(',', '.');
    else s = s.replace(/[,，]/g, '');
    if (!s) return null;
    let mult = 1;
    const last = s.charAt(s.length - 1);
    if (last === '万' || last === '萬' || last === '만') { mult = 1e4; s = s.slice(0, -1); }
    else if (last === '亿' || last === '億' || last === '억') { mult = 1e8; s = s.slice(0, -1); }
    else if (last === 'K' || last === 'k' || last === '천') { mult = 1e3; s = s.slice(0, -1); }
    else if (last === 'M' || last === 'm') { mult = 1e6; s = s.slice(0, -1); }
    else if (last === 'B' || last === 'b') { mult = 1e9; s = s.slice(0, -1); }
    if (!/^\d+(\.\d+)?$/.test(s)) return null;
    const n = parseFloat(s) * mult;
    return isFinite(n) ? Math.round(n) : null;
  }

  // 计数文本是不是缩写显示（「1万」「1.2万」「3.4K」）：缩写不是精确值，
  // 拿它记每日快照会记出整千/整万的假精确数（v1.9.128 修复的根因），
  // 快照兜底读 DOM 时命中缩写必须拒绝生成，而不是 parseXCount 硬转。
  function isAbbreviatedCount(text) {
    const s = String(text == null ? '' : text).trim().replace(/[,，\s]/g, '');
    // 尾随「+」（10万+）同为非精确显示，快照兜底必须拒绝（第十四轮 B）
    return /\+$/.test(s) || /[万萬亿億천만억KkMmBb]$/.test(s);
  }

  // 接口用户对象 → 精确粉丝/关注数。认三种形状，口径与 inject.js followersOf 一致：
  // GraphQL 新版 relationship_counts.{followers,following}；
  // GraphQL legacy.{followers_count,friends_count}；v1.1 扁平 followers_count/friends_count。
  // 任一数缺失/非有限/为负返回 null（不许拿半份数据拼快照）。
  function exactCountsFromUser(u) {
    if (!u || typeof u !== 'object') return null;
    if (u.__typename === 'UserWithVisibilityResults' && u.user) u = u.user;
    const rc = (u.relationship_counts && typeof u.relationship_counts === 'object') ? u.relationship_counts : {};
    const l = (u.legacy && typeof u.legacy === 'object') ? u.legacy : {};
    const pick = (a, b, c) => (typeof a === 'number' ? a : (typeof b === 'number' ? b : (typeof c === 'number' ? c : null)));
    const followers = pick(rc.followers, l.followers_count, u.followers_count);
    const following = pick(rc.following, l.friends_count, u.friends_count);
    if (followers == null || following == null) return null;
    if (!isFinite(followers) || !isFinite(following) || followers < 0 || following < 0) return null;
    return { followers: Math.round(followers), following: Math.round(following) };
  }

  // 搜索建议（typeahead）判定：本人在结果里 = ok；接口正常但没出现 = warn
  // （近似判断：也可能只是账号太小排不上来，文案必须把这层不确定性说清）；
  // 返回结构不对/带 errors 且未命中 = unknown，不拿错误响应当「没搜到」。
  // 第二十四轮 C：handle 先验形状（空 handle 曾与空 screen_name 误命中 ok）。
  function judgeHandle(handle) {
    const h = String(handle || '').replace(/^@/, '').toLowerCase();
    return /^[a-z0-9_]{1,15}$/.test(h) ? h : '';
  }
  function judgeTypeahead(json, handle) {
    const h = judgeHandle(handle);
    if (!h || !json || typeof json !== 'object' || !Array.isArray(json.users)) {
      return { status: 'unknown', code: 'unparseable', msg: t('搜索建议接口没有返回可用结果，无法判断') };
    }
    const hit = json.users.some((u) => u && typeof u.screen_name === 'string' &&
      u.screen_name.toLowerCase() === h);
    if (hit) return { status: 'ok', msg: t('在搜索建议里能找到这个账号') };
    if (Array.isArray(json.errors) && json.errors.length) {
      return { status: 'unknown', code: 'unparseable', msg: t('搜索建议接口没有返回可用结果，无法判断') };
    }
    return { status: 'warn', msg: t('搜索第一页没找到该账号，可能是搜索建议封禁，也可能是账号太小排不上来（近似判断）') };
  }

  // 搜索判定（adaptive.json 查 from:本人）：确认搜到本人原创推文 = ok；
  // 其余情况一律 unknown —— 搜不到可能是没有近期原创推文、接口改版或被限流，
  // 本机推断分不清，不许据此下「被搜索封禁」的结论。
  // 第二十四轮 C 解析边界：globalObjects 含被引用/被回复的嵌入推文，只认
  // timeline 结果条目引用的推文 id；回复/转推不算原创收录；无 timeline
  // 或条目 id 抽不出 = 结构无法解析（unknown），不拿嵌入对象冒充搜到。
  function adaptiveEntryTweetIds(timeline) {
    const ids = new Set();
    let budget = 20000;
    const walk = (node, depth) => {
      if (!node || typeof node !== 'object' || depth > 24 || budget-- <= 0) return;
      if (Array.isArray(node)) { for (const v of node) walk(v, depth + 1); return; }
      for (const key of Object.keys(node)) {
        const v = node[key];
        if (key === 'entryId' && typeof v === 'string') {
          const m = /(?:^|[-_])t(?:weet)?[-_](\d{1,25})$/i.exec(v) ||
            /^tweet[-_](\d{1,25})$/i.exec(v);
          if (m) ids.add(m[1]);
        } else if (key === 'tweet' && v && typeof v === 'object') {
          const id = typeof v.id_str === 'string' ? v.id_str
            : typeof v.id === 'string' ? v.id : '';
          if (/^\d{1,25}$/.test(id)) ids.add(id);
        }
        if (v && typeof v === 'object') walk(v, depth + 1);
      }
    };
    walk(timeline, 0);
    return ids;
  }
  function judgeSearchAdaptive(json, handle) {
    const h = judgeHandle(handle);
    const go = json && typeof json === 'object' ? json.globalObjects : null;
    if (!h || !go || typeof go !== 'object' || Array.isArray(go) ||
        !go.tweets || typeof go.tweets !== 'object' || Array.isArray(go.tweets) ||
        !go.users || typeof go.users !== 'object' || Array.isArray(go.users) ||
        !json.timeline || typeof json.timeline !== 'object') {
      return { status: 'unknown', code: 'unparseable', msg: t('搜索接口返回结构无法解析，无法判断') };
    }
    const entryIds = adaptiveEntryTweetIds(json.timeline);
    const tweetIds = Object.keys(go.tweets);
    if (tweetIds.length && !entryIds.size) {
      return { status: 'unknown', code: 'unparseable', msg: t('搜索接口返回结构无法解析，无法判断') };
    }
    const mineIds = {};
    Object.keys(go.users).forEach((id) => {
      const u = go.users[id];
      if (u && typeof u.screen_name === 'string' && u.screen_name.toLowerCase() === h) mineIds[id] = 1;
    });
    for (const id of entryIds) {
      const tw = go.tweets[id];
      if (!tw || typeof tw !== 'object') continue;
      const authorId = typeof tw.user_id_str === 'string' && tw.user_id_str
        ? tw.user_id_str : String(tw.user_id || '');
      if (!mineIds[authorId]) continue;
      // 回复/转推能被搜到不等于原创帖收录，不下 ok 结论
      if (tw.in_reply_to_status_id_str || tw.in_reply_to_status_id ||
          tw.retweeted_status_id_str || tw.retweeted_status ||
          (typeof tw.full_text === 'string' && /^RT\s+@/i.test(tw.full_text))) continue;
      return { status: 'ok', tweetId: id, msg: t('最近的原创推文能被搜索找到') };
    }
    if (!entryIds.size) return { status: 'unknown', code: 'empty', msg: t('搜索没有返回任何推文（可能近期没有原创推文），无法判断') };
    return { status: 'unknown', code: 'not_confirmed', msg: t('搜索有结果，但没确认到本人的原创推文，无法判断') };
  }

  // 回复降权（ghost）：要在别人的回复串里逐条核对本人的回复是否可见，
  // 会话内没有可靠推断办法，固定 unknown 并说明原因，不许装测过。
  function ghostUnknown() {
    return { status: 'unknown', msg: t('回复降权需要在他人推文的回复串里逐条核对，会话内无法可靠推断，本次未做判定') };
  }

  function buildShadowbanPayload(handle, tests, now) {
    const h = (typeof handle === 'string' ? handle : '').replace(/^@/, '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 15);
    if (!h || !tests || typeof tests !== 'object') return null;
    const norm = (t) => {
      const s = t && typeof t === 'object' ? String(t.status || '') : '';
      return {
        status: ['ok', 'ban', 'warn', 'unknown'].indexOf(s) >= 0 ? s : 'unknown',
        msg: (t && typeof t.msg === 'string' ? t.msg : '').slice(0, 200)
      };
    };
    return {
      handle: h,
      checked_at: Number.isFinite(Number(now)) && Number(now) > 0 ? Number(now) : Date.now(),
      tests: {
        search: norm(tests.search),
        ghost: norm(tests.ghost),
        search_suggestion: norm(tests.search_suggestion)
      }
    };
  }

  // 配对接口的 HTTP 状态 → 给用户看的话。配对码只能用一次、15 分钟过期，
  // 网站侧语义：410 过期、409 已被用过、404 不存在。
  function pairErrorFor(status, error) {
    if (error === 'permission') return t('尚未授权访问 xhelper.pages.dev：请再点一次「配对」并允许站点访问');
    if (status === 410) return t('配对码已过期（15 分钟有效），请回网站重新生成一个');
    if (status === 409) return t('这个配对码已经被用过了，请回网站重新生成一个');
    if (status === 404) return t('配对码不对，请核对后重试');
    if (status === 400) return t('配对码格式不对，请从网站完整复制');
    if (status === 429) return t('配对请求太频繁被限流：稍等片刻再点「配对」，不要连续点击');
    if (status >= 500) return t('网站服务端临时故障，配对没完成：稍后再点「配对」重试');
    if (!status) return t('连不上网站，请检查网络后重试');
    return t('配对失败：请核对配对码后稍后再试'); // 第十七轮 B：不裸露状态码
  }

  // 推送接口的 HTTP 状态 → 结果。401 = 令牌已失效（网站侧断开/令牌作废），
  // 调用方必须清掉本地令牌并提示重新配对。
  function pushErrorFor(status, error) {
    if (error === 'permission') return { dead: false, error: t('尚未授权访问 xhelper.pages.dev：请再点一次同步并允许站点访问') };
    if (status === 401) return { dead: true, error: t('配对已失效，请重新配对') };
    if (status === 400) return { dead: false, error: t('网站拒绝了这份数据（格式校验没过），请刷新页面后重试') };
    if (status === 429) return { dead: false, error: t('同步请求太频繁被限流：稍等片刻再点同步，不要连续点击') };
    if (status >= 500) return { dead: false, error: t('网站服务端临时故障，同步没完成：本地数据不受影响，稍后再点同步') };
    if (!status) return { dead: false, error: t('连不上网站，请检查网络后重试') };
    return { dead: false, error: t('同步失败：本地数据不受影响，稍后再点同步重试') }; // 第十七轮 B：不裸露状态码
  }
  /* PURE:END */

  window.XAM.BridgeCore = {
    BRIDGE_BASE, PAIR_PATH, PUSH_PATH, BRIDGE_KINDS,
    isValidState, buildFollowbackPayload, buildAnalyticsPayload,
    localDateStr, parseXCount, isAbbreviatedCount, exactCountsFromUser,
    judgeTypeahead, judgeSearchAdaptive,
    ghostUnknown, buildShadowbanPayload, pairErrorFor, pushErrorFor
  };
})();
