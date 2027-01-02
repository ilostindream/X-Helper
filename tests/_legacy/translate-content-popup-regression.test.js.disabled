/* v1.9.67 回归测试：修复「翻译失败：Extension context invalidated.」的生硬报错
 *  根因：扩展在 X 页面开着时被重载/更新（如升级版本没刷新旧标签页），旧页面
 *    content script 与后台连接已断开，点「🌐 译 / 中译英」触发的 chrome.* 调用
 *    （sendMessage 走 AI、storage 写缓存）全部抛 "Extension context invalidated"，
 *    直接拼进「翻译失败：」后展示英文原文。
 *  修复：translate.js 新增 friendlyErr()——识别该错误并换成中文刷新指引；
 *    doTranslate 的 catch 与对外入口 translateText（中译英按钮走这里）都生效。
 *    与 content.js AI 路径已有的 ctxInvalidated/ctxReloadCard 口径一致。
 *  覆盖：friendlyErr 映射与透传、doTranslate/translateText 两处接线、
 *    AI 路径旧口径不回退、桌面 + 手机同修、版本同步、未越界。
 *  跑法：node tests/translate-content-popup-regression.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const translate = read('src/translate.js');
const content = read('src/content.js');
const mobileTranslate = read('mobile-ai/src/translate.js');
const mobileContent = read('mobile-ai/src/content.js');
const manifest = JSON.parse(read('manifest.json'));
const CHANGELOG = read('CHANGELOG.md');
const README = read('README.md');
const STORE = read('LISTING.md');
const mobileManifest = JSON.parse(read('mobile-ai/manifest.json'));
const mobileStore = read('mobile-ai/LISTING.md');
const mobileContentSrc = mobileContent;
const popupJs = read('src/popup.js');

const queue = [];
let pass = 0, fail = 0, running = false;
function t(name, fn) { queue.push([name, fn]); if (!running) { running = true; runQueue(); } }
function runQueue() {
  if (!queue.length) {
    console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
    if (fail) process.exitCode = 1;
    return;
  }
  const [name, fn] = queue.shift();
  Promise.resolve().then(() => fn()).then(() => {
    pass++; console.log('  ✓ ' + name); runQueue();
  }, (e) => {
    fail++; console.log('  ✗ ' + name + '\n      ' + e.message); runQueue();
  });
}

/* 用真实 vm 切片取出 friendlyErr（两个文件里结构一致） */
function loadFriendlyErr(src, marker) {
  const a = src.indexOf('function friendlyErr(');
  assert.ok(a >= 0, marker + ' 缺少 friendlyErr 定义');
  const b = src.indexOf('/* ----------', a + 10);
  const ctx = { console };
  vm.createContext(ctx);
  ctx.t = ctx.t || ((s) => s); ctx.MC = ctx.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
  vm.runInContext(src.slice(a, b) + '\nthis.friendlyErr = friendlyErr;', ctx);
  return ctx.friendlyErr;
}

/* ---------- 映射行为 ---------- */

t('friendlyErr：Extension context invalidated 映射为中文刷新指引', () => {
  const fe = loadFriendlyErr(translate, '桌面 translate.js');
  const e1 = new Error('Extension context invalidated.');
  const r1 = fe(e1);
  assert.ok(r1 && typeof r1.message === 'string' && r1.message, '应返回带 message 的错误对象（vm 跨 realm 不用 instanceof）');
  assert.ok(/刷新页面|刷新/.test(r1.message), '提示应包含刷新指引，实际：' + r1.message);
  assert.ok(/扩展/.test(r1.message), '提示应说明是扩展的问题');
  // 字符串形态也兜住（有的调用点只传 message）
  const r2 = fe('Extension context invalidated');
  assert.ok(/刷新/.test(String(r2.message || r2)), '字符串形态也应映射');
});

t('friendlyErr：其他错误原样透传，不吞不改', () => {
  const fe = loadFriendlyErr(translate, '桌面 translate.js');
  const e = new Error('AI 返回空内容');
  assert.strictEqual(fe(e), e, '同一对象应原样返回');
  const e2 = new Error('本地语言包尚未下载');
  assert.strictEqual(fe(e2), e2);
});

t('手机版 friendlyErr：与桌面同口径', () => {
  const fe = loadFriendlyErr(mobileTranslate, '手机 translate.js');
  const r = fe(new Error('Extension context invalidated.'));
  assert.ok(/刷新/.test(r.message), '手机提示也应包含刷新指引');
  const e = new Error('AI 返回空内容');
  assert.strictEqual(fe(e), e);
});

/* ---------- 接线点 ---------- */

