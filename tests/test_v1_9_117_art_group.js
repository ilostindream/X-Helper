'use strict';
/* v1.9.117 回归：「文章导入」从「时间线增强」独立成组
 * 侧栏新增 #g-art（紧跟时间线增强），卡片整体搬入新组 g-art；
 * g-enh 内不再有 art* 控件；options.js 的 GROUP_NAMES 顺序与侧栏一致。 */
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const path = require('path');
const ROOT = path.join(__dirname, '..');
const R = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); console.log('  ✓ ' + name); pass++; } catch (e) { console.log('  ✗ ' + name + ' → ' + e.message); fail++; } }
function ok(c, m) { if (!c) throw new Error(m || 'assert'); }

console.log('v1.9.117 文章导入独立成组');

const mf = JSON.parse(R('manifest.json'));
t('manifest 版本 1.9.117', () => ok(mf.version === CUR_VER, mf.version));
t('popup 版本', () => ok(R('src/popup.js').includes("'v" + CUR_VER + "'")));
t('README 版本', () => ok(R('README.md').includes('**当前版本 v' + CUR_VER + '**')));
t('STORE 商店包名', () => ok(R('STORE.md').includes('x-helper-store-v' + CUR_VER + '.zip')));
t('STORE 本地包名', () => ok(R('STORE.md').includes('x-helper-store-v' + CUR_VER + '.zip')));
t('CHANGELOG v1.9.117 在 v1.9.116 之前', () => { const c = R('CHANGELOG.md'); ok(c.indexOf('## v' + CUR_VER) >= 0 && c.indexOf('## v1.9.117') < c.indexOf('## v1.9.116')); });

const html = R('src/options.html');
function groupSlice(id, nextId) {
  const i = html.indexOf('id="' + id + '"');
  ok(i >= 0, '缺分组 ' + id);
  const j = nextId ? html.indexOf('id="' + nextId + '"', i) : html.length;
  return html.slice(i, j > i ? j : html.length);
}
t('侧栏含 #g-art，位于关系手帐之后、媒体备份之前', () => {
  const nav = html.slice(html.indexOf('<nav id="nav">'), html.indexOf('</nav>'));
  const a = nav.indexOf('#g-rel'), b = nav.indexOf('#g-art'), c = nav.indexOf('#g-bk');
  ok(a >= 0 && b > a && c > b, '侧栏顺序应为 关注关系 → 发帖工具 → 媒体备份（v1.9.119 关系手帐并入关注关系组）');
  ok(nav.includes('<i>✍️</i>发帖工具'), '侧栏文案缺失'); // v1.9.119 组名改为发帖工具
});
t('新组 g-art 存在且带标题', () => {
  const g = groupSlice('g-art', 'g-bk');
  ok(g.includes('<h2>发帖工具</h2>'), '缺组标题（v1.9.119 组名改为发帖工具）');
});
t('四个 art 控件都在 g-art 内', () => {
  const g = groupSlice('g-art', 'g-bk');
  ['artEnabled', 'artUrl', 'artImages', 'artCover'].forEach((id) => ok(g.includes('id="' + id + '"'), 'g-art 缺 #' + id));
});
t('时间线组内不再有 art 控件', () => {
  const g = groupSlice('g-tl', 'g-rank');
  ['artEnabled', 'artUrl', 'artImages', 'artCover'].forEach((id) => ok(!g.includes('id="' + id + '"'), 'g-tl 仍含 #' + id));
});
t('art 控件全页各只有一个', () => {
  ['artEnabled', 'artUrl', 'artImages', 'artCover'].forEach((id) => {
    ok(html.split('id="' + id + '"').length - 1 === 1, '#' + id + ' 数量不对');
  });
});
t('GROUP_NAMES 顺序与侧栏一致', () => {
  const js = R('src/options.js');
  const m = js.match(/const GROUP_NAMES = \[([^\]]+)\]/);
  ok(m, '缺 GROUP_NAMES');
  const names = m[1].split(',').map((x) => x.trim().replace(/'/g, ''));
  const nav = html.slice(html.indexOf('<nav id="nav">'), html.indexOf('</nav>'));
  const linkTexts = [...nav.matchAll(/<a href="#[^"]+"[^>]*>(?:<i>[^<]*<\/i>)?([^<]+)<\/a>/g)].map((x) => x[1].trim());
  ok(names.length === linkTexts.length, '名单数 ' + names.length + ' ≠ 侧栏数 ' + linkTexts.length);
  names.forEach((n, i) => ok(n === linkTexts[i], '第 ' + i + ' 位不一致：' + n + ' vs ' + linkTexts[i]));
});

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
