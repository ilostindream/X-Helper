'use strict';
/**
 * 第三十九轮 B区 core 逻辑：商店版 0.1.26 core 同 fixture 双跑对齐锁。
 * 本轮约 5100 例双跑（jetfuel extractJetfuelStrings 随机字节+构造帧
 * 5000 例、parseGrokCreditsConfig proto 帧 pct/时间戳/重复字段/尾帧、
 * benchmarks cleanVoiceTweetText/extractBenchmarkVoiceSamples、studio
 * topicPreview/signal/learned、estimate insights 平均字数）发现并照
 * 原版修 3 处：
 * 1. topicPreview mediaItems durationMs 字符串/布尔被 Number() 强转
 *    （原版 core/studio.js:122 只认 Number.isFinite 真数字，脏值归 0；
 *    round37 已修顶层数值，此为媒体子字段漏网）。
 * 2. 学习信号 text 未 trim 就截 180（原版 core/studio.js:103-108
 *    signal 经 :11-14 text 助手先 trim 再截，前导空白吃掉尾部样本；
 *    纯空白原版仍记 text='' 一条）。
 * 3. buildHitPosts avgChars 用 clean() 压空白后计数（原版
 *    core/estimate.js:431 insights 按原文 [...p.text] 码点计数，
 *    与自家 formulaStats.avgChars/traits 不一致，换行多的帖平均
 *    字数被低报）。
 * 其余差异均为既定口径/形状适配（topicPreview url/authorAvatar
 * clean trim、authorName 压空白、media 非字符串丢弃、paused 暂停
 * 语义、providerIdOf 内部映射、未来帖丢弃等），不改。以下期望值
 * 均由商店版同 fixture 实跑得出。
 */
const assert = require('assert');
global.window = global;
global.XAM = global.XAM || {};
require('../src/text-core.js');
const WB = require('../src/workbench-core.js');
const JF = require('../src/earnings-jetfuel-core.js');
const AB = require('../src/ai-brain-core.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };
const now = Date.parse('2026-12-18T04:00:00Z');

t('topicPreview durationMs 只认真数字，字符串/布尔归 0（studio.js:122）', () => {
  const p = WB.topicPreview({ mediaItems: [
    { type: 'video', url: 'https://x/v.mp4', durationMs: '5000' },
    { type: 'video', url: 'https://x/w.mp4', durationMs: true },
    { type: 'video', url: 'https://x/u.mp4', durationMs: -5 },
    { type: 'video', url: 'https://x/t.mp4', dur: 5 },
  ] });
  assert.deepStrictEqual(p.mediaItems.map((m) => m.durationMs), [0, 0, -5, 5000]); // 商店版同 fixture 前三项；dur 秒为咱们 inject 回退
});

t('recordSignal text 先 trim 再截 180，纯空白记空文本一条（studio.js:103）', () => {
  const r = WB.recordSignal({ signals: [] }, { id: '1', type: 'save', text: '  hello  world  ' }, 1000);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.lib.signals[0].text, 'hello  world'); // 商店版同 fixture，内部双空格保留
  const long = WB.recordSignal({ signals: [] }, { id: '1', type: 'save', text: '  ' + 'a'.repeat(200) }, 1000);
  assert.strictEqual(long.lib.signals[0].text, 'a'.repeat(180));
  const blank = WB.recordSignal({ signals: [] }, { id: '1', type: 'save', text: '   ' }, 1000);
  assert.strictEqual(blank.ok, true); // 商店版 signal 只查 !t.text，纯空白仍入 history
  assert.strictEqual(blank.lib.signals[0].text, '');
  const legacy = WB.normalizeLibrary({ signals: [{ at: 1000, kind: 'save', id: '1', text: '  hi  ' }] });
  assert.strictEqual(legacy.signals[0].text, 'hi');
});

t('buildHitPosts avgChars 原文码点计数，与 formulaStats/traits 一致（estimate.js:431）', () => {
  const texts = ['甲\n\n\n\n\n\n\n\n\n\n乙', '短帖一', '短帖二', '短帖三', '短帖四'];
  const items = texts.map((text, i) => ({
    id: String(i + 1), authorHandle: 'me', text, views: 5000 - i * 100,
    likes: 10, reposts: 1, replies: 1, createdAt: now - 3600000, kind: 'post', media: 'none',
  }));
  const r = WB.buildHitPosts(items, 'me', now, { days: 7 });
  assert.strictEqual(r.avgChars, 5); // 商店版 insights 同 fixture「平均 5 字」
  assert.strictEqual(r.avgChars, r.formulaStats.avgChars);
  assert.ok(r.formulaStats.traits.some((x) => x.text === '平均 5 字'));
});

t('extractJetfuelStrings 构造帧锁（parse.js:817）', () => {
  const enc = new TextEncoder();
  const fr = (s) => { const b = enc.encode(s); return [0, b.length, ...b]; };
  const buf = new Uint8Array([...fr('$123.45'), ...fr('Dec 18, 2026'), ...fr('累计收益'), 1, 2, 3, ...fr('  padded  ')]);
  assert.deepStrictEqual(JF.extractJetfuelStrings(buf), ['$123.45', 'Dec 18, 2026', '累计收益', 'padded']);
});

t('parseGrokCreditsConfig proto 帧锁（parse.js:949）', () => {
  const r = AB.parseGrokCreditsConfig('AAAAABcKFQ0AAMhBIgYIgIuMygYqBgjA46rLBg==');
  assert.deepStrictEqual(r, {
    ok: true, usedPct: 25, remainingPct: 75,
    periodStartMs: 1766000000000, resetAtMs: 1768600000000,
  }); // 商店版同 fixture
});

console.log('round39 b core: ' + n + ' passed');
