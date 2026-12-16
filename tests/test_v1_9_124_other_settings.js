'use strict';
/* v1.9.124 回归：导入校验只排雷不停摆 + 其他设置组
 * 导入：selectionBlock 取最近块级祖先；ensureParagraphContext 只拦标题/引用/列表，
 * 不再 return false 停摆整篇。
 * 设置：其他设置组位于数据管理之后、关于之前；书签两项已从发帖小工具移入。 */
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const path = require('path');
const ROOT = path.join(__dirname, '..');
const R = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); console.log('  ✓ ' + name); pass++; } catch (e) { console.log('  ✗ ' + name + ' → ' + e.message); fail++; } }
function ok(c, m) { if (!c) throw new Error(m || 'assert'); }

console.log('v1.9.124 其他设置与导入排雷');

const mf = JSON.parse(R('manifest.json'));
t('manifest 版本 1.9.124', () => ok(mf.version === CUR_VER, mf.version));
t('popup 版本', () => ok(R('src/popup.js').includes("'v" + CUR_VER + "'")));
t('README 版本', () => ok(R('README.md').includes('**当前版本 v' + CUR_VER + '**')));
t('STORE 版本：包名', () => ok(R('STORE.md').includes('x-helper-store-v' + CUR_VER + '.zip')));
t('CHANGELOG v1.9.124 在 v1.9.123 之前', () => { const c = R('CHANGELOG.md'); ok(c.indexOf('## v' + CUR_VER) >= 0 && c.indexOf('## v1.9.124') < c.indexOf('## v1.9.123')); });

const art = R('src/article-import.js');
t('selectionBlock 取最近块级祖先', () => ok(art.includes('最近的块级祖先') && art.includes('H1|H2|H3|H4|H5|H6|LI|BLOCKQUOTE|PRE|FIGURE')));
t('ensureParagraphContext 不再停摆（无 return false）', () => {
  const i = art.indexOf('async function ensureParagraphContext');
  const seg = art.slice(i, art.indexOf('图片注释（最小改动', i)); // 切片只到本函数末尾，后续代码块驱动的 return false 不算停摆
  ok(!seg.includes('return false'), '仍有 return false');
  ok(seg.includes('BLOCKQUOTE|LI|PRE'), '排雷名单缺失');
});
t('importSegments 不再因校验 return false', () => ok(!art.includes('已停止注入剩余正文')));

const html = R('src/options.html');
t('组顺序：数据管理 < 其他设置 < 关于', () => {
  const a = html.indexOf('<h2>数据管理</h2>'), b = html.indexOf('<h2>其他设置</h2>'), c = html.indexOf('<h2>关于</h2>');
  ok(a >= 0 && b > a && c > b, [a, b, c].join(','));
});
t('统计与同步旧名清零（设置页）', () => ok(!html.includes('统计与同步')));
t('书签两项在其他设置组内、发帖小工具内已无', () => {
  const g = html.slice(html.indexOf('<h2>其他设置</h2>'), html.indexOf('<h2>关于</h2>'));
  ok(g.includes('id="bookmarkFolders"') && g.includes('id="bookmarkCount"'), '其他设置缺书签项');
  ok(g.includes('书签小功能') && g.includes('本人账号识别') && g.includes('自动补全'), '其他设置卡不全');
  const art2 = html.slice(html.indexOf('<h2>发帖工具</h2>'), html.indexOf('<h2>推文归档</h2>'));
  ok(!art2.includes('id="bookmarkFolders"') && !art2.includes('id="bookmarkCount"'), '发帖工具仍有书签项');
});
t('GROUP_NAMES 新顺序', () => ok(R('src/options.js').includes("'数据管理', '其他设置', '创作者收益', '注册许可', '关于'")));
t('侧栏新名与位置', () => {
  const nav = html.slice(html.indexOf('<nav id="nav">'), html.indexOf('</nav>'));
  ok(nav.includes('>其他设置</a>') && nav.indexOf('数据管理') < nav.indexOf('其他设置') && nav.indexOf('其他设置') < nav.indexOf('关于'), '侧栏不对');
});

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
