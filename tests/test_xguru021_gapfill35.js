/* 回归：流速悬浮卡对齐原版（精灵+势头句/公式来源/势能类型/互动率拆解/相对时间）
 * 截图样本：9,838 曝光、29 赞、1 转发、7 回复、20 收藏、3.42 小时
 * 原版：2.9k/h 起量中、势能 20/100、干货收藏型·藏赞比 69%、互动率 0.4%（收藏不计） */
'use strict';
const assert = require('assert'); const fs = require('fs'); const path = require('path'); const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0;
const ok = (n, fn) => { try { fn(); pass++; console.log('  ✓ ' + n); } catch (e) { fail++; console.log('  ✗ ' + n + ' — ' + e.message); } };
const content = read('src/content.js'), i18n = read('src/i18n-core.js');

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

ok('卡片渲染：精灵/势头句/公式/来源/类型行/拆解/相对时间', () => {
  const h = tt.htmlOf({
    layout: 'card', headline: '2.9k/h', pill: '起量中', mood: '正在起量，势头很猛',
    markColor: '#f7931a33', markSvg: '<svg class="xam-sprite-ic"></svg>',
    formula: '9,838 次曝光 ÷ 3.42 小时', source: '来源 X 原始的曝光和互动数据估算',
    score: { label: '爆款势能', value: '20/100', pct: 20, tone: 'hot', tag: '干货收藏型 · 藏赞比 69%' },
    eng: { label: '互动率', value: '0.4%', lines: ['互动量 ÷ 曝光量 × 100%', '29 赞 + 1 转发 + 7 回复', '另有 20 次收藏，不计入互动率'] },
    footLeft: '3 小时前', action: { label: '拆解这条', onClick() {} },
  });
  for (const s of ['xam-sprite-ic', '正在起量，势头很猛', 'xam-tt-formula', '9,838 次曝光 ÷ 3.42 小时',
    'xam-tt-source', '来源 X 原始的曝光和互动数据估算', 'xam-tt-bar-hot', 'width:20%',
    'xam-tt-score-tag', '干货收藏型 · 藏赞比 69%', 'xam-tt-eng', '0.4%',
    '29 赞 + 1 转发 + 7 回复', '另有 20 次收藏，不计入互动率', 'xam-tt-actrow', '3 小时前', '拆解这条']) {
    assert.ok(h.includes(s), '缺: ' + s);
  }
  assert.ok(h.indexOf('xam-tt-formula') < h.indexOf('xam-tt-score'), '公式在势能前');
  assert.ok(h.indexOf('3 小时前') < h.indexOf('拆解这条'), '相对时间在按钮左');
});

ok('旧卡兼容：无新字段不渲染新块，action 仍全宽', () => {
  const h = tt.htmlOf({ layout: 'card', headline: '@x', rows: [['粉丝', '1']], action: { label: '看', onClick() {} } });
  assert.ok(!h.includes('xam-tt-formula') && !h.includes('xam-tt-eng') && !h.includes('xam-tt-actrow'));
  assert.ok(h.includes('xam-tt-action'));
});

ok('content 接线：精灵图标/三档势头句/类型判定/相对时间/收藏行条件', () => {
  assert.ok(content.includes('markSvg: spriteIconSvg(30)'));
  for (const s of ['正在起量，势头很猛', '已经爆了，势头正盛', '刚冒头，还在慢慢发酵',
    '来源 X 原始的曝光和互动数据估算', '互动量 ÷ 曝光量 × 100%', '次收藏，不计入互动率',
    '干货收藏型', '藏赞比', 'heatAgo(d.ts)', "t(' 小时前')"]) {
    assert.ok(content.includes(s), '缺: ' + s);
  }
  assert.ok(content.includes('likes >= 10 && bms / likes >= 0.5'), '小样本不贴收藏型');
  assert.ok(content.includes("typeof d.bm === 'number' && d.bm > 0"), '无收藏不显示另有行');
});

ok('新文案三语齐全（en+ja 各一份）', () => {
  for (const k of ['正在起量，势头很猛', '已经爆了，势头正盛', '刚冒头，还在慢慢发酵',
    '来源 X 原始的曝光和互动数据估算', '互动量 ÷ 曝光量 × 100%', '次收藏，不计入互动率',
    '回复率', ' 分钟前', ' 小时前', ' 天前']) {
    const n = (i18n.match(new RegExp('"' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '":', 'g')) || []).length;
    assert.ok(n >= 2, k + ' 只有 ' + n + ' 份');
  }
});
console.log('gapfill35: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
