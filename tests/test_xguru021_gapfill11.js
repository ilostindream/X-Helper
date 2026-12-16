'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
let pass = 0;
const ok = (n, f) => { f(); pass++; console.log('  ✓ ' + n); };

// 抽取 background 纯逻辑切片真跑
const bg = read('background.js');
const pure = bg.slice(bg.indexOf('/* gapfill11-pure:start'), bg.indexOf('/* gapfill11-pure:end'));
const api = new Function(pure + '\nreturn { parseRetryAfterMs, aiRetryDelayMs, createSseParser };')();

ok('Retry-After 秒数/日期/封顶', () => {
  assert.strictEqual(api.parseRetryAfterMs('3'), 3000);
  assert.strictEqual(api.parseRetryAfterMs('999'), 15000);
  assert.strictEqual(api.parseRetryAfterMs(''), 0);
  assert.strictEqual(api.parseRetryAfterMs('garbage'), 0);
  const now = Date.parse('2026-12-15T00:00:00Z');
  assert.strictEqual(api.parseRetryAfterMs('Tue, 15 Dec 2026 00:00:05 GMT', now), 5000);
  assert.strictEqual(api.aiRetryDelayMs(0, 0), 1200);
  assert.strictEqual(api.aiRetryDelayMs(0, 8000), 8000);
  assert.strictEqual(api.aiRetryDelayMs(9, 99999), 15000);
});

ok('SSE 跨 chunk 半行 + delta 拼接 + finish', () => {
  const p = api.createSseParser();
  p.feed('data: {"choices":[{"delta":{"content":"你"}}]}\n\nda');
  p.feed('ta: {"choices":[{"delta":{"content":"好"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n');
  const r = p.result();
  assert.strictEqual(r.text, '你好');
  assert.strictEqual(r.finish, 'stop');
  assert.strictEqual(r.done, true);
});

ok('SSE 坏行跳过不丢已收部分', () => {
  const p = api.createSseParser();
  p.feed('data: not-json\ndata: {"choices":[{"delta":{"content":"部分"}}]}\n');
  assert.strictEqual(p.result().text, '部分');
});

ok('AI 流式空闲超时+中断抢救+429重试标记', () => {
  assert.ok(bg.includes("b.stream = true"));
  assert.ok(bg.includes('interrupted: true'), '中断抢救回 interrupted 标记（不再拼进正文）');
  assert.ok(bg.includes('interrupted: !!r.interrupted'), 'interrupted 透传前台提示');
  assert.ok(bg.includes('[408, 429, 500, 502, 503, 504, 529]'));
  assert.ok(bg.includes('err.retryAfterMs'));
  assert.ok(bg.includes('超时不自动重试'));
});

ok('zip 失败名单/占位后缀/重名去重 + 下载终态', () => {
  assert.ok(bg.includes('failedNames'));
  assert.ok(bg.includes('.failed.txt'));
  assert.ok(bg.includes('usedNames'));
  assert.ok(bg.includes('chrome.downloads.onChanged.addListener'));
  const bk = read('backup.js');
  assert.ok(bk.includes('failedSet') && bk.includes('okTasks'));
});

ok('剪贴板假成功清零（抽查）', () => {
  const c = read('content.js');
  assert.ok(!c.includes("navigator.clipboard.writeText(raw); renderToast"));
  assert.ok(c.includes('srcBackedUp'));
  const wb = read('workbench.js');
  assert.ok(wb.includes('分身包已下载为文本文件'));
  assert.ok(!wb.includes("showFlash(t('分身包已生成（')"));
});

ok('审查弹窗已回复展开区 + 查看回复 + 本人回复留档', () => {
  const rv = read('reply-review.js');
  assert.ok(rv.includes('replied-toggle'));
  assert.ok(rv.includes("t('查看回复')"));
  assert.ok(rv.includes('ownReplyByParent'));
  assert.ok(rv.includes('recordReplied(item, text)'));
  assert.ok(rv.includes('repliedLog'));
  const css = read('reply-review.css');
  assert.ok(css.includes('.rg-replied-list'));
});

ok('媒体边界：图片上限/下载重试', () => {
  assert.ok(read('article-import.js').includes('25 * 1024 * 1024'));
  assert.ok(read('options.js').includes('attempt < 2'));
});

console.log(pass + ' passed, 0 failed');
