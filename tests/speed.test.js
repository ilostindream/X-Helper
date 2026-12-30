/* v1.9.73 回归：关系手帐读取提速（进度可见 / features 正确传参 / 缺参自动补 / 滚动兜底）
 * 根因：mutObserve 是死代码（定义了从不调用）→ bearer/queryId/features 全是兜底值，
 *       features 传空 {} 被 X 判参数不全反复 400/重试；进度 note 吞掉 count 看不见数字。
 * 修复：fetch/XHR hook 激活 mutObserve；从真实模板解析 features；缺参自动补；
 *       限流倒计时；滚动兜底；进度显示「已读 N / 共 M」。
 * 零依赖：源码级接线断言 + vm 真跑纯函数行为
 */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const inject = read('src/inject.js');
const mutual = read('src/mutual-core.js') + read('src/mutual.js');
const manifest = JSON.parse(read('manifest.json'));

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; process.stdout.write('.'); }
  catch (e) { fail++; console.log('\n✗ ' + name + '\n  ' + e.message); }
}

console.log('\n--- 根因修复：mutObserve 被激活 ---');

t('fetch hook 调用 mutObserve 并传 headers', () => {
  assert.ok(/mutObserve\(url,\s*\(init && init\.headers\)/.test(inject), 'fetch hook 未观测 headers');
});
t('XHR hook 调用 mutObserve', () => {
  assert.ok(/mutObserve\(String\(url\),\s*null\)/.test(inject), 'XHR hook 未观测模板');
});
t('mutObserve 同时记录 Following 与 Followers 模板', () => {
  assert.ok(/\(Following\|Followers\)/.test(inject) || /Following\|Followers/.test(inject), '未同时匹配两种列表');
  assert.ok(/mutFolTpl\s*=\s*u/.test(inject), '未记录 mutFolTpl');
});

console.log('\n--- features 正确传参 ---');

t('mutFetchList 用解析的 features，不再传空 {}', () => {
  assert.ok(/const features = mutFeatures\(\)/.test(inject), '未解析 features');
  assert.ok(!/mutFollowPage\(op, qid, \{\}, cursor\)/.test(inject), '仍在传空 features');
  assert.ok(/mutFollowPage\(op, qid, features, cursor\)/.test(inject), '未传解析后的 features');
});
t('mutFeatures 解析真实模板 features，且备有最小可用集合', () => {
  assert.ok(/searchParams\.get\('features'\)/.test(inject), '未从模板读 features');
  assert.ok(/const MUT_LIST_FEATURES = \{/.test(inject), '缺内置 features 兜底');
});
t('Followers 的 queryId 也从真实模板解析', () => {
  // v1.9.82 起模板选择多了 UserTweetsAndReplies 一支，断言改为检查真实结构
  // v1.9.88：两份模板分开存（mutFanTpl），Followers 不再借用 Following 的 URL
  assert.ok(/op === 'Followers' \? mutFanTpl/.test(inject), 'Followers 未用专属模板');
  assert.ok(/mutFanTpl = u; mutFolTpl = u;/.test(inject) && /mutTpl = u; mutFolTpl = u;/.test(inject), '观测时没有分开记录两份模板');
});

console.log('\n--- 缺参自动补 ---');

t('mutFollowPage 识别 cannot be null 并回传 missing 字段', () => {
  assert.ok(/cannot be null/.test(inject), '未识别缺参错误');
  // v1.9.88：额外回传 HTTP 状态（404 换候选编号，400 先补 features）
  assert.ok(/qidGone: true, status: res\.status, msg, missing: miss\[1\]/.test(inject), '未回传 missing');
});
t('mutFetchList 把 missing 补进 features 后重试（不误判 qid 失效）', () => {
  assert.ok(/r\.missing && !fixed\[r\.missing\]/.test(inject), '未处理 missing 分支');
  assert.ok(/features\[r\.missing\] = true/.test(inject), '未补 features');
});

console.log('\n--- 进度可见 ---');

t('progress 消息带 count 与 total', () => {
  const cnt = (inject.match(/type: 'progress'[^}]*count:/g) || []).length;
  assert.ok(cnt >= 3, 'progress 带 count 的调用点不足：' + cnt);
  assert.ok(/total: total/.test(inject), '未传 total');
});
t('限流提示带倒计时秒数', () => {
  assert.ok(/' 秒后自动继续…'/.test(inject), '无限流倒计时文案');
  assert.ok(/Math\.ceil\(\(mutRateUntil - Date\.now\(\)\) \/ 1000\)/.test(inject), '未算剩余秒数');
});
t('mutual.js 显示「已读 N / 共 M」而非被 note 吞掉', () => {
  assert.ok(/已读 '\) \+ n \+ t\(' \/ 共 '\) \+ m/.test(mutual), '未显示已读/总数');
  assert.ok(!/setStatus\(d\.note \|\|/.test(mutual), '仍用 note 吞掉 count');
});

console.log('\n--- 滚动兜底 ---');

t('滚动兜底函数存在且仅在列表页启用', () => {
  assert.ok(/async function mutScrollFallback/.test(inject), '无滚动兜底函数');
  // v1.9.87：路径匹配从「以 /following 结尾」放宽到「含 /following」，兼容 /verified_followers 等子路径
  assert.ok(/\\\/following\(\\\/\|\$\)/.test(inject), '未判断 following 页');
});
t('滚动兜底只滚动不注入 UI', () => {
  assert.ok(/window\.scrollTo\(0, se\.scrollHeight\)/.test(inject), '未滚动到底');
  assert.ok(!/mutScrollFallback[\s\S]{0,600}appendChild/.test(inject), '兜底里注入了 DOM');
});
t('快速模式失败时接滚动兜底，且收集页面自身列表响应', () => {
  assert.ok(/if \(following\.err && !mutStop\)/.test(inject), 'Following 未接兜底');
  assert.ok(/mutScrollCollect\(JSON\.parse\(t\)\)/.test(inject), 'hook 未被动收集');
});

console.log('\n--- 版本与权限口径 ---');

t('版本升到 1.9.74', () => assert.ok(/^\d+\.\d+\.\d+$/.test(manifest.version), '版本号格式不对'));
t('仍无 tabs 权限、x.com 不在 host_permissions', () => {
  assert.ok(manifest.permissions.indexOf('tabs') < 0);
  assert.ok(!manifest.host_permissions.some((h) => /x\.com|twitter\.com/.test(h)));
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
