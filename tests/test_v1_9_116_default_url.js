'use strict';
/* v1.9.116 回归：文章导入默认地址换到 xarticle.pages.dev
 * Stone 把 X 文章统一放到 xarticle.pages.dev 按编号存放，扩展默认值同步：
 * settings.js 与 article-import.js 的 DEF 两处默认 artUrl 指向 /1/article.md；
 * manifest.host_permissions 带 xarticle 域名；options 的免申请名单含 xarticle。 */
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const R = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); console.log('  ✓ ' + name); pass++; } catch (e) { console.log('  ✗ ' + name + ' → ' + e.message); fail++; } }
function ok(c, m) { if (!c) throw new Error(m || 'assert'); }
function slice(src, a, b) { const i = src.indexOf(a); ok(i >= 0, '缺锚点 ' + a); const j = src.indexOf(b, i); ok(j > i, '缺终点 ' + b); return src.slice(i, j); }

console.log('v1.9.116 默认地址换新站');

const mf = JSON.parse(R('manifest.json'));
t('manifest 版本 1.9.116', () => ok(mf.version === CUR_VER, mf.version));
t('popup 版本', () => ok(R('src/popup.js').includes("'v" + CUR_VER + "'")));
t('README 版本', () => ok(R('README.md').includes('**当前版本 v' + CUR_VER + '**')));
t('STORE 商店包名', () => ok(R('STORE.md').includes('x-helper-store-v' + CUR_VER + '.zip')));
t('STORE 本地包名', () => ok(R('STORE.md').includes('x-helper-store-v' + CUR_VER + '.zip')));
t('CHANGELOG v1.9.116 在 v1.9.115 之前', () => { const c = R('CHANGELOG.md'); ok(c.indexOf('## v' + CUR_VER) >= 0 && c.indexOf('## v1.9.116') < c.indexOf('## v1.9.115')); });

const NEW = 'https://xarticle.pages.dev/1/article.md';
t('settings 默认 artUrl 指向新站', () => ok(R('src/settings.js').includes("artUrl: '" + NEW + "'")));
t('article-import DEF 默认 artUrl 指向新站', () => ok(R('src/article-import.js').includes("artUrl: '" + NEW + "'")));
t('manifest optional_host_permissions 含 xarticle', () => ok((mf.optional_host_permissions || []).includes('https://xarticle.pages.dev/*')));
t('manifest host_permissions 移除 hkhelp', () => ok(!(mf.host_permissions || []).includes('https://hkhelp.pages.dev/*')));

const pure = slice(R('src/options.js'), '/* ART-PERM-PURE-START', '/* ART-PERM-PURE-END */');
const ctx = vm.createContext({ console, URL });
vm.runInContext(pure + '\n;globalThis.__api = { artNeedsExtraPerm, artPermPattern };', ctx);
const P = ctx.__api;
t('xarticle 地址保存时申请可选权限', () => ok(P.artNeedsExtraPerm(NEW) === true));
t('hkhelp 地址需申请', () => ok(P.artNeedsExtraPerm('https://hkhelp.pages.dev/article.md') === true));
t('其他站点仍需申请', () => ok(P.artNeedsExtraPerm('https://example.com/a.md') === true));

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
