/* 回归：流速悬浮卡合并——原版功能（势头句/公式/来源/干货收藏型藏赞比/
 * 互动率公式拆解）与我们原有六格（浏览/点赞/转推/回复/书签/互动率）并存，
 * 移植不删自有数据。样本：9,838 曝光、29 赞、1 转推、7 回复、20 书签。 */
'use strict';
const assert = require('assert'); const fs = require('fs'); const path = require('path'); const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0;
const ok = (n, fn) => { try { fn(); pass++; console.log('  ✓ ' + n); } catch (e) { fail++; console.log('  ✗ ' + n + ' — ' + e.message); } };
const content = read('src/content.js'), i18n = read('src/i18n-core.js');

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

ok('合并渲染：势能+六格同卡（无公式来源互动拆解）', () => {
  const h = tt.htmlOf({
    layout: 'card', headline: '2.9k/h', pill: '起量中', pillTone: 'surging', mood: '正在起量，势头很猛',
    markColor: 'rgba(234,88,12,.25)', markSvg: '<svg class="xam-sprite-ic"></svg>',
    score: { label: '爆款势能', value: '20/100', pct: 20, tone: 'surging', tag: '干货收藏型 · 藏赞比 69%' },
    rows: [['曝光', '9,838'], ['点赞', '29'], ['转发', '1'], ['回复', '7'], ['收藏', '20'], ['互动率', '0.4%']],
    footLeft: '3 小时前', action: { label: '✦ 拆解这条', onClick() {} },
  });
  for (const s of ['正在起量，势头很猛', '干货收藏型 · 藏赞比 69%', 'xam-tt-grid',
    '>曝光<', '>9,838<', '>点赞<', '>29<', '>转发<', '>回复<', '>7<', '>收藏<', '>20<', '拆解这条']) {
    assert.ok(h.includes(s), '缺: ' + s);
  }
  assert.ok(!h.includes('xam-tt-formula') && !h.includes('xam-tt-eng'), '无公式/拆解');
  assert.strictEqual((h.match(/xam-tt-cell/g) || []).length, 6, '六格齐全');
  assert.ok(h.indexOf('xam-tt-score') < h.indexOf('xam-tt-grid'), '势能后接六格');
  assert.ok(!h.includes('0.6%'), '旧含收藏互动率不复活');
});

ok('content 接线：showHeatTip 传六格且互动率同口径', () => {
  for (const s of ["[t('曝光'), num(d.v)]", "[t('点赞'), num(d.l)]", "[t('转发'), num(d.rt)]",
    "[t('回复'), num(d.rp)]", "[t('收藏'), num(d.bm)]", "[t('互动率'), engRate]"]) {
    assert.ok(content.includes(s), '缺接线: ' + s);
  }
  assert.ok(content.includes('const engN = nn(d.l) + nn(d.rt) + nn(d.rp);'), '互动率不含收藏');
});

ok('六格标签三语齐全（en+ja 各一份）', () => {
  for (const k of ['曝光', '点赞', '转发', '回复', '收藏', '互动率']) {
    const n = (i18n.match(new RegExp('"' + k + '":', 'g')) || []).length;
    assert.ok(n >= 2, k + ' 只有 ' + n + ' 份');
  }
});
console.log('gapfill53: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
