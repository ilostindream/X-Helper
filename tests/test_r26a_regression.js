/* 第二十六轮 A 路专项回归：作者主页洞察 / 限流检测 / 工作台弹簧过渡 /
 * 账号健康头部 / 底部更新数据 / 整合面板·迷你卡·大工作台·起势热帖
 * hover 手柄 / 极简回复残片的边界深挖。
 * 真实问题：巨额指标 Infinity、畸形 now 窗口分叉、候选截断劈代理对、
 * fetch 同步抛错骨架卡死、loader 摘除 panel hidden 卡死、相关缓存
 * 不含正文指纹；限流请求中途失联 busy 永不清、记录行过滤后下标串行、
 * 存量未来 since/lastNotice；收展焦点掉 body、多指针双起拖、手动
 * 同步同步抛错底栏永禁用、回填回调不回标志卡死、整合手柄
 * pointercancel 落盘半路位；残片括号包裹/负数附加字段/弯引号漏剥、
 * META_LINE 整行吞正文。未升版未 push，不接 xguru.org，无新文案。 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) pass++; else { fail++; console.log('FAIL', msg); } };
const eq = (got, want, msg) => ok(got === want, msg + ' got=' + JSON.stringify(got) + ' want=' + JSON.stringify(want));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

/* ---------- 作者主页洞察 ---------- */
const A = require(path.join(ROOT, 'src/author-profile-insights.js'));
const NOW = Date.UTC(2026, 11, 24);
const post = (id, ageD, views, extra) => Object.assign(
  { id: String(id), authorHandle: 'Foo', createdAt: NOW - ageD * 86400000, views, likes: 1, replies: 1, text: 'hello ' + id }, extra);
// 巨额指标：平均/中位数不再 Infinity，视图按无数据
const huge = A.withPerformance({ posts: [post(1, 1, 1e308), post(2, 0, 1e308)] }, 'foo', null, NOW).performance;
ok(huge.average === null && huge.median === null, '巨额指标平均/中位数不 Infinity（显 –）');
eq(huge.views.join(','), '0,0', '超 1e12 指标按无数据');
const normal = A.withPerformance({ posts: [post(1, 1, 1000), post(2, 0, 3000)] }, 'foo', null, NOW).performance;
eq(normal.average, 2000, '正常指标平均不变');
// 畸形 now 三处同口径（以真实当前时间为准，样本用相对现在）
const realNow = Date.now();
const rel = (id, ageD) => ({ id: String(id), authorHandle: 'foo', createdAt: realNow - ageD * 86400000, views: 10, likes: 0, replies: 0, text: 'x' + id });
eq(A.candidates([rel(1, 100), rel(2, 1)], 'foo', NaN).map((p) => p.id).join(','), '2', 'candidates 畸形 now 不漏旧帖');
eq(A.lists([rel(1, 1)], 'foo', null, 'x').hot.length, 1, 'lists 畸形 now 不空榜');
ok(A.withPerformance({ posts: [rel(1, 1)] }, 'foo', null, NaN).performance, 'withPerformance 畸形 now 不整段 null');
// 候选截断不劈代理对
const cand = A.candidates([Object.assign(rel(1, 1), { text: 'a'.repeat(319) + '😀😀' })], 'foo', realNow);
ok(cand.length === 1 && ![...cand[0].text].some((c) => c.length === 1 && /[\ud800-\udfff]/.test(c)),
  '候选文本截断无孤立代理');
const api = read('src/author-profile-insights.js');
ok(api.includes('Promise.resolve().then(() => host.fetchCreatorPosts(current.handle))'),
  'fetchCreatorPosts 同步抛错走失败态');
ok(api.includes('posts.map(p => p.id + \':\' + p.text)'), '相关缓存键含候选正文指纹');
ok(api.includes('current.reveal = reveal') && api.includes('job.reveal?.()'),
  'loader 摘除后 scan 复检 reveal 不 hidden 卡死');

/* ---------- 限流检测 ---------- */
const idx = read('src/store/visibility/index.js');
ok(idx.includes('function interrupt(s)') && idx.includes('s.interrupted=true'),
  '请求中途失联清 busy 并标记中断');
ok(idx.includes('if(s.interrupted && valid(s)){ s.interrupted=false;') &&
  idx.includes("void request(s,'status')"),
  'valid 恢复后重拉/refresh 续跑自动调度（r27b 报告页重绘+status）');
ok(!idx.includes('if (!valid(s)) return;\n        data=await'), '旧 busy 卡死早退已移除');
globalThis.XAM = globalThis.XAM || {};
globalThis.XAM.visibilityText = require(path.join(ROOT, 'src/store/visibility/text.js'));
globalThis.XAM.visibilitySettings = () => '<main>settings</main>';
globalThis.XAM.proUi = { badge: '<sup>Pro</sup>' };
globalThis.XAM.view = { ICONS: { clock: '', bell: '' }, MASCOT_CLOUD_SVG: '' };
const panel = require(path.join(ROOT, 'src/store/visibility/panel.js'));
const T = (zh) => zh;
const row = (at, state) => ({ at, state, attention: 0, checks: { people: 'found', post: 'found', reply: 'unknown', ranking: 'unknown' } });
const recState = { owner: 'foo', name: 'Foo', screen: 'records',
  data: { tier: 'free', history: [null, row(NOW, 'partial'), { at: 'bad' }, row(NOW - 86400000, 'attention')] } };
