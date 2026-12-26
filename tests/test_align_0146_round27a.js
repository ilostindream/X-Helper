/* 第二十七轮 A：对齐 XGuru 0.1.46（商店包 0.1.45→0.1.46 diff 选择性跟进）
 * 跟：referenceRpm 每千次 $0.80、引用原帖卡去标签、resurface warmingUp、
 *     author-card mini-link 字重、风格卡提炼异常复位 busy/编辑禁用。
 * 不跟：telemetry featureActivity/featureGate 全线、XBTI、年度报告、local-ai、
 *     membership checkout trigger 归因、风格卡 insight 动画（本地无 bm-style-card 结构）。 */
'use strict';
const assert = require('assert');
const path = require('path');
const vm = require('vm');
const fs = require('fs');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
function load(file) {
  const sandbox = { module: { exports: {} }, console, Date, Math, Number, Object, Array, String, JSON, Set, Map, Intl, require };
  sandbox.globalThis = sandbox;
  sandbox.XAM = { tz: { dayKey: (at) => new Date(at).toISOString().slice(0, 10), current: () => 'UTC' } };
  vm.createContext(sandbox);
  vm.runInContext(read(file), sandbox, { filename: file });
  return sandbox.module.exports;
}

const D = load('src/earnings-dashboard-core.js');
const DAY = 86400000;
const D0 = Date.UTC(2026, 11, 1);
const key = (ts) => new Date(ts).toISOString().slice(0, 10);
const daily = {};
for (let i = 0; i < 12; i++) daily[key(D0 + i * DAY)] = { impV: 1000, imp: 10000 };
const NOW = D0 + 11 * DAY;

t('referenceRpm=0.8 且 referencePer10k=8 兼容，金额不变', () => {
  const e = D.earningsEstimate(daily, [], NOW, null, null, 1000, '2026-12-18', null, 'UTC',
    { enrolled: true, total: null });
  assert.strictEqual(e.method, 'reference');
  assert.strictEqual(e.referenceRpm, 0.8);
  assert.strictEqual(e.referencePer10k, 8);
  assert.ok(Math.abs(e.est.mid - 11.2) < 1e-9);
  assert.ok(Math.abs(e.soFar - 8.8) < 1e-9);
});

t('workbench/options 参考单价文案切每千次行业参考单价', () => {
  const wb = read('src/workbench.js');
  assert.ok(wb.includes('本期蓝V曝光 × 行业参考单价 ÷ 1,000'));
  assert.ok(wb.includes('暂无发放记录，暂按行业参考单价每千次蓝V曝光 $'));
  assert.ok(wb.includes('首笔到账后自动切换为个人单价'));
  assert.ok(!wb.includes('按每万次蓝 V 曝光'));
  const opt = read('src/options.js');
  assert.ok(opt.includes("row(t('行业参考单价')") && opt.includes("+' / 1,000')"));
  assert.ok(!opt.includes('每万次蓝 V 曝光'));
  const en = JSON.parse(read('src/i18n-en.json'));
  const ja = JSON.parse(read('src/i18n-ja.json'));
  assert.strictEqual(en['行业参考单价'], 'Industry reference rate');
  assert.strictEqual(ja['行业参考单价'], '業界参考単価');
  assert.ok(en['暂无发放记录，暂按行业参考单价每千次蓝V曝光 $']);
  assert.ok(ja['暂无发放记录，暂按行业参考单价每千次蓝V曝光 $']);
});

t('引用原帖卡去「引用原帖」标签、长文徽标置首', () => {
  const js = read('src/ai-sprite-front.js');
  assert.ok(!js.includes('xf-q-tag is-origin'));
  const head = js.slice(js.indexOf('function quotedOriginCard'));
  assert.ok(head.indexOf('xf-src-art-badge') < head.indexOf('xf-q-ava'));
  const css = read('src/ai-sprite-front.css');
  assert.ok(!css.includes('.xf-q-tag.is-origin'));
  assert.ok(css.includes('.xf-src-art-badge{flex:none;white-space:nowrap;'));
});

t('resurface warmingUp：48h 内 4 人跨度 >6h 单日也可入选', () => {
  const R = load('src/store/notification-parent/resurface-rules.js');
  const now = Date.UTC(2026, 11, 25, 12);
  const H = 3600000;
  const post = { id: '111', kind: 'post', createdAt: now - 10 * DAY };
  const ev = (actorId, at) => ({ postId: '111', actorId, kind: 'like', at });
  const warming = [ev('1', now - 30 * H), ev('2', now - 20 * H), ev('3', now - 10 * H), ev('4', now - 1 * H)];
  let state = R.update(null, { events: warming }, now);
  const picked = R.pick(state, [post], now, 'UTC');
  assert.ok(picked && picked.post.id === '111', 'warming 应入选');
  // 3 人同日：不满足 warming(≥4) 也不满足长尾(≥3人且≥2天)
  state = R.update(null, { events: [ev('1', now - 10 * H), ev('2', now - 5 * H), ev('3', now - 1 * H)] }, now);
  assert.strictEqual(R.pick(state, [post], now, 'UTC'), null);
  // 4 人但跨度 ≤6h：不入选
  const burst = [ev('1', now - 5 * H), ev('2', now - 4 * H), ev('3', now - 2 * H), ev('4', now - 1 * H)];
  state = R.update(null, { events: burst }, now);
  assert.strictEqual(R.pick(state, [post], now, 'UTC'), null);
});

t('author-card mini-link 字重 600→400', () => {
  assert.ok(read('src/author-card.js').includes('.xgai-mini-link { font-size: 11.5px; font-weight: 400;'));
});

t('风格卡提炼异常复位 busy + 提炼中编辑禁用', () => {
  const wb = read('src/workbench.js');
  const fn = wb.slice(wb.indexOf('function bmGenStyleCard'), wb.indexOf('function bmEditStyleCard'));
  assert.ok(fn.includes('try {') && fn.includes('} catch (e) {'));
  assert.ok(fn.includes("if (!started) { bmStyleBusyHandle = ''; render(); }"));
  assert.ok(wb.includes("data-act=\"bm-card-edit\" data-v=\"' + esc(b.handle) + '\"' + (bmStyleBusyHandle === b.handle ? ' disabled' : '')"));
});

t('不跟 telemetry：无 featureActivity/featureGate 接线', () => {
  for (const f of ['src/workbench.js', 'src/author-insights.js', 'src/ai-sprite-front.js',
    'src/store/notification-parent/resurface-rules.js', 'src/earnings-dashboard-core.js']) {
    assert.ok(!read(f).includes('featureActivity'), f);
    assert.ok(!read(f).includes('featureGate'), f);
  }
});

console.log('结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
