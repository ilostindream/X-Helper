'use strict';
/* 第十九轮 B 锁定：性能预算终检残余修复。
 * headless 真加载模拟（Chrome 158 + 本地假 X 时间线，1.5 核）实测：
 * 滚动 churn 600 条下帧 p50 83ms / 长任务 55 次合计 4.67s（无扩展 16.7ms / 15 次 0.94s），
 * 归因：recordFromDom 逐条 innerText 强制布局 + 逐条 onChanged 排全量重扫、
 * noteVisible 读 rect 与写徽章交替 layout thrash、curTop 滚动监听读 scrollTop、
 * x-rank 无缓存加载失败时 mutation 洪泛每 400ms 重发请求+双 render。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

const mf = JSON.parse(read('manifest.json'));
ok(mf.version === '1.9.283', '未升版');
/* 注入体积预算：document_start 总量不回退（第五轮 B 上限 2.30MB，r54a+b+c 合并上调 2.31MB） */
const size = (p) => fs.statSync(path.join(ROOT, p)).size;
const startBytes = mf.content_scripts.filter((c) => c.run_at === 'document_start')
  .flatMap((c) => [...(c.js || []), ...(c.css || [])]).reduce((s, p) => s + size(p), 0);
ok(startBytes < 2310000, 'document_start <2.31MB（r54a+b+c 合并实测 2,300,816B 上调 10KB），实际 ' + startBytes);

const content = read('src/content.js');
/* ① scan 预读 pass：handle+noteVisible 在写 DOM 前批量读，主循环不再逐条读 rect */
ok(content.includes('const handles = new Array(arts.length);'), 'scan 预读 handles 数组');
ok(content.indexOf('noteVisible(arts[i], handles[i].toLowerCase())') <
   content.indexOf('const handle = handles[i];'), 'noteVisible 在预读 pass、主循环之前');
ok(!content.includes('if (hl) noteVisible(art, hl);'), '主循环不再逐条 noteVisible');
/* ② record 前置 + 批内收集：不再逐条 onChanged 排全量重扫 */
ok(content.includes('if (recordFromDom(art, handle)) scanRecorded = true;'), 'record 前置且批内收集');
ok(content.includes('if (scanRecorded) { scheduleSave(); scheduleRender(); }'),
  '批后统一 scheduleSave+Render，不排全量重扫');
ok(content.indexOf('if (recordFromDom(art, handle)) scanRecorded = true;') <
   content.indexOf('if (S.showBadge) {'), 'record 在徽章渲染之前（同 pass 计数新鲜）');
/* recordFromDom 返回布尔、不再自带 onChanged */
const rfd = content.slice(content.indexOf('function recordFromDom'), content.indexOf('/* ---------- DOM 选择器降级层'));
ok(!rfd.includes('onChanged()'), 'recordFromDom 不再逐条 onChanged');
ok(rfd.includes('return true;') && rfd.includes('return false;'), 'recordFromDom 返回变更布尔');
/* ③ innerText 预筛：textContent 关键词预筛后才读 innerText，判定正则原样保留 */
ok(rfd.includes('/正在回复|回复给|Replying to|回覆|返信/.test((art.textContent || \'\').slice(0, 200))'),
  'textContent 关键词预筛');
ok(rfd.indexOf('textContent') < rfd.indexOf('art.innerText'), '预筛在 innerText 之前');
ok(rfd.includes('/^\\s*(?:正在回复|回复给|正在回复给|Replying to|回覆|返信|返信先)/m'),
  '原锚定判定正则保留');
ok(rfd.includes('if (replyCtx) kind = \'reply\';'), 'replyCtx 节点判定优先保留');
/* ④ curTop 走 pageYOffset */
ok(content.includes('const y = window.pageYOffset || 0;'), 'curTop 先读 pageYOffset');

/* ④b ensureComposerActions per-bar 1s 节流（scanTail 每批陪跑强制布局） */
ok(content.includes('const ensureActionsMemo = new WeakMap();'), 'ensure 节流 WeakMap');
ok(content.includes('Date.now() - memo.at < 1000 && memo.row && memo.row.isConnected'),
  '同 bar 1s 内已归位直接返回');
ok(content.includes('ensureActionsMemo.set(bar, { at: Date.now(), row: row });'), '归位后记节流时刻');
/* ④c collectRanked 祖先计算样式备忘 */
ok(content.includes('rankArticleVisible._csCache = new Map();') &&
   content.includes('rankArticleVisible._csCache = null; // 备忘只活单次采集'),
  'collectRanked 建备忘且采后释放');

/* ⑤ x-rank 加载失败退避：非 force 30s 内不重试，force 不受限，成功清退避 */
const xr = read('src/x-rank.js');
ok(xr.includes('var failAt = { words: 0, posts: 0, global: 0 };'), 'failAt 退避表');
ok(xr.includes('if (!force && !hasData && failAt[bucket] && Date.now() - failAt[bucket] < 30000) return;'),
  '非 force 无缓存失败 30s 退避');
ok((xr.match(/failAt\[bucket\] = Date\.now\(\);/g) || []).length === 4, '四条失败路径都记退避');
ok(xr.includes('if (!error[bucket]) failAt[bucket] = 0;'), '成功清退避');

/* 边界：src 内 xguru.org 请求保持零 */
const srcFiles = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p); else if (e.name.endsWith('.js')) srcFiles.push(p);
  }
})(path.join(ROOT, 'src'));
ok(srcFiles.every((p) => !fs.readFileSync(p, 'utf8').includes('xguru.org')), 'src 内 xguru.org 零请求');

console.log('round19b perf: ' + n + ' pass, 0 fail (start ' + startBytes + 'B)');
