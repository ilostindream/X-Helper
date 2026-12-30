/* 第二十五轮 B：换角度深挖两面——
 * ① 快捷键与键盘布局冲突：macOS Option+P 的 e.key='π'、美式
 *    Shift+1 的 e.key='!'，只认 e.key 时录制（options/popup）与
 *    触发（content）双双死键；修为 e.key 非字母数字时回退 e.code
 *    物理键位（KeyP/Digit1），三处同口径。
 * ② 归档导出畸形存量：同 id（数字/字符串）重复导出虚增总数、
 *    畸形计数原样印出（true/[5]/'  '/-3/1e21/[object Object]）、
 *    CSV 媒体链接漏 javascript:（HTML/MD 已滤）、畸形媒体条目
 *    被当视频；筛选层秒级 ts 落 1970、未知日期冒充今天、
 *    handle 大小写/@ 筛不到。 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let n = 0;
const ok = (cond, msg) => { n++; assert.ok(cond, msg); };
const eq = (a, b, msg) => { n++; assert.deepStrictEqual(a, b, msg); };

/* ---- ① 快捷键 e.code 回退：三处源码同口径 + 逻辑复刻 ---- */
for (const f of ['src/options.js', 'src/popup.js', 'src/content.js']) {
  const s = read(f);
  ok(s.includes('/^(?:Key([A-Z])|Digit([0-9]))$/.exec(String(e.code || \'\'))'),
    f + ' 含 e.code 物理键位回退');
  ok(s.includes('第二十五轮 B'), f + ' 标注轮次出处');
}
// 复刻修后判定：与三处实现逐字同逻辑
function hotkeyOf(e) {
  const key0 = String(e.key || '').toLowerCase();
  const codeM = /^(?:Key([A-Z])|Digit([0-9]))$/.exec(String(e.code || ''));
  return /^[a-z0-9]$/.test(key0) ? key0 : (codeM ? (codeM[1] || codeM[2]).toLowerCase() : '');
}
eq(hotkeyOf({ key: 'π', code: 'KeyP' }), 'p', 'mac Option+P 回退 KeyP');
eq(hotkeyOf({ key: '!', code: 'Digit1' }), '1', 'Shift+1 回退 Digit1');
eq(hotkeyOf({ key: '¡', code: 'Digit1' }), '1', 'mac Option+1 回退 Digit1');
eq(hotkeyOf({ key: 'P', code: 'KeyP' }), 'p', '普通字母仍走 e.key');
eq(hotkeyOf({ key: 'a', code: 'KeyQ' }), 'a', 'AZERTY 以 e.key 为准不改习惯');
eq(hotkeyOf({ key: 'Dead', code: 'KeyE' }), 'e', '死键回退物理键位');
eq(hotkeyOf({ key: 'F5', code: 'F5' }), '', '功能键不录');
eq(hotkeyOf({ key: ' ', code: 'Space' }), '', '空格不录');
eq(hotkeyOf({ key: 'π' }), '', '无 code 不猜');

/* ---- ② 归档导出：vm 真跑 post-export ---- */
global.window = global;
require(path.join(root, 'src/post-export.js'));
const PE = global.XAMPostExport;

const dup = [
  { id: '1', handle: 'alice', ts: 1700000000000, txt: 'first', counts: { like: 3, view: 100 }, media: [{ t: 'photo', u: 'https://pbs.twimg.com/media/a.jpg' }] },
  { id: '1', handle: 'alice', ts: 1700000001000, txt: 'newer', counts: { like: 9 }, media: [] },
  { id: 1, handle: 'alice', ts: 1700000002000, txt: 'newest numeric id', counts: null, media: null },
  { handle: 'alice', ts: 1700000003000, txt: 'no id kept', counts: null, media: null },
  { handle: 'alice', ts: 1700000004000, txt: 'no id kept 2', counts: null, media: null },
];
const sorted = PE.sortPosts(dup);
eq(sorted.length, 3, '同 id 三条只导一条，无 id 两条保留');
eq(sorted[2].txt, 'newest numeric id', '同 id 留时间最新一条');
eq(sorted[2].counts.like, 9, '旧快照计数补进最新条（取大）');
eq(sorted[2].counts.view, 100, '最新条缺失计数由旧快照补');
ok(sorted[2].media && sorted[2].media[0].u.includes('a.jpg'), '最新条无媒体时旧快照媒体补上');
eq(dup[2].counts, null, '合并不改调用方原对象');
eq(PE.buildHtml(dup, { handle: 'alice' }).match(/<article/g).length, 3, 'HTML 条数与去重后一致');
ok(PE.buildHtml(dup, { handle: 'alice' }).includes('共 3 条'), 'HTML 总数不虚增');

