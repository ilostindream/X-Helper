/* 第十四轮 B：全扩展数字解析同类问题排查回归。
 * 背景：第十三轮 B 修热点榜浏览量「1.2万」读成 1 后，全仓排查万/亿/K/M/B
 * 后缀、千分位、小数点/小数逗号在各模块的解析。fixture 实测（手算对照）发现：
 *  1. inject mutListTotal 只认 k/m：「3.4万 粉丝」读成 3，进度总数错位且
 *     截断判定（读满总数 90%）恒真、滚动补齐永不触发；
 *  2. content articleSource.countOf 只认 万/K/M：「3.4萬」→3、「1.2亿/1.2B」→1、
 *     小数逗号「1,2万」→120000；aria-label 无数字时不看文本恒 0；
 *  3. content 热点 readCount 漏 B/萬/億 与小数逗号：「1.2B views」→1、
 *     「1,2万」→20000；
 *  4. workbench parseFollowersCountText 先删逗号：「1,2万」→120000，漏萬/億；
 *  5. earnings-core 粘贴解析漏 B/萬/億 与小数逗号：「1.2B」浏览→1、「3.4萬」→3；
 *  6. bridge parseXCount/isAbbreviatedCount 不认尾随「+」：「10万+」读 null
 *     且不算缩写，快照兜底报错口径。
 * 修法统一复用已有正确解析（content.parseCountText / WorkbenchCore.
 * parseCompactMetricCount，商店版 radar.js 同款），inject 页面上下文同口径内联。
 * 未改（实测正确或原版逐字）：content.parseCountText、parseCompactMetricCount、
 * earnings-sync parseCountText/parseMoneyText（原版 0.1.40 core/parse.js
 * parseCount 逐字，zh/en/ja 奖励页格式不产生小数逗号）、jetfuel parseMoney、
 * API 数值字段严格解析（follower-lens/exposure/benchmarks-ui 等）。 */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
function ok(cond, name) { if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); } }
function eq(got, exp, name) { ok(got === exp, name + '（得 ' + got + '，期望 ' + exp + '）'); }

// 从源码抽函数本体真跑（不抄一份假实现），括号配平截取
function extract(src, marker) {
  const i = src.indexOf(marker);
  if (i < 0) throw new Error('not found: ' + marker);
  let k = src.indexOf('{', i), depth = 0;
  for (; k < src.length; k++) {
    if (src[k] === '{') depth++;
    else if (src[k] === '}') { depth--; if (!depth) break; }
  }
  return src.slice(i, k + 1);
}
const content = fs.readFileSync('src/content.js', 'utf8');
const workbench = fs.readFileSync('src/workbench.js', 'utf8');
const inject = fs.readFileSync('src/inject.js', 'utf8');

// 统一 fixture：纯计数文本 → 手算值
const CASES = [
  ['1.2万', 12000], ['12万', 120000], ['59万', 590000], ['1.2亿', 120000000],
  ['1.2K', 1200], ['1.2k', 1200], ['3.4M', 3400000], ['1.2B', 1200000000],
  ['12,345', 12345], ['1,234', 1234], ['999', 999], ['1,234,567', 1234567],
  ['3.4萬', 34000], ['1.2億', 120000000], ['1,2万', 12000], ['12.345', 12345],
  ['412.3K', 412300], ['10万+', 100000],
];
// 带标签文本（aria-label / 链接文本）
const LABELS = [
  ['1.2万 次观看。查看帖子分析', 12000], ['2.5万次观看', 25000],
  ['3.4亿 次观看', 340000000], ['1.2億 次观看', 120000000],
  ['3.4萬 次觀看', 34000], ['1.2B views', 1200000000],
  ['1.2K views', 1200], ['3.4M views', 3400000], ['12,345 views', 12345],
  ['1,2万 次观看', 12000], ['3.4万粉丝', 34000], ['1,234 Likes', 1234],
];

// 1. content.parseCountText（复用基准，本身不回退）
const parseCountText = eval('(' + extract(content, 'function parseCountText(s)')
  .replace('function parseCountText', 'function') + ')');
for (const [s, exp] of CASES.concat(LABELS)) eq(parseCountText(s), exp, 'parseCountText ' + s);
eq(parseCountText('Like'), null, 'parseCountText 无数字 → null 不猜 0');
eq(parseCountText('1.2MB'), 1, 'parseCountText 单位后跟字母不算单位（既定守卫）');

// 2. content 热点 readCount 复用 parseCountText
ok(content.includes('return parseCountText(label) || 0;'), 'readCount 复用 parseCountText');
const readCount = eval('(' + extract(content, 'const readCount = (el) => {')
  .replace('const readCount = ', '') + ')');
for (const [s, exp] of LABELS) eq(readCount({ getAttribute: () => s }), exp, 'readCount ' + s);
eq(readCount({ getAttribute: () => 'View post analytics' }), 0, 'readCount 无数字 → 0');

