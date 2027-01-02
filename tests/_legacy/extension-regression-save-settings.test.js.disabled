/* v1.9.24 回归：弹窗标签页 + 过滤快捷开关
 *  重点验证 saveSettings 的深合并：从弹窗只传 { rateFilter: { on } } 不能把阈值/作用域打回默认
 * 跑法：node tests/extension-regression-save-settings.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const dir = path.join(__dirname, '../src');
const sjs = fs.readFileSync(path.join(dir, 'settings.js'), 'utf8').replace(/\r\n/g, '\n');
const html = fs.readFileSync(path.join(dir, 'popup.html'), 'utf8').replace(/\r\n/g, '\n');
const pjs = fs.readFileSync(path.join(dir, 'popup.js'), 'utf8').replace(/\r\n/g, '\n');
const css = fs.readFileSync(path.join(dir, 'popup.css'), 'utf8').replace(/\r\n/g, '\n');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' → ' + e.message); }
}

// ---- 假的 chrome.storage，用来跑真实的 saveSettings ----
function makeStore() {
  const store = {};
  const chrome = {
    storage: {
      local: {
        get: (keys, cb) => {
          const out = {};
          (Array.isArray(keys) ? keys : [keys]).forEach((k) => { if (k in store) out[k] = store[k]; });
          cb(out);
        },
        set: (obj, cb) => { Object.assign(store, obj); if (cb) cb(); }
      },
      onChanged: { addListener: () => {} }
    }
  };
  const ctx = vm.createContext({ chrome: chrome, window: {}, console: console });
  vm.runInContext(sjs, ctx);
  return { ctx: ctx, store: store, api: ctx.window.XAM.settings };
}
function norm(api, raw) { return api.normSettings(raw); }
function saveSync(api, patch) {
  let out = null;
  api.saveSettings(patch, (n) => { out = n; });
  return out;
}

console.log('v1.9.24 弹窗标签页 + 过滤快捷开关');

const S1 = makeStore();
const base = norm(S1.api, {
  rateFilter: { on: false, shortRate: 1234, shortAbs: 5678, longRate: 999, longAbs: 4321, scopeHome: true },
  contentFilter: { on: false, level: 'strict', whitelistFollowing: false, whitelistHandles: ['abc'], blacklistHandles: ['x'], customRules: [{ type: 'keyword', value: 'k' }] }
});
S1.store.xam_settings_v1 = base;

t('弹窗只传 rateFilter.on → 阈值与作用域全部保留', () => {
  const n = saveSync(S1.api, { rateFilter: { on: true } });
  assert.strictEqual(n.rateFilter.on, true);
  assert.strictEqual(n.rateFilter.shortRate, 1234);
  assert.strictEqual(n.rateFilter.shortAbs, 5678);
  assert.strictEqual(n.rateFilter.longRate, 999);
  assert.strictEqual(n.rateFilter.longAbs, 4321);
  assert.strictEqual(n.rateFilter.scopeHome, true);
});

t('弹窗只传 contentFilter.on → 级别/白黑名单/自定义规则保留（数组不能被并成对象）', () => {
  const n = saveSync(S1.api, { contentFilter: { on: true } });
  assert.strictEqual(n.contentFilter.on, true);
  assert.strictEqual(n.contentFilter.level, 'strict');
  assert.strictEqual(n.contentFilter.whitelistFollowing, false);
  assert.ok(Array.isArray(n.contentFilter.whitelistHandles), '白名单应仍是数组');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(n.contentFilter.whitelistHandles)), ['abc']);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(n.contentFilter.blacklistHandles)), ['x']);
  assert.strictEqual(n.contentFilter.customRules.length, 1);
  assert.strictEqual(n.contentFilter.customRules[0].value, 'k');
});

t('广告过滤布尔直接落库', () => {
  const n = saveSync(S1.api, { hideAds: true });
  assert.strictEqual(n.hideAds, true);
  const m = saveSync(S1.api, { hideAds: false });
  assert.strictEqual(m.hideAds, false);
});

t('rankCols 布尔仍然不被并坏（回归）', () => {
  const n = saveSync(S1.api, { rankCols: { user: true } });
  assert.strictEqual(n.rankCols.user, true);
  assert.strictEqual(n.rankCols.rank, true);
  assert.strictEqual(n.rankCols.preview, true);
});

const S2 = makeStore();
t('relItems 嵌套对象仍按字段合并', () => {
  S2.store.xam_settings_v1 = norm(S2.api, null);
  const n = saveSync(S2.api, { relItems: { mutual: { color: '#123456' } } });
  assert.strictEqual(n.relItems.mutual.color, '#123456');
  assert.strictEqual(n.relItems.mutual.on, true);
  assert.strictEqual(n.relItems.nofb.color, '#f4212e');
});

// ---- 弹窗结构 ----
t('弹窗有标签栏与两个面板（互关标记 / 过滤）', () => {
  assert.ok(html.includes('class="tabbar" role="tablist"'));
  assert.ok(html.includes('data-tab="rel"'));
  assert.ok(html.includes('data-tab="filter"'));
  assert.ok(html.includes('data-tab-panel="rel" data-active="1"'));
  assert.ok(html.includes('data-tab-panel="filter" data-active="0"'));
});

t('过滤面板含三个快捷开关（流速 / 广告 / 内容屏蔽）', () => {
  ['qRateFilter', 'qHideAds', 'qContentFilter'].forEach((id) => {
    assert.ok(html.includes('id="' + id + '"'), '缺少开关 ' + id);
  });
});

t('面板不用 hidden 属性（会被 [data-active] 的 display 规则盖掉）', () => {
  const m = html.match(/<section[^>]*data-tab-panel[^>]*>/g) || [];
  m.forEach((s) => assert.ok(!/\shidden(\s|>)/.test(s), '面板不应带 hidden：' + s));
});

t('弹窗脚本：tab 切换写 aria-selected + data-active，并记住上次页签', () => {
  assert.ok(pjs.includes('function activateTab('));
  assert.ok(pjs.includes("b.setAttribute('aria-selected'"));
  assert.ok(pjs.includes("p.setAttribute('data-active'"));
  assert.ok(pjs.includes('xam_popup_tab'));
});

t('弹窗脚本：过滤开关走 saveSettings 深合并补丁', () => {
  assert.ok(pjs.includes("{ id: 'qRateFilter', key: 'rateFilter', sub: 'on' }"));
  assert.ok(pjs.includes("{ id: 'qHideAds', key: 'hideAds' }"));
  assert.ok(pjs.includes('XAM.settings.saveSettings(patch, flashSaved)'));
});

t('样式：tab 下划线 + 面板显隐规则齐备', () => {
  assert.ok(css.includes(".tab-btn[aria-selected=\"true\"]::after"));
  assert.ok(css.includes('[role="tabpanel"] { display: none; }'));
  assert.ok(css.includes('[role="tabpanel"][data-active="1"] { display: block; }'));
});

t('设置页仍保留完整过滤设置（弹窗只是快捷入口）', () => {
  const ohtml = fs.readFileSync(path.join(dir, 'options.html'), 'utf8').replace(/\r\n/g, '\n');
  ['rfOn', 'rfShortRate', 'cfOn', 'cfLevel', 'hideAds'].forEach((id) => {
    assert.ok(ohtml.includes('id="' + id + '"'), '设置页缺少 ' + id);
  });
});

console.log('\n通过 ' + pass + ' 项' + (fail ? '，失败 ' + fail + ' 项' : '') + '');
process.exit(fail ? 1 : 0);
