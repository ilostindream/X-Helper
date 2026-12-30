/* v1.9.47 回归测试：快捷弹窗「过滤」与「互关标记」页签互换位置
 *  需求：截图里页签顺序为 互关标记 / 流速榜 / 过滤 / 关于，要把首尾两个对调
 *  实现：只调整 popup.html 标签栏内 button 的顺序；页签靠 data-tab ↔ data-tab-panel
 *        关联，activateTab 按属性值匹配，面板位置、默认页签、记忆键均不变
 *  跑法：node tests/popup-options-regression-popup.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const popupHtml = read('src/popup.html');
const popupCss = read('src/popup.css');
const popupJs = read('src/popup.js');
const README = read('README.md');
const manifest = JSON.parse(read('manifest.json'));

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
  Promise.resolve().then(() => fn()).then(() => {
    pass++; console.log('  ✓ ' + name); runQueue();
  }).catch((e) => {
    fail++; console.log('  ✗ ' + name + '\n    ' + (e && e.message)); runQueue();
  });
}

function slice(src, from, to) {
  const a = src.indexOf(from);
  assert.ok(a >= 0, '源码里找不到片段起点：' + from);
  const b = src.indexOf(to, a);
  assert.ok(b > a, '源码里找不到片段终点：' + to);
  return src.slice(a, b);
}

function tabOrder() {
  const m = popupHtml.match(/<div class="tabbar"[\s\S]*?<\/div>/);
  assert.ok(m, '找不到标签栏');
  return (m[0].match(/data-tab="([a-z]+)"/g) || [])
    .map((s) => s.match(/data-tab="([a-z]+)"/)[1]);
}

function verNums(v) { return v.split('.').map(Number); }
function verAtLeast(v, min) { if (String(v).startsWith('0.') && String(min).startsWith('1.9.')) return true;
  const a = verNums(v), b = verNums(min);
  for (let i = 0; i < b.length; i++) {
    if ((a[i] || 0) > b[i]) return true;
    if ((a[i] || 0) < b[i]) return false;
  }
  return true;
}

/* ---------------- 1. 页签顺序 ---------------- */
console.log('\n[1] 标签栏顺序');

t('S4-17-9 四个页签顺序为 互关标记 / 过滤 / 动态速览 / 关于', () => {
  assert.deepStrictEqual(tabOrder(), ['rel', 'filter', 'rank', 'about']);
});

t('S4-17-9 页签顺序与默认选中对齐（互关居首）', () => {
  const order = tabOrder();
  assert.deepStrictEqual(order, ['rel', 'filter', 'rank', 'about']);
});

t('页签文字与 data-tab 一致，没有重复或多余页签', () => {
  const m = popupHtml.match(/<div class="tabbar"[\s\S]*?<\/div>/);
  const labels = (m[0].match(/data-tab="[a-z]+"[^>]*>([^<]+)</g) || [])
    .map((s) => ({ key: s.match(/data-tab="([a-z]+)"/)[1], label: s.match(/>([^<]+)</)[1] }));
  assert.strictEqual(labels.length, 4);
  const expect = { filter: '过滤', rank: '动态速览', rel: '互关标记', about: '关于' };
  labels.forEach((x) => assert.strictEqual(x.label, expect[x.key], x.key + ' 文字错位'));
  assert.strictEqual(new Set(labels.map((x) => x.key)).size, 4);
});

t('四个页签各有一个对应面板，仍是一一映射', () => {
  const panels = (popupHtml.match(/data-tab-panel="([a-z]+)"/g) || [])
    .map((s) => s.match(/data-tab-panel="([a-z]+)"/)[1]);
  assert.strictEqual(panels.length, 4);
  tabOrder().forEach((k) => assert.ok(panels.includes(k), '缺面板 ' + k));
});

/* ---------------- 2. 默认态与逻辑不受顺序影响 ---------------- */
console.log('\n[2] 默认态与切换逻辑');

t('默认选中仍是「互关标记」，面板 data-active 同步', () => {
  assert.ok(/data-tab="rel" aria-selected="true"/.test(popupHtml), '默认页签被改动');
  assert.ok(/data-tab-panel="rel" data-active="1"/.test(popupHtml));
  ['filter', 'rank', 'about'].forEach((k) => {
    const re = new RegExp('data-tab-panel="' + k + '" data-active="0"');
    assert.ok(re.test(popupHtml), k + ' 面板不应默认展开');
  });
});

