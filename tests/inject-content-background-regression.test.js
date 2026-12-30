/* v1.9.62 回归测试：修复「已关注 / 互关的人被误标成无关注」
 *  根因：relOf 的 known + trustedOps 扩散 → normRel 把响应里缺失的关系字段
 *        补成 false → ingestRels 写进跨天持久库 meta.rel，且后到的空对象
 *        能覆盖先到的正确互关。
 *  覆盖：判定收紧、完整链路复现、一次性脏数据清理（含后台落盘）、
 *        旧兜底防御、版本同步、权限/段数未越界。
 *  跑法：node tests/inject-content-background-regression.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const manifest = JSON.parse(read('manifest.json'));
const inject = read('src/inject.js');
const content = read('src/content.js');
const background = read('src/background.js');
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
  Promise.resolve().then(() => fn()).then(() => {
    pass++; console.log('  ✓ ' + name); runQueue();
  }, (e) => {
    fail++; console.log('  ✗ ' + name + '\n      ' + e.message); runQueue();
  });
}

console.log('[v1.9.62] 关系判定收紧 + 历史脏数据清理');

/* ---------- 真实函数切片（不复制实现） ---------- */

function mkRelOf() {
  // S5-03：relOf 已迁解析核 src/parse-core.js（S2-11），inject 只别名引用
  const parseCore = read('src/parse-core.js');
  const a = parseCore.indexOf('function relOf(');
  const b = parseCore.indexOf('/* 用户归一', a);
  assert.ok(a >= 0 && b > a, 'parse-core relOf 切片锚点失效');
  const ctx = { console };
  vm.createContext(ctx);
  vm.runInContext(parseCore.slice(a, b) + '\nthis.relOf = relOf;', ctx);
  return ctx.relOf;
}

function mkRelCore(relInit, authors) {
  const c = content.indexOf('function normRel(rel) {',
    content.indexOf('/* ---------- 互关标记 ---------- */'));
  const d = content.indexOf('function relMarker(', c);
  const ctx = {
    console, loaded: true,
    meta: { rel: relInit || {} }, state: { authors: authors || {} },
    ensureState() {}, scheduleMetaSave() {}, scheduleScan() {}, scheduleRender() {},
    markMetaDirty() {} // S5-03 ingestRels 现行增量脏标记
  };
  vm.createContext(ctx);
  vm.runInContext(content.slice(c, d) + '\nthis.API = { normRel, getRel, ingestRels, relKind };', ctx);
  return ctx;
}

function mkClean(relInit) {
  const a = content.indexOf('const REL_CLEAN_KEY');
  const b = content.indexOf('function scheduleMetaSave()', a);
  const ctx = {
    console, meta: { rel: relInit || {} },
    chrome: { storage: { local: { set(o) { ctx.__set = o; } } } },
    persistMeta() { ctx.__persist = true; },
    scheduleScan() { ctx.__scan = (ctx.__scan || 0) + 1; },
    markMetaDirty() {}, // S5-03 cleanRelLegacy 现行增量脏标记
    t: (x) => x, log() {} // S5-03 清理日志走 i18n t()
  };
  vm.createContext(ctx);
  vm.runInContext(content.slice(a, b) + '\nthis.cleanRelLegacy = cleanRelLegacy;', ctx);
  return ctx;
}

function mkMerge() {
  const n0 = background.indexOf('function normRel(');
  const n1 = background.indexOf('function mergeAuthors(', n0);
  const m0 = background.indexOf('function mergeRelMap(');
  const m1 = background.indexOf('async function mergeMetaIntoStorage(', m0);
  const ctx = { console };
  vm.createContext(ctx);
  vm.runInContext(background.slice(n0, n1) + '\n' + background.slice(m0, m1) +
    '\nthis.mergeRelMap = mergeRelMap;', ctx);
  return ctx;
}

/* ---------- ① 判定收紧 ---------- */

