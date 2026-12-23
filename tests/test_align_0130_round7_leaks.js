'use strict';
/* 0.1.30 第七轮锁定（2026-12-20）：长跑泄漏。
 * feedResize 原版 main.js:10495 同构；虚拟列表摘行不再触发 resize 回调，
 * 观察目标须自记集合并在 observe 时清已脱离文档行，防长滚动单调累积。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
{
  const s = read('src/content.js');
  ok(s.includes('const feedResizeRows = new Set();'), 'feedResize 自记观察集');
  ok(s.includes('const btn = target.isConnected ? target.querySelector'), '回调先判 isConnected');
  ok(s.includes('else { feedResize.unobserve(target); feedResizeRows.delete(target); }'), '回调清理同步删集');
  ok(s.includes('for (const r of feedResizeRows) if (!r.isConnected) { feedResize.unobserve(r); feedResizeRows.delete(r); }'), 'observe 时清脱离文档行');
  ok(s.includes('feedResizeObserve(target.row);'), '调用点走统一入口');
  ok(!s.includes('feedResize.observe(target.row)'), '无直连 observe 绕过清理');
  // 会话缓存上限口径不回退（长跑内存）
  ok(s.includes('while (tweetDataStore.size > 6000)'), 'tweetDataStore 上限 6000');
  ok(s.includes('if (cfDecisions.size > 6000)'), 'cfDecisions 上限 6000');
  ok(s.includes('while (bkContains.size > 500)'), 'bkContains 上限 500');
  ok(s.includes('if (rankItemMeta.size > 3000)'), 'rankItemMeta 上限 3000');
  ok(s.includes('while (relayQueried.size > 400) relayQueried.delete(relayQueried.keys().next().value);'), 'relayQueried 上限 400（LRU 逐条淘汰，现行口径；旧整清断言过期，2026-12-22 核查非泄漏）');
}
console.log('round7 leaks: ' + n + ' assertions ok');
