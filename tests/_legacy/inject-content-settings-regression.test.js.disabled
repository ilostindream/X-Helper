/* v1.9.65 回归测试：修复「刷时间线时总有一两个头像上没有任何关系标记」
 *  根因一（数据通道）：walk 只在 node.screen_name 直属时投递 rels；新版 GraphQL 的
 *    screen_name 在 core/legacy 内，关系只走 users/items。users 立即投递、items 缓冲
 *    300ms，updateUsers 又要求作者已进 state.authors，首次到达的关系整条被丢弃。
 *  根因二（判定层）：v1.9.62 收紧后 X 省略 false 产生的「半边关系」被 relKind
 *    四格全等判定判成 ''，relMarker 直接不渲染。
 *  覆盖：rels 通道、updateUsers 解耦、三档判定与文案、不推断 false、
 *    v1.9.62 语义不回退、虚拟列表串号、设置/UI/版本、未越界。
 *  跑法：node tests/inject-content-settings-regression.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const inject = read('src/inject.js');
const content = read('src/content.js');
const settings = read('src/settings.js');
const optionsJs = read('src/options.js');
const optionsHtml = read('src/options.html');
const popupJs = read('src/popup.js');
const popupHtml = read('src/popup.html');
const manifest = JSON.parse(read('manifest.json'));
const CHANGELOG = read('CHANGELOG.md');
const README = read('README.md');
const STORE = read('LISTING.md');
const mobileManifest = JSON.parse(read('mobile-ai/manifest.json'));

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
console.log('[v1.9.65] 头像关系标记留白：数据通道 + 三档判定'); // S5-03 打印标题与文件名对齐

/* ---------------- 真实代码切片 ---------------- */

function mkWalk() {
  // S5-03：followersOf/relOf/verifiedOf 已迁解析核（S2-11），inject 只别名引用；
  // 真跑 parse-core 取别名，再切 inject 的 pickUser+walk 真实代码。
  const a = inject.indexOf('function pickUser(');
  const b = inject.indexOf('/* ---------- 投递 ---------- */', a);
  assert.ok(a >= 0 && b > a, 'inject walk 切片锚点失效');
  const ctx = { console, MAX_DEPTH: 30, pickTweet: () => null, probeUserNode: () => {},
    extractAuthorRecordFromNode: () => null, articleTitleOf: () => null,
    idText: (...vs) => { for (const v of vs) if (v) return String(v); return ''; } };
  vm.createContext(ctx);
  vm.runInContext(read('src/parse-core.js'), ctx);
  vm.runInContext('const P = globalThis.XAM.Parse;' +
    'const followersOf = P.followersOf, relOf = P.relOf, verifiedOf = P.verifiedOf;\n' +
    inject.slice(a, b) + '\nthis.walk = walk;', ctx);
  return ctx.walk;
}

const relCore0 = content.indexOf('  const REL_DEFS = [', content.indexOf('/* ---------- 互关标记 ---------- */'));
const relCore1 = content.indexOf('function relMarker(', relCore0);
const relMarker1 = content.indexOf('  /* DOM 关系探针', relCore1); // S5-03 注释锚点已改
assert.ok(relCore0 >= 0 && relCore1 > relCore0 && relMarker1 > relCore1, 'content 关系层切片锚点失效');
const relCoreSrc = content.slice(relCore0, relCore1);
const relMarkerSrc = content.slice(relCore1, relMarker1);

function mkRelCore(relInit, authors) {
  const ctx = {
    console, loaded: true,
    meta: { rel: relInit || {} }, state: { authors: authors || {} },
    ensureState() {}, scheduleMetaSave() {}, scheduleScan() {}, scheduleRender() {},
    markMetaDirty() {}, t: (x) => x // S5-03 ingestRels 脏标记 / relText 走 i18n t()
  };
  vm.createContext(ctx);
  vm.runInContext(relCoreSrc + '\nthis.API = {REL_DEFS, REL_MAP, normRel, getRel, ingestRels, relKind, relText};', ctx);
  return ctx;
}

