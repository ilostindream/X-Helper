/* 第二十六轮 A 路专项回归：作者主页洞察 / 限流检测 / 工作台弹簧过渡 /
 * 账号健康头部 / 底部更新数据 / 动态速览·迷你卡·大工作台·起势热帖
 * hover 手柄 / 极简回复残片的边界深挖。
 * 真实问题：巨额指标 Infinity、畸形 now 窗口分叉、候选截断劈代理对、
 * fetch 同步抛错骨架卡死、loader 摘除 panel hidden 卡死、相关缓存
 * 不含正文指纹；限流请求中途失联 busy 永不清、记录行过滤后下标串行、
 * 存量未来 since/lastNotice；收展焦点掉 body、多指针双起拖、手动
 * 同步同步抛错底栏永禁用、回填回调不回标志卡死、整合手柄
 * pointercancel 落盘半路位；残片括号包裹/负数附加字段/弯引号漏剥、
 * META_LINE 整行吞正文。未升版未 push，不接 上游域名，无新文案。 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) pass++; else { fail++; console.log('FAIL', msg); } };
const eq = (got, want, msg) => ok(got === want, msg + ' got=' + JSON.stringify(got) + ' want=' + JSON.stringify(want));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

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
  '动态速览手柄 pointercancel 恢复起拖位');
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
