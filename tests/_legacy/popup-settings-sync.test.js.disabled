/* 第二十六轮 B：弹窗与工作台/设置页状态同步深挖——
 * ① getSettings 与 onChanged 竞态：启动先读快照再订阅，读在途时
 *    别处改设置，旧快照回调后到整包盖回新值且长会话不自愈
 *    （workbench/content/popup/options 同形）；settings 中央守卫
 *    以 onChanged 最新值为准交付（导入 _rev 回退不误判）。
 * ② 弹窗 onSettings 此前只回填动态速览页签：过滤/流速阈值/内容
 *    屏蔽/关于/互关标记/语言/主题别处改了仍显旧值，双阈值与
 *    黑白名单整包回写还会冲掉别处刚改的另一半；扩到全页签，
 *    抢输入改由焦点守卫承担（同 options fill 的 setV 口径）。
 * ③ 设置页语言下拉/页头高亮只打开时读一次，弹窗/导入改 lang
 *    后仍显旧语言；并入 fill 同步。弹窗已识别计数只读一次，
 *    改随数据落盘 300ms 合并刷新。无新文案，三语无变更。 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let n = 0;
const ok = (cond, msg) => { n++; assert.ok(cond, msg); };
const eq = (a, b, msg) => { n++; assert.deepStrictEqual(a, b, msg); };

/* ---- ① settings 竞态守卫：vm 真跑 ---- */
function loadSettings() {
  const listeners = [];
  let pendingGet = null;
  const sb = {
    navigator: { language: 'zh' }, console, location: { pathname: '/' },
    document: { documentElement: {}, visibilityState: 'visible', addEventListener() {} },
    setTimeout, clearTimeout, setInterval, clearInterval,
    chrome: {
      runtime: {},
      storage: {
        local: {
          get: (keys, cb) => { pendingGet = cb; },
          set: (obj, cb) => { if (cb) cb(); },
          getBytesInUse: (k, cb) => cb(0),
        },
        onChanged: { addListener: (fn) => listeners.push(fn) },
      },
    },
  };
  sb.window = sb; vm.createContext(sb);
  vm.runInContext(read('src/settings.js'), sb);
  return {
    api: sb.XAM.settings,
    fire: (changes, area) => listeners.forEach((fn) => fn(changes, area || 'local')),
    resolveGet: (res) => { const cb = pendingGet; pendingGet = null; cb(res); },
  };
}

// 读在途时变更先到、旧快照后到 → 交付最新值
{
  const h = loadSettings();
  let got = null;
  h.api.getSettings((s, err) => { got = { s, err }; });
  h.fire({ xam_settings_v1: { newValue: { showBadge: false, lang: 'en' } } });
  h.resolveGet({ xam_settings_v1: { showBadge: true, lang: 'zh' } });
  eq(got.s.showBadge, false, '竞态：旧快照不盖回 showBadge');
  eq(got.s.lang, 'en', '竞态：旧快照不盖回 lang');
  eq(got.err, null, '竞态：交付最新值不带 err');
}
// 无变更 → 快照照常
{
  const h = loadSettings();
  let got = null;
  h.api.getSettings((s) => { got = s; });
  h.resolveGet({ xam_settings_v1: { showBadge: false } });
  eq(got.showBadge, false, '无变更时快照照常交付');
}
// 变更发生在 get 之前 → 快照（已含变更）照常，不被更早缓存顶替
{
  const h = loadSettings();
  h.fire({ xam_settings_v1: { newValue: { lang: 'ja' } } });
  let got = null;
  h.api.getSettings((s) => { got = s; });
  h.resolveGet({ xam_settings_v1: { lang: 'en' } });
  eq(got.lang, 'en', 'get 前的变更不顶替本次快照（导入后重读口径）');
}
// 导入使 _rev 回退：仍以 onChanged 最新值为准，不按 _rev 判新旧
{
  const h = loadSettings();
  let got = null;
  h.api.getSettings((s) => { got = s; });
  h.fire({ xam_settings_v1: { newValue: { _rev: 2, lang: 'ja' } } });
  h.resolveGet({ xam_settings_v1: { _rev: 99, lang: 'zh' } });
  eq(got.lang, 'ja', '_rev 回退的导入值仍是最新，不被高 _rev 旧快照盖回');
}
// 设置键被删（newValue 缺失）→ 交付归一默认值，不交付旧快照
{
  const h = loadSettings();
  let got = null;
  h.api.getSettings((s) => { got = s; });
  h.fire({ xam_settings_v1: { oldValue: { showBadge: false } } });
  h.resolveGet({ xam_settings_v1: { showBadge: false } });
  eq(got.showBadge, true, '键被删后交付默认值，不复活旧快照');
}
// 其他键/其他 area 的变更不触发守卫
{
  const h = loadSettings();
  let got = null;
  h.api.getSettings((s) => { got = s; });
  h.fire({ xam_data_v1: { newValue: {} } });
  h.fire({ xam_settings_v1: { newValue: { lang: 'ja' } } }, 'sync');
  h.resolveGet({ xam_settings_v1: { lang: 'en' } });
  eq(got.lang, 'en', '其他键/sync 区变更不顶替快照');
}