t('空 relationship_perspectives / 无关系字段的对象不再投递关系', () => {
  const relOf = mkRelOf();
  assert.strictEqual(relOf({ screen_name: 'RichWang013', relationship_perspectives: {} }), null,
    '空对象曾被 known=true 放行，是误标的起点');
  assert.strictEqual(relOf({ screen_name: 'RichWang013', legacy: { screen_name: 'RichWang013' } }), null);
  assert.strictEqual(relOf(null), null);
});

t('显式布尔仍被采信（不误伤正常关系数据）', () => {
  const relOf = mkRelOf();
  assert.deepStrictEqual(
    JSON.parse(JSON.stringify(relOf({ relationship_perspectives: { following: true, followed_by: false } }))),
    { f: true, fb: false, known: true });
  assert.strictEqual(relOf({ legacy: { followed_by: true } }).fb, true);
});

t('互关层 normRel 不再按 known 把缺失字段补成 false', () => {
  const ctx = mkRelCore();
  assert.strictEqual(ctx.API.normRel({ f: null, fb: null, known: true }), null,
    '旧实现这里返回 {f:false,fb:false}，直接导致「无关注」');
  assert.strictEqual(ctx.API.normRel({ f: true, fb: null, known: true }).fb, null);
  assert.ok(content.indexOf('if (rel.known)') < 0, '源码里不能残留 known 补 false 分支');
});

t('trustedOps 扩散已整体移除（注释里可提及历史名）', () => {
  assert.ok(inject.indexOf('const trustedOps') < 0, 'inject.js 仍声明 trustedOps');
  assert.ok(inject.indexOf('trustedOps.has(') < 0 && inject.indexOf('trustedOps.add(') < 0,
    'inject.js 仍在做端点可信扩散');
  assert.ok(inject.indexOf('opTrusted') < 0, 'inject.js 仍含端点可信变量');
});

/* ---------- ② 根因场景端到端复现 ---------- */

t('正确互关之后收到空对象，仍判定为 mutual（不再被冲成 none）', () => {
  const ctx = mkRelCore();
  const { ingestRels, relKind, getRel } = ctx.API;
  ingestRels([{ handle: 'RichWang013', f: true, fb: true }]);
  assert.strictEqual(relKind({ rel: getRel('richwang013') }), 'mutual');
  ingestRels([{ handle: 'RichWang013', f: null, fb: null, known: true }]);
  assert.strictEqual(relKind({ rel: getRel('richwang013') }), 'mutual',
    '空对象不得覆盖已有的正确互关');
});

t('X 显式返回的 false 仍能正常显示「无关注」', () => {
  const ctx = mkRelCore();
  ctx.API.ingestRels([{ handle: 'stranger', f: false, fb: false }]);
  assert.strictEqual(ctx.API.relKind({ rel: ctx.API.getRel('stranger') }), 'none');
});

t('getRel 旧 authors[].rel 兜底只采信 true，含 false 的旧数据一律忽略', () => {
  const ctx = mkRelCore({}, {
    good: { rel: { f: true, fb: true } },
    dirty: { rel: { f: false, fb: false } },
    mixed: { rel: { f: true, fb: false } }
  });
  assert.strictEqual(ctx.API.relKind({ rel: ctx.API.getRel('good') }), 'mutual');
  assert.strictEqual(ctx.API.getRel('dirty'), null);
  assert.strictEqual(ctx.API.getRel('mixed'), null, '含推断 false 的旧条目不可信');
});

/* ---------- ③ 一次性脏数据清理 ---------- */

t('cleanRelLegacy：false 降级 null + __reset，true 一律保留', () => {
  const ctx = mkClean({
    alice: { f: true, fb: true },
    bob: { f: false, fb: false },
    carol: { f: true, fb: false },
    dave: { f: null, fb: null }
  });
  const n = ctx.cleanRelLegacy();
  assert.strictEqual(n, 2, '只清理含 false 的条目');
  assert.strictEqual(ctx.meta.rel.alice.f, true, 'true 不能丢');
  assert.strictEqual(ctx.meta.rel.alice.fb, true);
  assert.strictEqual(ctx.meta.rel.bob.f, null);
  assert.strictEqual(ctx.meta.rel.bob.fb, null);
  assert.strictEqual(ctx.meta.rel.bob.__reset, 1, '缺 __reset 后台不会真正覆盖盘里的旧值');
  assert.strictEqual(ctx.meta.rel.carol.f, true);
  assert.strictEqual(ctx.meta.rel.carol.fb, null);
  assert.strictEqual(ctx.meta.rel.dave.__reset, undefined, '本来就没有 false 的条目不必动');
});

