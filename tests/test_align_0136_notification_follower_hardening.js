'use strict';
/* 0.1.36 通知/粉丝洞察深挖回归（B路）：分类误报、畸形数据守卫、选题清洗、
 * 签名短哈希、缎带 popover 重开、流速徽章原地更新、REST 通知窄通道、
 * changedCells 增量扫描、粉丝存盘封顶/串行、切号复位。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b, m); n++; };

const FI = require(path.join(ROOT, 'src/store/follower-insights/index.js'));
const NOW = Date.parse('2026-12-22T12:00:00Z');

// 分类准确性：误报收敛 + 覆盖补齐
eq(FI.classifyBio('real estate agent in Texas'), null, 'standalone agent 不误报 AI');
eq(FI.classifyBio('insurance agent'), null, 'insurance agent 不误报');
eq(FI.classifyBio('AI agent builder').zh, 'AI 工具', 'AI agent 仍归 AI');
eq(FI.classifyBio('crime investigator'), null, 'investigator 不误报投资');
eq(FI.classifyBio('value investor').zh, '投资交易', 'investor 归投资');
eq(FI.classifyBio('personal growth journey'), null, 'personal growth 不误报运营');
eq(FI.classifyBio('growth marketing lead').zh, '运营增长', 'growth marketing 归运营');
eq(FI.classifyBio('机器学习工程师').zh, 'AI 工具', '机器学习归 AI');
eq(FI.classifyBio('machine learning researcher').zh, 'AI 工具', 'ML 英文归 AI');
eq(FI.classifyBio('ソフトウェアエンジニア').zh, '编程开发', '日语工程师归编程');
eq(FI.classifyBio('暗号資産トレーダー').zh, 'Web3 / 加密', '日语加密归 Web3');
eq(FI.classifyBio('solana builder').zh, 'Web3 / 加密', 'solana 归 Web3');
eq(FI.classifyBio('indie hacker building SaaS').zh, '编程开发', 'indie hacker 归编程');
eq(FI.classifyBio('🎉🎉🎉'), null, '纯 emoji 未分类');
eq(FI.classifyBio(''), null, '空简介未分类');
eq(FI.classifyBio('   '), null, '空白简介未分类');
eq(FI.classifyBio('AI tools maker', true), null, '受保护未分类');

// parse/merge 畸形守卫
const bad = { globalObjects: { users: { 1: { id_str: '1', screen_name: 'alice', name: 'A' } },
  notifications: { n1: { icon: { id: 'person_icon' }, timestampMs: String(NOW),
    template: { aggregateUserActionsV1: { fromUsers: [null, { user: { id: '1' } }, 'x'] } },
    message: { text: 'Alice 关注了你' } } } }, timeline: {} };
eq(FI.parse(bad).length, 1, 'parse 跳过 null/非对象 actor 不拖垮整批');
const merged = FI.merge({ people: [
  { id: '', handle: '', at: NOW }, { handle: 'ghost' },
  { id: '2', handle: 'bob', at: 'oops' }, null,
  { id: '3', handle: 'carol', at: NOW - 1000 },
] }, [], NOW);
eq(merged.people.map((p) => p.handle), ['carol'], 'merge 滤掉无 key/时间畸形行');

// parseTopics 清洗
eq(FI.parseTopics('**选题一二三**\n- 选题四五六\n选题2：七八九十'),
  ['选题一二三', '选题四五六', '七八九十'], 'markdown/前缀剥离');
eq(FI.parseTopics('重复选题甲\n重复选题甲\n另一条选题乙'),
  ['重复选题甲', '另一条选题乙'], '去重');
eq(FI.parseTopics('短\n' + 'x'.repeat(200)), [], '过短/过长过滤');

// dataSignature 短哈希：稳定、敏感、短
const ppl = [{ id: '1', handle: 'a', bio: 'AI 工具', label: { zh: 'AI 工具' } }];
eq(FI.dataSignature(ppl), FI.dataSignature(JSON.parse(JSON.stringify(ppl))), '签名稳定');
ok(FI.dataSignature(ppl) !== FI.dataSignature([{ id: '1', handle: 'a', bio: '内容创作', label: { zh: '内容创作' } }]),
  '签名随数据变');
ok(FI.dataSignature(Array.from({ length: 300 }, (_, i) => ({ id: String(i), bio: '简介'.repeat(80) }))).length < 24,
  '300 人签名仍短（不落盘全量 JSON）');

// render 长昵称溢出 CSS
const html = FI.render({ handle: 'me', now: NOW, tz: 'Asia/Shanghai',
  data: { updatedAt: NOW, people: [{ id: '1', handle: 'a', name: '长'.repeat(90), at: NOW, bio: 'x'.repeat(300) }] } },
  { filter: 'all', busy: false, error: '', topics: [] },
  { L3: (zh) => zh, esc: (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;'),
    refresh: () => '', spirit: () => '' });
ok(html.includes('.fi-person>span{min-width:0'), '人物行长昵称不撑爆');
ok(!html.includes('<script'), 'render 无注入');

// 源码接线锁定
const people = read('src/store/notification-people/index.js');
ok(people.includes("if (!tipOpen()) { if (canPopover) tip.showPopover(); else tip.hidden = false; }") &&
  people.includes("function tipOpen() { return canPopover ? tip.matches(':popover-open') : !tip.hidden; }"),
  '缎带 popover 重开守卫（hover 后 click 不抛 InvalidStateError；第十轮 C 起 112/113 走 hidden 降级）');
const velocity = read('src/store/notification-parent/velocity.js');
ok(velocity.includes("if (!object || typeof object !== 'object') continue;"), 'velocity 畸形 target 守卫');
const inject = read('src/inject.js');
ok(inject.includes('isNotifRest') && inject.includes('captureNotificationEvents(t, url)'),
  'REST notifications 窄通道（globalObjects 分支可达）');
ok(inject.includes('slice(0, 2000)'), '合并通知长文案不截断匹配键');
ok(!inject.includes('handleText(t, url);\n                // v1.9.73') === false, 'GraphQL 主通道不变');
const content = read('src/content.js');
ok(content.includes('badge.__vel') && !content.includes('badge.replaceWith(fresh)'),
  '流速徽章原地更新保焦点');
ok(content.includes('target.afterTime ? 1 : 0'), '徽章 key 含 afterTime/互动数');
ok(content.includes('pendingNotifCells') && content.includes('tool.scan(targets, true, changedCells, scanOpts)'),
  'changedCells 增量扫描透传（原版口径）+脏集 partial 标记防子集删卡');
ok(content.includes('Math.max(Number(base[k]) || 0, Number(fromHeat[k]) || 0)'),
  'metadata views 单调取大与徽章同口径');
ok(content.includes("d.events.filter((ev) => ev && typeof ev === 'object')"), 'events 畸形守卫');
const wb = read('src/workbench.js');
ok(wb.includes('fanSaveChain') && wb.includes('keys.slice(5)'), '粉丝存盘串行+账号封顶 5');
ok(wb.includes('fanUiOwner') && wb.includes('else if (fanOpen) fanSync(false);'),
  '切号 UI 复位+同步重试');
ok(!/xguru\.org/.test(inject + content.slice(content.indexOf('renderVelocity'), content.indexOf('renderVelocity') + 3000)),
  '无 xguru.org');

console.log('align 0.1.36 notification/follower hardening ok ' + n + ' assertions');