const recHtml = panel.render(recState, T, '');
ok(recHtml.includes('data-row="1"') && recHtml.includes('data-row="3"') && !recHtml.includes('data-row="0"'),
  '记录行 data-row 用原始下标（过滤畸形行不串行）');
const VB = require(path.join(ROOT, 'src/store/visibility/background.js'));
const cleaned = VB.cleanStore({ settings: { handle: 'foo', time: '09:00', zone: 'UTC', since: NOW + 1e12 },
  history: [], lastNotice: NOW + 1e12 }, NOW);
eq(cleaned.settings.since, null, '未来 since 清洗');
eq(cleaned.lastNotice, 0, '未来 lastNotice 清洗');
const kept = VB.cleanStore({ settings: { handle: 'foo', time: '09:00', zone: 'UTC', since: NOW - 1000 },
  history: [], lastNotice: NOW - 1000 }, NOW);
eq(kept.settings.since, NOW - 1000, '正常 since 保留');

/* ---------- 工作台弹簧 / 手柄 / 底栏 ---------- */
const wb = read('src/workbench.js');
ok(wb.includes('const focusInPanel') && wb.includes("$(collapsed ? 'xwbFab' : 'xwbCollapse')"),
  '收展后焦点交对应物不掉 body');
ok(wb.includes("focusGrip && !dock ? $(collapsed ? 'xwbFabGrip' : 'xwbPanelGrip')"),
  '手柄焦点收展交对应手柄（嵌入态回落卡片钮）');
ok(wb.includes('let wbDragPointer = null') && wb.includes('if (wbDragPointer !== null) return;'),
  '多指针拖动共享守卫');
ok(wb.includes('if (wbDragPointer === dragId) wbDragPointer = null;'), '拖动收尾清共享守卫');
ok(wb.includes('Promise.resolve().then(() => S.now())'), '手动同步同步抛错走失败收尾不卡底栏');
const eu = read('src/earnings-ui.js');
const bf = eu.slice(eu.indexOf('function requestFollowerYearBackfill'));
ok(bf.indexOf('const timer = setTimeout') < bf.indexOf('chrome.storage.local.get'),
  '回填看门狗在 storage 回调前启动');
ok(bf.includes('if (settled) return;'), '回填 settle 幂等');
const content = read('src/content.js');
ok(content.includes("if (e.type === 'pointercancel' && drag.moved)"),
  '整合面板手柄 pointercancel 恢复起拖位');
ok(content.includes('P.expanded = { left: clampX(drag.start.left), top: clampY(drag.start.top) };'),
  'pointercancel 恢复 expanded 起拖位不落盘半路位');

/* ---------- 极简回复残片 ---------- */
const Text = require(path.join(ROOT, 'src/text-core.js'));
require(path.join(ROOT, 'src/reply-review-core.js'));
const S = (x) => Text.sanitizeDraft(x);
eq(S('说得对（{"risk":"none"}）'), '说得对', '全角括号包裹残片剥');
eq(S('说得对 ({"risk":"none"})'), '说得对', '半角括号包裹残片剥');
eq(S('说得对 【risk: none】'), '说得对', '【risk】残片剥');
eq(S('说得对 「{"risk":"none"}」'), '说得对', '「」包裹残片剥');
eq(S('说得对 -- risk: none'), '说得对', '分隔符残留不留尾');
eq(S('说得对。risk=none'), '说得对。', '句号后 risk= 剥且留句号');
eq(S('说得对 {"risk":"none","score":-1}'), '说得对', '负数附加字段残片剥');
eq(S('说得对 {"risk":"none","score":1.5e-3}'), '说得对', '科学计数附加字段残片剥');
eq(S('说得对 {"risk":"none","meta":[[1,2],[3]]}'), '说得对', '嵌套数组附加字段残片剥');
eq(S('说得对 [[{"risk":"none"}]]'), '说得对', '双层数组包裹剥');
eq(S('说得对 {"risk":"none"}}'), '说得对', '多余闭合括号剥');
eq(S('说得对 {{"risk":"none"}}'), '说得对', '双层大括号剥');
eq(S('说得对 {"risk"="none"}'), '说得对', '等号分隔残片剥');
eq(S('说得对 {“risk”:“none”}'), '说得对', '弯引号残片剥');
eq(S('【risk: none】说得对'), '说得对', '头部【risk】剥正文留');
eq(S('（risk: none）说得对'), '说得对', '头部（risk）剥正文留');
eq(S('risk: none\n说得对'), '说得对', '头部裸 risk 行剥正文留');
eq(S('risk=none 说得对'), '说得对', '头部 risk= 不整行吞正文');
eq(S('riskNote: 无风险，说得对'), '说得对', '头部 riskNote 剥正文留');
eq(S('Note: this is great'), 'Note: this is great', '单行 Note 正文不整行吞');
eq(S('说明：说得对'), '说明：说得对', '单行说明正文不整行吞');
eq(S('说得对\nNote: meta'), '说得对', '正文后 Note 元数据行仍剥');
eq(S('risk: none'), '', '纯 risk 元数据仍为空');
eq(S('他说 risk: none 是什么意思'), '他说 risk: none 是什么意思', '讨论 risk 正文不误伤');
eq(S('这个字段叫 {"risk": "high"}'), '这个字段叫 {"risk": "high"}', '非枚举 risk 讨论不误伤');
eq(S('（笑）说得对'), '（笑）说得对', '头部普通括号不误伤');
eq(S('{"risk":"none","reply":"说得对"}'), '说得对', '完整 JSON 取 reply 不变');

console.log(`r26a: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
