'use strict';
/* v1.9.122 回归：设置页分组改名（Stone 定）
 * 「翻译」→「推文翻译」、「数据」→「数据管理」：侧栏、组标题 h2、options.js
 * GROUP_NAMES 三处必须同名同序，旧名不得在侧栏/标题复现。 */
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const path = require('path');
const ROOT = path.join(__dirname, '..');
const R = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); console.log('  ✓ ' + name); pass++; } catch (e) { console.log('  ✗ ' + name + ' → ' + e.message); fail++; } }
function ok(c, m) { if (!c) throw new Error(m || 'assert'); }

console.log('v1.9.122 分组改名');

const mf = JSON.parse(R('manifest.json'));
t('manifest 版本 1.9.122', () => ok(mf.version === CUR_VER, mf.version));
t('popup 版本', () => ok(R('src/popup.js').includes("'v" + CUR_VER + "'")));
t('README 版本', () => ok(R('README.md').includes('**当前版本 v' + CUR_VER + '**')));
t('STORE 包名', () => ok(R('STORE.md').includes('x-helper-store-v' + CUR_VER + '.zip')));
t('CHANGELOG v1.9.122 在 v1.9.121 之前', () => { const c = R('CHANGELOG.md'); ok(c.indexOf('## v' + CUR_VER) >= 0 && c.indexOf('## v1.9.122') < c.indexOf('## v1.9.121')); });

const html = R('src/options.html');
t('侧栏新名', () => ok(html.includes('>推文翻译</a>') && html.includes('>数据管理</a>')));
t('组标题新名', () => ok(html.includes('<h2>推文翻译</h2>') && html.includes('<h2>数据管理</h2>')));
t('侧栏/标题旧名已消失', () => ok(!html.includes('>翻译</a>') && !html.includes('>数据</a>') && !html.includes('<h2>翻译</h2>') && !html.includes('<h2>数据</h2>')));
t('GROUP_NAMES 同步新名', () => ok(R('src/options.js').includes("'推文翻译', '数据管理', '其他设置', '创作者收益', '注册许可', '关于'")));

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