/* 畸形计数不印脏值 */
eq(PE.statsText({ counts: { like: true, rt: {}, rep: [5], view: '  ' } }), '', 'bool/对象/数组/空白计数全丢');
eq(PE.statsText({ counts: { like: -3, rt: 1e21, rep: NaN, view: Infinity } }), '', '负数/超上限/非有限全丢');
eq(PE.statsText({ counts: { like: '12', rt: 3.9, rep: 0, view: 1e12 } }), '♥ 12 · ↻ 3 · 💬 0 · 👁 1000000000000', '数字字符串/小数取整/0/上限保留');
eq(PE.statsText({ counts: 'x' }), '', 'counts 非对象不崩');
eq(PE.statsText({}), '', '无 counts 不崩');

/* CSV：媒体 https 白名单 + 类型白名单 + 计数清洗 */
const evil = [{
  id: '7', handle: 'alice', ts: 1700000000000, txt: 'x', kind: 'post',
  counts: { like: {}, rt: true, rep: -1, view: '42' },
  media: [
    { t: 'photo', u: 'javascript:alert(1)' },
    { t: 'weird', u: 'https://x/y.mp4' },
    null,
    { u: 'https://x/z.jpg' },
    { t: 'video', u: '' },
    { t: 'gif', u: 'https://x/g.gif' },
  ],
}];
const csv = PE.buildCsv(evil);
ok(!csv.includes('javascript:'), 'CSV 不带 javascript: 媒体链接（同 HTML/MD）');
ok(!csv.includes('[object Object]') && !csv.includes('"true"') && !csv.includes('"-1"'), 'CSV 畸形计数不印脏值');
ok(csv.includes('"42"'), 'CSV 数字字符串计数保留');
ok(csv.includes('图片/视频') || csv.includes('视频/图片'), 'CSV 类型只记白名单条目（gif+video）');
ok(csv.includes('https://x/g.gif') && !csv.includes('https://x/y.mp4') && !csv.includes('https://x/z.jpg'),
  'CSV 链接只带白名单 https 媒体');
const html = PE.buildHtml(evil, { handle: 'alice' });
ok(!html.includes('javascript:') && !html.includes('y.mp4'), 'HTML 畸形媒体不渲染');
ok(html.includes('alt="媒体 1"'), 'HTML 媒体编号按过滤后序号不跳号');
const md = PE.buildMd(evil, { handle: 'alice' });
ok(!md.includes('javascript:') && md.includes('[图1](https://x/g.gif)'), 'MD 媒体白名单+过滤后编号');

/* ---- 筛选层源码断言（options filtered / archive-collect archivePosts） ---- */
const opt = read('src/options.js');
ok(opt.includes('n >= 1e9 && n < 1e11 ? n * 1000'), 'options dayOf/tsOf 秒级归一');
ok(opt.includes('if ((from || to) && !day) continue;'), 'options 未知日期不进日期范围');
ok(!opt.includes('dayOf(t.ts || t.t || Date.now())'), 'options 未知日期不再冒充今天');
ok(opt.includes('const seen = new Set();\n      return out.filter'), 'options 筛选同 id 去重与导出对齐');
const arc = read('src/archive-collect.js');
ok(arc.includes("String(tw.h || tw.handle || '').toLowerCase().replace(/^@+/, '')"),
  'archivePosts handle 大小写/@ 归一');
ok(arc.includes('if ((from || to) && !day) continue;'), 'archivePosts 未知日期不进日期范围');
ok(!arc.includes('fmtDate(tw.ts || Date.now())'), 'archivePosts 未知日期不再冒充今天');
ok(arc.includes('list.sort((a, b) => tsOf(b) - tsOf(a)'), 'archivePosts 秒/毫秒归一排序');

console.log('PASS=' + n + ' FAIL=0');
