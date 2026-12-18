'use strict';
/* v1.9.118 回归：默认地址自动迁移 + 保存按钮
 * 背景：Stone 的设置里存着旧默认值 hkhelp 的地址，保存值优先于内置默认，
 * v1.9.116 只改默认值对他不生效。修复：normSettings 里把「恰好等于旧默认」
 * 的存量值迁移到新默认；自定义地址保留。另给地址栏加显式「保存」按钮。 */
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const R = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); console.log('  ✓ ' + name); pass++; } catch (e) { console.log('  ✗ ' + name + ' → ' + e.message); fail++; } }
function ok(c, m) { if (!c) throw new Error(m || 'assert'); }

console.log('v1.9.118 地址迁移与保存按钮');

const mf = JSON.parse(R('manifest.json'));
t('manifest 版本 1.9.118', () => ok(mf.version === CUR_VER, mf.version));
t('popup 版本', () => ok(R('src/popup.js').includes("'v" + CUR_VER + "'")));
t('README 版本', () => ok(R('README.md').includes('**当前版本 v' + CUR_VER + '**')));
t('STORE 商店包名', () => ok(R('STORE.md').includes('x-helper-store-v' + CUR_VER + '.zip')));
t('STORE 本地包名', () => ok(R('STORE.md').includes('x-helper-store-v' + CUR_VER + '.zip')));
t('CHANGELOG v1.9.118 在 v1.9.117 之前', () => { const c = R('CHANGELOG.md'); ok(c.indexOf('## v' + CUR_VER) >= 0 && c.indexOf('## v1.9.118') < c.indexOf('## v1.9.117')); });

// settings.js 在 vm 里加载（其 IIFE 挂到全局 XAM.settings）
const sandbox = { console, URL }; // settings artUrl URL 实解析，vm 注入浏览器同款全局
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(R('src/settings.js'), sandbox);
const SET = sandbox.XAM && sandbox.XAM.settings;
t('settings 模块可加载并导出 normSettings', () => ok(SET && typeof SET.normSettings === 'function'));

const OLD = 'https://hkhelp.pages.dev/article.md';
const NEW = 'https://xarticle.pages.dev/1/article.md';
t('存量旧默认自动迁移到新默认', () => ok(SET.normSettings({ artUrl: OLD }).artUrl === NEW, SET.normSettings({ artUrl: OLD }).artUrl));
t('自定义地址保留不动', () => ok(SET.normSettings({ artUrl: 'https://example.com/my.md' }).artUrl === 'https://example.com/my.md'));
t('新默认保持不变', () => ok(SET.normSettings({ artUrl: NEW }).artUrl === NEW));
t('空值回落到新默认', () => ok(SET.normSettings({}).artUrl === NEW));
t('hkhelp 的其他路径不误伤', () => ok(SET.normSettings({ artUrl: 'https://hkhelp.pages.dev/other.md' }).artUrl === 'https://hkhelp.pages.dev/other.md'));
t('含空格/无主机名地址拒回默认', () => ok(SET.normSettings({ artUrl: 'https://exa mple.com/a.md' }).artUrl === NEW && SET.normSettings({ artUrl: 'https://' }).artUrl === NEW));

const html = R('src/options.html');
const js = R('src/options.js');
t('地址栏旁有保存按钮', () => ok(html.includes('id="artUrlSave"') && html.includes('>保存</button>')));
t('保存按钮已绑定到 saveArtUrl', () => ok(js.includes("artUrlSave") && js.includes('saveArtUrl(true)')));

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
