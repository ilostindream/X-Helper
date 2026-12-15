/* 时区工具 · DST 安全的日期/时间换算（方法参考同类实现，代码自写）。
 * v1.9.203：为「今日实时曝光」按用户时区拆分 UTC 回填数据提供纯函数。
 * 只做日期/时间换算，不联网、不读凭据、不写 DOM。 */
(function (root) {
  'use strict';
  const DAY = 86400000;
  const VALID_CACHE = new Map();
  const FMT_CACHE = new Map();

  function isValidTimezone(tz) {
    if (typeof tz !== 'string') return false;
    const s = tz.trim();
    if (!s || s === 'auto') return false;
    if (VALID_CACHE.has(s)) return VALID_CACHE.get(s);
    let ok = false;
    try { new Intl.DateTimeFormat('en-US', { timeZone: s }); ok = true; } catch (e) { ok = false; }
    VALID_CACHE.set(s, ok);
    return ok;
  }
  function getFormatter(tz) {
    const key = isValidTimezone(tz) ? tz.trim() : 'UTC';
    if (FMT_CACHE.has(key)) return FMT_CACHE.get(key);
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: key, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    });
    FMT_CACHE.set(key, fmt);
    return fmt;
  }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function partsInTz(ms, tz) {
    const ts = typeof ms === 'number' && Number.isFinite(ms) ? ms : Date.now();
    const fmt = getFormatter(tz);
    const parts = fmt.formatToParts(new Date(ts));
    const map = {};
    for (const p of parts) if (p.type !== 'literal') map[p.type] = p.value;
    const year = Number(map.year), month = Number(map.month), day = Number(map.day);
    let hour = Number(map.hour);
    if (hour === 24) hour = 0;
    const minute = Number(map.minute), second = Number(map.second);
    const ymd = `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`;
    return { year, month, day, hour, minute, second, ymd };
  }
  function dayKey(ms, tz) { return partsInTz(ms, tz).ymd; }
  function utcOffsetMinutes(ms, tz) {
    const ts = typeof ms === 'number' && Number.isFinite(ms) ? ms : Date.now();
    const p = partsInTz(ts, tz);
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    const flooredSec = Math.floor(ts / 1000) * 1000;
    return Math.round((asUtc - flooredSec) / 60000);
  }
  function dayStartMs(ymd, tz) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || '').trim());
    if (!m) return NaN;
    const yy = Number(m[1]), mm = Number(m[2]), dd = Number(m[3]);
    const chk = new Date(Date.UTC(yy, mm - 1, dd));
    if (chk.getUTCFullYear() !== yy || chk.getUTCMonth() !== mm - 1 || chk.getUTCDate() !== dd) return NaN; // 非法日历日不溢出
    const targetUtc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 0, 0, 0);
    if (!tz || tz === 'UTC') return targetUtc;
    const off1 = utcOffsetMinutes(targetUtc, tz);
    let cand = targetUtc - off1 * 60000;
    const off2 = utcOffsetMinutes(cand, tz);
    if (off2 !== off1) cand = targetUtc - off2 * 60000;
    // 午夜不存在的时区（Havana/Santiago 跳 00:00）：逐时推进到首个属于该日的时刻
    for (let i = 0; i < 48 && dayKey(cand, tz) < ymd; i++) cand += 3600000;
    for (let i = 0; i < 48 && dayKey(cand - 3600000, tz) === ymd; i++) cand -= 3600000;
    return cand;
  }
  const api = { isValidTimezone, dayKey, utcOffsetMinutes, dayStartMs, DAY };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.XAM = root.XAM || {};
  root.XAM.Timezone = api;
})(typeof window !== 'undefined' ? window : globalThis);
