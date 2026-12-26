/* 第十五轮 C：导出文件完整性——特殊字符 fixture 导出再解析往返比对。
 * 覆盖：CSV 转义/公式注入（含全角）/BOM、MD 链接注入、备份 JSON
 * BOM 导入与新键 xam_acct_copilot_v1 往返、分身包满配往返、
 * 归档文件名封顶与海报 fallback Blob 释放（源码断言）。 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const root = path.join(__dirname, '..');
let n = 0;
const ok = (cond, msg) => { n++; assert.ok(cond, msg); };
const eq = (a, b, msg) => { n++; assert.deepStrictEqual(a, b, msg); };

global.window = global;
require(path.join(root, 'src/post-export.js'));
const PE = global.XAMPostExport;

/* ---- CSV：RFC4180 解析往返 ---- */
function parseCsv(s) {
  if (s.charCodeAt(0) === 0xFEFF) s = s.slice(1);
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\r') { if (s[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
    else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
    else cur += c;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows;
}
const texts = ['a,b', 'a"b', 'a\nb', 'a\r\nb', '中文,😀"x"\n', ';a;b', '"=x"', '普通文本'];
const posts = texts.map((txt, i) => ({
  id: String(1000 + i), ts: 1700000000000 + i * 1000, txt, handle: 'h_' + i,
  kind: 'post', counts: { like: i, rt: 0, rep: null, view: 5 },
  media: [{ t: 'photo', u: 'https://x/a,b"c.jpg' }],
}));
const csv = PE.buildCsv(posts);
ok(csv.charCodeAt(0) === 0xFEFF, 'CSV 带 UTF-8 BOM（中文 Excel）');
const rows = parseCsv(csv);
eq(rows.length, texts.length + 1, 'CSV 行数往返');
ok(rows.every((r) => r.length === 12), 'CSV 每行 12 列');
rows.slice(1).reverse().forEach((r, i) => eq(r[4], texts[i], 'CSV 内容往返 ' + JSON.stringify(texts[i])));
/* 公式注入：半角/全角/空白前缀/| 均中和，纯负数不误伤 */
for (const t of ['=2+2', '+2+2', '-2+2', '@SUM(A1)', '\t=2+2', '\r=2+2', ' =2+2', '\n=2+2',
  '＝2+2', '＋2+2', '－2+2', '＠SUM(A1)', '|calc', '　＝2+2']) {
  const r = parseCsv(PE.buildCsv([{ id: '1', ts: 1, txt: t, handle: 'h', counts: {} }]))[1];
  eq(r[4], "'" + t, '公式注入中和 ' + JSON.stringify(t));
}
eq(parseCsv(PE.buildCsv([{ id: '1', ts: 1, txt: '-5', handle: 'h', counts: {} }]))[1][4], '-5', '纯负数不加引号');

