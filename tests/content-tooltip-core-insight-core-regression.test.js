/* 回归：流速悬浮卡对齐原版（精灵+势头句/公式来源/势能类型/互动率拆解/相对时间）
 * 截图样本：9,838 曝光、29 赞、1 转发、7 回复、20 收藏、3.42 小时
 * 原版：2.9k/h 起量中、势能 20/100、干货收藏型·藏赞比 69%、互动率 0.4%（收藏不计） */
'use strict';
const assert = require('assert'); const fs = require('fs'); const path = require('path'); const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0;
const ok = (n, fn) => { try { fn(); pass++; console.log('  ✓ ' + n); } catch (e) { fail++; console.log('  ✗ ' + n + ' — ' + e.message); } };
const content = read('src/content.js'), i18n = require('./helpers/i18n.js').virtualSource();

// tooltip-core 真跑 htmlOf
const sandbox = {
  console, setTimeout, clearTimeout,
  document: {
    addEventListener() {}, getElementById: () => ({}),
    createElement: () => ({ style: {}, setAttribute() {} }),
    documentElement: { appendChild() {} }, body: {},
  },
  getComputedStyle: () => ({ backgroundColor: 'rgb(255,255,255)' }),
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(read('src/tooltip-core.js'), sandbox);
const tt = sandbox.XAM.tooltip;

ok('截图数值：互动率不含收藏 0.4%，含收藏会是 0.6%', () => {
  const eng = 29 + 1 + 7;
  assert.strictEqual((eng / 9838 * 100).toFixed(1), '0.4');
  assert.strictEqual(((eng + 20) / 9838 * 100).toFixed(1), '0.6');
  assert.strictEqual(Math.round(20 / 29 * 100), 69, '藏赞比');
  assert.ok(content.includes('const engN = nn(d.l) + nn(d.rt) + nn(d.rp);'), 'engN 不含 bm');
  assert.ok(!content.includes('nn(d.rp) + nn(d.bm)'), '旧含收藏口径清零');
});

ok('卡片渲染：精灵/势头句/势能归因/拆解/相对时间（无公式来源互动拆解）', () => {
  const h = tt.htmlOf({
    layout: 'card', headline: '2.9k/h', pill: '起量中', pillTone: 'surging', mood: '正在起量，势头很猛',
    markColor: 'rgba(234,88,12,.25)', markSvg: '<svg class="xam-sprite-ic"></svg>',
    score: { label: '爆款势能', value: '20/100', pct: 20, tone: 'surging', tag: '干货收藏型 · 藏赞比 69%' },
    rows: [['曝光', '9,838'], ['点赞', '29'], ['转发', '1'], ['回复', '7'], ['收藏', '20'], ['互动率', '0.4%']],
    footLeft: '3 小时前', footTip: '2026/12/16 10:00:00', action: { label: '✦ 拆解这条', onClick() {} },
  });
  for (const s of ['xam-sprite-ic', '正在起量，势头很猛', 't-surging', 'width:20%',
    '干货收藏型 · 藏赞比 69%', '曝光', '收藏', '0.4%', '3 小时前', '✦ 拆解这条', 'data-tip="2026/12/16 10:00:00"']) {
    assert.ok(h.includes(s), '缺: ' + s);
  }
  assert.ok(!h.includes('xam-tt-formula') && !h.includes('xam-tt-source') && !h.includes('xam-tt-eng'), '原版无公式/来源/拆解');
  assert.ok(h.indexOf('3 小时前') < h.indexOf('拆解这条'), '相对时间在按钮左');
});

ok('旧卡兼容：无新字段不渲染新块，action 仍全宽', () => {
  const h = tt.htmlOf({ layout: 'card', headline: '@x', rows: [['粉丝', '1']], action: { label: '看', onClick() {} } });
  assert.ok(!h.includes('xam-tt-formula') && !h.includes('xam-tt-eng'));
  assert.ok(h.includes('xam-tt-action'));
});

ok('content 接线：mascot/三档势头句/类型判定/相对时间', () => {
  assert.ok(content.includes('velocitySvg(vph)'));
  for (const s of ['增速不错，势头向上', '曝光冲得很快，正处在高位', '刚起步，先看首波反馈',
    '收藏意愿强', '藏赞比', 'heatAgo(d.ts)', "t(' 小时前')",
    '新帖阶段 · 首波还在形成', '扩散平稳 · 暂无单项突出']) {
    assert.ok(content.includes(s), '缺: ' + s);
  }
  assert.ok(content.includes('InsightCore.attribution'), '归因走 insight 单源（S2-15）');
  assert.ok(read('src/insight-core.js').includes('save: 0.35'), '藏赞阈值对齐原版 0.35');
});

ok('新文案三语齐全（en+ja 各一份）', () => {
  for (const k of [' 分钟前', ' 小时前', ' 天前']) { // 回复率随已删洞察词条 2026-12-29 清理
    const n = (i18n.match(new RegExp('"' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '":', 'g')) || []).length;
    assert.ok(n >= 2, k + ' 只有 ' + n + ' 份');
  }
});
console.log('gapfill35: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
