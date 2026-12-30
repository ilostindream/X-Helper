const fs = require('fs'); const assert = require('assert');
// 回归：小推自动弹出探头递稿（起势热帖卡）曾缺失。
// 对齐参考 shouldAutoPeek：normal 冷却45分/日5次/曝光≥3000/流速≥1000；
// low 冷却3时/日1次/曝光≥10000/流速≥3000；高匹配优先、未看过、免打扰拦截。
const C = require('../src/workbench-core.js');
const now = new Date('2026-12-14T10:00:00').getTime();
const item = (id, views, velocity, isHighMatch) => ({ id, views, velocity, isHighMatch: !!isHighMatch });
const items = [item('a', 2121000, 227000, true), item('b', 500000, 300000, false),
  item('c', 2000, 5000, true), item('d', 9000, 900, true)];
let cands = C.peekCandidates(items, {}, {}, now);
assert.deepStrictEqual(cands.map((x) => x.id), ['a', 'b'], 'high match first, thresholds applied');
assert.strictEqual(C.peekCandidates(items, {}, { aiSpriteQuotes: false }, now).length, 0, 'toggle off blocks');
assert.strictEqual(C.peekCandidates(items, { mutedUntil: now + 3600000 }, {}, now).length, 0, 'mute blocks');
assert.strictEqual(C.peekCandidates(items, { lastPeekAt: now - 44 * 60000 }, {}, now).length, 0, '45min cooldown');
assert.ok(C.peekCandidates(items, { lastPeekAt: now - 46 * 60000 }, {}, now).length, 'cooldown passed');
assert.strictEqual(C.peekCandidates(items, { peekDay: C.peekDayKey(now), peekCount: 5 }, {}, now).length, 0, 'daily cap 5');
assert.strictEqual(C.peekCandidates(items, { seenIds: ['a', 'b'] }, {}, now).length, 0, 'seen excluded');
// low 档：b 流速高但 a 高匹配优先；曝光/流速门槛更高
cands = C.peekCandidates([item('x', 9000, 9000, true), item('y', 20000, 2500, true), item('z', 20000, 4000, false)],
  {}, { aiSpritePeekFreq: 'low' }, now);
assert.deepStrictEqual(cands.map((v) => v.id), ['z'], 'low profile thresholds');
assert.strictEqual(C.peekCandidates(items, { peekDay: C.peekDayKey(now), peekCount: 1 },
  { aiSpritePeekFreq: 'low' }, now).length, 0, 'low daily cap 1');
// mark / snooze
let st = C.markPeekShown({}, 'a', now, true);
assert.strictEqual(st.peekCount, 1); assert.deepStrictEqual(st.seenIds, ['a']);
st = C.markPeekShown(st, 'b', now, false); // 换一条不重复计数
assert.strictEqual(st.peekCount, 1); assert.deepStrictEqual(st.seenIds, ['a', 'b']);
assert.strictEqual(C.peekSnoozeUntil('2h', now), now + 2 * 3600000);
assert.ok(C.peekSnoozeUntil('today', now) >= now + 4 * 3600000, 'today snooze at least 4h');
// UI 接线与版式
const js = fs.readFileSync('src/workbench.js', 'utf8');
const css = fs.readFileSync('src/workbench.css', 'utf8');
for (const s of ['scheduleHotPeek', 'maybeHotPeek', 'showHotPeek', 'hotPeekNext', 'hotPeekMute',
  "t('小推抓到起势热帖')", "L3('热度推荐 · 平均每小时 '", "L3('来自热点列表'", "t('换一条')", "t('写引用帖')", "t('借势写原稿')", "t('直接写原稿')", "t('小推抓到起势引用贴')", "L3('免打扰', 'Mute'", "暂停全部提醒", "减少热帖推荐", "关闭热帖推荐", // 0.1.30 mute menu 改版
  'xwb-hotpeek-gallery', 'xwb-hotpeek-tile', 'xwb-hotpeek-play', 'xwb-hotpeek-dur', 'xwb-hotpeek-grip', 'bindHotPeekGrip', 'xam_hot_peek_pos_v1', 'FEED_SPIRITS', 'data-peek="quote"', 'data-peek="expand"',
  "setToggle('aiSpriteQuotes', '小推自动弹出',", // 第十九轮：提示改四态动态文案（view.js:46 autoPeekHint）,
  'xam_hot_peek_v1', 'xam_ai_sprite_state_v1']) assert(js.includes(s), 'workbench wires ' + s);