// 3. content articleSource.countOf 复用 parseCountText + aria 无数字看文本
ok(content.includes('const n = parseCountText(el.getAttribute(\'aria-label\'));'),
  'countOf 复用 parseCountText');
const countOfSrc = extract(content, 'const countOf = (testid) => {');
function countOf(aria, text) {
  const art = { querySelector: () => ({ getAttribute: () => aria, textContent: text }) };
  const nested = null;
  return eval('(' + countOfSrc.replace('const countOf = ', '') + ')')('like');
}
for (const [s, exp] of CASES.concat(LABELS)) eq(countOf(s, s), exp, 'countOf ' + s);
eq(countOf('Like', '1.2万'), 12000, 'countOf aria 无数字时看文本（旧版恒 0）');
eq(countOf('0 Likes', '0'), 0, 'countOf 精确 0 不被文本覆盖');
eq(countOf(null, ''), 0, 'countOf 全空 → 0');

// 4. inject mutListTotal（页面上下文同口径内联 parseCompactMetricCount）
const mutSrc = extract(inject, 'function mutListTotal(op)');
function mutList(text) {
  const document = { querySelectorAll: () => [{ getAttribute: () => '/x/followers', textContent: text }] };
  return eval('(' + mutSrc.replace('function mutListTotal', 'function') + ')')('Followers');
}
for (const [s, exp] of CASES) eq(mutList(s), exp, 'mutListTotal ' + s);
eq(mutList('3.4万 粉丝'), 34000, 'mutListTotal 中文链接文本（旧版读成 3）');
eq(mutList('1,234 粉丝'), 1234, 'mutListTotal 精确千分位');
eq(mutList('12.3K Followers'), 12300, 'mutListTotal 英文缩写不回退');
eq(mutList('粉丝'), 0, 'mutListTotal 无数字 → 0');

// 5. workbench parseFollowersCountText 复用 parseCompactMetricCount，approx 口径保留
const C = require('../src/workbench-core.js');
const parseFollowers = eval('(' + extract(workbench, 'function parseFollowersCountText(raw)')
  .replace('function parseFollowersCountText', 'function') + ')');
for (const [s, exp] of CASES.concat(LABELS)) {
  const r = parseFollowers(s);
  eq(r && r.n, exp, 'parseFollowersCountText ' + s);
}
eq(parseFollowers('12,345').approx, false, 'title 精确数 approx=false');
eq(parseFollowers('3.4万 粉丝').approx, true, '缩写数 approx=true');
eq(parseFollowers('1,234 Followers').approx, false, '文本精确数 approx=false');
eq(parseFollowers('0'), null, '粉丝 0 → null（既定）');
eq(parseFollowers('abc'), null, '无数字 → null');

// 6. bridge parseXCount / isAbbreviatedCount 尾随「+」
global.window = globalThis;
require('../src/bridge-core.js');
const BC = globalThis.XAM.BridgeCore;
for (const [s, exp] of CASES) eq(BC.parseXCount(s), exp, 'parseXCount ' + s);
eq(BC.parseXCount('abc'), null, 'parseXCount 读不懂 → null 不猜 0');
eq(BC.isAbbreviatedCount('10万+'), true, '10万+ 算缩写（快照拒绝记账）');
eq(BC.isAbbreviatedCount('1.2萬'), true, '繁体萬算缩写不回退');
eq(BC.isAbbreviatedCount('12,345'), false, '精确数不算缩写');

// 7. earnings-core 粘贴解析（日期 金额 浏览）
const EC = require('../src/earnings-core.js');
const payout = [
  ['2026-12-01 $1,234.56 1.2万', 1234.56, 12000],
  ['2026-12-01 $100 1.2亿', 100, 120000000],
  ['2026-12-01 $100 1.2B', 100, 1200000000],
  ['2026-12-01 $1,234.56 3.4萬', 1234.56, 34000],
  ['2026-12-01 $100 1,2万', 100, 12000],
  ['2026-12-01 $100 12,345', 100, 12345],
  ['2026-12-01 $100 1,234.5', 100, 1235],
  ['2026-12-01 $100 3.4M', 100, 3400000],
];
for (const [line, amt, views] of payout) {
  const row = EC.parsePayoutLines(line).rows[0];
  ok(row && row.amount === amt && row.verifiedViews === views,
    'parsePayoutLines ' + line + '（得 ' + JSON.stringify(row) + '）');
}

// 8. 未改口径锁定：earnings-sync 与原版 parseCount 逐字、金额解析正确
const esync = fs.readFileSync('src/earnings-sync-core.js', 'utf8');
ok(esync.includes("const m = /^([\\d,]+(?:\\.\\d+)?)([KkMmBb万萬亿億]?)$/.exec(s);"),
  'earnings-sync parseCountText 保原版 0.1.40 parseCount 口径');
const jet = require('../src/earnings-jetfuel-core.js');
eq(jet.parseMoney('$1,234.56'), 1234.56, 'jetfuel parseMoney 千分位金额');
eq(jet.parseMoney('$ 1,000'), 1000, 'jetfuel parseMoney 整数金额');

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
