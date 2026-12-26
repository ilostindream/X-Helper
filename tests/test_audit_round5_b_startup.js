'use strict';
/* 第五轮审计 B 锁定：代码体积与启动路径。
 * 量化（2026-12-22 实测，改前）：每页注入 JS+CSS 5.61MB，其中
 * document_start 5.02MB（MAIN 290KB + ISOLATED JS 4.16MB + CSS 573KB），
 * 原版 0.1.36 document_start 3.74MB。ISOLATED start 63 文件本机编译约 89ms，
 * 且 content/workbench/ai-sprite 的 boot 本就等 DOMContentLoaded/appReady，
 * 面板模块在 document_start 解析纯属挡 HTML 解析与首绘。
 * 修复：28 个面板 JS + 2 个面板 CSS（约 2.94MB）挪 document_end 新段，
 * 相对顺序不变；arm 通道模块（reply-review/benchmarks，顶层 postMessage
 * arm 注册 first-arm-wins）与首帧装饰链（content/settings/earnings 等）
 * 留 document_start。document_end 在 DOM 解析完即注入、早于 load，
 * 面板 mount 仍由 appReady 门控，时序语义不变。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const size = (p) => fs.statSync(path.join(ROOT, p)).size;
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

const mf = JSON.parse(read('manifest.json'));
ok(mf.version === '1.9.283', '未升版');
const cs = mf.content_scripts;
ok(cs.length === 6, 'content_scripts 6 组');
ok(cs.every((c) => c.all_frames === false), '全 all_frames:false');
ok(cs.every((c) => (c.matches || []).length === 4), 'matches 4 条');

const startIso = cs.find((c) => c.run_at === 'document_start' && c.world !== 'MAIN');
const endSeg = cs.find((c) => c.run_at === 'document_end');
ok(startIso && endSeg && endSeg.world === 'ISOLATED', 'document_end ISOLATED 段存在');
ok(cs.indexOf(endSeg) === cs.indexOf(startIso) + 1, 'document_end 紧随 document_start ISOLATED 段');

/* 挪走的面板模块：全在 end、不在 start，相对顺序与改前一致 */
const MOVED = ['src/onboarding-core.js', 'src/insight-core.js', 'src/ai-sprite-core.js',
  'src/draft-photo-core.js', 'src/ai-sprite-front.js', 'src/workbench-core.js',
  'src/exposure-core.js', 'src/analytics-range.js', 'src/update-state-core.js',
  'src/update-peek.js', 'src/store-adapter.js', 'src/author-card-format.js',
  'src/author-insights.js', 'src/author-card.js',
  'src/store/notification-people/actions.js', 'src/store/notification-people/index.js',
  'src/store/notification-parent/velocity.js', 'src/store/notification-parent/resurface-rules.js',
  'src/store/notification-parent/resurface.js', 'src/store/notification-parent/index.js',
  'src/pro/post-tracking/media.js', 'src/pro/post-tracking/notice.js',
  'src/pro/post-tracking/dialog.js', 'src/pro/post-tracking/panel.js',
  'src/pro/post-tracking/index.js', 'src/pro/post-deep-read/styles.js',
  'src/pro/post-deep-read/share.js', 'src/pro/post-deep-read/index.js',
  'src/store/follower-insights/index.js', 'src/author-profile-insights.js', 'src/store/visibility/text.js',
  'src/store/visibility/panel.js', 'src/pro/visibility/settings.js',
  'src/store/visibility/index.js', 'src/workbench.js'];
ok(JSON.stringify(endSeg.js) === JSON.stringify(MOVED), 'document_end 35 文件且相对顺序不变（第十九轮 A resurface 两件，r23d 作者主页洞察 +1）');
ok(endSeg.js[endSeg.js.length - 1] === 'src/workbench.js', 'workbench 仍末载');
ok(JSON.stringify(endSeg.css) === JSON.stringify(['src/ai-sprite-front.css', 'src/workbench.css']),
  '面板 CSS 随 JS 挪 document_end');
for (const f of MOVED) ok(!startIso.js.includes(f), f + ' 不再 document_start');

/* 留守 start：arm 通道（顶层 arm 注册，晚到有被页面脚本抢注风险）与首帧链 */
for (const f of ['src/content.js', 'src/settings.js', 'src/reply-review-core.js',
  'src/reply-flight.js', 'src/reply-review.js', 'src/benchmarks-core.js',
  'src/benchmarks-ui.js', 'src/earnings-ui.js']) {
  ok(startIso.js.includes(f), f + ' 留 document_start');
}
ok(startIso.js[0] === 'src/text-core.js' && !startIso.js.some((f) => f.includes('loading-dance')), 'loading-dance 已移除，text-core 首载');
ok(startIso.css.includes('src/reply-review.css') && startIso.css.includes('src/onboarding-spotlight.css'),
  'reply-review/onboarding CSS 留 document_start');
ok(startIso.js.length === 33, 'document_start ISOLATED 33 文件（loading-dance/payout-feedback 已移除）');

/* feedTools 顺序：author-card 仍为首个 create（content authorCardTool=feedToolsList[0]） */
const feedOrder = MOVED.filter((f) => /author-card\.js|notification-|post-tracking\/index|post-deep-read\/index/.test(f));
ok(feedOrder[0] === 'src/author-card.js', 'feedTools 首个仍 author-card');

/* 体积预算：start 总量（MAIN+ISOLATED JS+CSS）从 5.02MB 降到约 2.09MB */
const byRun = (run) => cs.filter((c) => c.run_at === run)
  .flatMap((c) => [...(c.js || []), ...(c.css || [])]);
const startBytes = byRun('document_start').reduce((s, p) => s + size(p), 0);
const endBytes = byRun('document_end').reduce((s, p) => s + size(p), 0);
ok(startBytes < 2310000, 'document_start <2.31MB（r54a+b+c 合并实测 2,300,816B 上调 10KB），实际 ' + startBytes);
ok(endBytes > 2800000, 'document_end 承接 >2.80MB，实际 ' + endBytes);

/* 无重复注入（paste-format 双 world 为有意，各一份） */
const all = cs.flatMap((c) => [...(c.js || []), ...(c.css || [])]);
const dup = all.filter((f, i) => all.indexOf(f) !== i);
ok(JSON.stringify(dup) === JSON.stringify(['src/paste-format.js']),
  '唯一重复注入仅 paste-format 双 world，实际 ' + JSON.stringify(dup));
for (const f of all) ok(fs.existsSync(path.join(ROOT, f)), '注入文件存在 ' + f);

/* STORE 描述与 manifest 同步 */
const store = read('STORE.md');
ok(store.includes('content_scripts`（六段') && store.includes('document_start（33 文件）') &&
  store.includes('document_end（35 文件）'), 'STORE 六段/33+35 与 manifest 一致');

console.log('audit round5 B startup: ' + n + ' pass, 0 fail (start ' + startBytes + 'B, end ' + endBytes + 'B)');
