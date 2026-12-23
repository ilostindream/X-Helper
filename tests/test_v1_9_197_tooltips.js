/* v1.9.197：收益柱 / 下次发放预估柱 / 本期曝光卡悬浮明细 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); }
};

const mf = JSON.parse(read('manifest.json'));
const js = read('src/workbench.js');
const css = read('src/workbench.css');
const i18n = require('./helpers/i18n.js').virtualSource();

function loadTips(options) {
  const opt = options || {};
  const start = js.indexOf('  function renderEstInfo()');
  const end = js.indexOf('  function renderMe()', start);
  assert.ok(start > 0 && end > start, '找不到 tooltip 纯函数切片');
  const snippet = js.slice(start, end);
  const ctx = { console };
  vm.createContext(ctx);
  const factory = vm.runInContext(
    '(function(G,C,cycle,t,esc,lang,Sprite,earnHidden,ic,IC,L3,rngSep,moneySep){' + snippet +
    '\nreturn {tipMoney:tipMoney,tipUnitMoney:tipUnitMoney,addDaysStr:addDaysStr,' +
    'renderPayoutTip:renderPayoutTip,renderNextPayoutTip:renderNextPayoutTip,renderExpoTip:renderExpoTip};})',
    ctx,
    { filename: 'v1_9_197_tip_slice.js' }
  );
  return factory(
    { XAM: { EarningsCore: opt.ec || null } },
    { count: (v) => (v == null || !Number.isFinite(Number(v)) ? '—' : String(v)) },
    opt.cycle || {},
    (k) => k,
    (s) => String(s),
    () => 'zh',
    { MASCOT_MINI_SVG: '<svg></svg>', MASCOT_CLOUD_SVG: '<svg></svg>' },
    () => false,
    () => '<svg class="xwb-ic"></svg>',
    { verified: '<svg class="xwb-ic-verified"></svg>' },
    (zh) => zh,
    () => ' ～ ',
    () => ' ～ '
  );
}

ok('版本 1.9.197 + 固定 key 保留，脚本顺序正确', () => {
  const [a, b, c] = String(mf.version).split('.').map(Number);
  assert.ok(a > 1 || (a === 1 && (b > 9 || (b === 9 && c >= 197))), '实际 ' + mf.version);
  assert.ok(mf.key && mf.key.length > 100, '固定 ID 的 key 不能丢');
  const files = [...mf.content_scripts[1].js, ...mf.content_scripts[2].js]; // 第五轮 B：exposure/workbench 在 document_end 段
  assert.ok(files.indexOf('src/exposure-core.js') < files.indexOf('src/workbench.js'), '曝光核心须先加载');
});

ok('tooltip 纯函数存在，参考源码口径的金额格式化正确', () => {
  const tips = loadTips();
  assert.strictEqual(tips.tipMoney(1234.5, 2), '$1,234.50');
  assert.strictEqual(tips.tipMoney(1234, 0), '$1,234');
  assert.strictEqual(tips.tipMoney(null), '—');
  assert.strictEqual(tips.tipUnitMoney(0.00004), '<$0.0001');
  assert.strictEqual(tips.tipUnitMoney(0.0001234), '$0.0001');
  assert.strictEqual(tips.tipUnitMoney(0.0123), '$0.012');
  assert.strictEqual(tips.tipUnitMoney(1.234), '$1.23');
  assert.strictEqual(tips.addDaysStr('2026-12-01', -1), '2026-11-30');
});

ok('已发放柱：数据不足时给金额/曝光期和明确提示', () => {
  const tips = loadTips();
  const out = tips.renderPayoutTip({ date: '2026-12-01', amount: 12.3 });
  assert.ok(out.includes('12.01 已发放'));
  assert.ok(out.includes('$12.30'));
  assert.ok(out.includes('暂无该期完整曝光数据'));
});

ok('已发放柱：完整数据反推单价、区间与底部说明', () => {
  const st = {
    from: '2026-11-18', to: '2026-12-01', hasRate: true, partial: false,
    rawImpV: 10000, rawImp: 100000, rpmV: 1.23, perViewV: 0.000123,
    viewsPerDollarV: 8103, per1MTotal: 1234
  };
  const tips = loadTips({ ec: { payoutStats: () => st }, cycle: { daily: [] } });
  const out = tips.renderPayoutTip({ date: '2026-12-01', amount: 12.34 });
  assert.ok(out.includes('11.18 ~ 11.30'), '对应曝光期按 to 前一天收尾');
  assert.ok(out.includes('$12.34'));
  assert.ok(out.includes('用实发金额反推曝光单价') && out.includes('每千次蓝V曝光') && out.includes('每百万总曝光'));
  assert.ok(out.includes('$1.23'), '每千次蓝V曝光');
  assert.ok(out.includes('$1,234'), '每百万总曝光');
  assert.ok(out.includes('折合每次蓝V曝光约'), '单次曝光折算说明');
});

ok('预估柱：原版 estimateTip next（整期预估/区间/预计整期蓝V曝光/参考单价）', () => {
  const tips = loadTips({ cycle: {
    payDate: '2026-12-22', from: '2026-12-02', to: '2026-12-16', projected: true,
    est: { mid: 100, lo: 80, hi: 130 }, soFar: 40, impV: 123456, projectedImpV: 200000,
    rateMid: 0.5, samples: [{}, {}, {}], totalAmount: 150, totalImpV: 300000,
    covered: 7, days: 14, perDay: 17636, method: 'rpm'
  } });
  const out = tips.renderNextPayoutTip();
  assert.ok(out.includes('12.22 整期预估'));
  assert.ok(out.includes('$100'));
  assert.ok(out.includes('预估区间 $80 ～ $130'));
  assert.ok(out.includes('预计整期蓝V曝光') && out.includes('200,000'));
  assert.ok(out.includes('近 3 期参考单价') && out.includes('每千次 $0.50'));
  assert.ok(out.includes('本期蓝V曝光 × 每千次单价 ÷ 1000'));
});

ok('本期曝光卡：区间/已统计到/占比/行业均值明细', () => {
  const tips = loadTips({ cycle: {
    payDate: '2026-12-22', from: '2026-12-02', toDisplay: '2026-12-15',
    lastKey: '2026-12-12', ratio: 0.11, impV: 35434, covered: 11, perDay: 35434 / 11,
    recentExtra: 16000, recentExtraFrom: '2026-12-13', recentExtraTo: '2026-12-13'
  } });
  const out = tips.renderExpoTip(364000, 35434);
  assert.ok(out.includes('本期曝光 · 计入 12.22 发放'));
  assert.ok(out.includes('12.02 ～ 12.15（周二截止）'));
  assert.ok(out.includes('12.12') && out.includes('已统计到'));
  assert.ok(out.includes('11%') && out.includes('1.1×'));
  assert.ok(out.includes('行业均值'));
  // 其中最近未分认证行（总曝光之后、蓝V曝光之前，带日期）
  assert.ok(out.includes('其中最近未分认证') && out.includes('16000（12.13）'), '未分认证行');
  assert.ok(out.indexOf('总曝光') < out.indexOf('其中最近未分认证')
    && out.indexOf('其中最近未分认证') < out.indexOf('蓝V曝光'), '未分认证行位置');
  // 日均按已统计 11 天算（35434/11=3221），不是整期 14 天（2531）
  assert.ok(out.includes('日均蓝V曝光') && out.includes('3221') && !out.includes('2531'), '日均口径');
  const bare = loadTips({ cycle: { payDate: '2026-12-22', impV: 100, covered: 2 } }).renderExpoTip(1000, 100);
  assert.ok(!bare.includes('其中最近未分认证'), '无未分认证回填时不显示该行');
});

ok('收益柱与本期曝光卡已挂 tooltip 宿主', () => {
  assert.ok(js.includes("p.kind === 'accrual' ? renderAccrualTip()"));
  assert.ok(js.includes('data-xwb-tip="payout" tabindex="0"'));
  assert.ok(js.includes('data-xwb-tip="expo-total"') && js.includes('data-xwb-tip="expo-share"'));
  assert.ok(js.includes('renderExpoTip(totalViews, verifiedViews)'));
});

ok('wide 只留预估?号（v1.9.260 原版仅一处 wide）', () => {
  assert.ok(js.includes("'expo-total','expo-verified','expo-share','live-today-wide'"), 'wide 只留 est');
  assert.ok(css.includes('.xwb-tip-layer.wide'));
});

ok('三语：新拼接键与 197 更新说明均已翻译', () => {
  const pure = i18n.slice(i18n.indexOf('/* PURE:BEGIN */'), i18n.indexOf('/* PURE:END */'));
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(pure + ';this.EN=EN;this.JA=JA;', ctx);
  const EN = ctx.EN, JA = ctx.JA;
  const keys = [
    '，约 ', '（约 ', ' 次 ≈ $1）',
    '· 收益柱与本期曝光卡悬浮明细对齐参考版，真实数据反推单价，零额外请求'
  ];
  for (const k of keys) {
    assert.ok(EN[k] && EN[k] !== k, 'EN 缺译文: ' + k);
    assert.ok(JA[k] && JA[k] !== k, 'JA 缺译文: ' + k);
  }
  assert.ok(!js.includes('perDollarInlineZh'), '不能写死中文拼接');
  assert.ok(!js.includes("t('用实发金额反推曝光单价')"), 'v1.9.260 已发放 tip 无公式蓝框');
});

ok('更新说明 CHANGELOG / popup / README / STORE 同步 197', () => {
  assert.ok(read('CHANGELOG.md').includes('## v1.9.197'));
  assert.ok(read('src/popup.js').includes("'v1.9.197'"));
  assert.ok(read('src/popup.js').includes('· 收益柱与本期曝光卡悬浮明细对齐参考版，真实数据反推单价，零额外请求'));
  assert.ok(read('README.md').includes('v' + mf.version));
  assert.ok(read('STORE.md').includes('x-helper-store-v' + mf.version + '.zip'));
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