/* ---- MD：crafted handle/media/id 不注入结构 ---- */
const md = PE.buildMd([{
  id: '1) [x](javascript:alert(1))', ts: 1700000000000, txt: 'hi',
  handle: 'evil\n# injected',
  media: [{ t: 'photo', u: 'javascript:alert(1)' }, { t: 'photo', u: 'https://x/a).png\n# injected2' }],
}], { handle: 'me\n# title-inject' });
ok(!md.includes('javascript:'), 'MD 媒体只认 https');
ok(!/^# injected/m.test(md) && !/^# title-inject/m.test(md), 'MD handle 换行不注入标题');
ok(md.includes('https://x/a%29.png%0A'), 'MD 媒体 URL 括号/换行编码');
ok(md.includes('/status/1%29%20%5Bx%5D'), 'MD 原推链接 id 逐段编码');
eq(PE.postUrl({ handle: 'stone_1', id: '123' }), 'https://x.com/stone_1/status/123', '合法 handle/id 链接不变');

/* ---- 备份：BOM 导入 + 新键往返 ---- */
const optSrc = fs.readFileSync(path.join(root, 'src/options.js'), 'utf8');
const slice = optSrc.slice(optSrc.indexOf('/* EXPORT-PURE-START'), optSrc.indexOf('/* EXPORT-PURE-END'));
const ctx = { console, t: (s) => s };
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(slice + ';this.__x={buildExportPayload,parseImport,EXPORT_HISTORY_KEYS};', ctx);
const X = ctx.__x;
ok(X.EXPORT_HISTORY_KEYS.includes('xam_acct_copilot_v1'), 'copilot 模板默认键入导出历史清单');
const copilot = { stone: { templateDefaults: { post: 'tpl_a', quote: 'tpl_b' } } };
const payload = X.buildExportPayload({
  xam_data_v1: { date: '2026-01-01', authors: {}, self: 'stone', savedAt: 1 },
  xam_settings_v1: {}, xam_meta_v1: { notes: {} }, xam_ai_cfg_v1: {},
  xam_acct_copilot_v1: copilot,
}, { includeHistory: true, includeUi: true });
eq(JSON.parse(JSON.stringify(payload.extra.xam_acct_copilot_v1)), copilot, 'copilot 键进备份 extra');
const text = JSON.stringify(payload);
eq(JSON.parse(JSON.stringify(X.parseImport(text).extra.xam_acct_copilot_v1)), copilot, 'copilot 键导入往返相等');
eq(JSON.parse(JSON.stringify(X.parseImport('\ufeff' + text).extra.xam_acct_copilot_v1)), copilot, 'BOM 备份（记事本重存）可导入');
eq(X.parseImport('  \ufeff' + text).kind, 'xam', '空白+BOM 前缀可导入');
assert.throws(() => X.parseImport('\ufeff不是JSON')); n++;
/* 超大键导出跳过并警告、导入同口径（导得出导不回防护） */
const big = X.buildExportPayload({ xam_benchmarks_v1: 'x'.repeat(2000000) }, { includeHistory: true });
ok(!('xam_benchmarks_v1' in big.extra) && big._skipped.includes('xam_benchmarks_v1'), '超 2MB 单键导出跳过并记 _skipped');

/* ---- 分身包：满配（100×800 汉字卡）往返不超导入上限 ---- */
delete global.XAM;
require(path.join(root, 'src/benchmarks-core.js'));
const BC = global.XAM.BenchmarksCore;
const list = Array.from({ length: 100 }, (_, i) => ({
  handle: 'user_' + i, name: '名😀'.repeat(20), track: 'custom',
  styleCard: { text: '汉'.repeat(800) },
}));
const pack = BC.exportBenchmarkPack(list, {});
const back = BC.parseBenchmarkPack(pack.shareText);
ok(back.ok && back.creators.length === 100, '分身包满配往返 100 位');
ok([...back.creators[0].styleCard].length === 800, '分身包风格卡 800 字往返');
const emoji = BC.exportBenchmarkPack([{ handle: 'abc', name: '😀🇨🇳é', styleCard: { text: 'a😀\r\nb' } }], {});
eq(BC.parseBenchmarkPack(emoji.shareText).creators[0].styleCard, 'a😀\nb', '分身包 emoji/CRLF 往返');

/* ---- 文件名/Blob 释放源码断言 ---- */
ok(/\.slice\(0, 60\) \+ '-' \+ dayOf/.test(optSrc), '归档文件名 handle 段封顶 60');
const posterSrc = fs.readFileSync(path.join(root, 'src/share-poster.js'), 'utf8');
ok(posterSrc.includes('fallbackUrl') && /revokeObjectURL\(fallbackUrl\)/.test(posterSrc),
  '海报 fallback objectURL 用后释放');
ok(!/aEl\.href = activeObjUrl \|\| URL\.createObjectURL/.test(posterSrc), '海报无未释放的内联 createObjectURL');

console.log('export_integrity_round15c: ' + n + ' passed, 0 failed');
