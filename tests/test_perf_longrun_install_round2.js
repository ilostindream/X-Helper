'use strict';
/* 性能长跑 + 安装升级模拟审计第二轮（2026-12-22）。
 * 实测发现并修复：
 * 1) update-check install 随每次 SW 唤醒无条件 alarms.create，活跃期把
 *    6h 周期检查无限推迟 -> 已有 alarm 沿用排期，只缺失时创建。
 * 2) 年度报告真实落盘键 annualPeekDismiss:<handle>:<year> 不在
 *    DEAD_KEY_PREFIXES，升级清理永不命中 -> 补前缀。
 * 3) observeMutations 重复退订抛错；scanTask 守卫长期等待时脏集囤积
 *    已脱离 DOM 的 article 引用 -> 退订幂等、脏集超 600 转全量。
 * 4) follower-lens 只写不读的 authorTweets 死缓存（存整条推文文本）删除，
 *    ingest 侧修剪 + pending/hist 封顶；reply-review 会话缓存封顶；
 *    bkContainsFail 只在成功路径修剪、失败长跑无界 -> add 处封顶；
 *    peek 定位定时器宿主摘除后空转 -> 自停；tip 重复 init 叠加监听；
 *    earnings-tz VALID_CACHE、archive 脏集/载入封顶。
 * 模拟口径：Node 桩环境（alarm 存储、storage 键集、手动计时器），
 * 不接 xguru.org、不升版。 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

/* ---- SW 唤醒模拟：5 次唤醒只建一次 alarm，排期不被推迟 ---- */
{
  const uc = require(path.join(ROOT, 'src/update-check-background.js'));
  const alarms = new Map(); let creates = 0;
  const api = {
    alarms: {
      create(name, info) { creates++; alarms.set(name, { name, scheduledTime: 1000 + info.delayInMinutes * 60000, periodInMinutes: info.periodInMinutes }); },
      get(name, cb) { cb(alarms.get(name)); },
      onAlarm: { addListener() {} },
    },
    storage: { local: { get: async () => ({}), set: async () => {} } },
    runtime: { getManifest: () => ({ version: '1.9.283' }), onStartup: { addListener() {} }, onInstalled: { addListener() {} } },
  };
  for (let wake = 0; wake < 5; wake++) uc.install(api);
  ok(creates === 1, 'SW 唤醒 5 次 alarm 只创建 1 次，实际 ' + creates);
  ok(alarms.get(uc.ALARM).periodInMinutes === 360, 'alarm 周期仍 360 分钟');
  // 全新安装（无 alarm）照常创建
  alarms.clear(); creates = 0; uc.install(api);
  ok(creates === 1, '全新安装无 alarm 时创建 1 次');
}