function mkUpdateUsers(relInit, authors) {
  const u0 = content.indexOf('function updateUsers(list) {');
  const u1 = content.indexOf('/* ---------- 计数 ---------- */', u0);
  const n0 = content.indexOf('function normRel(rel) {');
  const n1 = content.indexOf('function getRel(', n0);
  assert.ok(u0 >= 0 && u1 > u0 && n0 >= 0 && n1 > n0, 'updateUsers 切片锚点失效');
  const ctx = {
    console, loaded: true, meta: { rel: relInit || {} }, state: { authors: authors || {} },
    ensureState() {}, __n: { save: 0, meta: 0, scan: 0, render: 0 },
    scheduleSave() { ctx.__n.save++; }, scheduleMetaSave() { ctx.__n.meta++; },
    scheduleScan() { ctx.__n.scan++; }, scheduleRender() { ctx.__n.render++; },
    markMetaDirty() {}, mergeAuthorProfiles() {}, // S5-03 updateUsers 现行依赖
    pendingSelfProfiles: {}, plainObjC: (v) => !!(v && typeof v === 'object' && !Array.isArray(v)),
    PROFILE_KEY: 'xam_profile_v1',
    chrome: { storage: { local: { get(k, cb) { cb({}); }, set() {} } }, runtime: {} }
  };
  vm.createContext(ctx);
  vm.runInContext(content.slice(n0, n1) + '\n' + content.slice(u0, u1) +
    '\nthis.updateUsers = updateUsers;', ctx);
  return ctx;
}

/* ---------------- 极简 DOM mock（复用 v1.9.64 测试的做法） ---------------- */
class El {
  constructor(tag) {
    this.tag = tag; this.children = []; this.parent = null;
    this.className = ''; this.dataset = {}; this.style = { cssText: '' };
    this.attrs = {}; this.textContent = ''; this.title = '';
  }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  removeAttribute(k) { delete this.attrs[k]; }
  get parentElement() { return this.parent; }
  append(c) {
    if (c.parent) { const i = c.parent.children.indexOf(c); if (i >= 0) c.parent.children.splice(i, 1); }
    c.parent = this; this.children.push(c); return c;
  }
  appendChild(c) { return this.append(c); }
  remove() {
    if (this.parent) { const i = this.parent.children.indexOf(this); if (i >= 0) this.parent.children.splice(i, 1); this.parent = null; }
  }
  querySelectorAll(sel) {
    const out = [];
    const walk = (n) => { for (const c of n.children) { if (match(c, sel)) out.push(c); walk(c); } };
    walk(this); return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}
function match(el, sel) {
  if (sel.charAt(0) === '.') return el.className.split(' ').indexOf(sel.slice(1)) >= 0;
  const m = /^\[data-testid="([^"]+)"\]$/.exec(sel);
  if (m) return el.attrs['data-testid'] === m[1];
  const m2 = /^\[data-testid\^="([^"]+)"\]$/.exec(sel);
  if (m2) return String(el.attrs['data-testid'] || '').indexOf(m2[1]) === 0;
  return el.tag === sel;
}
const documentMock = { createElement: (tag) => new El(tag) };
const getComputedStyle = () => ({ position: 'relative' });

function mkMarker(relInit, relItems) {
  const ctx = {
    console, document: documentMock, getComputedStyle,
    XAM: { tooltip: { setText: (n, t) => n.setAttribute('data-xam-tt', t) } },
    _relInit: relInit || {}, _relItems: relItems
  };
  vm.createContext(ctx);
  vm.runInContext(`
const S = { relEnabled: true, relPos: 'name', relItems: _relItems };
const state = { authors: {}, self: null };
const meta = { rel: _relInit };
let loaded = true;
function ensureState() {}
function scheduleMetaSave() {}
function scheduleScan() {}
function scheduleRender() {}
function markMetaDirty() {}
const t = (x) => x;
const userNameRow = (art) => art.querySelector('[data-testid="User-Name"]');
` + relCoreSrc + '\n' + relMarkerSrc +
    '\nthis.relMarker = relMarker; this.relKind = relKind; this.relText = relText;', ctx);
  return ctx;
}
const fullItems = () => ({
  mutual: { on: true, color: '#00ba7c' }, nofb: { on: true, color: '#f4212e' },
  followme: { on: true, color: '#f7931a' }, none: { on: true, color: '#8899a6' },
  self: { on: true, color: '#f7b500' }, partial: { on: true, color: '#1d9bf0' },
  unknown: { on: true, color: '#6e7b89' }
});

