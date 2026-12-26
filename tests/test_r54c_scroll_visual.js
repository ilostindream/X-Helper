// 回归：卡顿深挖 C 路视觉重绘层（r54c，基线 aa806f5）。
// 静态探针量化（X 页常驻面，options/popup 专属 ai-sprite.css 除外）：
// 无限动画声明 243 处（workbench.css 96 / ai-sprite-front.css 54 /
// reply-review.css 15 / payout-history 14 / author-card 6 / 其余分散）；
// backdrop-filter 20 处（整屏遮罩 blur5-6、tip blur14）；box-shadow
// 模糊>=24px 115 处、>=48px 21 处（阴影不降级，r51 闪烁教训）；
// filter 71 处、mask 10 处、will-change 9 处（均为瞬态/隐藏元素）；
// 渐变 background-position 动画 6 个 keyframes、filter 动画 2 个、
// box-shadow 动画 6 个，均在已覆盖根内；attachShadow 18 个，其中
// 含无限动画的 5 个（payout/update-peek/dialog/author-insights/
// store-adapter 潮汐）均经 --xam-scroll-anim 继承变量暂停，其余
// shadow 只有有限入场动画不暂停（防冻透明）。
// 覆盖缺口（本轮修）：.xwb-pub-notice 整屏发布提示挂 documentElement
// 无 owned 标记，cp-spin 无限转+rg-flight 此前滚动期不暂停；
// .hs-flight-actor/.hs-fly-spark body 级飞行层内含 broom 无限动画
// 此前漏暂停；.xgpla-spirit drop-shadow 随 actor left/top 跳动逐帧
// 重绘，滚动期停 filter。静止态视觉不变，阴影切换不恢复。
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}
console.log('\n== 滚动视觉降级 r54c C 路 ==');

t('暂停根补齐 pub-notice 与 body 级飞行层', () => {
  const s = read('src/settings.js');
  const roots = s.match(/const SCROLL_PAUSE_ROOTS = '([^']+)'/)[1];
  for (const sel of ['.xwb-pub-notice', '.hs-flight-actor', '.hs-fly-spark',
    '.xwb-root', '.xf-root', '#xam-rv-root', '[data-xam-owned]']) {
    assert.ok(roots.split(',').includes(sel), '暂停根缺 ' + sel);
  }
});

t('pub-notice 的 cp-spin spinner 豁免 running（冻住像挂死）', () => {
  const s = read('src/settings.js');
  assert.ok(s.includes('[data-xam-author-card],.xwb-pub-notice) :is(.xexp-mask'),
    '豁免祖先未含 .xwb-pub-notice');
  const exempt = s.slice(s.indexOf('.xwb-pub-notice) :is(.xexp-mask'),
    s.indexOf('animation-play-state:running!important}', s.indexOf('.xwb-pub-notice) :is(.xexp-mask')));
  assert.ok(exempt.includes('.cp-spin,'), 'cp-spin 不在 running 豁免名单');
});

t('xgpla-spirit 滚动期停 filter，静止态 drop-shadow 原值不变', () => {
  const s = read('src/settings.js');
  assert.ok(s.includes('.xgpla-spirit){filter:none!important}'), 'filter 降级未含 xgpla-spirit');
  assert.ok(read('src/reply-review.css').includes(
    '.xgpla-spirit{display:block;width:100%;height:100%;filter:drop-shadow(0 6px 14px rgba(249,24,128,.28))}'),
    '静止态 spirit filter 被改');
});

t('阴影不降级（r51 闪烁教训不恢复）', () => {
  const s = read('src/settings.js');
  assert.ok(!s.includes('--xam-scroll-shadow:'), '恢复了阴影降级变量');
  assert.ok(!/data-xam-scrolling[^\n]*box-shadow/.test(s), '滚动期 box-shadow 切换规则');
});

t('shadow 无限动画经继承变量暂停的既有覆盖不回退', () => {
  assert.ok(read('src/payout-history.js').includes('.pc-bd *, .pc-bd *::before, .pc-bd *::after { animation-play-state: var(--xam-scroll-anim, running); }'));
  assert.ok(read('src/update-peek.js').includes('.up-wrap *, .up-wrap *::before, .up-wrap *::after { animation-play-state: var(--xam-scroll-anim, running); }'));
  assert.ok(read('src/pro/post-tracking/dialog.js').includes('animation-play-state:var(--xam-scroll-anim,running)'));
  assert.ok(read('src/author-profile-insights.js').includes('animation-play-state:var(--xam-scroll-anim,running)'));
  assert.ok(read('src/store-adapter.js').includes('animation-play-state:var(--xam-scroll-anim,running)'));
});

t('静止态视觉口径不变：pub-notice/飞行层原声明未动', () => {
  const w = read('src/workbench.js');
  assert.ok(w.includes("'.xwb-pub-notice .cp-spin{width:14px;height:14px;flex:none;box-sizing:border-box;border-radius:50%;border:2px solid rgba(29,155,240,.24);border-top-color:var(--blue);animation:xwb-pub-spin .8s linear infinite}'"));
  assert.ok(read('src/ai-sprite-front.css').includes('.hs-flight-actor{position:fixed;left:0;top:0;width:94px;height:58px;pointer-events:none;will-change:transform,opacity;'));
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