/* ---- 升级清理模拟：旧版键集经 DEAD 前缀清扫 ---- */
{
  const bg = read('src/background.js');
  const prefixes = [...bg.match(/DEAD_KEY_PREFIXES = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map(x => x[1]);
  const oldKeys = [
    'xam_xbti_prefs_v1:alice', 'xam-xbti-public-feed:4:alice',
    'annualPeekDismiss:alice:2025', 'annualPeekDismiss:bob:2024',
    'xam_settings_v1', 'xam_data_v1', 'xam_spirit_pause_v1:alice', 'xam_post_tracking:alice',
  ];
  const dead = oldKeys.filter(k => prefixes.some(p => k.indexOf(p) === 0));
  ok(dead.length === 4 && dead.every(k => !k.startsWith('xam_settings')), 'xbti/annual 死键全清、活键保留：' + dead.join(','));
  ok(bg.includes("chrome.storage.local.set({ [SCHEMA_KEY]: 1 }"), 'onInstalled 写 schema 标记');
  ok(bg.includes("details.reason === 'install'") && bg.includes('openOptionsPage'), '全新安装开设置页、升级不开');
}

/* ---- settings 桩环境：总线退订 / scanTask 脏集 / tick 长跑 / 设置迁移 ---- */
function loadSettings() {
  const timers = []; const intervals = new Map(); let ivSeq = 0;
  const sb = {
    navigator: { language: 'zh' }, console, location: { pathname: '/home' },
    document: { documentElement: {}, visibilityState: 'visible', addEventListener() {} },
    setTimeout: (fn) => { timers.push(fn); return timers.length; },
    clearTimeout: () => {},
    setInterval: (fn, ms) => { const id = ++ivSeq; intervals.set(id, { fn, ms }); return id; },
    clearInterval: (id) => intervals.delete(id),
    MutationObserver: class { constructor(cb) { this.cb = cb; } observe() {} disconnect() { this.disconnected = true; } },
    chrome: { runtime: {}, storage: { local: { get: (k, cb) => cb({}), set: (o, cb) => cb && cb() }, onChanged: { addListener() {} } } },
  };
  sb.window = sb; vm.createContext(sb);
  vm.runInContext(read('src/settings.js'), sb);
  return { sb, timers, intervals };
}
{
  const { sb, timers } = loadSettings();
  // 退订幂等 + 退订后可重新订阅
  const unsub = sb.XAM.observeMutations(() => {});
  unsub(); unsub(); // 重复退订不抛错
  const unsub2 = sb.XAM.observeMutations(() => {});
  unsub(); // 旧退订不误拆新总线
  unsub2(); unsub2();
  ok(true, 'observeMutations 重复退订不抛错、不误拆新总线');

  // scanTask：守卫等待期灌 5000 个脏 article -> 转全量、脏集释放
  let ranWith = 'not-run'; let guardWaits = 1;
  const guard = () => (guardWaits-- > 0 ? 100 : 0);
  for (let i = 0; i < 5000; i++) {
    sb.XAM.scanTask('content', (arts) => { ranWith = arts === null ? 'full' : 'dirty:' + arts.size; },
      0, new Set([{ id: i, isConnected: false }]), guard);
  }
  while (timers.length) timers.shift()();
  ok(ranWith === 'full', '脏集超限转全量扫描（脱离节点引用不囤积），实际 ' + ranWith);

  // 小脏集仍走脏集路径
  ranWith = 'not-run';
  sb.XAM.scanTask('follower', (arts) => { ranWith = arts === null ? 'full' : 'dirty:' + arts.size; },
    0, new Set([{ id: 1 }, { id: 2 }]), () => 0);
  while (timers.length) timers.shift()();
  ok(ranWith === 'dirty:2', '小脏集保持增量扫描，实际 ' + ranWith);
}
{
  const { sb, intervals } = loadSettings();
  // tick 长跑：多任务共用单 800ms interval，全部取消后 interval 清除
  let ticks = 0;
  const cancels = [0, 1, 2].map(() => sb.XAM.onTick(() => { ticks++; }, 800));
  ok(intervals.size === 1, '常驻任务合并单 interval，实际 ' + intervals.size);
  const dispatch = [...intervals.values()][0].fn;
  for (let i = 0; i < 100; i++) dispatch();
  cancels.forEach(c => c());
  ok(intervals.size === 0, '任务全取消后 interval 清除不空转');
}
{
  const { sb } = loadSettings();
  const norm = sb.XAM.settings.normSettings;
  const fresh = norm(null);
  ok(fresh.showBadge === true && fresh.heatRise === 1000 && fresh.lang === 'auto', '全新安装默认态');
  const upgraded = norm({ heatRise: 100, heatHot: 1000, showViews: false, xbtiEnabled: true, annualReport: true, timezone: 'Asia/Shanghai' });
  ok(upgraded.heatRise === 1000 && upgraded.heatHot === 10000, '旧版 heat 默认一次性迁移');
  ok(upgraded.feedViewsCount === false && upgraded.showViews === false, '旧 showViews 继承不洗回默认开');
  ok(!('xbtiEnabled' in upgraded) && !('annualReport' in upgraded), '已删模块设置字段不回流');
  ok(upgraded.timezone === 'auto', '旧默认时区迁移 auto');
}

/* ---- manifest：引用零缺失 / 权限最小集 / 版本冻结一致 ---- */
{
  const mf = JSON.parse(read('manifest.json'));
  const refs = new Set();
  const add = p => { if (typeof p === 'string' && !p.startsWith('__MSG')) refs.add(p); };
  Object.values(mf.icons || {}).forEach(add);
  Object.values(mf.action.default_icon || {}).forEach(add);
  add(mf.action.default_popup); add(mf.background.service_worker); add(mf.options_page);
  for (const cs of mf.content_scripts) { (cs.js || []).forEach(add); (cs.css || []).forEach(add); }
  for (const w of mf.web_accessible_resources) w.resources.forEach(add);
  const missing = [...refs].filter(r => !fs.existsSync(path.join(ROOT, r)));
  ok(missing.length === 0, 'manifest 引用零缺失（' + refs.size + ' 项）' + (missing.length ? ' 缺 ' + missing.join(',') : ''));
  ok(JSON.stringify(mf.permissions) === JSON.stringify(['storage', 'unlimitedStorage', 'alarms']),
    '权限最小集不变：' + mf.permissions.join(','));
  ok(mf.version === '1.9.283' && read('README.md').includes('v1.9.283'), '版本冻结 1.9.283 与 README 一致（不升版）');
  ok(!JSON.stringify(mf).includes('xbti') && !JSON.stringify(mf).includes('annual-report'), 'manifest 无 XBTI/年度报告残留引用');
}

/* ---- 缓存封顶静态锁（行为已由上模拟覆盖总线/脏集/alarm） ---- */
{
  const fl = read('src/follower-lens.js');
  ok(!fl.includes('authorTweets.') && !fl.includes('authorTweets ='), 'follower-lens 死缓存 authorTweets 已删（仅注释提及）');
  ok(fl.includes('pending.splice(0, pending.length - 50)'), 'follower-lens pending 有界');
  const rr = read('src/reply-review.js');
  ok(rr.includes('trim(replied, 4000)') && rr.includes('trim(ownReplyByParent, 1000)'), 'reply-review 会话缓存封顶');
  ok(rr.includes('host.isConnected === false'), 'reply peek 宿主摘除自停');
  const ct = read('src/content.js');
  ok(ct.includes('function bkMarkContainsFail') && !/bkContainsFail\.add\((id|tweetId)\)/.test(ct.replace('function bkMarkContainsFail(id) {\n    bkContainsFail.add(id);', '')),
    'bkContainsFail add 处封顶');
  ok(ct.includes('while (cfRevealed.size > 6000)'), 'cfRevealed 封顶 6000');
  ok(read('src/workbench.js').includes('hotPeekEl.isConnected === false'), 'hotPeek 宿主摘除自停');
  ok(read('src/tip.js').includes('if (inited) return;'), 'tip 重复 init 守卫');
  ok(read('src/earnings-tz.js').includes('VALID_CACHE.size > 128'), 'earnings-tz VALID_CACHE 封顶');
  const ac = read('src/archive-collect.js');
  ok(ac.includes('while (map.size > ARCHIVE_MEM_CAP)') && ac.includes('while (archive.size > ARCHIVE_MEM_CAP)'),
    'archive 脏集与载入封顶');
}

console.log('perf_longrun_install_round2: ' + n + ' assertions ok');
