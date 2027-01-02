'use strict';
/* v1.9.261：热点页两档+趋势卡常显、粉丝总数链、精灵 idle、入口探头不常驻 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const R = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(R, p), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', name, e.message); } };

// 热点两档
const vm = require('vm');
const ctx = { console, Date, Math, Set, Map, Object, Array, String, Number, JSON, Intl };
ctx.globalThis = ctx; ctx.window = ctx; ctx.navigator = { language: 'zh-CN', languages: ['zh-CN'] };
ctx.document = { documentElement: { lang: '' }, cookie: '' };
vm.createContext(ctx);
for (const f of ['src/settings.js', 'src/text-core.js', 'src/earnings-sync-core.js'])
  vm.runInContext(read(f), ctx, { filename: f });
const S = ctx.XAM.settings;
ok('默认 为你推荐', () => assert.strictEqual(S.normSettings({}).workbenchHotFilter, 'match'));
ok('存量 all 归一 match', () => assert.strictEqual(S.normSettings({ workbenchHotFilter: 'all' }).workbenchHotFilter, 'match'));
ok('fast 尊重', () => assert.strictEqual(S.normSettings({ workbenchHotFilter: 'fast' }).workbenchHotFilter, 'fast'));
const wb = read('src/workbench.js');
ok('筛选行两档', () => {
  assert.ok(wb.includes("['match', ic('interest'), t('为你推荐')]"));
  assert.ok(!wb.includes("['all', ic('hot'), t('全部')]"));
  assert.ok(!wb.includes("t('高匹配')]"));
});
ok('趋势卡常显无早退', () => {
  assert.ok(!wb.includes("if (!ready && !trendBusy && !trendFailed) return '';"));
  assert.ok(wb.includes('const pending = !ready && !trendFailed && !tooFew;'));
});
ok('状态行 notice 红字（第十六轮 D 区：任一 notice 挂 warn）', () => assert.ok(wb.includes("(hotSt.kind === 'cooldown' || hotNotice) ? ' warn'")));
ok('空状态原版文案', () => assert.ok(wb.includes('暂无热帖。这里会显示近 24 小时发布')));

// 粉丝链
const T = ctx.XAM.Text;
ok('mergeAuthors fc=0 不洗正数', () => {
  const out = T.mergeAuthors({ a: { name: 'A', fc: 11116, post: [] } }, { a: { name: 'A', fc: 0, post: [] } });
  assert.strictEqual(out.a.fc, 11116);
  const out2 = T.mergeAuthors({ a: { name: 'A', fc: 0, post: [] } }, { a: { name: 'A', fc: 11116, post: [] } });
  assert.strictEqual(out2.a.fc, 11116);
});
const SC = ctx.XAM.EarningsSyncCore;
ok('parseOverview followers relationship_counts', () => {
  const o = SC.parseOverview({ data: { viewer_v2: { user_results: { result: {
    current_time_series: [{ timestamp: Math.floor(Date.now() / 1000), engagement_type: 'Displayed', count: 5 }],
    relationship_counts: { followers: 11116 }, verified_follower_count: 6250,
    core: { screen_name: 'lostindream', name: '顽石' } } } } } });
  assert.strictEqual(o.followers, 11116);
  assert.strictEqual(o.handle, 'lostindream');
});
ok('parseOverview followers legacy 兜底', () => {
  const o = SC.parseOverview({ data: { viewer_v2: { user_results: { result: {
    current_time_series: [{ timestamp: Math.floor(Date.now() / 1000), engagement_type: 'Displayed', count: 5 }],
    legacy: { followers_count: 11116, screen_name: 'lostindream' } } } } } });
  assert.strictEqual(o.followers, 11116);
});
ok('快照跨账号重置', () => {
  assert.ok(read('src/earnings-ui.js').includes('crossAcct'));
  assert.ok(read('src/content.js').includes("typeof p0.handle === 'string' && p0.handle && p0.handle.toLowerCase() !== h")); // 第十七轮 C
  assert.ok(!wb.includes('handle: (s && s.handle) || handle'));
});
ok('粉丝补取', () => assert.ok(wb.includes('followersBackfillAt') && wb.includes('earningsSync')));

// 精灵 idle + 入口
const css = read('src/workbench.css');
ok('收益行 hero 精灵 hs-float 整身浮动', () => assert.ok(css.includes('animation: hs-float 3.4s ease-in-out infinite')));
ok('动画相位续接', () => assert.ok(wb.includes("setProperty('--xh-t'") && css.includes('animation-delay:var(--xh-t,0s)')));
ok('入口探头不常驻', () => {
  const front = read('src/ai-sprite-front.js');
  assert.ok(front.includes('peek.hidden = true;'));
  assert.ok(!front.includes('peek.hidden = !wr || panelOpen;'));
});
ok('气泡轮动组含原版文案', () => {
  const core = read('src/ai-sprite-core.js');
  for (const s of ['点我出 3 版草稿', '主人，写一篇吗？', '今天发一条？✨']) assert.ok(core.includes(s), s);
});

ok('热帖行按钮描边胶囊', () => {
  assert.ok(css.includes('.xwb-pick .xwb-chip-xs{display:inline-flex;align-items:center;gap:4px;height:27px'));
  assert.ok(css.includes('background:rgba(59,130,246,.12)'));
  assert.ok(css.includes('.xwb-chip-xs.is-watched'));
});
ok('已对标显示取消按钮', () => assert.ok(wb.includes("t('取消对标')") && wb.includes('bench-remove')));
ok('少看图标 ⊖', () => assert.ok(wb.includes('M5.3 8h5.4')));
ok('曝光卡自有数值 since', () => {
  assert.ok(css.includes('.xwb-expo-k{color:var(--mute)}'));
  assert.ok(css.includes('.xwb-expo-grid>div>span{font-size:11px}'));
  assert.ok(css.includes('.xwb-paycal{position:absolute;top:0;right:11px;width:max-content;height:44px'));
});
ok('涨跌斜箭头自绘+色值', () => {
  assert.ok(wb.includes('M2.6 12.8Q8.6 12.4 9.8 3.8'));
  assert.ok(wb.includes('#b44b53') && wb.includes('#22795e'));
});
ok('分享横幅/选题/爆款列表对齐', () => {
  assert.ok(!wb.includes('分享赚会员'));
  assert.ok(css.includes('.xwb-hitrank.r2{background:#8fa0b2}'));
  assert.ok(css.includes('.xwb-topic-go{flex:none;padding:1px 7px'));
});
console.log('结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
