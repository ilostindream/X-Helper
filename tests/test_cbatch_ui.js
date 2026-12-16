'use strict';
/* C批 UI：gallery/radar-motion/voice-avatars/analytics-range/qr（商店版 content/*）。 */
const assert = require('assert');
const fs = require('fs'), path = require('path');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const C = require('../src/workbench-core.js');
const wb = read('src/workbench.js'), css = read('src/workbench.css');
// voice 原版 10 形状 8 色 + 旧 id 映射
assert.strictEqual(C.VOICE_LOOKS.length, 10);
assert.strictEqual(C.voiceLook('star-blue').id, 'cloud-blue');
assert.ok(C.voiceLookSvg('cat-rose', 24).includes('viewBox="0 0 88 84"'));
assert.ok(C.voiceLookSvg('wizard-violet', 24).includes('#8854ee'));
// gallery detail/hover/video/tall
assert.ok(wb.includes("act === 'detail'") && wb.includes('xwb-hover-preview') && wb.includes('naturalHeight > 2 *'));
assert.ok(css.includes('.xwb-gallery-stage.detail img'));
// radar-motion 锚点/filter guard/回顶原版参数
assert.ok(wb.includes('hotCapture.inset') && wb.includes('returnHotToTop'));
assert.ok(wb.includes('Math.min(480, 230 + Math.sqrt(start) * 6)'));
// analytics-range + period 深链
const ar = require('../src/analytics-range.js');
assert.strictEqual(typeof ar.selectRange, 'function');
assert.strictEqual(C.parsePeriod('#xhelper-range/verified/current/2026-12-01/2026-12-14/09:30').kind, 'verified');
assert.strictEqual(C.parsePeriod('#xguru-range/total/previous/2026-11-01/2026-11-14/').which, 'previous');
assert.strictEqual(C.parsePeriod('#xhelper-range/total/current/2026-12-14/2026-12-01/'), '');
assert.ok(wb.includes('showPeriodReference') && read('manifest.json').includes('src/analytics-range.js'));
// qr 与原版矩阵一致（样本自检：尺寸/确定性）
const qr = require('../src/qr-core.js');
assert.strictEqual(qr.encode('hello world').length, 21);
assert.deepStrictEqual(qr.encode('https://x.com/lostindream'), qr.encode('https://x.com/lostindream'));
console.log('cbatch ui ok');