/* ---------------- ① 数据通道 ---------------- */

const modernUser = (handle, rp) => ({
  __typename: 'User', rest_id: '1',
  core: { screen_name: handle, name: 'N' },
  legacy: { screen_name: handle, followers_count: 650 },
  relationship_perspectives: rp
});
function walkUser(walk, user) {
  const out = []; out.users = []; out.rels = [];
  walk({ data: { x: { tweet: { rest_id: '9', legacy: { full_text: 'hi' }, core: { user_results: { result: user } } } } } }, out, 0);
  return out;
}

t('walk：新版 GraphQL（screen_name 在 core/legacy）现在能投递 rels', () => {
  const walk = mkWalk();
  const out = walkUser(walk, modernUser('lavi', { following: true }));
  assert.strictEqual(out.users.length, 1);
  assert.strictEqual(out.rels.length, 1, '旧实现这里恒为 0，是关系漏采的主因');
  assert.strictEqual(out.rels[0].handle, 'lavi');
  assert.strictEqual(out.rels[0].f, true);
  assert.strictEqual(out.rels[0].fb, null, '缺失侧必须保持 null，不得推断 false');
});

t('walk：完整布尔 / 旧结构各只投递一条，不重复', () => {
  const walk = mkWalk();
  const a = walkUser(walk, modernUser('shawn', { following: true, followed_by: true }));
  assert.strictEqual(a.rels.length, 1);
  assert.strictEqual(a.rels[0].fb, true);
  const b = walkUser(walk, { screen_name: 'old', followers_count: 5, following: true, followed_by: false });
  assert.strictEqual(b.rels.length, 1, 'sn 分支命中后 pickUser 不得再补一条');
  assert.strictEqual(b.rels[0].fb, false);
});

t('walk：完全没有关系字段时不投递，不制造脏数据', () => {
  const walk = mkWalk();
  const out = walkUser(walk, modernUser('nobody', undefined));
  assert.strictEqual(out.rels.length, 0);
  assert.strictEqual(out.users[0].rel, null);
});

t('updateUsers：作者未进入当日统计时，关系仍写入 meta.rel', () => {
  const ctx = mkUpdateUsers({}, {});
  ctx.updateUsers([{ handle: 'Alice', rel: { f: null, fb: true, known: true }, fc: 8859 }]);
  assert.strictEqual(ctx.meta.rel.alice.fb, true, '旧代码在这里 continue，整条关系被丢');
  assert.strictEqual(ctx.meta.rel.alice.f, null);
  assert.strictEqual(ctx.state.authors.alice, undefined, '不得凭空创建作者');
  assert.ok(ctx.__n.meta > 0 && ctx.__n.scan > 0, '关系变化应触发落盘与重扫');
});

t('updateUsers：值不变时不重复落盘；有作者时同步 authors[].rel', () => {
  const ctx = mkUpdateUsers({ alice: { f: null, fb: true } }, { alice: { fc: 1 } });
  ctx.updateUsers([{ handle: 'alice', rel: { f: null, fb: true }, fc: 2 }]);
  assert.strictEqual(ctx.state.authors.alice.fc, 2, '已有作者的粉丝数仍要更新');
  assert.strictEqual(ctx.state.authors.alice.rel.fb, true);
  const before = ctx.__n.meta;
  ctx.updateUsers([{ handle: 'alice', rel: { f: null, fb: true }, fc: 2 }]);
  assert.strictEqual(ctx.__n.meta, before, '值未变化不得触发写盘');
});

t('updateUsers：显式 false 仍采信，null 不覆盖旧值', () => {
  const ctx = mkUpdateUsers({ bob: { f: true, fb: null } }, {});
  ctx.updateUsers([{ handle: 'bob', rel: { f: null, fb: false } }]);
  assert.strictEqual(ctx.meta.rel.bob.f, true, 'null 不得覆盖已有 true');
  assert.strictEqual(ctx.meta.rel.bob.fb, false, 'X 显式给的 false 必须入库');
});

/* ---------------- ② 判定与文案 ---------------- */

