/* v1.9.54 回归测试：X 榜单四个页签图标统一 + 「海外」改名「海外榜」
 *  覆盖：真执行 tabsNode 渲染（图标 span / 名称 / 选中态 / 关闭海外页签）、
 *        配置数组求值、CSS 图标样式与窄栏适配、全库文案与版本文档同步。
 *  跑法：node tests/x-rank-popup-options-regression.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');

const manifest = JSON.parse(read('manifest.json'));
const rankJs = read('src/x-rank.js');
const rankCss = read('src/x-rank.css');
const popupJs = read('src/popup.js');
const popupHtml = read('src/popup.html');
const optionsHtml = read('src/options.html');
const README = read('README.md');
const CHANGELOG = read('CHANGELOG.md');
const STORE = read('LISTING.md');

let pass = 0, fail = 0;
const queue = [];
let running = false;
function t(name, fn) {
  queue.push([name, fn]);
  if (!running) { running = true; runQueue(); }
}
function runQueue() {
  if (!queue.length) {
    console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
    if (fail) process.exitCode = 1;
    return;
  }
  const [name, fn] = queue.shift();
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + (e && e.message)); }
  setImmediate(runQueue);
}
function t2(name, fn) { return t(name, fn); }

/* ---------- 1. 页签配置数组（从源码抽出真求值） ---------- */
function tabConfig() {
  const m = rankJs.match(/var tabList = (\[[\s\S]*?\]);\s*if \(showGlobal\) tabList\.push\((\[[^\]]*\])\);/);
  assert.ok(m, '找不到 tabList 定义');
  const ctx = {};
  vm.createContext(ctx);
  ctx.t = ctx.t || ((s) => s); ctx.MC = ctx.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
  vm.runInContext('var tabList = ' + m[1] + '; tabList.push(' + m[2] + '); globalThis.__list = tabList;', ctx);
  return ctx.__list;
}

t2('四个页签都带独立 emoji 图标与「榜」字结尾', () => {
  const list = tabConfig();
  assert.strictEqual(list.length, 4);
  assert.strictEqual(JSON.stringify(list.map((r) => r[0])),
    JSON.stringify(['words', 'rate', 'views', 'global']));
  assert.strictEqual(JSON.stringify(list.map((r) => r[2])),
    JSON.stringify(['话题榜', '增速榜', '热贴榜', '海外榜']));
  list.forEach((r) => {
    assert.strictEqual(r.length, 3, '页签配置必须是 [key, icon, label]');
    assert.ok(/[^\u0000-\u007F]/.test(r[1]), '图标不是 emoji：' + r[1]);
    assert.ok(/榜$/.test(r[2]), '名称未以「榜」结尾：' + r[2]);
  });
  assert.strictEqual(new Set(list.map((r) => r[1])).size, 4, '四个图标应各不相同');
});

t2('图标沿用海外页签的 🌍，前三榜用同类语义图标', () => {
  const list = tabConfig();
  assert.strictEqual(list[3][1], '🌍');
  assert.strictEqual(list[0][1], '💬');
  assert.strictEqual(list[1][1], '📈');
  assert.strictEqual(list[2][1], '🔥');
});

/* ---------- 2. 真执行 tabsNode：mock DOM 渲染 ---------- */
function mockNode(tag, cls, text) {
  const n = {
    tagName: tag, className: cls || '', textContent: text == null ? '' : String(text),
    children: [], attrs: {},
    setAttribute(k, v) { this.attrs[k] = String(v); },
    append() {
      for (let i = 0; i < arguments.length; i++) {
        const c = arguments[i];
        this.children.push(c);
        this.textContent += c.textContent || '';
      }
    }
  };
  return n;
}
function renderTabs(tab, showGlobal) {
  const seg = rankJs.slice(rankJs.indexOf('  function tabsNode()'), rankJs.indexOf('  function filtersNode()'));
  assert.ok(seg.indexOf('tabList.push') > 0, '未切出 tabsNode 完整函数体');
  const ctx = {
    tab, showGlobal,
    el: (tag, cls, text) => mockNode(tag, cls, text),
    button: (cls, action, text, attrs) => {
      const b = mockNode('button', cls, text);
      b.type = 'button';
      b.setAttribute('data-xr-action', action);
      Object.keys(attrs || {}).forEach((k) => b.setAttribute('data-xr-' + k, String(attrs[k])));
      return b;
    },
    console
  };
  vm.createContext(ctx);
  ctx.t = ctx.t || ((s) => s); ctx.MC = ctx.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
  vm.runInContext(seg + '\nglobalThis.__wrap = tabsNode();', ctx);
  return ctx.__wrap;
}

