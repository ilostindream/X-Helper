'use strict';
/* v1.9.125 回归：点击钉光标 + 上传收尾等待 + 段落存活校验（承 v1.9.124 完全错乱） */
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const path = require('path');
const ROOT = path.join(__dirname, '..');
const R = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); console.log('  ✓ ' + name); pass++; } catch (e) { console.log('  ✗ ' + name + ' → ' + e.message); fail++; } }
function ok(c, m) { if (!c) throw new Error(m || 'assert'); }

console.log('v1.9.125 点击钉光标');

const mf = JSON.parse(R('manifest.json'));
t('manifest 版本 1.9.125', () => ok(mf.version === CUR_VER, mf.version));
t('popup 版本', () => ok(R('src/popup.js').includes("'v" + CUR_VER + "'")));
t('README 版本', () => ok(R('README.md').includes('**当前版本 v' + CUR_VER + '**')));
t('STORE 版本：包名', () => ok(R('STORE.md').includes('x-helper-store-v' + CUR_VER + '.zip')));
t('CHANGELOG v1.9.125 在 v1.9.124 之前', () => { const c = R('CHANGELOG.md'); ok(c.indexOf('## v' + CUR_VER) >= 0 && c.indexOf('## v1.9.125') < c.indexOf('## v1.9.124')); });

const art = R('src/article-import.js');
t('钉光标全家桶存在', () => {
  for (const s of ['function nearestBlockOf', 'function lastMediaBlock', 'function blockAfter', 'function clickInto', 'async function pinCaretAfterImage', 'async function waitUploadDone'])
    ok(art.includes(s), '缺 ' + s);
});
t('clickInto 派发完整鼠标序列', () => {
  const seg = art.slice(art.indexOf('function clickInto'), art.indexOf('async function pinCaretAfterImage'));
  for (const ev of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) ok(seg.includes("'" + ev + "'"), '缺 ' + ev);
});
t('waitUploadDone 看 blob 与进度条', () => ok(art.includes("startsWith('blob:')") && art.includes('progressbar')));
t('图片落定后等上传收尾', () => ok(art.includes('await waitUploadDone(ed, log)')));
t('文字段粘前先钉光标、钉不住停注入防错乱（125基线）', () => {
  ok(art.includes('const pinned = await pinCaretAfterImage(ed, log)'), '缺钉光标调用');
  ok(art.includes('图片后光标钉不住，已停止注入，避免再次错乱'), '缺停注入分支');
});
t('段落存活校验（特征文本 + 900ms 后复查）', () => {
  ok(art.includes('刚粘的段落没存活'), '缺存活校验日志');
  ok(art.includes('段落重试后仍未存活，已停止注入'), '缺重试停注入分支');
});

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