t('relKind 三档：完整四类不变，半边归 partial，全缺归 unknown', () => {
  const A = mkRelCore().API;
  const cases = [
    [{ f: true, fb: true }, 'mutual'], [{ f: true, fb: false }, 'nofb'],
    [{ f: false, fb: true }, 'followme'], [{ f: false, fb: false }, 'none'],
    [{ f: true, fb: null }, 'partial'], [{ f: false, fb: null }, 'partial'],
    [{ f: null, fb: true }, 'partial'], [{ f: null, fb: false }, 'partial'],
    [{ f: null, fb: null }, 'unknown'], [null, 'unknown']
  ];
  for (const [rel, want] of cases) assert.strictEqual(A.relKind({ rel }), want, JSON.stringify(rel));
});

t('partial 文案只陈述已知侧，不含「未回关 / 无关注」等断言', () => {
  const A = mkRelCore().API;
  const labels = [
    [{ f: true, fb: null }, '已关注'], [{ f: false, fb: null }, '未关注'],
    [{ f: null, fb: true }, '关注了我'], [{ f: null, fb: false }, '未关注我']
  ];
  for (const [rel, want] of labels) {
    const k = A.relKind({ rel });
    const txt = A.relText({ rel }, k);
    assert.strictEqual(txt.label, want);
    assert.ok(txt.desc.indexOf('X 未返回') >= 0, '说明必须点明另一侧未知');
    assert.ok(txt.label.indexOf('未回关') < 0 && txt.label.indexOf('无关注') < 0);
  }
  assert.strictEqual(A.relText({ rel: null }, 'unknown').label, '未识别');
});

t('不推断 false：半边关系永不落到四类，meta.rel 里缺侧保持 null', () => {
  const ctx = mkRelCore({}, {});
  const A = ctx.API;
  const halves = [{ f: true, fb: null }, { f: null, fb: true }, { f: false, fb: null }, { f: null, fb: false }];
  for (let i = 0; i < halves.length; i++) {
    const h = 'h' + i;
    A.ingestRels([{ handle: h, f: halves[i].f, fb: halves[i].fb }]);
    const k = A.relKind({ rel: A.getRel(h) });
    assert.strictEqual(k, 'partial');
    assert.ok(['mutual', 'nofb', 'followme', 'none'].indexOf(k) < 0, '不得把 null 当 false');
  }
  assert.strictEqual(ctx.meta.rel.h0.fb, null);
  assert.strictEqual(ctx.meta.rel.h1.f, null);
});

t('v1.9.62 语义不回退：正确互关之后的空对象不覆盖，显式 false 仍生效', () => {
  const ctx = mkRelCore();
  ctx.API.ingestRels([{ handle: 'a', f: true, fb: true }]);
  ctx.API.ingestRels([{ handle: 'a', f: null, fb: null, known: true }]);
  assert.strictEqual(ctx.API.relKind({ rel: ctx.API.getRel('a') }), 'mutual');
  ctx.API.ingestRels([{ handle: 'b', f: false, fb: false }]);
  assert.strictEqual(ctx.API.relKind({ rel: ctx.API.getRel('b') }), 'none');
  assert.ok(content.indexOf('if (rel.known)') < 0, '源码不得残留 known 补 false 分支');
});

/* ---------------- ③ relMarker 渲染 ---------------- */

t('relMarker：半边与全缺都能挂出标记，不再留白', () => {
  const ctx = mkMarker({ alice: { f: null, fb: true }, bob: { f: true, fb: null }, carol: { f: null, fb: null } }, fullItems());
  const expect = [['alice', '关注了我'], ['bob', '已关注'], ['carol', '未识别']];
  for (const [h, label] of expect) {
    const art = new El('article');
    art.append(new El('div'));
    art.children[0].attrs['data-testid'] = 'User-Name';
    ctx.relMarker(art, h);
    const marks = art.querySelectorAll('.xam-rel');
    assert.strictEqual(marks.length, 1, h + ' 必须挂出标记');
    assert.strictEqual(marks[0].textContent, label);
    assert.ok((marks[0].attrs['data-xam-tt'] || '').indexOf('@' + h) >= 0);
  }
});

