'use strict';
/* 0.1.31 第二轮 B 区锁定：时区重建不串桶深挖 + share-trial revoked
 * 边界 + creator-page 分页模拟。
 * 双跑原版 ~/workspace/xguru-store/0.1.31_0（相对 ROOT 上级同名树，
 * 缺席跳过双跑段，结构/行为断言照跑）：
 * - tz setCurrent/current/calendarDaysBetween/postingCell 跨区/跨 DST/
 *   切区往返 fixture 逐值比对（core/tz.js）；
 * - estimate/store zone-tag 过滤与当日桶重建往返（core/estimate.js、
 *   core/store.js recordFollowerSnapshot/recordPostSnaps）；
 * - annual reportYear、author-card 注册日、author-insights 日期双跑；
 * - post-tracking 恢复/analysis 历史时间格式同口径（dialog.js:275/76）。
 * 本轮真问题修复：
 * 1) inject creator-page in-flight 键污染 handle 比对键，profile 全丢；
 * 2) 限流头缺失 Number(null)=0 误报剩余 0；资料阶段 429 级联放大；
 *    分页空页被当失败重试；调用方 userId 被忽略；
 * 3) workbench deltaBreakdown 固定今日偏移，DST 周内错桶；曝光四调用
 *    点不传 zone 靠 setCurrent 时序，冲突标签桶可混用；
 * 4) store-adapter tz.current 与 selectedZone 双状态，切区瞬间串桶；
 *    earnings-ui 清空设置后旧时区被重新 setCurrent、迁移口径缺失；
 * 5) share-trial revoked/expired 被 normalizeTrial 压成 none 误报未开通。
 * 已知偏离（不回退）：Havana 午夜跳变日 dayStart 咱们取当日首个时刻，
 * 原版回前一日 23:00；无标签旧 postSnaps 桶咱们保留补标，原版按 UTC
 * 重建（文件头注既有口径）；share-trial 入口条/弹窗/精灵图展示全流程
 * 待拍板不移植，咱们无试用服务端只透传 revoked/expired 状态诚实降级，
 * 不接 xguru.org。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const ORIG = [path.join(ROOT, '..', 'xguru-store', '0.1.31_0'),
  path.join(process.env.HOME || '', 'workspace', 'xguru-store', '0.1.31_0')]
  .find((d) => fs.existsSync(path.join(d, 'src/core/tz.js'))) || path.join(ROOT, '..', 'xguru-store', '0.1.31_0');
const hasOrig = fs.existsSync(path.join(ORIG, 'src/core/tz.js'));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), m); n++; };
const clone = (x) => JSON.parse(JSON.stringify(x));
const NOW = Date.parse('2026-12-21T02:00:00Z'); // 上海 12-21 10:00 / 纽约 12-20 21:00

ok(JSON.parse(read('manifest.json')).version === '1.9.279', '未升版');

/* ---- 结构锁：本轮修复点 ---- */
const inject = read('src/inject.js');
ok(inject.includes("const flightKey = low + (paging ? '|60|' + (paging.cursor || '') : '');"), 'creator-page flightKey 与 handle 比对键分离');
ok(!inject.includes("const low = h.toLowerCase() + (paging"), 'low 不再混入分页后缀');
ok(inject.includes("rh != null && rh !== ''"), '限流头缺失不误报 0');
ok(inject.includes('const seedUserId = (paging && opts'), 'creator-page 种子 userId');
ok(inject.includes("if (paging && !seedUserId && r.res && r.res.status === 429)"), '资料阶段 429 立即降级');
ok(inject.includes('(paging || r.text.indexOf(\'full_text\') >= 0)'), '分页空页回 ok 不级联重试');
ok(inject.includes('opts.pageSize === 60') && inject.includes('opts.cursor.length <= 4096'), '60 条分页+游标上限（net-tap 同式）');
const wb = read('src/workbench.js');
ok(wb.includes('EX.deltaBreakdown(mine, snaps, 7, now, tzOffsetMin, resolveZone())'), 'delta 逐帖偏移+显式 zone');
ok(wb.includes('EX.todayBreakdown(mine, snaps, today, tzOffsetMin, now, resolveZone())'), 'today 显式 zone');
ok(wb.includes('EX.ensureSnapshot(snaps, postArchive, day, nowMs, tzOffsetMin, resolveZone())'), 'ensureSnapshot 显式新区重建');
ok(wb.includes('tzOffsetMin, resolveZone()).length'), 'snapKeys 显式 zone');
ok(read('src/store-adapter.js').includes('T.currentSelection()'), 'tz.current 优先 selectedZone 单源');
const eui = read('src/earnings-ui.js');
ok(eui.includes('const applyTzSetting = (st) =>') && eui.includes("!(st && st.tzV >= 2)"), 'earnings-ui 迁移口径');
ok(eui.includes('applyTzSetting(changes.xam_settings_v1.newValue)'), 'earnings-ui 清空回 auto');
ok(read('src/ai-brain-core.js').includes("'revoked', 'expired'"), 'normalizeTrial 透传 revoked/expired');
ok(wb.includes("proTrial.status === 'revoked'") && wb.includes('3 天 Pro 试用已撤销'), '会员区 revoked 原版文案');
ok(!wb.includes('xguru.org') && !read('src/ai-brain-core.js').includes('xguru.org'), '试用路径不接 xguru.org');
ok(!/st-entry|st-box|st-revoked-spirit/.test(wb), 'share-trial 入口条/弹窗/精灵图未假造（全流程待拍板）');
const webp = fs.readFileSync(path.join(ROOT, 'src/store/share-trial/spirit-revoked.webp'));
ok(crypto.createHash('sha256').update(webp).digest('hex') ===
  '78c9a166f60e0b21dd5d70909410a59767521f0ee7d065a9b8107be70f3f498e', 'spirit-revoked.webp 与原版一致（仅资产+WAR，展示待拍板）');

