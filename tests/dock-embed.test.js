'use strict';
/* v1.9.258 回归：dock 真嵌入侧栏 + 未嵌入限宽兜底（展开/收起都不满屏） */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let pass = 0, fail = 0;
const t = (n, fn) => { try { fn(); pass++; console.log('  ✓ ' + n); } catch (e) { fail++; console.log('  ✗ ' + n + ' — ' + e.message); } };

const css = read('src/workbench.css');
const wb = read('src/workbench.js');

t('CSS 兜底：width:100% 只在真嵌入时生效', () => {
  assert.ok(!/\.xwb-root\.xwb-dock\{width:100%/.test(css), '旧满屏规则已除');
  assert.ok(!/\.xwb-root\.xwb-dock \.xwb-card\{width:100%/.test(css), '展开态旧规则已除');
  assert.ok(!/\.xwb-root\.xwb-dock \.xwb-minicard\{width:100%/.test(css), '收起态旧规则已除');
  assert.ok(css.includes('.xwb-root.xwb-dock.xwb-embedded{position:sticky;width:100%'), '真嵌入 sticky+100%');
  assert.ok(css.includes('.xwb-root.xwb-dock.xwb-embedded .xwb-card{width:100%'), '真嵌入展开态撑满侧栏');
  assert.ok(css.includes('.xwb-root.xwb-dock.xwb-embedded .xwb-minicard{width:100%'), '真嵌入收起态撑满侧栏');
});

t('CSS 兜底：未嵌入展开/收起都限宽', () => {
  assert.ok(css.includes('.xwb-root.xwb-dock:not(.xwb-embedded){width:340px;max-width:min(340px,calc(100vw - 16px))}'), '未嵌入 root 限宽');
  assert.ok(css.includes('.xwb-root.xwb-dock:not(.xwb-embedded) .xwb-card{width:340px'), '未嵌入展开态限宽');
  assert.ok(css.includes('.xwb-root.xwb-dock:not(.xwb-embedded) .xwb-minicard{width:300px;max-width:min(300px,calc(100vw - 16px))}'), '未嵌入收起态限宽 300px');
  assert.ok(css.includes('.xwb-root{position:fixed;right:96px;bottom:20px;z-index:var(--xh-z-panel);width:340px;max-width:min(340px'), '悬浮基线限宽');
});

t('真嵌入接线：挂载点/移入/回退/重试齐全', () => {
  for (const k of ['findSidebarSlot', 'findSidebarColumn', 'findSearchBar', 'syncDockMount',
    'fallbackFloat', 'startDockObserver', 'applyEmbedMetrics', 'xwb-embedded',
    '[data-testid="sidebarColumn"]', 'SearchBox_Search_Input', 'insertBefore(root'])
    assert.ok(wb.includes(k), k);
  assert.ok(wb.includes("root.classList.add('xwb-embedded')"), '嵌入成功才加 embedded');
  assert.ok(wb.includes("root.classList.remove('xwb-embedded')"), '回退移除 embedded');
  assert.ok(wb.includes('dockObsUntil = Date.now() + 8000'), '路由/模式变化重启观察窗');
  assert.ok(wb.includes('if (!dock || !settingsLoaded || root.hidden || isNoSidebarRoute())'), '未加载/float/隐藏不嵌入');
});

t('设置迁移：存量 float 不强改，新用户默认 dock', () => {
  const ctx = { console, Date, Math, Set, Map, Object, Array, String, Number, JSON, Intl };
  ctx.globalThis = ctx; ctx.window = ctx; ctx.navigator = { language: 'zh-CN', languages: ['zh-CN'] };
  ctx.document = { documentElement: { lang: '' }, cookie: '' };
  vm.createContext(ctx);
  vm.runInContext(read('src/settings.js'), ctx, { filename: 'src/settings.js' });
  const S = ctx.XAM.settings;
  assert.strictEqual(S.normSettings({}).wbDisplayMode, 'dock', '新用户默认 dock');
  assert.strictEqual(S.normSettings({ wbDisplayMode: 'float' }).wbDisplayMode, 'float', '存量 float 尊重不强改');
  assert.strictEqual(S.normSettings({ wbDisplayMode: 'float', wbModeV: 2 }).wbDisplayMode, 'float', '显式 float 尊重');
  assert.strictEqual(S.normSettings({ wbDisplayMode: 'dock' }).wbDisplayMode, 'dock', 'dock 保持');
});

t('版本同步 v1.9.258', () => {
  const v = JSON.parse(read('manifest.json')).version;
  assert.ok(/^\d+\.\d+\.\d+$/.test(v), '版本号格式'); // 定版升版后不再硬断言 258
  assert.ok(read('README.md').includes('**当前版本 v' + v + '**'));
  assert.ok(read('CHANGELOG.md').includes('## v' + v));
  assert.ok(read('src/popup.js').includes("'v" + v + "'"));
  assert.ok(read('LISTING.md').includes('x-helper-v' + v + '.zip'));
});

console.log('结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
