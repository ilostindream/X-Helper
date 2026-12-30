/* v1.9.161：预估口径修复（合并逐日/补零/3 个月引导）+ 悬停卡片式布局 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const mf = JSON.parse(read('manifest.json'));
const V = mf.version;
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const eq = (a, b, m) => assert.strictEqual(a, b, m + ' (got ' + JSON.stringify(a) + ')');
const DAY = 86400000;

/* ===== 1. 预估：3 个月数据才能让 RPM 校准脱离「历史中位数」 ===== */
const EC = require(path.join(ROOT, 'src/earnings-core.js'));
const SC = require(path.join(ROOT, 'src/earnings-sync-core.js'));
const PAYS = [{ date: '2026-12-04', amount: 68.02 }, { date: '2026-11-20', amount: 253.94 }];
const mkDaily = (from, n, impV) => {
  const o = {}, t0 = Date.parse(from + 'T00:00:00Z');
  for (let i = 0; i < n; i++) {
    const k = new Date(t0 + i * DAY).toISOString().slice(0, 10);
    o[k] = { imp: impV * 10, impV: impV };
  }
  return o;
};

t('13 天数据 → RPM 校准无样本，兜底中位数恰是 $160.98', () => {
  const daily = mkDaily('2026-11-29', 13, 3400);
  eq(EC.rpmBands(daily, PAYS), null, '无校准样本');
  const fb = EC.historyFallbackEst(PAYS);
  eq(fb.mid, 160.98, '近两期均值 = 之前显示的「预估 160」');
});

t('90 天数据 → RPM 校准命中，预估回到曝光×单价口径', () => {
  const daily = mkDaily('2026-09-14', 90, 21000);
  const b = EC.rpmBands(daily, PAYS);
  assert.ok(b && b.samples.length >= 2, '至少两期样本');
  eq(b.mode, 'exact', '14 天全覆盖的精确样本');
  assert.ok(b.mid > 0 && b.mid < 1, '单价量级 $' + b.mid.toFixed(3) + '/1K');
  eq(b.samples.length, 2, '两期');
});

t('parseOverview 范围内无曝光日补 0（covered 不再偏小）', () => {
  const ts = Date.parse('2026-11-01T00:00:00Z') / 1000;
  const json = { data: { viewer: { user_results: { result: {
    current_time_series: [
      { timestamp: ts, engagement_type: 'Displayed', count: 100, is_engaging_user_verified: true },
      { timestamp: ts + 10 * DAY / 1000, engagement_type: 'Displayed', count: 50, is_engaging_user_verified: false },
    ],
  } } } } };
  const r = SC.parseOverview(json);
  assert.ok(r, '解析成功');
  eq(Object.keys(r.daily).length, 11, '11 天连续补齐');
  eq(r.daily['2026-11-05'].impV, 0, '中间无曝光日记 0');
  eq(r.daily['2026-11-01'].impV, 100, '首日认证曝光');
});

/* ===== 2. earnings-ui 逐日合并（切片真跑） ===== */
const ui = read('src/earnings-ui.js');
const ms = ui.indexOf('  function mergeDaily(');
const me = ui.indexOf('\n  function store(', ms);
t('earnings-ui 含 mergeDaily 合并逻辑', () => {
  assert.ok(ms > 0 && me > ms, '函数可切片');
});
const mctx = { Date, Math, Number, Object, String, RegExp };
vm.createContext(mctx);
vm.runInContext(ui.slice(ms, me) + ';this.mergeDaily=mergeDaily;', mctx);
const mergeDaily = mctx.mergeDaily;

t('mergeDaily 新数据覆盖同日、保留历史、裁剪 400 天', () => {
  const today = new Date();
  const key = (n) => new Date(today.getTime() - n * DAY).toISOString().slice(0, 10);
  const old = {};
  old[key(5)] = { imp: 10, impV: 1 };
  old[key(500)] = { imp: 1, impV: 1 };
  const incoming = {};
  incoming[key(5)] = { imp: 20, impV: 2 };
  incoming[key(1)] = { imp: 30, impV: 3 };
  const r = mergeDaily(old, incoming);
  eq(r[key(5)].impV, 2, '同日覆盖');
  eq(r[key(1)].impV, 3, '新日并入');
  assert.ok(!(key(500) in r), '400 天前裁掉');
  eq(old[key(5)].impV, 1, '不污染旧对象');
});
t('store 对 daily 走合并而非覆盖', () => {
  assert.ok(ui.includes("Object.prototype.hasOwnProperty.call(meta, 'daily')"), '判断 daily 字段');
  assert.ok(ui.includes('m.daily = mergeDaily(switchedAcct ? {} : prev.daily, meta.daily)'), '同号合并、切号不回灌旧 daily');
});

