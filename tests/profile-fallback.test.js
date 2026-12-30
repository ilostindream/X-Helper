/* v1.9.202：头像/昵称/粉丝数持久快照兜底，避免跨天后退化成默认字母 + 0 粉丝 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
const ok = (name, fn) => {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); }
};

const wb = read('src/workbench.js');
const content = read('src/content.js');
const sync = read('src/earnings-sync-core.js');
const ui = read('src/earnings-ui.js');

ok('工作台读取账号资料快照 key', () => {
  assert.ok(wb.includes("const PROFILE_KEY = 'xam_account_profile_v1'"));
  assert.ok(wb.includes('PROFILE_KEY]'), 'loadData 读快照');
  assert.ok(wb.includes('const keys = [') && wb.includes('PROFILE_KEY]'), '纳入读取 keys');
});

ok('hydrateAccount 兜底头像/昵称/粉丝', () => {
  const at = wb.indexOf('function hydrateAccount');
  const seg = wb.slice(at, at + 2200);
  assert.ok(seg.includes('!acc.avatar') && seg.includes("patch('avatar'"), '头像兜底');
  assert.ok(seg.includes('acc.name === acc.handle'), '昵称退化判定');
  assert.ok(seg.includes("Number(acc.followers) > 0"), '粉丝正数才认');
  assert.ok(seg.includes("patch('followers'"), '粉丝兜底');
});

ok('只在拿到真实数据时回写快照，0 不污染', () => {
  const at = wb.indexOf('function hydrateAccount');
  const seg = wb.slice(at, at + 2200);
  assert.ok(seg.includes('goodAvatar') && seg.includes('goodFans'), '真实数据判定');
  assert.ok(seg.includes('followers: goodFans'), '只写真粉丝');
  assert.ok(seg.includes("chrome.storage.local.set({ [PROFILE_KEY]: next })"), '回写快照');
});

ok('content.js 在 users 通道给本人写持久快照', () => {
  assert.ok(content.includes("const PROFILE_KEY = 'xam_account_profile_v1'"));
  const at = content.indexOf('v1.9.202：本人资料即使作者尚未进入今日统计');
  const seg = content.slice(at, at + 2800); // 第四轮 pending 封顶注释后窗口放宽；关注数落盘后（2026-12-28）再放宽
  assert.ok(seg.includes('state.self'), '本人判定');
  assert.ok(seg.includes('u.avatar'), '头像');
  assert.ok(seg.includes('u.name'), '昵称');
  assert.ok(seg.includes('u.fc > 0'), '正数粉丝');
  assert.ok(seg.includes('chrome.storage.local.set({ [PROFILE_KEY]: next })'), '落盘');
});

ok('精简卡 fc=0 不覆盖已抓到的真实粉丝数', () => {
  const at = content.indexOf('v1.9.202：精简用户卡常给 fc=0');
  const seg = content.slice(at, at + 260);
  assert.ok(seg.includes('u.fc === 0 && Number(a.fc) > 0'), '挡住 0 覆盖正数');
  assert.ok(seg.includes('a.fc = u.fc'), '正常更新仍保留');
});

ok('空头像卡不洗掉已有头像', () => {
  const at = content.indexOf('头像同理：空的同名精简卡不能洗掉已有头像');
  const seg = content.slice(at, at + 120);
  assert.ok(seg.includes('if (u.avatar) a.avatar = u.avatar'), '只在有头像时写');
});

ok('对齐 上游：overview 解析 followers / 头像 / 昵称 / handle', () => {
  const at = sync.indexOf('function parseOverview');
  const seg = sync.slice(at, at + 14000);
  assert.ok(seg.includes('relationship_counts') && seg.includes('relationshipCounts'), '粉丝来自关系计数字段');
  assert.ok(seg.includes('followersCount'), '兼容驼峰');
  assert.ok(seg.includes('verifiedFollowerCount'), '蓝V粉丝');
  assert.ok(seg.includes('image_url') && seg.includes('avatarBigger'), '头像取 pbs 并放大（第十六轮 B：avatarBigger 统一升 _bigger，含默认头像 sticky）');
  assert.ok(seg.includes('screen_name'), 'handle');
  assert.ok(seg.includes('followers, following, displayName, avatar, handle'), '一并回传（D032 增 following）');
});

ok('对齐 上游：content 解析本人头像/昵称，保持数组契约', () => {
  const at = sync.indexOf('function parseContent');
  const seg = sync.slice(at, at + 12000);
  assert.ok(seg.includes('posts.avatar = avatar'), '头像挂数组属性');
  assert.ok(seg.includes('posts.displayName = displayName'), '昵称挂数组属性');
  assert.ok(seg.includes('return posts;'), '仍返回数组（老调用方无感）');
});

ok('收益落库时把本人资料写持久快照（只写真值）', () => {
  assert.ok(ui.includes('xam_account_profile_v1'), '快照 key 存在');
  const at = ui.indexOf('function saveProfile');
  const seg = ui.slice(at, at + 2000); // 第十七轮 C：saveProfile 增盘上字段归一；D032 增 following 白名单
  assert.ok(seg.includes("Number(v) > 0"), '粉丝只写正数');
  assert.ok(seg.includes("v.length > 0"), '字符串只写非空');
  assert.ok(seg.includes('changed'), '有变化才写');
  assert.ok(ui.includes('saveProfile({ handle: o.handle'), 'overview 落资料');
  assert.ok(ui.includes('saveProfile({ avatar: posts.avatar'), 'content 落头像');
});

ok('快照 handle 为空可接受、非空须匹配（防串号）', () => {
  const at = wb.indexOf('function hydrateAccount');
  const seg = wb.slice(at, at + 500);
  assert.ok(seg.includes('!snapHandle'), '空 handle 接受');
  assert.ok(seg.includes('snapHandle === handle'), '非空须匹配');
});

console.log('\n' + pass + ' 通过 / ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