/* ---- ② 弹窗全页签回填 + 焦点守卫（源码断言） ---- */
const pop = read('src/popup.js');
ok(pop.includes('XAM.settings.onSettings(renderAllSettings)'), '弹窗 onSettings 全页签回填');
ok(!pop.includes('onSettings((s) => { lastS = s; renderRankTab(s); })'), '只回填动态速览页签的旧口径已移除');
for (const fn of ['renderPos', 'renderRows', 'renderFilters', 'renderHeat', 'renderXRank',
  'renderRankTab', 'renderRf', 'renderCf', 'renderAbout']) {
  const seg = pop.slice(pop.indexOf('function renderAllSettings'), pop.indexOf('XAM.settings.getSettings((s) => { applyLangDom()'));
  ok(seg.includes(fn + '('), 'renderAllSettings 含 ' + fn);
}
ok(pop.includes('if (paintLang) paintLang(s.lang'), '弹窗语言高亮随回填同步');
ok(!pop.includes('qHeatRise') && !pop.includes('qHeatHot'), 'S2-15 弹窗 heat 阈值入口已删');
ok(pop.includes("document.activeElement !== $('#qRfRate')"), '流速过滤阈值焦点守卫');
ok(pop.includes("document.activeElement !== $('#qCfWl')") &&
   pop.includes("document.activeElement !== $('#qCfBl')"), '黑白名单编辑焦点守卫');
ok(pop.includes('cfSig !== lastCfRulesSig'), '自定义规则清单签名守卫不丢删除钮焦点');
ok(pop.includes("document.activeElement !== row.querySelector('.color')"), '互关颜色取色中不回填');
ok(pop.includes('ch.xam_meta_v1 || ch.xam_rel_v1 || ch[DATA_KEY]'), '已识别计数随数据落盘刷新');
ok(!pop.includes("getSettings((s) => paintLang"), '弹窗语言冗余单读已移除（并入全量回填）');

/* ---- ③ 设置页语言同步并入 fill ---- */
const opt = read('src/options.js');
const fillSeg = opt.slice(opt.indexOf('function fill(s)'), opt.indexOf('SET.getSettings(fill)'));
ok(fillSeg.includes("setV('langSel', effLang)"), 'fill 同步语言下拉（焦点守卫）');
ok(fillSeg.includes("querySelectorAll('#langSwitch button')"), 'fill 同步页头语言高亮');
ok(!opt.includes('langSelEl.value = s.lang'), '语言下拉打开时单读已移除');
ok(!opt.includes('paintLang(s.lang'), '页头高亮打开时单读已移除');

console.log('PASS=' + n + ' FAIL=0');