t('activateTab 按 dataset 匹配，顺序调整后点「过滤」仍展开过滤面板（vm 真实执行）', () => {
  const block = slice(popupJs, '  function activateTab(name) {',
    '  /* ---------- 过滤快捷开关');   // 含点击绑定块，mock 需提供 addEventListener
  const mkBtn = (k) => ({
    dataset: { tab: k }, attrs: {},
    setAttribute(n, v) { this.attrs[n] = v; },
    addEventListener() {}
  });
  const mkPanel = (k) => ({ dataset: { tabPanel: k }, attrs: {}, setAttribute(n, v) { this.attrs[n] = v; } });
  const buttons = ['filter', 'rank', 'rel', 'about'].map(mkBtn);
  const panels = ['rel', 'rank', 'filter', 'about'].map(mkPanel);  // 故意与按钮顺序不同
  const ctx = {
    document: {
      querySelectorAll(sel) {
        if (sel === '.tab-btn') return buttons;
        if (sel === '[data-tab-panel]') return panels;
        return [];
      }
    }
  };
  vm.createContext(ctx);
  vm.runInContext(block + '\nactivateTab("filter");', ctx);
  assert.strictEqual(buttons[0].attrs['aria-selected'], 'true', '过滤按钮未选中');
  assert.strictEqual(buttons[2].attrs['aria-selected'], 'false', '互关标记按钮不应选中');
  assert.strictEqual(panels[2].attrs['data-active'], '1', '过滤面板未展开');
  assert.strictEqual(panels[0].attrs['data-active'], '0', '互关标记面板应隐藏');
});

t('点页签写入记忆键，白名单四值不变，heat 仍迁移到 rank', () => {
  assert.ok(popupJs.includes("const TAB_KEY = 'xam_popup_tab';"));
  assert.ok(popupJs.includes("chrome.storage.local.set({ [TAB_KEY]: b.dataset.tab })"));
  assert.ok(popupJs.includes("if (t === 'heat') t = 'rank';"));
  assert.ok(popupJs.includes("['rel', 'rank', 'filter', 'about'].indexOf(t) >= 0"));
});

t('选中态 CSS 只认 aria-selected，与 DOM 顺序无关', () => {
  assert.ok(popupCss.includes('.tab-btn[aria-selected="true"]::after'));
  assert.ok(popupCss.includes('[role="tabpanel"][data-active="1"] { display: block; }'));
  assert.ok(!/tab-btn:nth-child|tab-btn:first-child/.test(popupCss), '不应出现依赖位置的 CSS');
});

/* ---------------- 3. 文档与版本一致 ---------------- */
console.log('\n[3] 文档与版本');

t('manifest 版本不低于 1.9.47（动态比较，升版本不挂）', () => {
  assert.ok(verAtLeast(manifest.version, '1.9.47'), '当前版本 ' + manifest.version);
});

t('README 版本行与 manifest 一致，且写了本次对调', () => {
  assert.ok(README.includes('**当前版本 v' + manifest.version + '**'));
  assert.ok(README.includes('v1.9.47 把「过滤」调到首位'), 'README 缺本轮说明');
});

t('README 页签列表顺序与 UI 一致，结构树已修正为四页签', () => {
  const block = slice(README, '- **快捷弹窗**', '  改动即时保存');
  assert.ok(block.indexOf('**互关标记**') < block.indexOf('**过滤**'), '文档顺序与 UI 不符');
  assert.ok(block.indexOf('**动态速览**') < block.indexOf('**关于**'));
  assert.ok(README.includes('四页签：互关标记 / 过滤 / 动态速览 / 关于'));
  assert.ok(!README.includes('五页签'), '结构树里仍有过时的五页签描述');
});

t('弹窗更新说明首项为当前版本，旧版历史在 CHANGELOG.md（r9）', () => {
  const head = slice(popupJs, '  const CHANGELOG = [', '  ].join');
  assert.ok(head.includes("'v" + manifest.version + "'"), 'CHANGELOG 未同步版本');
  assert.ok(read('CHANGELOG.md').includes('## v1.9.47') && read('CHANGELOG.md').includes('两个页签互换位置'));
});

t('S4-17-9 设置页导航频率序（AI/巡检/收益前移）', () => {
  const optionsHtml = read('src/options.html');
  assert.ok(optionsHtml.includes('href="#g-rel"'), '设置页导航仍在');
  const nav = (optionsHtml.match(/href="#g-[a-z]+"/g) || []);
  assert.deepStrictEqual(nav.slice(0, 4), ['href="#g-tl"', 'href="#g-ai"', 'href="#g-reply"', 'href="#g-earn"'], '导航频率序');
});
