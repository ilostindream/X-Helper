/* X助手 · X 榜单：数据解析层
 *
 * 独立纯函数模块，不依赖 DOM / chrome API，供内容脚本与 Node 回归测试共用。
 * 数据源是第三方公开只读榜单（GitHub 上的 AI 汇总 JSON / xbangdan.com），
 * 与 X 官方 API 无关，也不会向这些域名发送任何本机数据。
 *
 * 这里只做「把不可信外部数据收敛成安全结构」：所有链接必须是
 * https://x.com/<handle>/status/<id> 或 /i/status/<id>，所有文本限长，
 * 任何不合规条目直接丢弃，避免把外部 HTML/JSON 原样送进渲染层。
 */
(function (root) {
  'use strict';
  const t = (s) => { try { const g = (typeof window !== 'undefined' && window) || (typeof globalThis !== 'undefined' && globalThis); const f = g && g.XAM && g.XAM.t; return f ? f(s) : s; } catch (e) { return s; } }; // i18n v1.9.127：实时查当前语言，未加载 i18n-core 时恒等回退
  var XAM = (root.XAM = root.XAM || {});

  var STATUS_PATH = /^\/(?:i\/status|[A-Za-z0-9_]{1,15}\/status)\/(\d{5,25})$/;
  var HANDLE = /^[A-Za-z0-9_]{1,15}$/;
  var TWEET_ID = /^\d{5,25}$/;
  var LANES = ['all', 'ai_coding', 'finance', 'growth'];
  var HOURS = [3, 6, 12, 24];
  var SOURCES = ['summary', 'website'];

  function str(v, max) {
    return String(v == null ? '' : v).slice(0, max == null ? 200 : max);
  }

  function num(v) {
    // 只认数字/数值字符串：true 此前洗成 1（rate=1 冒充真实流速）
    if (typeof v !== 'number' && !(typeof v === 'string' && v.trim())) return 0;
    var n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }
  function numOrNull(v) {
    if (typeof v !== 'number' && !(typeof v === 'string' && v.trim())) return null;
    var n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }

  function cap(v, max) {
    return Math.max(0, Math.min(max, num(v)));
  }

  /* 只接受 x.com 的推文固定链接，杜绝 javascript:/外域/带参数钓鱼链接 */
  function safeStatusUrl(raw) {
    try {
      var u = new URL(String(raw || ''), 'https://x.com/');
      if (u.protocol !== 'https:' || u.hostname !== 'x.com' || u.port) return '';
      if (!STATUS_PATH.test(u.pathname)) return '';
      return 'https://x.com' + u.pathname;
    } catch (e) {
      return '';
    }
  }

  function statusId(raw) {
    var url = safeStatusUrl(raw);
    if (!url) return '';
    var m = STATUS_PATH.exec(new URL(url).pathname);
    return m ? m[1] : '';
  }

  function searchUrl(title) {
    return 'https://x.com/search?q=' + encodeURIComponent(str(title, 160)) + '&src=typed_query&f=live';
  }

  /* 热贴条目：id 与 handle 都必须是合法格式，否则整条丢弃 */
  function normalizePost(item) {
    if (!item || typeof item !== 'object') return null;
    var id = str(item.id, 30);
    var handle = str(item.h, 30).replace(/^@/, '');
    if (!TWEET_ID.test(id) || !HANDLE.test(handle)) return null;
    return {
      id: id,
      handle: handle,
      name: str(item.n || handle, 120),
      text: str(item.t, 1000),
      likes: cap(item.l, 1e12),
      rate: cap(item.r, 1e12),
      views: cap(item.v, 1e12),
      category: str(item.c || 'none', 40),
      // age 缺失/畸形记未知 null：此前 cap 成 0 冒充刚发布，时间窗全放行
      age: numOrNull(item.age) == null ? null : Math.min(10000, numOrNull(item.age)),
      url: 'https://x.com/' + handle + '/status/' + id
    };
  }

  function normalizeList(list, limit) {
    if (!Array.isArray(list)) return [];
    var out = [];
    var seen = new Set();
    for (var i = 0; i < list.length && out.length < (limit || 200); i++) {
      var p = normalizePost(list[i]);
      // 第十五轮 B：榜单源同 id 重复（数字/字符串、handle @/大小写形态）
      // 此前双占榜位；保留首现（源排序靠前者），不占 limit 名额。
      if (p && !seen.has(p.id)) { seen.add(p.id); out.push(p); }
    }
    return out;
  }

  function normalizeHot(data) {
    if (!data || typeof data !== 'object' || !Array.isArray(data.rate) || !Array.isArray(data.views)) {
      throw new Error(t('榜单数据格式不对（缺少 rate / views）'));
    }
    return {
      updated: num(data.updated),
      rate: normalizeList(data.rate, 200),
      views: normalizeList(data.views, 200)
    };
  }

  function normalizeSample(sample) {
    var url = safeStatusUrl(sample && sample.url);
    if (!url) return null;
    return {
      id: statusId(url),
      url: url,
      text: str(sample.text, 400),
      handle: str(sample.handle, 30),
      views: str(sample.views, 30),
      rawViews: cap(sample.raw_views, 1e12)
    };
  }

  /* 话题代表推文：优先 source_ids 指定的帖子，再补 samples 里没出现过的 */
  function normalizeTopic(topic, index, postsById) {
    if (!topic || typeof topic !== 'object') return null;
    var title = str(topic.title, 160).trim();
    if (!title) return null;
    var lookup = postsById || new Map();
    var representatives = (Array.isArray(topic.samples) ? topic.samples : [])
      .map(normalizeSample).filter(Boolean);
    var repById = new Map(representatives.map(function (s) { return [s.id, s]; }));
    var ids = Array.isArray(topic.source_ids) ? topic.source_ids : [];
    var seen = new Set();
    var samples = [];
    ids.forEach(function (raw) {
      var id = str(raw, 30);
      if (!TWEET_ID.test(id) || seen.has(id)) return;
      seen.add(id);
      if (repById.has(id)) { samples.push(repById.get(id)); return; }
      var post = lookup.get(id);
      samples.push(post ? {
        id: id, url: post.url, text: str(post.text, 400),
        handle: '@' + post.handle, views: '', rawViews: post.views
      } : {
        id: id, url: 'https://x.com/i/status/' + id,
        text: '', handle: '', views: '', rawViews: 0
      });
    });
    representatives.forEach(function (s) {
      if (!seen.has(s.id)) { seen.add(s.id); samples.push(s); }
    });
    var rank = num(topic.rank);
    return {
      rank: Number.isInteger(rank) && rank > 0 ? rank : index + 1,
      title: title,
      meta: str(topic.meta, 80),
      median: str(topic.median, 80),
      views: str(topic.views, 50),
      tags: (Array.isArray(topic.tags) ? topic.tags : [])
        .map(function (t) { return str(t, 40).replace(/^#+/, '').trim(); })
        .filter(Boolean).slice(0, 8),
      samples: samples.slice(0, 12),
      searchUrl: searchUrl(title)
    };
  }

  /* 默认数据源：AI 汇总 JSON（同时含话题榜 + 两类热贴榜） */
  function normalizeSummary(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.topics)) {
      throw new Error(t('汇总榜单格式不对（缺少 topics）'));
    }
    var posts = normalizeHot(raw);
    var byId = new Map();
    posts.rate.concat(posts.views).forEach(function (p) { byId.set(p.id, p); });
    var topics = raw.topics.map(function (t, i) { return normalizeTopic(t, i, byId); }).filter(Boolean);
    if (!topics.length) throw new Error(t('汇总榜单没有有效话题'));
    return {
      generatedAt: str(raw.generated_at, 60),
      modelId: str(raw.model_id, 256),
      updated: posts.updated,
      words: { topics: topics },
      posts: posts
    };
  }

  /* 官网原始话题页：新版 .hwe-row / 旧版 .wcard 都兼容。
   * DOMParser 由调用方注入，便于在 Node 里用同一份函数做回归测试。 */
  function parseWordsHtml(html, DOMParserCtor) {
    var Parser = DOMParserCtor || (typeof DOMParser !== 'undefined' ? DOMParser : null);
    if (!Parser) return { topics: [], sourceUpdated: '' };
    var doc = new Parser().parseFromString(String(html || ''), 'text/html');
    var cards = Array.prototype.slice.call(doc.querySelectorAll('.hwe-row, .wcard'));
    var topics = cards.map(function (card, index) {
      var modern = card.matches && card.matches('.hwe-row');
      var title = (card.querySelector(modern ? '.hwe-t' : '.wc-w') || {}).textContent || '';
      title = str(title, 160).trim();
      if (!title) return null;
      var sampleSel = modern ? '.hwe-sam' : '.wsam';
      var samples = Array.prototype.slice.call(card.querySelectorAll(sampleSel)).map(function (a) {
        var url = safeStatusUrl(a.getAttribute && a.getAttribute('href'));
        if (!url) return null;
        var meta = modern
          ? ((a.querySelector('span > i') || {}).textContent || '')
          : ((a.querySelector('.wsam-r i') || {}).textContent || '');
        var viewsNode = modern ? a.querySelector('span > i > strong') : a.querySelector('.wsam-r b');
        return {
          id: statusId(url),
          url: url,
          text: str((a.querySelector(modern ? 'span > em' : '.wsam-t') || {}).textContent, 400).trim(),
          handle: modern
            ? str((meta.match(/@[A-Za-z0-9_]{1,15}/) || [''])[0], 30)
            : str(meta, 30),
          views: str((viewsNode || {}).textContent, 30).trim(),
          rawViews: 0
        };
      }).filter(Boolean).slice(0, 12);
      var views = modern
        ? Array.prototype.slice.call(card.querySelectorAll('.hwe-r > b, .hwe-r > i'))
          .map(function (n) { return n.textContent || ''; }).join('')
        : ((card.querySelector('.v') || {}).textContent || '');
      var tagNodes = modern
        ? card.querySelectorAll('.hwe-wm')
        : card.querySelectorAll('.wc-tags em');
      return {
        rank: index + 1,
        title: title,
        meta: str((card.querySelector(modern ? '.hwe-m' : '.wc-m') || {}).textContent, 80).trim(),
        median: str((card.querySelector('.wc-med') || {}).textContent, 80).trim(),
        views: str(views, 50).replace(/\s+/g, ''),
        tags: Array.prototype.slice.call(tagNodes)
          .map(function (n) { return str(n.textContent, 40).trim(); }).filter(Boolean).slice(0, 8),
        samples: samples,
        searchUrl: searchUrl(title)
      };
    }).filter(Boolean);
    var match = String(html || '').match(/(?:页面更新于|頁面更新於)[^<\n]{0,40}/);
    return { topics: topics, sourceUpdated: match ? str(match[0].replace(/页面更新於|頁面更新于|页面更新于/, ''), 40).trim() : '' };
  }

  function normalizeFilters(value, type) {
    var raw = (value && value[type]) || {};
    var lane = LANES.indexOf(raw.lane) >= 0 ? raw.lane : 'all';
    var hours = HOURS.indexOf(Number(raw.hours)) >= 0 ? Number(raw.hours) : (type === 'rate' ? 3 : 24);
    return { lane: lane, hours: hours };
  }

  /* tab 决定默认时间窗；filters 是 { rate:{lane,hours}, views:{lane,hours} } */
  function filterPosts(list, tab, filters) {
    var f = normalizeFilters(filters, normalizeTab(tab));
    return (Array.isArray(list) ? list : []).filter(function (p) {
      // null 条目跳单条不整批抛；age 未知不进时间窗（不冒充新帖）
      return p && typeof p === 'object'
        && (f.lane === 'all' || p.category === f.lane)
        && numOrNull(p.age) != null && numOrNull(p.age) <= f.hours;
    });
  }

  /* 中文量级：1.2亿 / 39.3万 / 8348 */
  function formatCount(n) {
    var lang = 'zh';
    try { var g = (typeof window !== 'undefined' && window) || (typeof globalThis !== 'undefined' && globalThis); lang = (g && g.XAM && g.XAM.I18n && g.XAM.I18n.getLang()) || 'zh'; } catch (e) {}
    var T = null;
    try { var g2 = (typeof window !== 'undefined' && window) || (typeof globalThis !== 'undefined' && globalThis); T = g2 && g2.XAM && g2.XAM.Text; } catch (e) {}
    if (T) return T.count(n, lang, { trim: true, upperK: true });
    var v = num(n);
    // 回退同 text-core trim 口径（对齐 XGuru 0.1.24 fmtCount 向零截断、硬阈值）
    if (Math.abs(v) < 10000) { var t0 = Math.trunc(v); return String(t0 === 0 ? 0 : t0); }
    if (lang === 'en') {
      if (Math.abs(v) < 1e6) return trimZero(v, 1e3) + 'K';
      if (Math.abs(v) < 1e9) return trimZero(v, 1e6) + 'M';
      return trimZero(v, 1e9) + 'B';
    }
    if (Math.abs(v) < 1e8) return trimZero(v, 1e4) + '万';
    return trimZero(v, 1e8) + (lang === 'ja' ? '億' : '亿');
  }

  function trimZero(v, unit) {
    var t = Math.floor((Math.abs(v) + 1e-9) / (unit / 10));
    return (t > 0 && v < 0 ? '-' : '') + (t / 10).toFixed(1).replace(/\.0$/, '');
  }

  function formatClock(value) {
    if (!value) return '';
    // 第十五轮 A：2026-02-31 此前滚动显示 03-03；非法日历日不冒充更新时间。
    var dm = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
    if (dm) { var chk = new Date(Date.UTC(+dm[1], +dm[2] - 1, +dm[3]));
      if (chk.getUTCFullYear() !== +dm[1] || chk.getUTCMonth() !== +dm[2] - 1 || chk.getUTCDate() !== +dm[3]) return ''; }
    var d = /^\d{9,13}$/.test(String(value))
      ? new Date(Number(String(value).length <= 10 ? Number(value) * 1000 : Number(value)))
      : new Date(value);
    if (isNaN(d.getTime())) return ''; // 畸形日期不回显原文冒充更新时间
    var p = function (x) { return String(x).padStart(2, '0'); };
    return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  /* ---------- v1.9.53：海外榜（xbangdan.com/global/ 的英文热推） ----------
   * 页面把数据放在 <script>var GLOBAL_D={...};</script> 里，含 12 个分类、
   * 755 条推文（约半数英文），每条带原文 text、中文机翻 zh、lang 与互动数据。
   * 这里用「字符串感知的括号配对」切出完整 JSON，避免推文正文里的 }; 截断。 */
  var GLOBAL_CATS = ['all', 'ai', 'crypto', 'finance', 'creator', 'ent', 'meme',
    'opinion', 'news', 'video', 'image', 'text', 'article'];
  var GLOBAL_CAT_LABEL = {
    all: '全部', ai: 'AI', crypto: '币圈', finance: '财经', creator: '做号',
    ent: '娱乐', meme: '段子', opinion: '观点', news: '新闻', video: '视频',
    image: '图片', text: '纯文字', article: '长文'
  };
  var GLOBAL_SORTS = ['views', 'likes', 'newest'];
  var GLOBAL_SORT_LABEL = { views: '浏览', likes: '点赞', newest: '最新' };

  function extractGlobalJson(html) {
    var s = String(html || '');
    var marker = /var\s+GLOBAL_D\s*=\s*/.exec(s);
    if (!marker) return '';
    var start = s.indexOf('{', marker.index);
    if (start < 0) return '';
    var depth = 0, inStr = false, esc = false, quote = '';
    for (var i = start; i < s.length; i++) {
      var ch = s.charAt(i);
      if (inStr) {
        if (esc) { esc = false; continue; }
        if (ch === '\\') { esc = true; continue; }
        if (ch === quote) inStr = false;
        continue;
      }
      if (ch === '"' || ch === "'") { inStr = true; quote = ch; continue; }
      if (ch === '{') depth++;
      else if (ch === '}' && --depth === 0) return s.slice(start, i + 1);
    }
    return '';
  }

  function parseGlobalHtml(html) {
    var txt = extractGlobalJson(html);
    if (!txt) throw new Error(t('海外榜页面结构已变化（找不到 GLOBAL_D）'));
    var d;
    try { d = JSON.parse(txt); } catch (e) { throw new Error(t('海外榜数据不是合法 JSON')); }
    var cats = d && d.cats;
    if (!cats || typeof cats !== 'object') throw new Error(t('海外榜数据格式不对（缺少 cats）'));
    var seen = new Set(), items = [];
    Object.keys(cats).forEach(function (cat) {
      var list = cats[cat] && cats[cat].items;
      if (!Array.isArray(list)) return;
      list.forEach(function (raw) {
        if (!raw || typeof raw !== 'object') return;
        var id = str(raw.id, 30);
        var handle = str(raw.handle, 30).replace(/^@/, '');
        if (!TWEET_ID.test(id) || !HANDLE.test(handle) || seen.has(id)) return;
        var text = str(raw.text, 1000).trim();
        if (!text) return;
        seen.add(id);
        items.push({
          id: id,
          handle: handle,
          name: str(raw.name || handle, 120),
          text: text,
          translation: str(raw.zh, 600).trim(),
          views: cap(raw.views, 1e12),
          likes: cap(raw.likes, 1e12),
          rts: cap(raw.rts, 1e12),
          bookmarks: cap(raw.bookmarks, 1e12),
          category: GLOBAL_CATS.indexOf(cat) >= 0 ? cat : 'all',
          lang: str(raw.lang, 12),
          postedAt: str(raw.posted_at, 40),
          // 只信自己拼的链接，不使用外部 url 字段
          url: 'https://x.com/' + handle + '/status/' + id
        });
      });
    });
    if (!items.length) throw new Error(t('海外榜没有有效推文'));
    items.sort(function (a, b) { return b.views - a.views || b.likes - a.likes || String(b.id).localeCompare(String(a.id)); }); // 第十五轮 B：并列定序
    return {
      items: items,
      total: items.length,
      date: str(d.date, 20),
      generatedAt: str(d.fetched_at, 60),
      cats: Object.keys(cats).filter(function (c) { return GLOBAL_CATS.indexOf(c) >= 0; })
    };
  }

  /* 分类 / 排序 / 仅英文 都是白名单，脏值一律回落到默认 */
  function filterGlobal(items, cat, sort, onlyEn, limit) {
    var c = GLOBAL_CATS.indexOf(cat) >= 0 ? cat : 'all';
    var s = GLOBAL_SORTS.indexOf(sort) >= 0 ? sort : 'views';
    var max = cap(limit, 200) || 60;
    var out = (Array.isArray(items) ? items : []).filter(function (p) {
      return p && typeof p === 'object'
        && (c === 'all' || p.category === c) && (onlyEn === false || p.lang === 'en');
    });
    out.sort(function (a, b) {
      // 第十五轮 B：主指标并列依次比次指标/时刻/id，不随源序抖
      var d = s === 'likes' ? num(b.likes) - num(a.likes)
        : s === 'newest' ? String(b.postedAt || '').localeCompare(String(a.postedAt || ''))
        : num(b.views) - num(a.views);
      return d || num(b.views) - num(a.views) || num(b.likes) - num(a.likes)
        || String(b.postedAt || '').localeCompare(String(a.postedAt || ''))
        || String(b.id || '').localeCompare(String(a.id || ''));
    });
    return out.slice(0, max);
  }

  function normalizeSource(value) {
    return SOURCES.indexOf(value) >= 0 ? value : 'summary';
  }

  function normalizeTab(value) {
    return ['words', 'rate', 'views', 'global'].indexOf(value) >= 0 ? value : 'words';
  }

  var api = {
    LANES: LANES,
    HOURS: HOURS,
    SOURCES: SOURCES,
    GLOBAL_CATS: GLOBAL_CATS,
    GLOBAL_CAT_LABEL: GLOBAL_CAT_LABEL,
    GLOBAL_SORTS: GLOBAL_SORTS,
    GLOBAL_SORT_LABEL: GLOBAL_SORT_LABEL,
    safeStatusUrl: safeStatusUrl,
    statusId: statusId,
    searchUrl: searchUrl,
    normalizePost: normalizePost,
    normalizeHot: normalizeHot,
    normalizeTopic: normalizeTopic,
    normalizeSummary: normalizeSummary,
    parseWordsHtml: parseWordsHtml,
    extractGlobalJson: extractGlobalJson,
    parseGlobalHtml: parseGlobalHtml,
    filterGlobal: filterGlobal,
    normalizeFilters: normalizeFilters,
    filterPosts: filterPosts,
    formatCount: formatCount,
    formatClock: formatClock,
    normalizeSource: normalizeSource,
    normalizeTab: normalizeTab
  };
  XAM.XRankParse = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
