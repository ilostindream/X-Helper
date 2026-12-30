const fs = require('fs'); const assert = require('assert'); const path = require('path');
const ROOT = path.join(__dirname, '..');
global.window = global; global.XAM = global.XAM || {};
require(path.join(ROOT, 'src/text-core.js'));
const C = require(path.join(ROOT, 'src/workbench-core.js'));
require(path.join(ROOT, 'src/benchmarks-core.js'));
const BC = globalThis.XAM.BenchmarksCore;
const wb = fs.readFileSync(path.join(ROOT, 'src/workbench.js'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'src/workbench.css'), 'utf8');
const inj = fs.readFileSync(path.join(ROOT, 'src/inject.js'), 'utf8');
const i18n = require('./helpers/i18n.js').virtualSource();

// 1) 数据页三状态分类
assert.strictEqual(C.dataPageState({ loaded: false, hasData: true, hasChart: true }), 'loading');
assert.strictEqual(C.dataPageState({ loaded: true, hasData: false, hasChart: false }), 'locked');
assert.strictEqual(C.dataPageState({ loaded: true, hasData: true, hasChart: false }), 'nochart');
assert.strictEqual(C.dataPageState({ loaded: true, hasData: true, hasChart: true }), 'full');
assert.ok(wb.includes("pageState === 'loading'") && wb.includes('renderDataSkeleton()'), '骨架屏接线');
assert.ok(wb.includes("pageState === 'locked'"), '未开通态接线');
assert.ok(wb.includes('xwb-chart-empty'), '无主图占位');
assert.ok(css.includes('.xwb-skel') && css.includes('.xwb-elig-track'), '三状态样式');

// 2) 双进度条：门槛/进度/未知不假0/达标
let r = C.eligibilityBars({ verifiedFollowers: 250, verifiedImpressions90d: 125000 });
assert.strictEqual(r.bars[0].threshold, 500); assert.strictEqual(r.bars[0].progress, 0.5);
assert.strictEqual(r.bars[0].remaining, 250); assert.strictEqual(r.bars[1].threshold, 500000);
assert.strictEqual(r.bars[1].progress, 0.25); assert.strictEqual(r.allMet, false);
r = C.eligibilityBars({ verifiedFollowers: null, verifiedImpressions90d: null });
assert.strictEqual(r.bars[0].known, false); assert.strictEqual(r.bars[0].current, null);
assert.strictEqual(r.anyKnown, false);
r = C.eligibilityBars({ verifiedFollowers: 900, verifiedImpressions90d: 600000 });
assert.strictEqual(r.allMet, true); assert.strictEqual(r.bars[0].progress, 1, '超额钳制');
assert.ok(wb.includes('renderEligibilityBars(e, verifiedOk)'), '双进度条渲染接线');

// 3) 创作三屏互斥 + prefs 归一
assert.strictEqual(C.normalizeUiPrefs({ studioScreen: 'skills' }).studioScreen, 'skills');
assert.strictEqual(C.normalizeUiPrefs({ studioScreen: 'bogus' }).studioScreen, 'works');
assert.strictEqual(C.normalizeUiPrefs(null).studioScreen, 'works');
assert.ok(wb.includes("data-act=\"studio-screen\""), '三屏切换按钮');
assert.ok(wb.includes("studioScreen === 'skills' ? studioSkillsHtml(lib) : studioScreen === 'profile' ? studioProfileFullHtml(lib) : worksHtml"), '三屏互斥渲染');
assert.ok(!wb.includes('data-act="studio-scroll" data-v="xwbSkillsCard"'), '旧滚动跳转已退役');

// 4) 精选包：计数诚实 + 赛道保留 + 面板接线
const st = BC.ensureState(null);
const first = BC.addPresetTrack(st, 'growth', 1000);
assert.ok(first.total > 0 && first.added.length === first.total);
const again = BC.addPresetTrack(st, 'growth', 2000);
assert.strictEqual(again.total, 0, '重复导入真新增为0');
assert.strictEqual(again.existing.length, first.total, '已在库如实报');
const presetOne = BC.PRESET_CREATORS[0];
const st2 = BC.ensureState(null);
BC.addBenchmark(st2, { handle: presetOne.handle, name: presetOne.handle });
assert.strictEqual(st2.list[0].track, presetOne.track, '精选成员保留赛道不落custom');
assert.ok(wb.includes('bmPresetOpen') && wb.includes('presetPanelHtml'), '精选包面板状态');
assert.ok(wb.includes('computePresetInstallState(benchState)'), '面板吃现成汇总');
assert.ok(wb.includes("data-act=\"bm-preset-all\""), '补齐未加入按钮');
assert.ok(wb.includes('随扩展内置，不联网更新'), '明示本地内置不冒充服务端');
assert.ok(css.includes('.xwb-bmpresetgrid') && !css.includes('.xwb-bmpresettrack'), '面板样式（bmpresettrack 死样式已删 r9）');

// 5) 热点限流分型
const now = 1000000000000;
assert.strictEqual(C.hotSyncState({ status: 429, retryAt: now + 60000 }, now, true).kind, 'cooldown');
assert.strictEqual(C.hotSyncState({ status: 403, retryAt: now + 60000 }, now, true).kind, 'auth');
assert.strictEqual(C.hotSyncState({ status: 403, successAt: now }, now, true).kind, 'auth');
assert.strictEqual(C.hotSyncState({ reason: 'no-template' }, now, true).kind, 'notemplate');
assert.strictEqual(C.hotSyncState({ failCount: 2, status: 500 }, now, true).kind, 'error');
assert.strictEqual(C.hotSyncState({}, now, true).kind, 'never');
assert.strictEqual(C.hotSyncState({ successAt: now - 3600000 }, now, true).kind, 'stale');
assert.strictEqual(C.hotSyncState({ successAt: now - 60000 }, now, true).kind, 'ok');
assert.strictEqual(C.hotSyncState({ successAt: now }, now, false).kind, 'offline');
assert.strictEqual(C.hotSyncState({ status: 429, retryAt: now + 60000 }, now, true).retryInMs, 60000);
assert.ok(wb.includes('C.hotSyncState(hotRec'), '热点分型渲染接线');
assert.ok(wb.includes("hotSt.kind === 'cooldown' ? ' disabled'"), '冷却期禁用刷新');
assert.ok(wb.includes("ev.data.reason === 'no-template'"), '无模板不罚退避');
assert.ok(inj.includes('rateResetSec') && inj.includes('AbortController'), 'inject回传reset+超时中止');

// 6) 三语：新文案 EN/JA 各一份
for (const k of ['收益资格进度', '补齐未加入', 'AI 工具', '蓝V运营']) { // 认证曝光·90天走 L3 内联三语（十四轮D）
  assert.strictEqual(i18n.split('"' + k + '":').length - 1, 2, '三语键 ' + k);
}
console.log('gapfill29 ok');

// 7) 文案优化填入：能直接替换不弹手动粘贴
const content = fs.readFileSync(path.join(ROOT, 'src/content.js'), 'utf8');
assert.ok(content.includes("const stateOf = () =>"), '替换校验分型');
assert.ok(content.includes("if (stateOf() === 'ok') { succeed(); return; }"), '内容已替换但按钮未亮不误判失败');
assert.ok(content.includes('const retryDirect = () =>'), '空/旧状态直接再替换');
assert.ok(content.includes("if (st !== 'empty' && st !== 'old') return false;"), '新旧并存才降级手动');
assert.ok(content.includes('let ok = await tryReplace();'), '中译英直接重试');
assert.ok(content.includes('proofAttempts'), '校对直接重试');
console.log('gapfill29 replace-retry ok');