t2('真渲染：每个页签按钮含图标 span + 名称 span，文本为图标与名称拼接', () => {
  const wrap = renderTabs('words', true);
  assert.strictEqual(wrap.className, 'xrk-tabs');
  assert.strictEqual(wrap.children.length, 4);
  const labels = ['话题榜', '增速榜', '热贴榜', '海外榜'];
  const icons = ['💬', '📈', '🔥', '🌍'];
  wrap.children.forEach((b, i) => {
    assert.strictEqual(b.tagName, 'button');
    assert.strictEqual(b.attrs['data-xr-action'], 'tab');
    assert.strictEqual(b.attrs['data-xr-tab'], ['words', 'rate', 'views', 'global'][i]);
    assert.strictEqual(b.children.length, 2, '按钮应只有图标与名称两个 span');
    assert.strictEqual(b.children[0].className, 'xrk-tab-ic');
    assert.strictEqual(b.children[0].textContent, icons[i]);
    assert.strictEqual(b.children[1].textContent, labels[i]);
    assert.strictEqual(b.textContent, icons[i] + labels[i]);
  });
});

t2('真渲染：选中态与 aria-selected 正确，关闭海外页签后只剩三榜', () => {
  const wrap = renderTabs('global', true);
  assert.ok(wrap.children[3].className.indexOf('is-active') >= 0);
  assert.strictEqual(wrap.children[3].attrs['aria-selected'], 'true');
  assert.strictEqual(wrap.children[0].attrs['aria-selected'], 'false');
  const noGlobal = renderTabs('words', false);
  assert.strictEqual(noGlobal.children.length, 3);
  assert.strictEqual(noGlobal.children[2].textContent, '🔥热贴榜');
});

t2('按钮文本参数为空，图标不会被粗体页签样式直接包裹', () => {
  assert.ok(rankJs.indexOf("'tab', '', { tab: row[0] }") >= 0,
    '页签按钮应把图标与名称作为子节点追加，而不是一整个字符串');
});

/* ---------- 3. 样式：图标独立控制 + 窄栏不挤压 ---------- */
t2('CSS：图标 span 独立字号/字重/间距，页签区收窄防换行', () => {
  ['.xrk-tab-ic', 'font-size: 12px', 'font-weight: 400', 'margin-right: 3px']
    .forEach((k) => assert.ok(rankCss.indexOf(k) >= 0, 'CSS 缺 ' + k));
  assert.ok(/\.xrk-tabs\s*\{[^}]*padding:\s*0 6px 8px/.test(rankCss), '页签左右内边距未收窄');
  assert.ok(/\.xrk-tab\s*\{[^}]*font-size:\s*12px/.test(rankCss), '页签字号未收窄');
  assert.ok(/\.xrk-tab\s*\{[^}]*white-space:\s*nowrap/.test(rankCss), '页签必须禁止换行');
});

/* ---------- 4. 文案统一与版本同步 ---------- */
t2('全库不再出现旧文案「🌍 海外」，新文案「🌍 海外榜」到位', () => {
  const scanned = ['src/x-rank.js', 'src/options.html', 'src/popup.js', 'src/settings.js',
    'README.md', 'CHANGELOG.md', 'LISTING.md'].map((f) => [f, read(f)]);
  scanned.forEach(([f, txt]) => assert.ok(txt.indexOf('「🌍 海外」') < 0, f + ' 仍有旧文案'));
  assert.ok(rankJs.indexOf("'海外榜'") >= 0);
  assert.ok(optionsHtml.indexOf('「🌍 海外榜」页签') >= 0);
  assert.ok(STORE.indexOf('「🌍 海外榜」') >= 0);
  assert.ok(popupHtml.indexOf('🌍 海外榜') >= 0, '弹窗快捷开关说明未同步');
});

t2('版本 v1.9.71：manifest / CHANGELOG 首项 / 弹窗更新说明 / README / STORE 包名', () => {
  const V = manifest.version;
  assert.ok(/^\d+\.\d+\.\d+$/.test(V), '版本号格式不对');
  const heads = CHANGELOG.match(/^## v\d+\.\d+\.\d+/gm) || [];
  assert.strictEqual(heads[0], '## v' + V);
  assert.ok(popupJs.indexOf("'v" + V + "'") >= 0, '弹窗更新说明缺少当前版本');
  assert.ok(popupJs.indexOf("'v" + V + "'") >= 0, '弹窗更新说明缺少当前版本');
  assert.ok(README.indexOf('**当前版本 v' + V + '**') >= 0);
  assert.ok(README.indexOf('页签图标统一（v1.9.54）') >= 0);
  assert.ok(STORE.indexOf('x-helper-v' + V + '.zip') >= 0);
  assert.ok(STORE.indexOf('x-helper-v' + V + '.zip') >= 0);
});

t2('纯 UI 改动：数据源与权限不动（v1.9.56 起内容脚本增至 4 段，新增推文翻译）', () => {
  assert.strictEqual(manifest.content_scripts.length, 6); // 现行 6 段（第五轮 B 新增 document_end 面板段）
  assert.ok(rankJs.indexOf("global: 'https://xbangdan.com/global/'") >= 0);
  assert.ok(rankJs.indexOf('🌍 海外') < 0, '组件里仍有旧的拼接文案');
  assert.ok(rankCss.indexOf('.xrk-global-zh') >= 0, '海外榜机翻样式被误删');
});
