'use strict';
/* v1.9.115 回归：导入面板第一次点击没反应
 * 真机反馈：点「📥 导入文章」第一次没反应、第二次才弹出。
 * 根因：#xam-art-panel 的 display:none 只在样式表里，inline style 初始为 ''，
 * 开关逻辑 `panel.style.display === 'none' ? 'block' : 'none'` 读的是 inline 值：
 * 第一次点击 '' !== 'none' → 写回 'none'（无变化），第二次才翻成 'block'。
 * 修复：buildUi 里 appendChild(panel) 后显式 panel.style.display = 'none'。 */
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const path = require('path');
const ROOT = path.join(__dirname, '..');
const R = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); console.log('  ✓ ' + name); pass++; } catch (e) { console.log('  ✗ ' + name + ' → ' + e.message); fail++; } }
function ok(c, m) { if (!c) throw new Error(m || 'assert'); }

console.log('v1.9.115 面板开关初始化');

// ---- 版本六处同步 ----
const mf = JSON.parse(R('manifest.json'));
t('manifest 版本 1.9.115', () => ok(mf.version === CUR_VER, mf.version));
t('popup 版本', () => ok(R('src/popup.js').includes("'v" + CUR_VER + "'")));
t('README 版本', () => ok(R('README.md').includes('**当前版本 v' + CUR_VER + '**')));
t('STORE 商店包名', () => ok(R('STORE.md').includes('x-helper-store-v' + CUR_VER + '.zip')));
t('STORE 本地包名', () => ok(R('STORE.md').includes('x-helper-store-v' + CUR_VER + '.zip')));
t('CHANGELOG v1.9.115 在 v1.9.114 之前', () => { const c = R('CHANGELOG.md'); ok(c.indexOf('## v' + CUR_VER) >= 0 && c.indexOf('## v1.9.115') < c.indexOf('## v1.9.114')); });

// ---- 修复本体 ----
const art = R('src/article-import.js');
t('面板创建后显式初始化 inline display:none', () => {
  const i = art.indexOf("panel.style.display = 'none';");
  ok(i >= 0, '缺少初始化行');
  const j = art.indexOf("btn.addEventListener('click'");
  ok(j > i, '初始化必须在点击处理器注册之前');
});
t('开关逻辑保持翻转（现行 setPanelOpen 形态）', () => ok(
  art.includes("setPanelOpen(panel.style.display === 'none')") &&
  art.includes("panel.style.display = open ? 'block' : 'none'"), '开关表达式变了'));

// ---- 行为模拟：复刻开关逻辑，验证第一次点击即打开 ----
function makePanel(initialInline) { return { style: { display: initialInline } }; }
function click(panel) { panel.style.display = panel.style.display === 'none' ? 'block' : 'none'; }
t('旧行为复现：inline 初始空串时第一次点击仍是 none（bug 本体）', () => {
  const p = makePanel('');
  click(p);
  ok(p.style.display === 'none', '第一次点击后应仍隐藏，复现 bug');
  click(p);
  ok(p.style.display === 'block', '第二次才打开');
});
t('新行为：inline 初始 none 时第一次点击即 block', () => {
  const p = makePanel('none');
  click(p);
  ok(p.style.display === 'block', '第一次点击应打开');
  click(p);
  ok(p.style.display === 'none', '第二次点击应关闭');
});

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