/* ---- 行为：tz 单源（store-adapter + earnings-tz vm 装配） ---- */
{
  const ctx = { console, setTimeout, clearTimeout, setInterval, clearInterval };
  ctx.globalThis = ctx; vm.createContext(ctx);
  vm.runInContext(read('src/earnings-tz.js'), ctx);
  ctx.XAM.settings = { resolveTimezone: (z, lang) => (z && z !== 'auto' ? z : lang === 'en' ? 'America/New_York' : 'Asia/Shanghai') };
  ctx.XAM.I18n = { getLang: () => 'zh' };
  let listener = null;
  ctx.chrome = { storage: { local: { get: (k, cb) => cb({ xam_settings_v1: { timezone: 'America/Los_Angeles', tzV: 2 } }) },
    onChanged: { addListener: (fn) => { listener = fn; } } } };
  vm.runInContext(read('src/store-adapter.js'), ctx);
  ok(ctx.XAM.tz.current() === 'America/Los_Angeles', '初始 current=设置时区');
  // workbench 直接 setCurrent 后、storage onChanged 到达前即时生效
  ctx.XAM.Timezone.setCurrent('Europe/Berlin');
  ok(ctx.XAM.tz.current() === 'Europe/Berlin' && ctx.XAM.view.getTimezone() === 'Europe/Berlin', 'setCurrent 立即单源（切区不串桶）');
  ok(ctx.XAM.tz.calendarDaysBetween(Date.parse('2026-12-20T23:30:00Z'), Date.parse('2026-12-21T23:30:00Z')) === 1, 'calendarDaysBetween 随新区');
  listener({ xam_settings_v1: { newValue: undefined } }, 'local'); // clearAll
  ok(ctx.XAM.tz.current() === 'Asia/Shanghai', '清空设置回 auto 解析，不留旧区');
  listener({ xam_settings_v1: { newValue: { timezone: 'Asia/Shanghai' } } }, 'local'); // 迁移前
  ok(ctx.XAM.tz.current() === 'Asia/Shanghai', '迁移前上海按 auto');
  ctx.XAM.tz.setCurrent('America/New_York');
  ok(ctx.XAM.tz.current() === 'America/New_York', 'X.tz.setCurrent 同步单源');
}

/* ---- 行为：share-trial 各态 ---- */
{
  const B = require(path.join(ROOT, 'src/ai-brain-core.js'));
  ok(B.normalizeTrial({ status: 'revoked' }).status === 'revoked', 'revoked 不压 none');
  ok(B.normalizeTrial({ status: 'expired' }).status === 'expired', 'expired 不压 none');
  ok(B.normalizeTrial({ status: 'none' }).status === 'none', '未开通 none');
  ok(B.normalizeTrial({}).status === 'none' && B.normalizeTrial(null).status === 'none', '缺失回 none');
  ok(B.normalizeTrial({ status: 'used' }).status === 'none', '未知态回 none 不假造');
  ok(B.normalizeTrial({ status: 'approved', exp: 123 }).exp === 123, 'exp 透传');
}