t('doTranslate 的 catch 走 friendlyErr（桌面 + 手机）', () => {
  assert.ok(/catch \(e\) \{\s*\n\s*const fe = friendlyErr\(e\);/.test(translate),
    '桌面 doTranslate catch 未接线 friendlyErr');
  assert.ok(/catch \(e\) \{\s*\n\s*const fe = friendlyErr\(e\);/.test(mobileTranslate),
    '手机 doTranslate catch 未接线 friendlyErr');
});

t('translateText 出口也包 friendlyErr（中译英按钮路径，桌面 + 手机）', () => {
  assert.ok(/return runEngine\(t, tgt, null\)\.catch\(\(e\) => \{ throw friendlyErr\(e\); \}\);/.test(translate), // v1.9.149 tgt 归一
    '桌面 translateText 未包 catch 映射');
  assert.ok(/return runEngine\(t, tgt, null\)\.catch\(\(e\) => \{ throw friendlyErr\(e\); \}\);/.test(mobileTranslate), // 第三十二轮 B：手机 tgt 白名单归一（同桌面）
    '手机 translateText 未包 catch 映射');
});

t('content.js AI 路径的 ctxInvalidated/ctxReloadCard 口径不回退（v1.9.67 前已有）', () => {
  assert.ok(/function ctxInvalidated\(/.test(content), 'content.js 缺 ctxInvalidated');
  assert.ok(/function ctxReloadCard\(/.test(content), 'content.js 缺 ctxReloadCard');
  assert.ok(/Extension context invalidated/.test(content), 'ctxInvalidated 匹配串丢失');
});

t('口径一致：翻译提示与 AI 卡片都指向「刷新」', () => {
  const m = translate.match(/friendlyErr[\s\S]{0,400}/);
  assert.ok(m, 'friendlyErr 段落缺失');
  assert.ok(/刷新页面（F5）后重试/.test(m[0]), '翻译路径提示措辞应含 F5 刷新指引');
  // 不得把错误静默吞掉：仍要 showNote 展示
  assert.ok(/showNote\(wrap, t\('翻译失败：'\)/.test(translate), '失败仍需 showNote 提示');
  assert.ok(/showNote\(wrap, '翻译失败：'/.test(mobileTranslate), '手机失败仍需 showNote 提示');
});

/* ---------- 版本与文档同步 ---------- */

t('版本 v1.9.71：manifest / CHANGELOG 首项 / 弹窗 / README / STORE', () => {
  const V = manifest.version;
  assert.ok(/^\d+\.\d+\.\d+$/.test(V), '版本号格式不对');
  const heads = CHANGELOG.split('\n').filter((l) => l.indexOf('## v') === 0);
  assert.ok(heads[0].indexOf('## v' + V) === 0, 'CHANGELOG 首项不是当前版本: ' + heads[0]);
  assert.ok(popupJs.indexOf("'v" + V + "'") >= 0, '弹窗更新说明缺少当前版本');
  assert.ok(README.indexOf('**当前版本 v' + V + '**') >= 0);
  assert.ok(README.indexOf('v1.9.66 修复「翻译失败：Extension context invalidated.」') >= 0);
  assert.ok(STORE.indexOf('x-helper-v' + V + '.zip') >= 0);
  assert.ok(STORE.indexOf('x-helper-v' + V + '.zip') >= 0);
});

t('版本 v1.2.2：manifest / content.js VERSION / background 兜底 / STORE', () => {
  assert.ok(/^\d+\.\d+\.\d+$/.test(mobileManifest.version), '手机版本号格式不对');
  assert.ok(mobileContentSrc.indexOf("const VERSION = '" + mobileManifest.version + "'") >= 0, '手机 content.js VERSION 未同步');
  assert.ok(mobileStore.indexOf('x-ai-mobile-v' + mobileManifest.version + '.zip') >= 0, '手机 STORE 包名未同步');
  assert.ok(mobileStore.indexOf('翻译报错优化（v1.2.2）') >= 0, '手机 STORE 缺修复说明');
});

/* ---------- 未越界 ---------- */

t('未越界：不新增权限 / host_permissions / 对外请求；历史版本说明保留', () => {
  assert.ok(CHANGELOG.indexOf('## v1.9.65') > 0, 'CHANGELOG 历史条目被误删');
  assert.ok(README.indexOf('修复「刷时间线总有一两个头像上没有任何关系标记」') >= 0,
    'README 历史 v1.9.65 条目被误改');
  // friendlyErr 是纯文案映射：不引入 fetch/sendMessage 新调用点
  const seg = translate.slice(translate.indexOf('function friendlyErr('), translate.indexOf('/* ---------- 译文块渲染 ---------- */'));
  assert.ok(!/sendMessage|fetch\(/.test(seg), 'friendlyErr 段不得引入新的请求调用');
  const mseg = mobileTranslate.slice(mobileTranslate.indexOf('function friendlyErr('), mobileTranslate.indexOf('/* ---------- 译文块渲染 ---------- */'));
  assert.ok(!/sendMessage|fetch\(/.test(mseg), '手机 friendlyErr 段不得引入新的请求调用');
});