assert(css.includes('.xwb-hotpeek-wrap{--bg:#fff;') && css.includes('position:fixed;z-index:2147483450;transition:top .2s'), 'card anchored placement');
assert(js.includes('positionHotPeek') && js.includes('peekPlacement'), 'peek placement formula');
assert(/\.xwb-hotpeek-sprite\{position:absolute;top:-44px;right:40px;width:66px;height:60px/.test(css), 'sprite peeks above card');
assert(css.includes('.xwb-hotpeek-sub{display:flex;align-items:center;justify-content:space-between') && css.includes('background:var(--neutral);color:var(--neutral-ink);font-size:11px'), 'rel bar neutral (styles.js:3419-3423)');
assert(css.includes('.xwb-hotpeek-tile:only-child{flex-basis:100%;height:106px') && css.includes('.xwb-hotpeek-tile:only-child img{object-fit:contain'), 'gallery single 106 contain (styles.js:3637,3651)');
assert(css.includes('.xwb-hotpeek{position:relative;display:flex;flex-direction:column;width:328px;max-width:calc(100vw - 24px)'), 'card 328 wide');
const i18n = require('./helpers/i18n.js').virtualSource();
for (const k of ['小推抓到起势热帖', '热度推荐', '平均每小时', '换一条', '写引用帖', '借势写原稿', '直接写原稿', '小推抓到起势引用贴', '小推自动弹出',
  '小推抓到高匹配热点时主动探头递稿', '减少出现频率', '关闭自动弹出'])
  assert(i18n.split('"' + k + '"').length - 1 >= 2, k + ' trilingual');

// 自定义冷却/每日上限（默认 45 分钟/5 次）
const custom = { aiSpritePeekCooldownMin: 10, aiSpritePeekDailyMax: 2 };
assert.ok(C.peekCandidates(items, { lastPeekAt: now - 11 * 60000 }, custom, now).length > 0, 'custom cooldown 10m elapsed');
assert.strictEqual(C.peekCandidates(items, { lastPeekAt: now - 9 * 60000 }, custom, now).length, 0, 'custom cooldown 10m blocks');
assert.strictEqual(C.peekCandidates(items, { peekDay: C.peekDayKey(now), peekCount: 2 }, custom, now).length, 0, 'custom daily max 2');
assert.ok(C.peekCandidates(items, { peekDay: C.peekDayKey(now), peekCount: 4 }, { aiSpritePeekDailyMax: 9 }, now).length > 0, 'custom daily max 9 allows 5th');
// 低频档仍更克制：自定义 10 分钟/9 次也压不过 3 小时/1 次
assert.strictEqual(C.peekCandidates(items, { lastPeekAt: now - 60 * 60000 },
  { aiSpritePeekFreq: 'low', aiSpritePeekCooldownMin: 10, aiSpritePeekDailyMax: 9 }, now).length, 0, 'low keeps 3h cooldown');
assert.strictEqual(C.peekCandidates(items, { peekDay: C.peekDayKey(now), peekCount: 1 },
  { aiSpritePeekFreq: 'low', aiSpritePeekDailyMax: 9 }, now).length, 0, 'low keeps daily 1');
// 越界值钳制
assert.strictEqual(C.peekCandidates(items, { lastPeekAt: now - 4 * 60000 }, { aiSpritePeekCooldownMin: 1 }, now).length, 0, 'cooldown floor 5m');
const setJs = fs.readFileSync('src/settings.js', 'utf8');
assert(setJs.includes('aiSpritePeekCooldownMin: 45') && setJs.includes('aiSpritePeekDailyMax: 5'), 'defaults 45/5');
assert(js.includes('xwbSetPeekCooldown') && js.includes('xwbSetPeekDailyMax'), 'panel inputs wired');
for (const k of ['弹出冷却（分钟）', '每天最多弹出（次）'])
  assert(i18n.split('"' + k + '"').length - 1 >= 2, k + ' trilingual');

const inj = fs.readFileSync('src/inject.js', 'utf8');
assert(inj.includes('duration_millis'), 'inject captures video duration');
assert(js.includes('videoDur'), 'workbench stores videoDur');
// 起势热帖 grip + 0.1.45 全 UI 数值守卫
for (const v of ['.xwb-hotpeek-grip{position:absolute;right:100%;top:11px;width:23px;height:37px',
  '.xwb-hotpeek-wrap:not(:hover)>.xwb-hotpeek-grip:not(:focus-visible,:active){opacity:0;pointer-events:none}',
  '.xwb-hotpeek-grip{transition:opacity .11s ease}',
  '.xwb-hotpeek-wrap.xwb-embedded .xwb-hotpeek-grip{display:none}',
  '.xwb-hotpeek-hd b{font-size:12px;font-weight:600;line-height:1.45',
  '.xwb-hotpeek-cap.vel-viral{background:rgba(220,38,38,.14);color:#b91c1c}',
  '.xwb-hotpeek-swap{border:0;background:transparent;color:var(--mute);padding:2px 6px',
  '.xwb-hotpeek-x{width:24px;height:24px',
  '.xwb-hotpeek-src{margin-top:8px;padding:10px;border:1px solid var(--line);border-radius:12px;background:var(--soft)',
  '.xwb-hotpeek-ava{width:24px;height:24px',
  '.xwb-hotpeek-name{font-size:11.5px;font-weight:700',
  '.xwb-hotpeek-src p{margin:0;font-size:12px;line-height:1.48',
  '.xwb-hotpeek-foot{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px;margin-top:10px',
  '.xwb-hotpeek-quote.sec,.xwb-hotpeek-go.sec{background:var(--bg);color:var(--blue);border:1px solid var(--line)}',
  'animation:xp-pop .2s cubic-bezier(.2,.8,.2,1)']) assert(css.includes(v), 'hotpeek 0.1.45 value ' + v);
for (const v of ['saveHotPeekPos', 'ArrowLeft: [-16, 0]', 'hotPeekDragging', "cap.tier === 'hot' ? 'viral'", "quoteSource ? postBtn + quoteBtn : quoteBtn + postBtn", 'x.verified ? IC.verified'])
  assert(js.includes(v), 'hotpeek grip/align wiring ' + v);
console.log('hot peek align ok');
