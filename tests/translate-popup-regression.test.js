/* v1.9.58 回归测试：profile 页 bio 翻译
 *  需求：个人 profile 页 bio（data-testid="UserDescription"）下加「🌐 译」按钮，
 *        复用推文翻译的引擎 / 缓存 / 译文块，不重复造轮子。
 *  覆盖：bio 挂载与切换用户重建、缓存 key、doTranslate 重构（__xamGetText 解耦）、
 *        bioHandle 路径判定（真执行）、scan 接入、版本同步。
 *  跑法：node tests/translate-popup-regression.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');

const manifest = JSON.parse(read('manifest.json'));
const tr = read('src/translate.js');
const README = read('README.md');
const CHANGELOG = read('CHANGELOG.md');
const STORE = read('LISTING.md');
const popupJs = read('src/popup.js');

let pass = 0, fail = 0;
const queue = [];
let running = false;
function t(name, fn) { queue.push([name, fn]); if (!running) { running = true; runQueue(); } }
function runQueue() {
  if (!queue.length) {
    console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
    if (fail) process.exitCode = 1;
    return;
  }
  const [name, fn] = queue.shift();
  Promise.resolve().then(fn).then(
    () => { pass++; console.log('  ✓ ' + name); },
    (e) => { fail++; console.log('  ✗ ' + name + '\n    ' + (e && e.message ? e.message : e)); }
  ).then(runQueue);
}

/* ---------- ① bio 挂载块 ---------- */

t('bio 挂载块齐全：UserDescription 定位 + ensureBioWrap + bioHandle + bioTextOf', () => {
  for (const k of ['function ensureBioWrap()', 'function bioHandle()', 'function bioTextOf(',
    'data-testid="UserDescription"']) {
    assert.ok(tr.indexOf(k) >= 0, '缺：' + k);
  }
});

t('bio 缓存 key 为 bio:<handle>，译文块带 data-tr-type="bio"', () => {
  assert.ok(tr.indexOf("'bio:' + handle") >= 0, '缓存 key 缺 bio: 前缀');
  assert.ok(tr.indexOf('data-tr-type', ) >= 0, '缺 bio 类型标记');
  assert.ok(tr.indexOf("setAttribute('data-tr-type', 'bio')") >= 0);
});

t('切换用户自动重建：data-tr-id 对不上就 remove', () => {
  const seg = tr.slice(tr.indexOf('function ensureBioWrap()'), tr.indexOf('/* ---------- 扫描循环'));
  assert.ok(seg.indexOf("existing.getAttribute('data-tr-id') === id") >= 0, '缺 id 校验');
  assert.ok(seg.indexOf('existing.remove()') >= 0, '缺重建');
  assert.ok(seg.indexOf("nextElementSibling") >= 0, 'bio 块应挂在 bio 元素后面');
});

t('无 bio 的 profile 清掉残留 bio 块', () => {
  const seg = tr.slice(tr.indexOf('function ensureBioWrap()'), tr.indexOf('/* ---------- 扫描循环'));
  assert.ok(seg.indexOf("data-tr-type=\"bio\"'") >= 0 || seg.indexOf("data-tr-type='bio'") >= 0 ||
    /querySelector\('\.xam-tr-wrap\[data-tr-type="bio"\]'\)/.test(seg), '缺残留清理');
  assert.ok(seg.indexOf('if (!el)') >= 0, '缺无 bio 分支');
});

t('bio 预判用 textContent（零 reflow），点击时才读 innerText', () => {
  const seg = tr.slice(tr.indexOf('function ensureBioWrap()'), tr.indexOf('/* ---------- 扫描循环'));
  assert.ok(seg.indexOf('el.textContent') >= 0, '挂载预判未用 textContent');
  const tseg = tr.slice(tr.indexOf('function bioTextOf('), tr.indexOf('function ensureBioWrap()'));
  assert.ok(tseg.indexOf('innerText') >= 0, 'bioTextOf 应读 innerText');
});

/* ---------- ② bioHandle 路径判定（真执行） ---------- */

const segStart = tr.indexOf('function bioHandle()');
const segEnd = tr.indexOf('function bioTextOf(');
const ctx = { location: { pathname: '/' } };
vm.createContext(ctx);
vm.runInContext(tr.slice(segStart, segEnd) + '\n;globalThis.__bh = bioHandle;', ctx);

t('bioHandle：正常用户页返回 handle', () => {
  ctx.location.pathname = '/viewsolf';
  assert.strictEqual(ctx.__bh(), 'viewsolf');
  ctx.location.pathname = '/viewsolf/with_replies';
  assert.strictEqual(ctx.__bh(), 'viewsolf');
});