/* ===== 3. 悬停卡片式布局 ===== */
const core = read('src/tooltip-core.js');
const sandbox = {
  window: {}, document: {
    addEventListener() {}, getElementById: () => ({}),
    createElement: () => ({ style: {}, setAttribute() {} }),
    documentElement: { appendChild() {} }, body: {},
  },
  getComputedStyle: () => ({ backgroundColor: 'rgb(255,255,255)' }),
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(core, sandbox);
const tt = sandbox.XAM && sandbox.XAM.tooltip;

t('卡片布局产出头部/分数卡/网格/脚注', () => {
  const h = tt.htmlOf({
    layout: 'card', headline: '3.1k/h', pill: '飙升', mood: '按每小时浏览与互动结构估算',
    markColor: '#f7931a33', score: { label: '爆款势能', value: '22/100', pct: 22 },
    rows: [['浏览', '275,717'], ['点赞', '541'], ['转推', '54'], ['回复', '12'], ['书签', '901'], ['互动率', '0.5%']],
    note: '发布于 2026/12/8 20:31:43',
  });
  for (const s of ['xam-tt-head', 'xam-tt-mark', 'xam-tt-vel', 'xam-tt-pill', 'xam-tt-score',
    'xam-tt-bar', 'width:22%', 'xam-tt-grid', 'xam-tt-cell', 'xam-tt-foot']) {
    assert.ok(h.includes(s), '缺: ' + s);
  }
  eq((h.match(/xam-tt-cell/g) || []).length, 6, '6 个数值格');
  assert.ok(!h.includes('xam-tt-vel-row">正常'), '头部不再是旧档位标题');
});

t('长文本行退回左右对齐行，不挤进窄网格', () => {
  const h = tt.htmlOf({
    layout: 'card', headline: '@stringers_cn',
    rows: [['粉丝', '6,172'], ['关注', '74'], ['粉丝/关注比', '83'],
      ['注册', '2026-11 · 1 个月'], ['内容方向', 'AI编程 · 智能体'], ['关系', '你关注了 TA']],
  });
  eq((h.match(/xam-tt-cell/g) || []).length, 3, '仅 3 个纯数值格');
  assert.ok(h.includes('xam-tt-extra'), '长文本走 extra');
  assert.ok(h.includes('AI编程 · 智能体'), '长文本保留');
  assert.ok(h.includes('你关注了 TA'), '关系行保留');
});

t('不传 layout 时旧行为完全不变', () => {
  const h = tt.htmlOf({ title: '@x', rows: [['今日原创', '1 条']], note: '口径说明' });
  assert.ok(h.includes('<div class="xam-tt-h"><span>@x</span></div>'), '旧标题行');
  assert.ok(h.includes('<div class="xam-tt-note xam-tt-note-sep">'), '旧脚注带分隔线');
  assert.ok(!h.includes('xam-tt-grid'), '不生成网格');
});

t('三类悬停卡调用方都切到卡片布局', () => {
  assert.ok(read('src/content.js').includes("layout: 'card',\n      headline: fmtVph(vph)"), '流速数据卡');
  assert.ok(read('src/content.js').includes("layout: 'card', title: '@' + h"), '今发昨发卡');
  assert.ok(read('src/follower-lens.js').includes("layout: 'card', headline: '@' + handle"), '账号情报卡');
});

t('3 个月引导与降级标注齐备', () => {
  assert.ok(read('src/options.html').includes('打开数据分析页，时间范围选 3 个月'), '设置页引导');
  assert.ok(read('src/options.js').includes("t('在分析页选 3 个月同步后可改为按曝光单价预估')"), '降级提示');
  assert.ok(read('src/options.js').includes("t('历史到账参考')"), '不再冒充下次预估');
});

t('版本与发布物一致（动态读 manifest）', () => {
  assert.ok(read('src/popup.js').includes("'v" + V + "'"), 'popup CHANGELOG');
  assert.ok(new RegExp('^## v' + V.replace(/\./g, '\\.') + ' ', 'm').test(read('CHANGELOG.md')), 'CHANGELOG 首条目');
  assert.ok(read('README.md').includes('**当前版本 v' + V + '**'), 'README 当前版本');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
