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
t('STORE 版本：包名', () => ok(R('LISTING.md').includes('x-helper-v' + CUR_VER + '.zip')));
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

/* 2026-12-29 No.14 第 5 图钉光标三连失败回归：目标块选到图注、
 * 点击不滚动坐标钳制、三次同一动作。假 DOM 真执行目标选择逻辑。 */
t('钉光标目标选择跳过图注块（figure 与同容器两种结构）', () => {
  const seg = art.slice(art.indexOf('function mediaRootOf'), art.indexOf('async function waitUploadDone'));
  class El {
    constructor(tag, text) {
      this.tagName = tag.toUpperCase(); this.children = []; this.parentElement = null;
      this._text = text || ''; this.isContentEditable = true;
    }
    append(...kids) { for (const k of kids) { k.parentElement = this; this.children.push(k); } return this; }
    get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
    contains(el) { for (let n = el; n; n = n.parentElement) if (n === this) return true; return false; }
    closest(sel) { for (let n = this; n; n = n.parentElement) if (n.tagName === sel.toUpperCase()) return n; return null; }
    querySelectorAll(sel) {
      const tags = sel.split(',').map((s) => s.trim().toUpperCase());
      const out = [];
      const walk = (n) => { for (const c of n.children) { if (tags.includes(c.tagName)) out.push(c); walk(c); } };
      walk(this); return out;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    getBoundingClientRect() { return { height: 20, top: 0, left: 0, width: 100 }; }
  }
  const api = new Function(seg + '\nreturn { mediaRootOf, blockAfter };')();
  // 场景一：figure 包图+图注，其后空段
  const ed1 = new El('div');
  const media1 = new El('div').append(new El('img'));
  const fig = new El('figure').append(media1, new El('figcaption', '号码已分配，状态激活中'));
  const empty1 = new El('p');
  ed1.append(new El('p', '金额对上了再绑卡'), fig, empty1, new El('p', '后来号码进到列表里'));
  const root1 = api.mediaRootOf(ed1, media1);
  ok(root1 === fig, '媒体根应爬到 figure');
  ok(api.blockAfter(ed1, root1) === empty1, '目标应是图后空段而非图注');
  // 场景二：容器 div 包图+图注 div+空段
  const ed2 = new El('div');
  const media2 = new El('div').append(new El('img'));
  const empty2 = new El('p');
  const wrap = new El('div').append(media2, new El('div', '号码已分配，状态激活中，号码已打码'), empty2);
  ed2.append(new El('p', '金额对上了再绑卡'), wrap, new El('p', '后来号码进到列表里'));
  const root2 = api.mediaRootOf(ed2, media2);
  ok(api.blockAfter(ed2, root2) === empty2, '同容器图注 div 应被跳过');
});
t('clickInto 先滚动到视口内再取坐标', () => {
  const seg = art.slice(art.indexOf('function clickInto'), art.indexOf('function selectionIntoBlock'));
  ok(seg.indexOf('scrollIntoView') >= 0 && seg.indexOf('scrollIntoView') < seg.indexOf('getBoundingClientRect'), '缺滚动');
});
t('钉光标三轮换招 + 稳定复验 + 图注不算成功', () => {
  const seg = art.slice(art.indexOf('async function pinCaretAfterImage'), art.indexOf('/* v1.9.124'));
  ok(seg.includes('selectionIntoBlock(ed, target)'), '第二轮缺选区直设');
  ok(seg.includes('root.contains(selBlk)'), '图注内光标应判失败');
  ok(seg.includes('await wait(400)'), '缺稳定复验');
  ok(seg.includes('目标块 = '), '失败日志缺目标块诊断');
});

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
