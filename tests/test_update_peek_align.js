/* 版本更新提示系统对齐 XGuru 商店版 0.1.26（第1组）
 * update-state-core / update-peek / update-check-background 三新文件 +
 * background handlers + workbench 挂件同步 + foot-ver has-update 圆点 +
 * 扩展更新后刷新 toast（品牌 X助手）。服务器依赖降级：version.json 未上线、
 * STORE_ID 未回填，available 不应被伪造。 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
function ok(cond, name) { if (cond) pass++; else { fail++; console.log('FAIL: ' + name); } }

const US = require(path.join(ROOT, 'src/update-state-core.js'));
const UP = require(path.join(ROOT, 'src/update-peek.js'));
const UC = require(path.join(ROOT, 'src/update-check-background.js'));
const NOW = 1766000000000;

// 状态机：原生 ready / 静默升级 upgraded / 远程 available / snooze dot / ignore
ok(US.STORAGE_KEY === 'xam_update_state_v1', 'storage key 咱们口径');
let st = US.applyNativeUpdateAvailable(null, '1.9.276', '1.9.277', NOW);
ok(st.status === 'ready' && st.latestVersion === '1.9.277' && st.channel === 'store', 'onUpdateAvailable→ready');
let vis = US.resolveVisibleUpdate(st, '1.9.276', NOW, 'zh');
ok(vis && vis.displayMode === 'peek', 'ready 默认 peek');
st = US.applySnooze(st, NOW);
ok(US.resolveVisibleUpdate(st, '1.9.276', NOW + 1000, 'zh').displayMode === 'dot', 'snooze 72h 内 dot');
ok(US.resolveVisibleUpdate(st, '1.9.276', NOW + US.SNOOZE_MS + 1, 'zh').displayMode === 'peek', 'snooze 过期回 peek');
st = US.applyInstalledUpdate(st, '1.9.276', '1.9.277', NOW);
ok(st.status === 'upgraded' && st.previousVersion === '1.9.276', 'onInstalled update→upgraded');
ok(US.resolveVisibleUpdate(st, '1.9.277', NOW, 'zh') !== null, 'upgraded 可见');
st = US.applyAcknowledgeUpgraded(st, '1.9.277', NOW);
ok(US.resolveVisibleUpdate(st, '1.9.277', NOW, 'zh') === null, '知道了后不再提示');
let st2 = US.applyRemoteManifest(null, '1.9.276',
  { version: '1.9.278', notes: { zh: ['甲'], en: ['A'], ja: ['あ'] }, downloadUrl: 'https://example.com/x' }, 'zip', NOW);
ok(st2.status === 'available' && st2.channel === 'zip', '远程 manifest→available');
ok(US.resolveVisibleUpdate(st2, '1.9.276', NOW, 'ja').notes[0] === 'あ', 'notes ja 挑选');
st2 = US.applyIgnore(st2, '1.9.278', NOW);
ok(US.resolveVisibleUpdate(st2, '1.9.276', NOW, 'zh') === null, '忽略此版后隐藏');
ok(US.compareSemver('1.9.276', '1.9.276') === 0 && US.cleanVersion('v1.9.276') === '1.9.276', '版本比较/清洗');
ok(US.shouldCheckRemote({ lastCheckedAt: NOW, failCount: 2 }, NOW + 12 * 3600 * 1000), '退避 12h 后可查');

// peek 文案三语 + 渲染
ok(UP.PORTAL_ID === 'xam-update-peek', 'portal id 咱们口径');
for (const lang of ['zh', 'en', 'ja']) {
  for (const status of ['ready', 'upgraded', 'available']) {
    const s = UP.stringsFor({ status, currentVersion: '1.9.276', latestVersion: '1.9.277', notes: [] }, lang);
    ok(s.title && s.primaryLabel && s.secondaryLabel && s.notes.length === 2, `strings ${lang}/${status}`);
    ok(!/XGuru/.test(JSON.stringify(s)), `strings 无原版品牌 ${lang}/${status}`);
  }
}
const card = UP.renderHtml({ status: 'ready', currentVersion: '1.9.276', latestVersion: '1.9.277', notes: ['<b>x</b>'], displayMode: 'card' }, { lang: 'zh' });
ok(card.includes('新版本已就绪') && card.includes('立即刷新生效') && card.includes('&lt;b&gt;'), 'card 渲染+转义');
const peek = UP.renderHtml({ status: 'available', currentVersion: '1.9.276', latestVersion: '1.9.277', notes: [], displayMode: 'peek' }, { lang: 'en' });
ok(peek.includes('data-up-act="expand"') && peek.includes('v1.9.277'), 'peek 渲染');
ok(UP.PEEK_STYLES.includes('width: 192px') && UP.PEEK_STYLES.includes('up-card-bloom .38s'), 'peek 样式数值照原版');

// 刷新 toast：品牌/文案/数值
const toastZh = UP.renderRefreshToast('zh');
ok(toastZh.includes('请刷新页面，重新连接 X助手') && toastZh.includes('刷新前请先保存草稿')
  && toastZh.includes('data-refresh-page') && toastZh.includes('刷新页面'), 'toast zh 文案品牌');
ok(UP.renderRefreshToast('en').includes('Refresh to reconnect X Helper'), 'toast en');
ok(UP.renderRefreshToast('ja').includes('Xアシスタント'), 'toast ja');
ok(!/XGuru/.test(toastZh + UP.renderRefreshToast('en')), 'toast 无原版品牌');
ok(UP.TOAST_STYLES.includes('inset: 16px auto auto 50%') && UP.TOAST_STYLES.includes('border-radius: 16px')
  && UP.TOAST_STYLES.includes('z-index: 2147483647'), 'toast 位置/样式数值照原版');
ok(typeof UP.showRefreshToast === 'function' && typeof UP.contextInvalidated === 'function', 'toast 导出');

// 后台检查降级口径
ok(UC.ALARM === 'xam-version-check' && UC.MANIFEST_URL === 'https://xhelper.pages.dev/version.json', 'checker 端点');
ok(UC.STORE_ID === '' && UC.STORE_URL === '' && UC.detectChannel({ runtime: { id: 'abc' } }) === 'zip', 'STORE_ID 未回填→zip 通道（降级）');
ok(UC.ZIP_URL === 'https://github.com/ilostindream/X-Helper/releases', 'zip 下载口径 GitHub releases');
(async () => {
  // 远程 404（version.json 未上线）→ 退避计数，不伪造 available
  const store = {};
  const fakeApi = {
    runtime: { id: 'local', getManifest: () => ({ version: '1.9.276' }) },
    storage: { local: {
      get: async (k) => ({ [k]: store[k] }),
      set: async (o) => { Object.assign(store, o); },
    } },
  };
  const next = await UC.checkOnce(fakeApi, { now: NOW, force: true,
    fetchFn: async () => ({ status: 404, ok: false, headers: { get: () => '' } }) });
  ok(next && next.status === 'none' && next.failCount === 1, 'version.json 404→退避不伪造');
  const next2 = await UC.checkOnce(fakeApi, { now: NOW + 7 * 3600 * 1000, force: true,
    fetchFn: async () => ({ status: 200, ok: true, headers: { get: () => 'etag1' },
      json: async () => ({ version: '1.9.277', notes: { zh: ['新'] } }) }) });
  ok(next2.status === 'available' && next2.actionUrl === UC.ZIP_URL, 'version.json 上线后 available+releases 链接');

  // 接线：manifest / background / workbench / css
  const manifest = JSON.parse(read('manifest.json'));
  ok(manifest.permissions.includes('alarms'), 'manifest alarms 权限（原版同）');
  const mainJs = [...manifest.content_scripts[1].js, ...manifest.content_scripts[2].js]; // 第五轮 B：update 三件在 document_end 段，顺序按拼接核
  ok(mainJs.indexOf('src/update-state-core.js') > -1
    && mainJs.indexOf('src/update-peek.js') > mainJs.indexOf('src/update-state-core.js')
    && mainJs.indexOf('src/workbench.js') > mainJs.indexOf('src/update-peek.js'), 'manifest 注册顺序');
  const bg = read('src/background.js');
  for (const fn of ['handleInstalledUpdate', 'handleUpdateAvailable', 'handleUpdateReload', 'isXDomainUrl',
    'onUpdateAvailable', "xam:update-reload", "'update-state-core.js'", "'update-check-background.js'"]) {
    ok(bg.includes(fn), 'background 接线 ' + fn);
  }
  const wb = read('src/workbench.js');
  for (const fn of ['ensureUpdateController', 'syncUpdatePeek', 'syncUpdateBadgeFlag', 'openUpdatePeek',
    'writeUpdateState', 'resolveCurrentUpdate', 'checkContextInvalidated', 'has-update', 'xwb-foot-ver-dot']) {
    ok(wb.includes(fn), 'workbench 接线 ' + fn);
  }
  const css = read('src/workbench.css');
  ok(css.includes('.xwb-foot-ver.has-update') && css.includes('box-shadow:0 0 0 3px rgba(29,155,240,.16)'), 'foot-ver 圆点数值照原版');
  ok(!read('src/update-peek.js').includes('backup') && !bg.includes("msg.type === 'xguru:"), '无媒体备份恢复/无原版消息名');

  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