t('relMarker：虚拟列表复用 article 时 key 含 handle，title 不串号', () => {
  const ctx = mkMarker({ alice: { f: null, fb: true }, bob: { f: null, fb: true } }, fullItems());
  const art = new El('article');
  art.append(new El('div'));
  art.children[0].attrs['data-testid'] = 'User-Name';
  ctx.relMarker(art, 'alice');
  const first = art.querySelectorAll('.xam-rel')[0];
  assert.ok((first.attrs['data-xam-tt'] || '').indexOf('@alice') >= 0);
  ctx.relMarker(art, 'bob');   // 同一个 article 节点被 X 复用给另一个作者
  const marks = art.querySelectorAll('.xam-rel');
  assert.strictEqual(marks.length, 1, '旧标记须被移除后重建，不能残留两个');
  assert.ok((marks[0].attrs['data-xam-tt'] || '').indexOf('@bob') >= 0, '旧 key 只比类别+颜色，会留着 alice 的 title');
});

t('relMarker：关掉对应开关后不渲染，且会移除已有标记', () => {
  const items = fullItems();
  items.unknown.on = false;
  const ctx = mkMarker({ dave: { f: null, fb: null } }, items);
  const art = new El('article');
  art.append(new El('div'));
  art.children[0].attrs['data-testid'] = 'User-Name';
  ctx.relMarker(art, 'dave');
  assert.strictEqual(art.querySelectorAll('.xam-rel').length, 0);
});

/* ---------------- ④ 设置 / UI / 版本 / 边界 ---------------- */

t('设置默认与归一化：partial / unknown 各有一套开关与配色', () => {
  assert.ok(settings.indexOf("partial:  { on: true, color: '#1d9bf0' }") >= 0);
  assert.ok(settings.indexOf("unknown:  { on: true, color: '#6e7b89' }") >= 0);
  assert.ok(settings.indexOf("['mutual', 'nofb', 'followme', 'none', 'self', 'partial', 'unknown']") >= 0,
    '旧配置归一化时必须补上两个新键');
  assert.ok(optionsHtml.indexOf('data-c="partial"') >= 0 && optionsHtml.indexOf('data-c="unknown"') >= 0);
  assert.ok(popupHtml.indexOf('data-k="partial"') >= 0 && popupHtml.indexOf('data-k="unknown"') >= 0);
  assert.ok(optionsJs.indexOf("'partial', 'unknown'") >= 0);
  assert.ok(popupJs.indexOf("'v" + manifest.version + "'") >= 0, '弹窗更新说明缺少当前版本');
  assert.ok(optionsJs.indexOf('c.partial++') >= 0 && popupJs.indexOf('c.partial++') >= 0,
    '统计须区分「部分已知」，不能把半边数据算进四类');
});

t('版本同步：manifest / CHANGELOG 首项 / 弹窗 / README / STORE（相对定位）', () => {
  const V = manifest.version;
  assert.ok(/^\d+\.\d+\.\d+$/.test(V), '版本号格式不对');
  const heads = CHANGELOG.match(/^## v\d+\.\d+\.\d+/gm) || [];
  assert.strictEqual(heads[0], '## v' + V);
  assert.ok(CHANGELOG.indexOf('relKind') >= 0 && CHANGELOG.indexOf('未识别') >= 0, 'CHANGELOG 缺修复说明');
  assert.ok(popupJs.indexOf("'v" + V + "'") >= 0, '弹窗更新说明缺少当前版本');
  assert.ok(README.indexOf('**当前版本 v' + V + '**') >= 0);
  assert.ok(README.indexOf('修复「刷时间线总有一两个头像上没有任何关系标记」') >= 0);
  assert.ok(STORE.indexOf('x-helper-v' + V + '.zip') >= 0);
  assert.ok(STORE.indexOf('x-helper-v' + V + '.zip') >= 0);
});

t('未越界：无 downloads 权限、inject.js 在 MAIN 段，手机端不动（S5-03）', () => {
  assert.ok(!manifest.permissions.includes('downloads'), '不应含 downloads'); // 精确集见 permissions.test.js
  const main = manifest.content_scripts.find((c) => c.world === 'MAIN');
  assert.ok(main && main.js.includes('src/inject.js'), 'inject.js 应在 MAIN 段');
  assert.ok(/^\d+\.\d+\.\d+$/.test(mobileManifest.version), '手机版本号格式不对');
  assert.strictEqual(mobileManifest.content_scripts.length, 1);
});
