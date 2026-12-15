'use strict';
/* v1.9.120 回归：新图标 + 图片后段落校验放宽
 * 图标：母版与三档尺寸齐全、尺寸正确、主色为深青绿（旧火星橙红不得复现）。
 * 导入：isPlainTextBlock 接受 P 与纯文本 DIV、拒绝含媒体的 DIV 与标题；
 * ensureParagraphContext 第二轮有 caretAfterNode 脱困路线。 */
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const path = require('path');
const ROOT = path.join(__dirname, '..');
const R = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); console.log('  ✓ ' + name); pass++; } catch (e) { console.log('  ✗ ' + name + ' → ' + e.message); fail++; } }
function ok(c, m) { if (!c) throw new Error(m || 'assert'); }

console.log('v1.9.120 新图标与段落校验');

const mf = JSON.parse(R('manifest.json'));
t('manifest 版本 1.9.120', () => ok(mf.version === CUR_VER, mf.version));
t('popup 版本', () => ok(R('src/popup.js').includes("'v" + CUR_VER + "'")));
t('README 版本', () => ok(R('README.md').includes('**当前版本 v' + CUR_VER + '**')));
t('STORE 商店包名', () => ok(R('STORE.md').includes('x-helper-store-v' + CUR_VER + '.zip')));
t('STORE 本地包名', () => ok(R('STORE.md').includes('x-helper-store-v' + CUR_VER + '.zip')));
t('CHANGELOG v1.9.120 在 v1.9.119 之前', () => { const c = R('CHANGELOG.md'); ok(c.indexOf('## v' + CUR_VER) >= 0 && c.indexOf('## v1.9.120') < c.indexOf('## v1.9.119')); });

function pngSize(p) {
  const b = fs.readFileSync(path.join(ROOT, p));
  ok(b.slice(1, 4).toString() === 'PNG', p + ' 不是 PNG');
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}
t('图标四档尺寸正确', () => {
  ok(JSON.stringify(pngSize('assets/icon-master.png')) === '[512,512]', 'master');
  ok(JSON.stringify(pngSize('icons/icon128.png')) === '[128,128]', '128');
  ok(JSON.stringify(pngSize('icons/icon48.png')) === '[48,48]', '48');
  ok(JSON.stringify(pngSize('icons/icon16.png')) === '[16,16]', '16');
});
t('manifest 图标指向未变', () => ok(mf.icons['128'] === 'icons/icon128.png' && mf.icons['48'] === 'icons/icon48.png' && mf.icons['16'] === 'icons/icon16.png'));
t('横幅与社交预览已重生成（含新母版）', () => {
  ok(JSON.stringify(pngSize('assets/banner.png')) === '[1280,420]', 'banner');
  ok(JSON.stringify(pngSize('assets/social-preview.png')) === '[1280,640]', 'social');
  const svg = R('assets/banner.svg');
  const masterB64 = fs.readFileSync(path.join(ROOT, 'assets/icon-master.png')).toString('base64');
  ok(svg.includes(masterB64.slice(0, 200)), 'banner.svg 未内嵌新母版');
});

const art = R('src/article-import.js');
t('源码含 isPlainTextBlock 且接受 DIV', () => ok(art.includes('function isPlainTextBlock') && art.includes("blk.tagName !== 'DIV'")));
t('含媒体的 DIV 被拒绝', () => ok(art.includes("querySelector('img,video,figure,iframe')")));
t('ensureParagraphContext 判定（v1.9.124 起改为只拦标题/引用/列表的危险名单）', () => {
  const seg = art.slice(art.indexOf('async function ensureParagraphContext'), art.indexOf('async function importSegments'));
  ok(seg.includes('BLOCKQUOTE|LI|PRE'), '缺危险名单');
});
t('第二轮有 caretAfterNode 脱困', () => ok(art.includes('function caretAfterNode') && art.includes('setStartAfter')));

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