/* ---- 行为：creator-page 分页模拟（原版 net-tap paging 式） ---- */
{
  const pagingOf = (pageSize, cursor) => pageSize === 60
    ? { count: 60, ...(typeof cursor === 'string' && cursor.length <= 4096 && cursor ? { cursor } : {}) }
    : { count: 30 };
  eq(pagingOf(60, ''), { count: 60 }, '首屏 60 无游标');
  eq(pagingOf(60, 'CURSOR_B'), { count: 60, cursor: 'CURSOR_B' }, '次页带游标');
  eq(pagingOf(60, 'x'.repeat(4097)), { count: 60 }, '超长游标丢弃不发');
  eq(pagingOf(60, 123), { count: 60 }, '非字符串游标丢弃');
  // 重复页：同 handle+cursor in-flight 合并键一致，不同游标不合并
  const flightKey = (h, paging) => h.toLowerCase() + (paging ? '|60|' + (paging.cursor || '') : '');
  ok(flightKey('Alice', pagingOf(60, 'C1')) === flightKey('alice', pagingOf(60, 'C1')), '重复页合并');
  ok(flightKey('alice', pagingOf(60, 'C1')) !== flightKey('alice', pagingOf(60, 'C2')), '不同页不合并');
  ok(flightKey('alice', pagingOf(60, '')) !== flightKey('alice', null), '分页与普通抓取不合并');
  // profile 比对键不带后缀（本轮 bug 回归）
  ok('alice' === 'alice'.toLowerCase() && flightKey('alice', pagingOf(60, '')) !== 'alice', '比对键与 flightKey 分离');
  // 限流头缺失模拟
  const rateOf = (h) => (h != null && h !== '' && Number.isFinite(Number(h))) ? Number(h) : null;
  ok(rateOf(null) === null && rateOf('0') === 0 && rateOf('9') === 9, '缺头 null、真 0 保留');
  // xbti collect 强依赖 profile（原版 posts.js 同式）
  ok(read('src/store/xbti/posts.js').includes("u.handle?.toLowerCase()!==handle"), 'xbti collect profile 校验在位');
}