t('cleanRelLegacy：幂等，且立即写盘 + 写一次性标记', () => {
  const ctx = mkClean({ bob: { f: false, fb: false } });
  assert.strictEqual(ctx.cleanRelLegacy(), 1);
  assert.strictEqual(ctx.cleanRelLegacy(), 0, '同一次加载不得重复清理');
  assert.strictEqual(ctx.__persist, true, '必须立即 persistMeta，不能等 2s 防抖');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(ctx.__set)), { xam_rel_clean_v2: 1 });
});

t('后台 mergeRelMap 支持 __reset 真正落盘，普通 null 增量保持原语义', () => {
  const ctx = mkMerge();
  const base = { bob: { f: false, fb: false }, alice: { f: true, fb: true } };
  const out = ctx.mergeRelMap(base, { bob: { f: null, fb: null, __reset: 1 } });
  assert.strictEqual(out.bob.f, null, '并集合并必须被 __reset 覆盖');
  assert.strictEqual(out.bob.fb, null);
  assert.strictEqual(out.alice.f, true, '未清理条目保留');
  const out2 = ctx.mergeRelMap(base, { alice: { f: null, fb: null } });
  assert.strictEqual(out2.alice.f, true, '不带 __reset 的 null 不得清空已有值');
});

t('loadStored 首次加载按标记触发清理', () => {
  assert.ok(content.indexOf('REL_CLEAN_KEY]') >= 0, 'storage.get 没读清理标记');
  assert.ok(content.indexOf('if (!res || !res[REL_CLEAN_KEY]) cleanRelLegacy()') >= 0,
    '缺首次加载清理入口');
});

/* ---------- ④ 版本与边界 ---------- */

t('版本同步：manifest / CHANGELOG 首项 / 弹窗 / README / STORE（相对定位）', () => {
  const V = manifest.version;
  assert.ok(/^\d+\.\d+\.\d+$/.test(V), '版本号格式不对');
  const heads = CHANGELOG.match(/^## v\d+\.\d+\.\d+/gm) || [];
  assert.strictEqual(heads[0], '## v' + V);
  assert.ok(CHANGELOG.indexOf('误标') >= 0 || CHANGELOG.indexOf('无关注') >= 0, 'CHANGELOG 缺修复说明');
  assert.ok(popupJs.indexOf("'v" + V + "'") >= 0, '弹窗更新说明缺少当前版本');
  assert.ok(popupJs.indexOf("'v" + V + "'") >= 0, '弹窗更新说明缺少当前版本');
  assert.ok(popupJs.indexOf("'v" + V + "'") >= 0, '弹窗更新说明缺少当前版本');
  assert.ok(README.indexOf('**当前版本 v' + V + '**') >= 0);
  assert.ok(README.indexOf('v1.9.62 修复误标') >= 0, 'README 缺说明');
  assert.ok(STORE.indexOf('x-helper-v' + V + '.zip') >= 0);
  assert.ok(STORE.indexOf('x-helper-v' + V + '.zip') >= 0);
});

t('未越界：无 downloads 权限且 inject.js 在 MAIN 段（S5-03 段数/权限精确集另有守卫）', () => {
  assert.ok(!manifest.permissions.includes('downloads'), '不应含 downloads'); // 精确集见 permissions.test.js
  const main = manifest.content_scripts.find((c) => c.world === 'MAIN');
  assert.ok(main && main.js.includes('src/inject.js'), 'inject.js 应在 MAIN 段');
});
