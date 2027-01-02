'use strict';
/* 0.1.30 第四轮锁定（2026-12-20）：
 * A 渲染实证修复：post-tracking 通知 portal（原版 main.js ensureTip）、
 *   面板 xwb-body 挤压、pt 基础规则种子（原版 styles.js 数值）；
 * B 开销：manifest 注入/WAR 静态口径锁（数字见轮次报告，取舍项不擅改）；
 * C 文档诚实性：新功能披露、未上线不写成可用、退款/渠道不进 UI。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

/* B: WAR 7 条声明（xbti/年度报告/loading-dance 移除后；第十八轮 B 再删 6 条页面无引用；r23d 作者主页洞察空态精灵图 +2）、无 xbti 资源 */
{
  const m = JSON.parse(read('manifest.json'));
  const war = m.web_accessible_resources || [];
  const res = war.flatMap((w) => w.resources || []);
  ok(res.length === 12, 'WAR 12 条声明（含 article-import/x-rank/reply-review/insight 懒加载）: ' + res.length);
  ok(!res.some((r) => r.includes('xbti')), 'WAR 无 xbti 资源');
  ok(!res.some((r) => r.includes('loading-dance')), 'WAR 无 loading-dance 资源');
  const cs = m.content_scripts || [];
  ok(cs.length >= 4, 'content_scripts 分组在');
}
/* C1: 文档披露新功能且未上线口径 */
for (const f of ['README.md', 'LISTING.md', 'docs/privacy.html']) {
  const s = read(f);
  ok(!/xbti/i.test(s), f + ' XBTI 已移除无披露残留');
  ok(!s.includes('收益预估反馈'), f + ' 收益反馈已删无披露残留');
  ok(!s.includes('未配对时除版本检查 GET 外零请求'), f + ' 无旧零请求假宣称');
}
/* C2: 退款/支付渠道常量不进 UI 渲染（仅 ai-brain-core 内部） */
{
  const files = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => {
    if (e.isDirectory()) walk(path.join(d, e.name));
    else if (e.name.endsWith('.js')) files.push(path.join(d, e.name));
  });
  walk(path.join(ROOT, 'src'));
  const bad = files.filter((f) => !f.endsWith('ai-brain-core.js'))
    .filter((f) => /PAYMENT_METHODS|REFUND_DAYS|7 天退款/.test(fs.readFileSync(f, 'utf8')));
  ok(bad.length === 0, '退款/渠道不进 UI: ' + bad.join(','));
}
console.log('round4 ok', n, 'assertions');
