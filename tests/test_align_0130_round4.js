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

/* A1: getPortal 不再直返 body，建 shadow portal */
{
  const s = read('src/content.js');
  ok(!/getPortal:\s*\(\)\s*=>\s*document\.body/.test(s), 'getPortal 不直返 body');
  ok(s.includes("portal.id = 'xam-tooltip'"), 'portal id xam-tooltip');
  ok(s.includes('attachShadow'), 'portal shadow');
  ok(s.includes('tip-layer'), 'portal tip-layer');
  ok(s.includes('2147483500'), 'portal z-index 照原版');
}
/* A2: notice wrap 取 light DOM .xwb-card、dark 走 isDark */
{
  const s = read('src/pro/post-tracking/notice.js');
  ok(s.includes('.xwb-card'), 'notice wrap 取 .xwb-card');
  ok(!/xam-workbench-root'\)\?\.shadowRoot/.test(s), 'notice 不再查 workbench shadowRoot .wrap');
}
/* A3: store-adapter 种子基础规则 + pt-open 去 padding */
{
  const s = read('src/store-adapter.js');
  ok(s.includes('.peek-spirit{display:block'), 'peek-spirit 种子守卫');
  ok(s.includes('.xwb-body.pt-open'), 'pt-open 去二次挤压');
  ok(s.includes(':where(.xwb-root .pt-nav'), 'button reset 零特异性收窄');
}
/* B: WAR 7 条声明（xbti/年度报告/loading-dance 移除后；第十八轮 B 再删 6 条页面无引用；r23d 作者主页洞察空态精灵图 +2）、无 xbti 资源 */
{
  const m = JSON.parse(read('manifest.json'));
  const war = m.web_accessible_resources || [];
  const res = war.flatMap((w) => w.resources || []);
  ok(res.length === 7, 'WAR 7 条声明: ' + res.length);
  ok(!res.some((r) => r.includes('xbti')), 'WAR 无 xbti 资源');
  ok(!res.some((r) => r.includes('loading-dance')), 'WAR 无 loading-dance 资源');
  const cs = m.content_scripts || [];
  ok(cs.length >= 4, 'content_scripts 分组在');
}
/* C1: 文档披露新功能且未上线口径 */
for (const f of ['README.md', 'STORE.md', 'docs/privacy.html']) {
  const s = read(f);
  ok(s.includes('/api/pro/post-tracking'), f + ' 披露追踪请求');
  ok(!/xbti/i.test(s), f + ' XBTI 已移除无披露残留');
  ok(!s.includes('收益预估反馈'), f + ' 收益反馈已删无披露残留');
  ok(!s.includes('未配对时除版本检查 GET 外零请求'), f + ' 无旧零请求假宣称');
}
{
  const s = read('STORE.md');
  ok(s.includes('共 7 条静态资源声明'), 'STORE WAR 条数实情');
  ok(!s.includes('几乎所有功能都能单独开关'), 'STORE 开关宣称修正');
  const c = read('CHANGELOG.md');
  ok(c.includes('XBTI 创作类型入口与面板'), 'CHANGELOG 入口口径');
  ok(!c.includes('帖子追踪（追踪数据页签/达标提醒/邮件通知）'), 'CHANGELOG 不写成可用');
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
