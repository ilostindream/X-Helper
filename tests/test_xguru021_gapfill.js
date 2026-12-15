/* XGuru v0.1.21 逐模块复查补齐回归（干净室自写）
 * 覆盖：可读性排版/清单拆分/亲历断言、单帖与文章块 Markdown、区间汇总、
 * 趋势/提问提示、诊断脱敏、分身形象、图库导航、QR 编码结构与 UI 接线。 */
'use strict';
const fs = require('fs');
const assert = require('assert');
const C = require('../src/workbench-core.js');
const Q = require('../src/qr-core.js');

// 可读性：三语 + 模式差异 + 润色提示词已注入
['zh', 'en', 'ja'].forEach((l) => {
  assert.ok(C.readabilityGuide(l, 'post').length > 40, l + ' guide');
  assert.notStrictEqual(C.readabilityGuide(l, 'reply'), C.readabilityGuide(l, 'article'));
});
assert.ok(C.buildPolishPrompt('草稿', 'concise', 'zh').includes(C.readabilityGuide('zh', 'post').split('\n')[0]));
assert.strictEqual(C.spaceChecklist('做法：1. 先开设置 2. 再点保存'), '做法：\n\n1. 先开设置\n\n2. 再点保存');
assert.strictEqual(C.spaceChecklist('只有 1. 一条不拆'), '只有 1. 一条不拆');
assert.strictEqual(C.spaceChecklist('乱序 2. 乙 1. 甲'), '乱序 2. 乙 1. 甲');
assert.strictEqual(C.hasUnsupportedClaim('我实测了这个工具，效果很好。', ''), true);
assert.strictEqual(C.hasUnsupportedClaim('我实测了这个工具，效果很好。', '素材：我实测了这个工具'), false);
assert.strictEqual(C.hasUnsupportedClaim('我认为这个工具值得试。', ''), false);

// 单帖 Markdown
const md = C.postToMarkdown({ authorName: 'A B', authorHandle: 'ab', text: '正文', views: 123, likes: 4, thumb: 'https://pbs.twimg.com/media/x.jpg', id: '99' }, 'zh');
assert.ok(md.includes('> A B (@ab)') && md.includes('![图 1](https://pbs.twimg.com/media/x.jpg)'));
assert.ok(md.includes('[原帖](https://x.com/ab/status/99)') && md.includes('曝光 123'));
assert.strictEqual(C.mdFilename({ authorHandle: 'ab', id: '99' }), 'x-ab-99.md');
const blocks = C.blocksToMarkdown([
  { type: 'heading', level: 1, text: '标题' }, { type: 'text', text: '段落' },
  { type: 'list', ordered: true, items: ['一', '二'] }, { type: 'quote', text: '引言' },
  { type: 'code', text: 'x=1' }, { type: 'image', url: 'https://pbs.twimg.com/media/y.jpg', alt: '图' }
]);
assert.ok(blocks.startsWith('# 标题') && blocks.includes('1. 一\n2. 二') && blocks.includes('> 引言') && blocks.includes('```\nx=1\n```'));

// 区间汇总（含上期对比与峰值日）
const rows = [];
for (let i = 1; i <= 14; i++) rows.push({ key: '2026-12-' + String(i).padStart(2, '0'), views: i * 100, verified: i * 10 });
const rs = C.rangeSummary(rows, 7);
assert.strictEqual(rs.views, 7700);
assert.strictEqual(rs.peakKey, '2026-12-14');
assert.ok(Math.abs(rs.ratio - 0.1) < 1e-9 && rs.deltaPct > 0);
assert.strictEqual(C.rangeSummary([], 28).covered, 0);

// 趋势 / 提问提示不编造约束
assert.ok(C.buildTrendPrompt([{ authorHandle: 'a', velocity: 5000, text: '热帖' }], 'zh').includes('@a'));
assert.ok(C.buildAskPrompt('哪天最高？', '事实', 'en').includes('Never invent'));

// 诊断脱敏
const diag = C.buildDiagnostic({ apiKey: 'sk-secret', nested: { token: 'abc', ok: 1 }, long: 'x'.repeat(200), arr: [1, 2, 3] });
assert.strictEqual(diag.apiKey, '[redacted]');
assert.strictEqual(diag.nested.token, '[redacted]');
assert.ok(diag.long.length < 140 && diag.arr.__array === 3);
assert.ok(!JSON.stringify(diag).includes('sk-secret'));

// 分身形象 / 图库导航
assert.strictEqual(C.VOICE_LOOKS.length, 8);
assert.ok(C.voiceLookSvg('moon-violet', 24).includes('<svg'));
assert.strictEqual(C.voiceLook('nope').id, 'star-blue');
assert.strictEqual(C.galleryStep(0, -1, 5), 0);
assert.strictEqual(C.galleryStep(4, 1, 5), 4);
assert.strictEqual(C.galleryStep(2, 1, 5), 3);
assert.strictEqual(C.galleryStep(0, 1, 0), -1);

// QR：版本递增、定位图案、格式位、超长返回 null（解码已用 zxing 实测 v1-v10）
const m1 = Q.encode('short');
assert.strictEqual(m1.length, 21);
assert.ok(m1[0][0] && m1[0][6] && !m1[0][7] && m1[6][0]);
assert.strictEqual(Q.encode('https://xhelper.yoxp.com/').length, 25);
assert.strictEqual(Q.encode('a'.repeat(213)).length, 57);
assert.strictEqual(Q.encode('a'.repeat(214)), null);
assert.ok(Q.toSvg('https://xhelper.yoxp.com/', 44).includes('<svg'));

// UI 接线存在（防死代码）
const wb = fs.readFileSync('src/workbench.js', 'utf8');
['gallery-open', 'post-md', 'trend-run', 'ask-run', 'insight-range', 'voice-look', 'diag-export',
 'QrCore.toSvg', 'xwb-row-enter', 'keepScroll', 'loadVoiceLooks'].forEach((s) => assert.ok(wb.includes(s), s));
const rr = fs.readFileSync('src/reply-review.js', 'utf8');
assert.ok(rr.includes('rg-just-sent') && rr.includes('justSentIds'));
const manifest = JSON.parse(fs.readFileSync('manifest.json', 'utf8'));
assert.strictEqual(manifest.version, '1.9.240');
assert.ok(JSON.stringify(manifest).includes('src/qr-core.js'));
console.log('xguru021 gapfill ok');