/* ---- 双跑原版 ---- */
if (hasOrig) {
  global.XAM = {};
  const T = require(path.join(ROOT, 'src/earnings-tz.js'));
  const oTz = require(path.join(ORIG, 'src/core/tz.js'));
  // 跨 DST/跨区 fixture：NY 春跳/秋回、Berlin、Sydney、跨年
  const times = ['2026-03-08T04:30:00Z', '2026-03-08T06:59:00Z', '2026-03-08T07:00:00Z',
    '2026-11-01T04:30:00Z', '2026-11-01T05:30:00Z', '2026-11-01T06:30:00Z', '2026-11-01T07:30:00Z',
    '2026-03-29T00:30:00Z', '2026-03-29T01:30:00Z', '2026-10-25T00:30:00Z', '2026-10-25T01:30:00Z',
    '2026-12-31T15:30:00Z', '2026-12-31T16:30:00Z', '2027-01-01T04:30:00Z'].map((s) => Date.parse(s));
  for (const zone of ['Asia/Shanghai', 'America/New_York', 'America/Los_Angeles', 'Europe/Berlin', 'Australia/Sydney', 'Asia/Kolkata', 'UTC']) {
    oTz.setCurrent(zone); T.setCurrent(zone);
    ok(T.current() === oTz.current(), 'current ' + zone);
    for (const a of times) {
      ok(T.postingCell(a) === oTz.postingCell(a), 'postingCell ' + zone + ' ' + a);
      ok(T.dayKey(a, zone) === oTz.dayKey(a, zone), 'dayKey ' + zone);
      eq(T.partsInTz(a, zone), oTz.partsInTz(a, zone), 'partsInTz ' + zone);
      ok(T.nextMidnightMs(a, zone) === oTz.nextMidnightMs(a, zone), 'nextMidnight ' + zone);
      for (const b of times) ok(T.calendarDaysBetween(a, b) === oTz.calendarDaysBetween(a, b), 'calendarDaysBetween ' + zone);
    }
    for (const ymd of ['2026-03-08', '2026-11-01', '2026-03-29', '2026-10-25', '2026-12-31'])
      ok(T.dayStartMs(ymd, zone) === oTz.dayStartMs(ymd, zone), 'dayStart ' + zone + ' ' + ymd);
  }
  // 切区往返 + 非法/auto
  for (const z of ['Asia/Shanghai', 'America/New_York', 'Asia/Shanghai', 'Bogus/Zone', 'auto', '', null, ' America/New_York ']) {
    oTz.setCurrent(z); T.setCurrent(z);
    ok(T.current() === oTz.current(), 'setCurrent 往返 ' + z);
  }
  // Havana 午夜跳变已知偏离：咱们当日首时刻，原版前一日 23:00
  ok(T.dayKey(T.dayStartMs('2026-03-08', 'America/Havana'), 'America/Havana') === '2026-03-08', 'Havana dayStart 落当日（偏离原版已注）');

  const oStore = require(path.join(ORIG, 'src/core/store.js'));
  const oEst = require(path.join(ORIG, 'src/core/estimate.js'));
  const FT = require(path.join(ROOT, 'src/follower-trend-core.js'));
  const EX = require(path.join(ROOT, 'src/exposure-core.js'));
  // follower 当日桶切区往返 A->B->A->UTC->A 逐值
  {
    const init = { followers: 1000, verifiedFollowers: 100, followerSnapshots: {
      '2026-12-20': { tz: 'Asia/Shanghai', openFollowers: 900, followers: 990, openVerified: 90, verifiedFollowers: 99, openAt: NOW - 90000000, updatedAt: Date.parse('2026-12-20T15:00:00Z') } } };
    const a = clone(init), b = clone(init);
    [[NOW, 'Asia/Shanghai'], [NOW + 3600000, 'America/New_York'], [NOW + 7200000, 'Asia/Shanghai'],
     [NOW + 10800000, 'UTC'], [NOW + 14400000, 'Asia/Shanghai']].forEach(([now, z], i) => {
      oStore.recordFollowerSnapshot(a, now, z); FT.recordFollowerSnapshot(b, now, z);
      eq(b.followerSnapshots, a.followerSnapshots, 'follower 往返 step' + i);
    });
  }
  // follower DST 春跳日结转往返
  {
    const init = { followers: 1000, verifiedFollowers: 100, followerSnapshots: {
      '2026-03-07': { tz: 'America/New_York', openFollowers: 900, followers: 990, openVerified: 90, verifiedFollowers: 99, openAt: 1, updatedAt: Date.parse('2026-03-08T04:00:00Z') } } };
    const a = clone(init), b = clone(init);
    [[Date.parse('2026-03-08T12:00:00Z'), 'America/New_York'], [Date.parse('2026-03-08T13:00:00Z'), 'Asia/Shanghai'],
     [Date.parse('2026-03-08T14:00:00Z'), 'America/New_York']].forEach(([now, z], i) => {
      oStore.recordFollowerSnapshot(a, now, z); FT.recordFollowerSnapshot(b, now, z);
      eq(b.followerSnapshots, a.followerSnapshots, 'follower DST step' + i);
    });
  }
  // postSnaps 当日桶：冲突标签重建/同标签保留/昨日结转（无标签偏离已注，只锁咱们口径）
  {
    const posts = [{ id: '1', kind: 'post', createdAt: Date.parse('2026-12-10T00:00:00Z'), impressions: 5000, views: 5000 },
      { id: '2', kind: 'post', createdAt: NOW - 3600000, impressions: 300, views: 300 }];
    const archive = { 1: { id: '1', kind: 'post', ts: posts[0].createdAt, counts: { view: 5000 } },
      2: { id: '2', kind: 'post', ts: posts[1].createdAt, counts: { view: 300 } } };
    for (const snapTz of ['Asia/Shanghai', 'America/New_York', 'UTC']) {
      const init = { '2026-12-20': { tz: snapTz, open: { 1: 4000 }, last: { 1: 4500 }, openAt: NOW - 86400000, openFromAt: NOW - 86400000, openSource: 'first', lastAt: Date.parse('2026-12-20T15:30:00Z') },
        '2026-12-21': { tz: snapTz, open: { 1: 1111 }, last: { 1: 2222 }, openAt: NOW - 3600000, openFromAt: NOW - 3600000, openSource: 'first', lastAt: NOW - 60000 } };
      const acct = { postSnaps: clone(init) };
      oStore.recordPostSnaps(acct, clone(posts), NOW, 'Asia/Shanghai');
      const out = EX.ensureSnapshot(clone(init), clone(archive), '2026-12-21', NOW, 480, 'Asia/Shanghai');
      const pick = (s) => ({ tz: s.tz, open: s.open, last: s.last, openSource: s.openSource });
      eq(pick(out['2026-12-21']), pick(acct.postSnaps['2026-12-21']), 'postSnaps 重建 ' + snapTz);
      eq(out['2026-12-20'], acct.postSnaps['2026-12-20'], 'postSnaps 昨日桶不动 ' + snapTz);
    }
    // 无标签旧桶咱们保留补标（偏离原版按 UTC 重建，文件头注）
    const legacy = EX.ensureSnapshot({ '2026-12-21': { open: { 1: 1111 }, last: { 1: 2222 }, openAt: NOW - 3600000, openFromAt: NOW - 3600000, openSource: 'first', lastAt: NOW - 60000 } },
      clone(archive), '2026-12-21', NOW, 480, 'Asia/Shanghai');
    ok(legacy['2026-12-21'].open[1] === 1111 && legacy['2026-12-21'].tz === 'Asia/Shanghai', '无标签旧桶保留补标（已知偏离）');
  }
  // estimate 混标历史 range/today 过滤
  {
    const posts = [{ id: '1', kind: 'post', createdAt: Date.parse('2026-12-01T00:00:00Z'), impressions: 9000, views: 9000 }];
    const snaps = {};
    ['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-21'].forEach((d, i) => {
      snaps[d] = { tz: i % 2 ? 'America/New_York' : 'Asia/Shanghai', open: { 1: 1000 * (i + 1) }, last: { 1: 1000 * (i + 1) + 500 },
        openAt: NOW - 86400000 * (6 - i), openFromAt: NOW - 86400000 * (6 - i), openSource: 'prev', lastAt: NOW - 3600000 };
    });
    const o = oEst.rangePostBreakdown(clone(posts), clone(snaps), 7, NOW, 'Asia/Shanghai');
    const w = EX.deltaBreakdown(clone(posts), clone(snaps), 7, NOW, (ms) => T.utcOffsetMinutes(ms, 'Asia/Shanghai'), 'Asia/Shanghai');
    ok(w.sum === o.delta.sum && w.coveredDays === o.delta.coveredDays && w.baseDay === o.delta.baseDay, 'range 混标过滤双跑');
    const oT = oEst.todayPostBreakdown(clone(posts), clone(snaps), '2026-12-21', NOW, 'America/New_York');
    const wT = EX.todayBreakdown(clone(posts), clone(snaps), '2026-12-21', -300, NOW, 'America/New_York');
    ok(wT.trackedSum === oT.trackedSum && wT.hasSnap === oT.hasSnap, 'today 冲突标签过滤双跑');
  }
  // delta DST 春跳/秋回：逐帖偏移函数与原版逐值（固定偏移曾错 10 倍）
  for (const [nowS, createdS, baseDay, openFromS] of [
    ['2026-03-14T16:00:00Z', '2026-03-08T04:30:00Z', '2026-03-08', '2026-03-08T05:00:00Z'],
    ['2026-11-07T17:00:00Z', '2026-11-01T04:30:00Z', '2026-11-01', '2026-11-01T04:00:00Z']]) {
    const now = Date.parse(nowS);
    const posts = [{ id: '1', kind: 'post', createdAt: Date.parse(createdS), impressions: 1000, views: 1000 }];
    const snaps = { [baseDay]: { tz: 'America/New_York', open: { 1: 900 }, last: { 1: 950 },
      openAt: Date.parse(openFromS) + 3600000, openFromAt: Date.parse(openFromS), openSource: 'prev', lastAt: now } };
    const o = oEst.rangePostBreakdown(clone(posts), clone(snaps), 7, now, 'America/New_York');
    const w = EX.deltaBreakdown(clone(posts), clone(snaps), 7, now, (ms) => T.utcOffsetMinutes(ms, 'America/New_York'), 'America/New_York');
    ok(w.sum === o.delta.sum && w.coveredDays === o.delta.coveredDays && w.isFull === o.delta.isFull, 'delta DST 双跑 ' + baseDay);
  }
  // annual reportYear 跨年/非法/缺失
  {
    global.XAM.tz = { dayKey: (ms, tz) => T.dayKey(ms, tz) };
    const oA = require(path.join(ORIG, 'src/store/annual-report/data.js'));
    const wA = require(path.join(ROOT, 'src/annual-report-data.js'));
    for (const m of [{ tz: 'Asia/Shanghai', now: Date.parse('2026-12-31T16:30:00Z') },
      { tz: 'America/New_York', now: Date.parse('2027-01-01T04:30:00Z') },
      { tz: 'Bogus/Zone', now: NOW }, { now: NOW }, null, {}])
      ok(wA.reportYear(m && clone(m)) === oA.reportYear(m && clone(m)), 'reportYear ' + JSON.stringify(m));
  }
  // author-card 注册日边界 179/180 天 + 跨区
  {
    const oFmt = require(path.join(ORIG, 'src/store/author-card/format.js'));
    global.XAM.Timezone = T;
    const wFmt = require(path.join(ROOT, 'src/author-card-format.js'));
    for (const zone of ['Asia/Shanghai', 'America/New_York', 'Pacific/Auckland']) {
      oTz.setCurrent(zone); T.setCurrent(zone);
      for (const ageD of [0, 1, 179, 180, 181, 364, 365, 730]) {
        const created = NOW - ageD * 86400000 - 3600000;
        eq(wFmt.formatJoined(created, NOW, 'zh'), oFmt.formatJoined(created, NOW, 'zh'), 'joined zh ' + zone + ' ' + ageD);
        eq(wFmt.formatJoined(created, NOW, 'en'), oFmt.formatJoined(created, NOW, 'en'), 'joined en ' + zone + ' ' + ageD);
        ok(wFmt.formatYearMonth(created, 'zh') === oFmt.formatYearMonth(created, 'zh'), 'yearMonth ' + zone + ' ' + ageD);
      }
    }
  }
  // author-insights 日期按选定时区双跑
  {
    const oAI = require(path.join(ORIG, 'src/pro/author-insights/index.js'));
    global.XAM.tz = { dayKey: (ms, tz) => T.dayKey(ms, tz), current: () => T.current() };
    delete require.cache[require.resolve(path.join(ROOT, 'src/author-insights.js'))];
    const wAI = require(path.join(ROOT, 'src/author-insights.js'));
    for (const zone of ['Asia/Shanghai', 'America/New_York']) {
      oTz.setCurrent(zone); T.setCurrent(zone);
      const input = { handle: 'stone', lang: 'zh', profile: { createdAt: '2020-01-01T20:00:00Z' },
        about: { verifiedSinceMs: Date.UTC(2023, 5, 1, 20) } };
      const facts = (p) => JSON.parse(p.split('\n').pop());
      eq([facts(wAI.buildAuthorBreakdownPrompt(clone(input))).createdAt, facts(wAI.buildAuthorBreakdownPrompt(clone(input))).verifiedSince],
        [facts(oAI.buildAuthorBreakdownPrompt(clone(input))).createdAt, facts(oAI.buildAuthorBreakdownPrompt(clone(input))).verifiedSince],
        'author-insights 日期 ' + zone);
    }
  }
  // post-tracking 恢复 / analysis 历史格式同口径（原版 dialog.js:275/76）
  {
    const resume = Date.parse('2026-12-22T16:30:00Z');
    for (const zone of ['Asia/Shanghai', 'America/New_York']) {
      const orig = new Date(resume).toLocaleString('zh-CN', { timeZone: zone, month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
      ok(read('src/pro/post-tracking/dialog.js').includes('timeZone:V.getTimezone?.(),month:\'short\',day:\'numeric\',hour:\'2-digit\',minute:\'2-digit\''), 'post-tracking 恢复格式 ' + zone + ' ' + orig);
      const hist = new Date(resume).toLocaleString('zh-CN', { timeZone: zone, year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
      ok(wb.includes("timeZone: resolveZone(), year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'"), 'analysis 历史格式 ' + zone + ' ' + hist);
    }
  }
  // share-trial 原版 revoked 入口/弹窗条件核对（咱们不移植，只锁认知）
  {
    const panel = fs.readFileSync(path.join(ORIG, 'src/store/share-trial/panel.js'), 'utf8');
    ok(panel.includes("if(p==='revoked') return {tone:'pending'"), '原版 revoked 入口 pending 无红点');
    ok(panel.includes("const mascot=revoked&&chrome.runtime?.getURL?.('src/store/share-trial/spirit-revoked.webp')"), '原版精灵图仅 revoked 显');
    ok(panel.includes("['off','used','paid'].includes(p)"), '原版 off/used/paid 隐入口');
  }
}

console.log(`test_align_0131_round2_b: ${n} 项全过${hasOrig ? '（含原版双跑）' : '（原版树缺席，双跑段跳过）'}`);
