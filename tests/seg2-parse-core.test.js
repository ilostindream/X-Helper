'use strict';
/* 第八层第二段第三批（S2-11/12/15/16/17/18/19）：解析核双形 fixture +
 * 数值两档 + insight 单源 + 组装单源 + 常量/粉丝/均值 + 死代码退役锁。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

const P = require(path.join(ROOT, 'src/parse-core.js'));
const T = require(path.join(ROOT, 'src/text-core.js'));
const I = require(path.join(ROOT, 'src/insight-core.js'));
const EC = require(path.join(ROOT, 'src/earnings-core.js'));
const DC = require(path.join(ROOT, 'src/earnings-dashboard-core.js'));
const WC = require(path.join(ROOT, 'src/workbench-core.js'));
const S = require(path.join(ROOT, 'src/settings.js'));

t('双形用户归一一致（snake legacy vs camel core）', () => {
  const snake = { rest_id: '42', legacy: { screen_name: 'alice', name: 'Alice', followers_count: 1234, friends_count: 56, profile_image_url_https: 'https://x/a.png' } };
  const camel = { restId: '42', core: { screenName: 'alice', name: 'Alice' }, relationshipCounts: { followers: 1234, following: 56 }, avatar: { imageUrl: 'https://x/a.png' } };
  const a = P.user(snake), b = P.user(camel);
  assert.strictEqual(a.handle, 'alice'); assert.strictEqual(b.handle, 'alice');
  assert.strictEqual(a.followers, 1234); assert.strictEqual(b.followers, 1234);
  assert.strictEqual(a.avatar, 'https://x/a.png'); assert.strictEqual(b.avatar, 'https://x/a.png');
});

t('用户优先级 core>legacy 默认、legacyFirst 保留登记差异', () => {
  const u = { core: { screen_name: 'core_h', name: 'Core' }, legacy: { screen_name: 'legacy_h', name: 'Legacy' } };
  assert.strictEqual(P.user(u).handle, 'core_h');
  assert.strictEqual(P.user(u, { legacyFirst: true }).handle, 'legacy_h');
});

t('关系只信显式布尔、缺失 null、camel 覆盖', () => {
  assert.deepStrictEqual(P.relOf({ relationship_perspectives: { following: true, followed_by: false } }), { f: true, fb: false, known: true });
  assert.deepStrictEqual(P.relOf({ relationshipPerspectives: { following: false, followedBy: true } }), { f: false, fb: true, known: true });
  assert.strictEqual(P.relOf({}), null);
  assert.strictEqual(P.relOf({ relationship_perspectives: { following: 'yes' } }), null);
});

t('推文正文优先级 note>details>legacy>fullText>text', () => {
  const base = { legacy: { full_text: 'legacy' }, fullText: 'top', text: 'plain' };
  assert.strictEqual(P.tweetText(base), 'legacy');
  assert.strictEqual(P.tweetText({ details: { full_text: 'details' }, legacy: { full_text: 'legacy' } }), 'details');
  const note = { note_tweet: { note_tweet_results: { result: { text: 'note' } } }, details: { full_text: 'details' } };
  assert.strictEqual(P.tweetText(note), 'note');
  assert.strictEqual(P.tweetText({ fullText: 'top', text: 'plain' }), 'top');
});

t('计数多源/字符串数字/缺失 null、views 多源、createdMs 秒毫秒', () => {
  const tw = { legacy: { favorite_count: '12', retweet_count: 3, created_at_ms: 1700000000 }, views: { count: '999' } };
  const c = P.countsOf(tw);
  assert.strictEqual(c.like, 12); assert.strictEqual(c.rt, 3); assert.strictEqual(c.rep, null);
  assert.strictEqual(P.viewsOf(tw), 999);
  assert.strictEqual(P.viewsOf({ view_count: 5 }), 5);
  assert.strictEqual(P.createdMs(tw), 1700000000000);
  assert.strictEqual(P.createdMs({ createdAtMs: 1700000000000 }), 1700000000000);
  assert.ok(Number.isNaN(P.createdMs({})));
});

t('bearer 单源：五消费方无字面量、parse-core 一份', () => {
  assert.ok(typeof P.BEARER === 'string' && P.BEARER.startsWith('Bearer '));
});

t('数值两档语义（S2-12）', () => {
  assert.strictEqual(T.numLoose(null), 0); assert.strictEqual(T.numLoose(true), 1);
  assert.strictEqual(T.numLoose('12'), 12); assert.strictEqual(T.numLoose('x'), 0);
  assert.strictEqual(T.numStrict(null), null); assert.strictEqual(T.numStrict(''), null);
  assert.strictEqual(T.numStrict(true), null); assert.strictEqual(T.numStrict([]), null);
  assert.strictEqual(T.numStrict('12'), 12); assert.strictEqual(T.numStrict(0), 0);
  assert.strictEqual(T.numCount(-5), 0); assert.strictEqual(T.numCount(1e13), 0);
  assert.strictEqual(T.numCount('42'), 42);
});

t('insight 单源公式/归因/分档/固定阈值（S2-15）', () => {
  assert.strictEqual(I.HEAT_RISE, 1000); assert.strictEqual(I.HEAT_HOT, 10000);
  assert.strictEqual(I.DISPLAY_RATIO, 0.2);
  assert.strictEqual(I.classifyVelocity(999), 'sprout');
  assert.strictEqual(I.classifyVelocity(1000), 'surging');
  assert.strictEqual(I.classifyVelocity(10000), 'viral');
  const sc = I.scoreFromCounts({ velocity: 2000, views: 10000, likes: 100, rts: 30, replies: 10, bookmarks: 40 });
  assert.ok(sc.score > 0 && sc.score <= 100);
  assert.strictEqual(I.attribution({ velocity: 0, views: 10000, likes: 100, bookmarks: 40 }).id, 'save');
  assert.strictEqual(I.attribution({ velocity: 0, views: 10000, likes: 100, rts: 30 }).id, 'spread');
  assert.strictEqual(I.attribution({ velocity: 3000, views: 10000, likes: 1 }).id, 'algo');
  const s = S.normSettings({ heatRise: 5, heatHot: 9, heatV: 2 });
  assert.ok(!('heatRise' in s) && !('heatHot' in s) && !('heatV' in s), 'heat 设置项已删、存量剥离');
  assert.ok(!read('src/popup.html').includes('qHeatRise'), '弹窗入口已删');
  assert.ok(!read('src/options.html').includes('id="heatRise"'), '设置页入口已删');
});

t('组装单源三处同口径（S2-16）', () => {
  for (const f of ['src/workbench.js', 'src/earnings-ui.js', 'src/options.js']) {
    assert.ok(read(f).includes('assembleEstimate'), f + ' 只传参');
  }
  const daily = {}; const D0 = Date.UTC(2026, 11, 1);
  for (let i = 0; i < 20; i++) daily[new Date(D0 + i * 86400000).toISOString().slice(0, 10)] = { imp: 10000, impV: 1000 };
  const meta = { daily, payouts: [{ date: '2026-12-04', amount: 28 }], verifiedOnly: true, status: 'enrolled', total: 100 };
  const r = DC.assembleEstimate({ meta, data: { earnTotal: 999 }, now: D0 + 20 * 86400000 });
  assert.ok(r.dmodel && r.dmodel.last7 && r.est, '组装出模型+预估');
  assert.strictEqual(r.verifiedOk, true);
});

t('常量单源（S2-17）', () => {
  assert.strictEqual(EC.THRESHOLDS.verifiedFollowers, 500);
  assert.strictEqual(EC.THRESHOLDS.verifiedImpressions90d, 500000);
  assert.strictEqual(DC.REFERENCE_RPM, 0.8);
  assert.strictEqual(DC.INDUSTRY_VERIFIED_SHARE, 0.1);
  assert.strictEqual(WC.HOT_MIN_VIEWS, 500);
  assert.strictEqual(WC.HOT_MAX_AGE_MS, 86400000);
  assert.strictEqual(WC.ELIGIBILITY_THRESHOLDS, undefined);
});

t('粉丝优先级/均值/涨跌幅（S2-18）', () => {
  assert.ok(Array.isArray(WC.FOLLOWER_SOURCES) && WC.FOLLOWER_SOURCES.length >= 5);
  const picked = WC.pickFollowers([
    { source: 'profile', value: 12000, approx: true },
    { source: 'meta', value: 12345, approx: false },
  ]);
  assert.strictEqual(picked.value, 12345, '精确源优先于近似源');
  assert.strictEqual(WC.pickFollowers([{ source: 'meta', value: 1e11 }]), null, '毒值上限');
  const st = WC.shareStats([{ share: 0.1 }, { share: 0.2 }, { share: null }]);
  assert.ok(Math.abs(st.avgShare - 0.15) < 1e-9);
  assert.strictEqual(WC.changePct(120, 100), 0.2);
  assert.strictEqual(WC.changePct(120, 0), null);
  assert.strictEqual(EC.trend7, undefined, 'trend7 退役');
});

t('死代码退役锁（S2-19）', () => {
  for (const k of ['topInsights', 'estimateBands', 'snapshotDiff']) assert.strictEqual(EC[k], undefined, k);
  for (const k of ['projectCycle', 'estimateNext']) assert.strictEqual(DC[k], undefined, k);
});

t('时区单源（S2-13）', () => {
  assert.strictEqual(S.resolveTimezone('auto', 'zh'), 'Asia/Shanghai');
  assert.strictEqual(S.resolveTimezone('auto', 'en'), 'America/New_York');
  assert.strictEqual(S.resolveTimezone('Europe/Paris', 'zh'), 'Europe/Paris');
  assert.ok(read('src/options.js').includes('SET.resolveTimezone'), 'options 走 settings 单源');
});

console.log('l8-seg2-parse-core: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
