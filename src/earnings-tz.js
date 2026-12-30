/* 时区工具 · DST 安全的日期/时间换算（方法参考同类实现，代码自写）。
 * 0.1.31 core/tz.js：日历换算与当前页面的时区选择（setCurrent/current/
 * calendarDaysBetween/postingCell 照搬，AGPL-3.0）。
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
    while (VALID_CACHE.size > 128) VALID_CACHE.delete(VALID_CACHE.keys().next().value); // 任意字符串入缓存，封顶防长跑单调增长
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
    const ts = typeof ms === 'number' && Number.isFinite(ms) && Math.abs(ms) <= 8.64e15 ? ms : Date.now(); // round3：超 Date 范围不抛 RangeError
    const fmt = getFormatter(tz);
    const parts = fmt.formatToParts(new Date(ts));
    const map = {};
    for (const p of parts) if (p.type !== 'literal') map[p.type] = p.value;
    const year = Number(map.year), month = Number(map.month), day = Number(map.day);
    let hour = Number(map.hour);
    if (hour === 24) hour = 0;
    const minute = Number(map.minute), second = Number(map.second);
    const ymd = `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`;
    const hm = `${pad2(hour)}:${pad2(minute)}`;
    const h0 = `${pad2(hour)}:00`;
    const full = `${ymd} ${hm}:${pad2(second)}`;
    return { year, month, day, hour, minute, second, ymd, hm, h0, full };
  }
  function addCalendarDays(ymd, n) {
    // 第十五轮 A：非法日历日（2026-02-31）此前 Date.parse 滚动成 3 月 3 日
    // 再加减，nextMidnightMs/调用方拿到错日；与 dayStartMs 同口径先验真日。
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || '').trim());
    if (!m || !Number.isInteger(n)) return '';
    const yy = Number(m[1]), mm = Number(m[2]), dd = Number(m[3]);
    const chk = new Date(Date.UTC(yy, mm - 1, dd));
    if (chk.getUTCFullYear() !== yy || chk.getUTCMonth() !== mm - 1 || chk.getUTCDate() !== dd) return '';
    const ms = chk.getTime();
    const out = ms + n * DAY;
    return Math.abs(out) <= 8.64e15 ? new Date(out).toISOString().slice(0, 10) : '';
  }
  function dayKey(ms, tz) { return partsInTz(ms, tz).ymd; }
  // S2-13 时区解析单源 settings.resolveTimezone；本文件只留换算。
  // opts 签名兼容旧消费方：browserLang 显式给定时以其为语言入参，
  // 缺席时用 opts.lang（不让 settings 再读 navigator 造成口径漂移）；
  // detect/default 保留导出名委托同一正源。
  function settingsTz() {
    return (root.XAM && root.XAM.settings && root.XAM.settings.resolveTimezone)
      || (typeof require === 'function'
        ? (function () { try { return require('./settings.js').resolveTimezone; } catch (e) { return require('../src/settings.js').resolveTimezone; } })() : null);
  }
  function detectBrowserLang() {
    if (typeof navigator !== 'undefined') {
      const first = (navigator.languages && navigator.languages[0]) || navigator.language || '';
      if (first) return String(first).trim();
    }
    return '';
  }
  function defaultTimezoneForBrowser(browserLang, fallbackLang) {
    const lang = browserLang !== undefined ? String(browserLang || '') : (detectBrowserLang() || fallbackLang || '');
    return settingsTz()('auto', lang || fallbackLang || '');
  }
  function resolveTimezone(setting, opts) {
    const o = opts || {};
    const lang = o.browserLang !== undefined ? String(o.browserLang || '') : (o.lang || '');
    return settingsTz()(setting, lang);
  }
  // Content scripts use the same resolved selection, including before the first panel render.
  let selectedZone;
  function setCurrent(zone) {
    selectedZone = resolveTimezone(zone);
  }
  function current() {
    return selectedZone || resolveTimezone('auto');
  }
  // 咱们适配：快照打标/过滤只认显式选定值，未选定时不拿 auto 猜测去过滤已打标桶。
  function currentSelection() {
    return selectedZone || null;
  }
  function calendarDaysBetween(start, end, tz = current()) {
    return (Date.parse(dayKey(end, tz)) - Date.parse(dayKey(start, tz))) / DAY;
  }
  function postingCell(ms, tz = current()) {
    const { ymd, hour } = partsInTz(ms, tz);
    const weekday = new Date(ymd).getUTCDay();
    return (weekday === 0 || weekday === 6 ? 12 : 0) + Math.floor(hour / 2);
  }
  function hourInTz(ms, tz) { return partsInTz(ms, tz).hour; }
  function fmtHM(ms, tz) { return partsInTz(ms, tz).hm; }
  function fmtHour(ms, tz) { return partsInTz(ms, tz).h0; }
  function fmtFull(ms, tz) { return partsInTz(ms, tz).full; }
  function utcOffsetMinutes(ms, tz) {
    // 第二十九轮 B：超 Date 范围的有限值 partsInTz 回退当前时刻，此处
    // flooredSec 却仍用原值，偏移算出天文数字（fmtUtcOffset 显示假偏移）
    const ts = typeof ms === 'number' && Number.isFinite(ms) && Math.abs(ms) <= 8.64e15 ? ms : Date.now();
    const p = partsInTz(ts, tz);
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    const flooredSec = Math.floor(ts / 1000) * 1000;
    return Math.round((asUtc - flooredSec) / 60000);
  }
  function fmtUtcOffset(tz, ms) {
    const mins = utcOffsetMinutes(ms, tz);
    if (mins === 0) return 'UTC';
    const sign = mins >= 0 ? '+' : '-';
    const abs = Math.abs(mins);
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    return m ? `UTC${sign}${h}:${pad2(m)}` : `UTC${sign}${h}`;
  }
  function dayStartMs(ymdRaw, tz) {
    const ymd = String(ymdRaw || '').trim(); // 比较用修剪后键，带空格入参此前逐时推进错位
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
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
  function nextMidnightMs(now, tz) {
    const ts = typeof now === 'number' && Number.isFinite(now) ? now : Date.now();
    return dayStartMs(addCalendarDays(dayKey(ts, tz), 1), tz);
  }
  // 导出面按域分组拼装：校验/拆分、格式化/偏移、选定值/日历推算；
  // 时区选项与搜索 UI 不在本文件，由设置侧承载。
  const api = Object.assign(
    { isValidTimezone, addCalendarDays, partsInTz, dayKey, hourInTz },
    { fmtHM, fmtHour, fmtFull, utcOffsetMinutes, fmtUtcOffset },
    { dayStartMs, nextMidnightMs, DAY },
    { detectBrowserLang, defaultTimezoneForBrowser, resolveTimezone },
    { setCurrent, current, currentSelection, calendarDaysBetween, postingCell },
  );
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.XAM = root.XAM || {};
  root.XAM.Timezone = api;
})(typeof window !== 'undefined' ? window : globalThis);
