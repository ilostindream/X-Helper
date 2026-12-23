'use strict';
/* 时间线停滚反复跳动回归：宿主脏集子集扫描曾删光子集外作者卡/通知父帖卡，
 * 两组卡轮流删/加 ping-pong（鼠标点选都困难）。钉住：
 * 1) partial 子集扫描不删子集外卡；空脏集不全删；covered 内失效卡照清；
 * 2) xam:author-profiles-updated 内部重扫（lastTargets 子集）不删子集外卡；
 * 3) 全量扫描全局清理保留；卡根 data-xam-owned，dirtyArticles 自有增删不脏化。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

// ---- 最小 fake DOM（只够真实 scan 路径用） ----
function matchOne(el, sel) {
  sel = sel.trim();
  const attr = /\[([\w-]+)(?:="([^"]*)")?\]/.exec(sel);
  if (attr) {
    if (!el.hasAttribute(attr[1])) return false;
    if (attr[2] !== undefined && el.getAttribute(attr[1]) !== attr[2]) return false;
    sel = sel.replace(attr[0], '');
  }
  if (sel.startsWith('.')) return el.className.split(/\s+/).includes(sel.slice(1));
  if (sel) return el.tagName === sel.toUpperCase();
  return true;
}
const matchesSel = (el, sel) => String(sel).split(',').some((s) => matchOne(el, s));
class El {
  constructor(tag) {
    this.tagName = String(tag || 'div').toUpperCase();
    this.nodeType = 1;
    this.children = []; this.parentElement = null; this.attrs = {};
    this.dataset = {}; this.style = {}; this.className = ''; this.textContent = '';
    this._innerHTML = '';
  }
  get parentNode() { return this.parentElement; }
  get isConnected() { let e = this; while (e.parentElement) e = e.parentElement; return Boolean(e._isRoot); }
  get previousElementSibling() {
    if (!this.parentElement) return null;
    const i = this.parentElement.children.indexOf(this);
    return i > 0 ? this.parentElement.children[i - 1] : null;
  }
  get nextSibling() {
    if (!this.parentElement) return null;
    const i = this.parentElement.children.indexOf(this);
    return this.parentElement.children[i + 1] || null;
  }
  set innerHTML(v) { this._innerHTML = String(v); this.children = []; }
  get innerHTML() { return this._innerHTML; }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'id') this.id = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  hasAttribute(k) { return k in this.attrs; }
  removeAttribute(k) { delete this.attrs[k]; }
  appendChild(c) { if (c.parentElement) c.remove(); c.parentElement = this; this.children.push(c); return c; }
  insertBefore(c, ref) {
    if (c.parentElement) c.remove();
    c.parentElement = this;
    const i = ref ? this.children.indexOf(ref) : -1;
    if (i < 0) this.children.push(c); else this.children.splice(i, 0, c);
    return c;
  }
  remove() {
    if (this.parentElement) {
      const i = this.parentElement.children.indexOf(this);
      if (i >= 0) this.parentElement.children.splice(i, 1);
      this.parentElement = null;
    }
  }
  replaceChildren() { for (const c of this.children) c.parentElement = null; this.children = []; }
  contains(o) { let e = o; while (e) { if (e === this) return true; e = e.parentElement; } return false; }
  matches(sel) { return matchesSel(this, sel); }
  closest(sel) { let e = this; while (e) { if (matchesSel(e, sel)) return e; e = e.parentElement; } return null; }
  querySelectorAll(sel) {
    const out = [];
    const walk = (e) => { for (const c of e.children) { if (matchesSel(c, sel)) out.push(c); walk(c); } };
    walk(this); return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  addEventListener() {}
  attachShadow() { this.shadowRoot = new El('shadow-root'); return this.shadowRoot; }
  getBoundingClientRect() { return { height: 20, width: 100, top: 0, bottom: 20, left: 0, right: 100 }; }
}
function makeDocument() {
  const rootEl = new El('html'); rootEl._isRoot = true;
  const body = new El('body'); rootEl.appendChild(body);
  const listeners = {};
  return {
    documentElement: rootEl, body, activeElement: null, hidden: false,
    createElement: (tag) => new El(tag),
    querySelectorAll: (sel) => rootEl.querySelectorAll(sel),
    querySelector: (sel) => rootEl.querySelector(sel),
    getElementById: (id) => rootEl.querySelectorAll('[id]').find((e) => e.id === id) || null,
    addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn); },
    _listeners: listeners,
  };
}
function makeArticle(doc, handle, id) {
  const art = new El('article');
  const wrap = new El('div');
  const headerRow = new El('div'); headerRow.setAttribute('data-testid', 'User-Name');
  const text = new El('div'); text.setAttribute('data-testid', 'tweetText'); text.textContent = '正文';
  const timeEl = new El('time');
  headerRow.appendChild(timeEl);
  wrap.appendChild(headerRow); wrap.appendChild(text);
  art.appendChild(wrap);
  doc.body.appendChild(art);
  return { art, wrap, headerRow, text, timeEl,
    target: { tweetContainer: art, headerRow, timeEl, isReply: true,
      linkInfo: { authorHandle: handle, id: String(id), url: 'https://x.com/' + handle + '/status/' + id } } };
}

// ---- 作者卡 ----
{
  const doc = makeDocument();
  const winListeners = {};
  const ctx = { console, setTimeout, clearTimeout, document: doc, location: { pathname: '/home' } };
  ctx.globalThis = ctx; ctx.window = ctx;
  ctx.addEventListener = (type, fn) => { (winListeners[type] ||= []).push(fn); };
  ctx.XAM = { authorCardFormat: require(path.join(ROOT, 'src/author-card-format.js')) };
  vm.createContext(ctx);
  vm.runInContext(read('src/author-card.js'), ctx);
  const profiles = { alice: 100, bob: 200 };
  const host = {
    isAuthorCardEnabled: () => true, isDark: () => false, lang: () => 'zh',
    membership: { active: () => false }, metrics: () => null, hasBenchmark: () => false,
    authorProfile: (h) => ({ handle: h, followers: profiles[h] || 100, following: 50, bio: '简介', observedAt: profiles[h] }),
  };
  const tool = ctx.XAM.feedTools[0](host);
  const A = makeArticle(doc, 'alice', 101), B = makeArticle(doc, 'bob', 102);
  const cards = () => doc.querySelectorAll('[data-xam-author-card]');

  tool.scan([A.target, B.target], true, null, null); // 全量
  ok(cards().length === 2, '全量扫描两张作者卡');
  const [cardA, cardB] = cards();
  ok(cardA.hasAttribute('data-xam-owned') && cardB.hasAttribute('data-xam-owned'),
    '卡根带 data-xam-owned（删/加不自激）');

  // ping-pong 模拟：两组脏集轮流扫，卡节点身份不变、永不被删
  for (let i = 0; i < 5; i++) {
    tool.scan([A.target], true, null, { partial: true, covered: [A.art] });
    tool.scan([B.target], true, null, { partial: true, covered: [B.art] });
  }
  ok(cards().length === 2 && cards()[0] === cardA && cards()[1] === cardB,
    '子集轮流扫描不删子集外卡（ping-pong 根治）');

  tool.scan([], true, null, { partial: true, covered: [] });
  ok(cards().length === 2, '空脏集不全删');

  // profiles-updated 旁路：lastTargets 为空子集后事件重扫不得删卡；
  // lastTargets=[A] 时事件重扫也不得删 B
  for (const fn of winListeners['xam:author-profiles-updated'] || []) fn();
  ok(cards().length === 2, 'profiles-updated 空 lastTargets 不删卡');
  tool.scan([A.target], true, null, { partial: true, covered: [A.art] });
  for (const fn of winListeners['xam:author-profiles-updated'] || []) fn();
  ok(cards().length === 2 && cards().includes(cardB), 'profiles-updated 子集重扫不删子集外卡');

  // 悬浮洞察面板打开/档案数据更新播种：mergeAuthorProfiles 发
  // profiles-updated（rescanLast partial）+ scheduleScan(0) 全量；
  // 数据变了只原地重渲染覆盖内卡，子集外卡节点不变、不被删
  profiles.alice = 101;
  for (const fn of winListeners['xam:author-profiles-updated'] || []) fn();
  ok(cards().length === 2 && cards()[0] === cardA && cards()[1] === cardB,
    '档案数据更新播种不删子集外卡、覆盖内原地更新');

  // covered 内失效卡照清：B 的 article 脏了但没产出 target（handle 消失）
  tool.scan([A.target], true, null, { partial: true, covered: [A.art, B.art] });
  ok(cards().length === 1 && cards()[0] === cardA, 'covered 内无 target 的旧卡被清、覆盖外不动');

  tool.scan([A.target, B.target], true, null, null);
  ok(cards().length === 2, '全量扫描补回 B 卡');
  tool.scan([A.target], true, null, null); // 全量只剩 A
  ok(cards().length === 1, '全量扫描全局清理保留');
}

// ---- 通知父帖卡 ----
{
  const doc = makeDocument();
  const ctx = { console, setTimeout, clearTimeout, document: doc, location: { pathname: '/notifications' } };
  ctx.globalThis = ctx; ctx.window = ctx;
  ctx.addEventListener = () => {};
  ctx.XAM = {
    copilot: { isInsideQuotedCard: () => false, restrictedPost: () => false },
    radar: {},
    view: { L: (zh) => zh, TIP_POST_BADGE_HTML: '<svg></svg>' },
  };
  vm.createContext(ctx);
  vm.runInContext(read('src/store/notification-parent/index.js'), ctx);
  const meta = {
    11: { id: '11', inReplyToStatusId: '1', mediaItems: [] },
    22: { id: '22', inReplyToStatusId: '2', mediaItems: [] },
    1: { id: '1', authorHandle: 'alice', text: '原帖一', mediaItems: [] },
    2: { id: '2', authorHandle: 'bob', text: '原帖二', mediaItems: [] },
  };
  const host = {
    activeAccount: () => 'me', isDark: () => false, lang: () => 'zh',
    metadata: (id) => meta[String(id)] || null, cachedPost: () => null,
  };
  const tool = ctx.XAM.feedTools[0](host);
  const A = makeArticle(doc, 'me', 11), B = makeArticle(doc, 'me', 22);
  const nodes = () => doc.querySelectorAll('[data-xam-notification-parent]');

  tool.scan([A.target, B.target], true, null, null);
  ok(nodes().length === 2, '通知全量扫描两张父帖卡');
  ok(nodes().every((el) => el.hasAttribute('data-xam-owned')), '父帖卡根带 data-xam-owned');
  const [nodeA, nodeB] = nodes();
  for (let i = 0; i < 5; i++) {
    tool.scan([A.target], true, null, { partial: true, covered: [A.art] });
    tool.scan([B.target], true, null, { partial: true, covered: [B.art] });
  }
  ok(nodes().length === 2 && nodes()[0] === nodeA && nodes()[1] === nodeB,
    '通知子集轮流扫描不删子集外父帖卡');
  tool.scan([], true, null, { partial: true, covered: [] });
  ok(nodes().length === 2, '通知空脏集不全删');
  tool.scan([A.target], true, null, { partial: true, covered: [A.art, B.art] });
  ok(nodes().length === 1 && nodes()[0] === nodeA, '通知 covered 内失效行照清');
  tool.scan([A.target, B.target], true, null, null);
  ok(nodes().length === 2, '通知全量补回');
  tool.scan([A.target], true, null, null);
  ok(nodes().length === 1, '通知全量全局清理保留');
}

// ---- settings dirtyArticles 自激过滤 ----
{
  const doc = makeDocument();
  const ctx = { console, setTimeout, clearTimeout, document: doc, location: { pathname: '/home' },
    chrome: { storage: { local: {}, onChanged: { addListener() {} } }, runtime: {} } };
  ctx.globalThis = ctx; ctx.window = ctx; ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('src/settings.js'), ctx);
  const A = makeArticle(doc, 'alice', 101);
  const card = new El('div');
  card.setAttribute('data-xam-author-card', '1'); card.setAttribute('data-xam-owned', '1');
  A.wrap.appendChild(card);
  const dirty = ctx.XAM.dirtyArticles;
  ok(dirty([{ target: A.wrap, addedNodes: [card], removedNodes: [] }]).size === 0,
    '作者卡插入不脏化所在 article');
  ok(dirty([{ target: A.wrap, addedNodes: [], removedNodes: [card] }]).size === 0,
    '作者卡移除不脏化所在 article');
  const parentCard = new El('div');
  parentCard.setAttribute('data-xam-notification-parent', '1');
  ok(dirty([{ target: A.wrap, addedNodes: [parentCard], removedNodes: [] }]).size === 0,
    '旧版父帖卡（无 owned 标记）插入不脏化');
  const real = new El('div');
  ok(dirty([{ target: A.wrap, addedNodes: [real], removedNodes: [] }]).has(A.art),
    'X 真实节点插入照常脏化');
  ok(dirty([{ target: A.wrap, addedNodes: [card, real], removedNodes: [] }]).has(A.art),
    '自有+X 节点混合插入照常脏化');
}

// ---- 宿主接线锁定 ----
const content = read('src/content.js');
ok(content.includes("{ partial: true, covered: arts }") &&
   content.includes('tool.scan(targets, true, changedCells, scanOpts)'),
  'content 脏集扫描传 partial+covered、全量传 null');
ok(content.includes('[data-xam-author-card], [data-xam-notification-parent]'),
  'isXamOwned 名单兜旧版残留卡');

console.log('timeline pingpong partial scan ok ' + n + ' assertions');