t('bioHandle：非 profile 路径返回 null（不误挂）', () => {
  for (const p of ['/home', '/i/flow', '/compose/post', '/explore', '/notifications',
    '/messages', '/settings', '/search', '/intent/user', '/status/123456', '/', '/']) {
    ctx.location.pathname = p;
    assert.strictEqual(ctx.__bh(), null, '路径 ' + p + ' 不应判为 profile');
  }
});

/* ---------- ③ doTranslate 重构：与容器解耦 ---------- */

t('buildWrap(id) 不再依赖 article，文本读取闭包化为 __xamGetText', () => {
  assert.ok(tr.indexOf('function buildWrap(id)') >= 0, 'buildWrap 签名应只有 id');
  assert.ok(tr.indexOf('wrap.__xamGetText = () => textOf(art)') >= 0, '推文侧缺 getText 闭包');
  assert.ok(tr.indexOf('wrap.__xamGetText = () => bioTextOf(el)') >= 0, 'bio 侧缺 getText 闭包');
  assert.ok(tr.indexOf('function doTranslate(wrap)') >= 0, 'doTranslate 应只收 wrap');
  assert.ok(tr.indexOf('function bindBodyOps(wrap)') >= 0, 'bindBodyOps 应只收 wrap');
  assert.ok(tr.indexOf('doTranslate(art, wrap)') === -1, '旧的双参调用残留');
  assert.ok(tr.indexOf('bindBodyOps(wrap, art)') === -1, '旧的双参绑定残留');
});

t('重译走 __xamGetText（bio 与推文都能正确重译）', () => {
  const seg = tr.slice(tr.indexOf('function bindBodyOps(wrap)'), tr.indexOf('function ensureWrap(art)'));
  assert.ok(seg.indexOf('doTranslate(wrap)') >= 0, '重译未走统一入口');
});

t('空文本提示区分 bio 与推文', () => {
  assert.ok(tr.indexOf('没取到 bio 内容') >= 0, '缺 bio 空文案');
  assert.ok(tr.indexOf('没取到正文，可能这条推文只有图片/视频') >= 0, '推文文案丢失');
});

/* ---------- ④ 扫描接入 ---------- */

t('scan() 已接入 ensureBioWrap（bio 随既有扫描循环自动挂载）', () => {
  const seg = tr.slice(tr.indexOf('function scan('), tr.indexOf('function scheduleScan(')); // S5-03 scan 已带 dirty 参数
  assert.ok(seg.indexOf('ensureBioWrap()') >= 0, 'scan 未调用 ensureBioWrap');
});

t('removeAll / 关开关仍覆盖 bio 块（共用 .xam-tr-wrap 类名）', () => {
  const seg = tr.slice(tr.indexOf('function removeAll()'), tr.indexOf('/* ---------- 初始化'));
  assert.ok(seg.indexOf("'.xam-tr-wrap'") >= 0, 'removeAll 未按类名清理');
  assert.ok(tr.indexOf("wrap.className = 'xam-tr-wrap'") >= 0);
});

/* ---------- ⑤ 版本与文档同步 ---------- */

t('版本同步：manifest / CHANGELOG / 弹窗 / README / STORE 全部一致（相对定位）', () => {
  const V = manifest.version;
  assert.ok(/^\d+\.\d+\.\d+$/.test(V), '版本号格式不对');
  const heads = CHANGELOG.match(/^## v\d+\.\d+\.\d+/gm) || [];
  assert.strictEqual(heads[0], '## v' + V);
  assert.ok(CHANGELOG.indexOf('bio 支持翻译') >= 0, 'CHANGELOG 缺 bio 说明');
  assert.ok(popupJs.indexOf("'v" + V + "'") >= 0, '弹窗更新说明缺少当前版本');
  assert.ok(popupJs.indexOf("'v" + V + "'") >= 0, '弹窗更新说明缺少当前版本');
  assert.ok(README.indexOf('**当前版本 v' + V + '**') >= 0);
  assert.ok(README.indexOf('bio 翻译（v1.9.58）') >= 0, 'README 缺 bio 条目');
  assert.ok(STORE.indexOf('x-helper-v' + V + '.zip') >= 0);
  assert.ok(STORE.indexOf('x-helper-v' + V + '.zip') >= 0);
});

t('未越界：translate.js 已注入且无 downloads 权限（S5-03 段数/权限精确集另有守卫）', () => {
  assert.ok(manifest.content_scripts.some((c) => (c.js || []).includes('src/translate.js')));
  assert.ok(!manifest.permissions.includes('downloads'), '不应含 downloads'); // 精确集见 permissions.test.js
});
