/* 对齐 XGuru 0.1.29 src/store/author-card/format.js：照搬为基线，命名空间 XP→XAM、品牌换 X助手；与原版的偏离点见文件内注，勿整文件覆盖。 */
(function (root) {
  'use strict';

  const TZ = () => root.XAM?.Timezone || root.XAM?.tz || require('./earnings-tz.js');
  const MIN_CREATED_MS = Date.UTC(2006, 0, 1);

  function isEnglish(lang) {
    return lang === 'en';
  }

  // 只认数字/数值字符串且封顶 1e12：null/true/[] 此前洗成 0/1 显示，
  // 1e308 显示成 1e+300亿（第八轮 C 畸形矩阵）
  function countValue(value) {
    if (typeof value !== 'number' && !(typeof value === 'string' && value.trim())) return null;
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 && n <= 1e12 ? n : null;
  }
  function formatCompactCount(value, lang) {
    const n = countValue(value);
    if (n == null) return '—';
    if (isEnglish(lang)) {
      if (n >= 1e6) return `${Number((n / 1e6).toFixed(1))}M`;
      if (n >= 1e3) return `${Number((n / 1e3).toFixed(1))}K`;
      return Math.round(n).toLocaleString('en-US');
    }
    if (n >= 1e8) return `${Number((n / 1e8).toFixed(1))}亿`;
    if (n >= 1e4) return `${Number((n / 1e4).toFixed(1))}万`;
    return Math.round(n).toLocaleString('zh-CN');
  }

  function formatExactCount(value, lang) {
    const n = countValue(value);
    if (n == null) return '—';
    return Math.round(n).toLocaleString(isEnglish(lang) ? 'en-US' : 'zh-CN');
  }

  function formatJoined(createdAt, now, lang) {
    const ts = Number(createdAt);
    const cur = Number.isFinite(now) ? now : Date.now();
    if (!Number.isFinite(ts) || ts < MIN_CREATED_MS || ts > cur + 86400000) return null;
    const en = isEnglish(lang);
    const d = new Date(ts);
    const T = TZ(), timeZone = T.current();
    const { year, month, day } = T.partsInTz(ts, timeZone);
    const calendarDays = Math.max(0, T.calendarDaysBetween(ts, cur, timeZone));
    const fresh = calendarDays < 180;
    if (fresh) {
      if (en) {
        const age = calendarDays < 1 ? 'Today' : `${calendarDays}d`;
        const dateStr = d.toLocaleDateString('en-US', { timeZone, year: 'numeric', month: 'short', day: 'numeric' });
        return {
          short: calendarDays < 1 ? 'New · Today' : `New · ${calendarDays}d`,
          full: `Joined ${dateStr} (${age})`,
          fresh: true,
        };
      }
      const age = calendarDays < 1 ? '今天' : `${calendarDays}天`;
      return {
        short: calendarDays < 1 ? '新号 · 今天注册' : `新号 · ${calendarDays}天`,
        full: `${year}年${month}月${day}日加入（${age}）`,
        fresh: true,
      };
    }
    const days = Math.max(0, (cur - ts) / 86400000);
    const totalMonths = Math.max(1, Math.round(days / 30.4375));
    const years = Math.floor(totalMonths / 12);
    const restMonths = totalMonths % 12;
    if (en) {
      const age = years
        ? (restMonths ? `${years}y ${restMonths}m` : `${years}y`)
        : `${totalMonths}m`;
      const monthStr = d.toLocaleDateString('en-US', { timeZone, year: 'numeric', month: 'short' });
      return { short: String(year), full: `Joined ${monthStr} (${age})`, fresh: false };
    }
    const age = years
      ? (restMonths ? `${years}年${restMonths}个月` : `${years}年`)
      : `${totalMonths}个月`;
    return { short: `${year}年`, full: `${year}年${month}月加入（${age}）`, fresh: false };
  }

  function formatYearMonth(ms, lang) {
    const ts = Number(ms);
    if (!Number.isFinite(ts) || ts < MIN_CREATED_MS || ts > 4102444800000) return ''; // 超大值此前显示 Invalid Date
    const d = new Date(ts);
    const timeZone = TZ().current();
    if (isEnglish(lang)) {
      return d.toLocaleDateString('en-US', { timeZone, year: 'numeric', month: 'short' });
    }
    const { year, month } = TZ().partsInTz(ts, timeZone);
    return `${year}年${month}月`;
  }

  function formatRelation(profile, lang) {
    if (!profile || !profile.followedBy) return null;
    const en = isEnglish(lang);
    if (profile.isFollowing) {
      return { kind: 'mutual', label: en ? 'Mutual' : '已互关' };
    }
    return { kind: 'follows', label: en ? 'Follows you' : '关注了你' };
  }

  const REGION_ZH_ALIASES = {
    'north america': '北美',
    'east asia': '东亚',
    'southeast asia': '东南亚',
    'south asia': '南亚',
    'west asia': '西亚',
    'central asia': '中亚',
    'middle east': '中东',
    'middle east & north africa': '中东及北非',
    'north africa': '北非',
    'sub-saharan africa': '撒哈拉以南非洲',
    'west africa': '西非',
    'east africa': '东非',
    'southern africa': '南部非洲',
    'central africa': '中非',
    'europe': '欧洲',
    'western europe': '西欧',
    'eastern europe': '东欧',
    'northern europe': '北欧',
    'southern europe': '南欧',
    'central europe': '中欧',
    'europe & central asia': '欧洲及中亚',
    'south america': '南美',
    'central america': '中美洲',
    'latin america': '拉丁美洲',
    'caribbean': '加勒比地区',
    'africa': '非洲',
    'asia': '亚洲',
    'oceania': '大洋洲',
    'australasia': '大洋洲',
    'asia-pacific': '亚太地区',
    'asia pacific': '亚太地区',
    'east asia & pacific': '东亚及太平洋',
    'hong kong': '中国香港',
    'hong kong sar china': '中国香港',
    'macau': '中国澳门',
    'macao': '中国澳门',
    'macao sar china': '中国澳门',
    'taiwan': '中国台湾',
    'china': '中国',
    'mainland china': '中国大陆',
    'united states': '美国',
    'united states of america': '美国',
    'us': '美国',
    'usa': '美国',
    'united kingdom': '英国',
    'uk': '英国',
    'great britain': '英国',
    'south korea': '韩国',
    'republic of korea': '韩国',
    'north korea': '朝鲜',
    'russia': '俄罗斯',
    'russian federation': '俄罗斯',
    'turkey': '土耳其',
    'türkiye': '土耳其',
    'turkiye': '土耳其',
    'united arab emirates': '阿联酋',
    'uae': '阿联酋',
    'czech republic': '捷克',
    'czechia': '捷克',
    'vietnam': '越南',
    'viet nam': '越南',
    'unknown': '未知',
  };

  let cachedEnToZhRegion = null;

  function getEnToZhRegionMap() {
    if (cachedEnToZhRegion) return cachedEnToZhRegion;
    const map = new Map();
    try {
      if (typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
        const enLong = new Intl.DisplayNames(['en'], { type: 'region', style: 'long' });
        const enShort = new Intl.DisplayNames(['en'], { type: 'region', style: 'short' });
        const zhShort = new Intl.DisplayNames(['zh-Hans'], { type: 'region', style: 'short' });
        for (let a = 65; a <= 90; a++) {
          for (let b = 65; b <= 90; b++) {
            const code = String.fromCharCode(a, b);
            const zh = zhShort.of(code);
            if (!zh || zh === code) continue;
            const e1 = enLong.of(code);
            const e2 = enShort.of(code);
            if (e1 && e1 !== code) map.set(e1.toLowerCase(), zh);
            if (e2 && e2 !== code) map.set(e2.toLowerCase(), zh);
          }
        }
      }
    } catch { /* ignore unsupported Intl.DisplayNames */ }
    cachedEnToZhRegion = map;
    return map;
  }

  function formatAccountRegion(raw, lang) {
    const clean = String(raw || '').trim();
    if (!clean) return '';
    if (isEnglish(lang)) return clean;
    const norm = clean.toLowerCase().replace(/\s+/g, ' ');
    if (REGION_ZH_ALIASES[norm]) return REGION_ZH_ALIASES[norm];
    const intlHit = getEnToZhRegionMap().get(norm);
    return intlHit || clean;
  }

  function formatAccountSource(raw, lang) {
    const clean = String(raw || '').trim();
    if (!clean) return '';
    if (isEnglish(lang)) return clean;
    const norm = clean.toLowerCase().replace(/\s+/g, ' ');
    const standalone = {
      web: '网页端',
      'x web app': '网页端',
      'twitter web app': '网页端',
      'x for iphone': 'iPhone 客户端',
      'twitter for iphone': 'iPhone 客户端',
      'x for android': 'Android 客户端',
      'twitter for android': 'Android 客户端',
      'x for ipad': 'iPad 客户端',
      'twitter for ipad': 'iPad 客户端',
      'android app': 'Android 客户端',
      'ios app': 'iOS 客户端',
      unknown: '未知',
    };
    if (standalone[norm]) return standalone[norm];
    const m = clean.match(/^(.+?)\s+(App Store|Google Play|Android App|iOS App|Web App|Web)$/i);
    if (!m) return clean;
    const regionZh = formatAccountRegion(m[1], 'zh');
    const clientRaw = m[2].toLowerCase();
    let clientLabel = m[2];
    if (clientRaw === 'app store') clientLabel = 'App Store';
    else if (clientRaw === 'google play') clientLabel = 'Google Play';
    else if (clientRaw === 'android app') clientLabel = 'Android 客户端';
    else if (clientRaw === 'ios app') clientLabel = 'iOS 客户端';
    else if (clientRaw === 'web app' || clientRaw === 'web') clientLabel = '网页端';
    return `${regionZh} ${clientLabel}`;
  }

  function formatParody(label, lang) {
    const raw = String(label || '').trim();
    if (!raw || raw === 'None') return '';
    if (isEnglish(lang)) return raw;
    const map = { Parody: '模仿号', Commentary: '评论号', Fan: '粉丝号' };
    return map[raw] || raw;
  }

  function safeHttpUrl(raw) {
    if (typeof raw !== 'string' || !raw || raw.length > 1000) return '';
    try {
      const u = new URL(raw);
      return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : '';
    } catch { return ''; }
  }

  function computeBoostMetrics(metrics, followers, now) {
    if (!metrics || typeof metrics !== 'object') return null;
    const views = Number(metrics.views);
    if (!Number.isFinite(views) || views <= 0) return null;
    const likes = Number(metrics.likes);
    const reposts = Number(metrics.retweets ?? metrics.reposts);
    const replies = Number(metrics.replies);
    const bookmarks = Number(metrics.bookmarks);
    const createdAt = Number(metrics.createdAt);
    const cur = Number.isFinite(now) ? now : Date.now();
    const fol = Number(followers);
    const rawBreakout = (Number.isFinite(fol) && fol > 0 && views >= 1000)
      ? Number((views / fol).toFixed(1))
      : null;
    const breakoutRatio = (rawBreakout != null && rawBreakout >= 0.1) ? rawBreakout : null;
    const saveRatioPct = (Number.isFinite(likes) && likes > 0 && Number.isFinite(bookmarks) && bookmarks >= 0)
      ? Math.round((bookmarks / likes) * 100)
      : null;
    let hotScore = null;
    if ([likes, reposts, replies, bookmarks].every(v => Number.isFinite(v) && v >= 0)
      && Number.isFinite(createdAt) && createdAt > 0 && createdAt <= cur) {
      const hours = Math.max((cur - createdAt) / 3600000, 0.1);
      const rate = views / hours;
      const clamp = (v) => Math.min(1, Math.max(0, v));
      const ratio = (a, b) => (b > 0 ? a / b : 0);
      const score = 40 * clamp(rate / 50000)
        + 25 * clamp(ratio(likes + reposts + replies + bookmarks, views) / 0.1)
        + 20 * clamp(ratio(reposts, likes) / 0.5)
        + 15 * clamp(ratio(bookmarks, likes) / 0.3);
      hotScore = Number(score.toFixed(1));
    }
    if (breakoutRatio == null && saveRatioPct == null && hotScore == null) return null;
    return { breakoutRatio, saveRatioPct, hotScore };
  }

  // 0.1.36 author-card/format.js followBackLabel 照搬（通知人物卡风险缎带）
  function followBackLabel(following, followers, lang) {
    if (![following, followers].every(n => Number.isSafeInteger(n) && n >= 0) || followers <= 1000 || following < followers) return '';
    return isEnglish(lang) ? 'Possible follow-back account' : lang === 'ja' ? '相互フォロー狙いの可能性' : '疑似互粉号';
  }

  const api = {
    followBackLabel,
    formatCompactCount,
    formatExactCount,
    formatJoined,
    formatYearMonth,
    formatRelation,
    formatParody,
    formatAccountRegion,
    formatAccountSource,
    safeHttpUrl,
    computeBoostMetrics,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    const xp = (root.XAM ||= {});
    xp.authorCardFormat = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
