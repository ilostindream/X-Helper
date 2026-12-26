/* 第23轮 G：一键全部回复/点赞按钮位置与原扩展对齐。
 * 出处：XGuru 0.1.45 src/pro/post-reply-all/index.js
 *  - replyAllSpirit :21-30 / likeAllSpirit :32-40（图标道具）
 *  - isVisibleControl/nextNonBarSibling/locateSlot :311-379（挂载落点）
 *  - css .xgpra-bar/.xgpra-btn :382-400（间距/样式数值，Pro 角标 :393 不移植）
 *  - ensureBar 两钮顺序 :1230-1282、scan 插入守卫 :1311-1314
 * 类名映射：data-xguru-inline-reply-btn→.xam-inline-reply-btn、
 * data-xguru-write-btn→.xam-ai-btn、data-xguru-polish→.xam-polish-btn、
 * BAR_ATTR(data-xguru-post-tools)→data-xam-reply-all。 */
const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..');
const rr = fs.readFileSync(path.join(root, 'src/reply-review.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'src/reply-review.css'), 'utf8');
const en = JSON.parse(fs.readFileSync(path.join(root, 'src/i18n-en.json'), 'utf8'));
const ja = JSON.parse(fs.readFileSync(path.join(root, 'src/i18n-ja.json'), 'utf8'));
let pass = 0, fail = 0;
const t = (name, cond) => { if (cond) { pass++; } else { fail++; console.log('FAIL', name); } };

/* ---- 假 DOM：只实现 locateReplyAllSlot 用到的选择器子集 ---- */
function matchSimple(el, sel) {
  sel = sel.trim();
  const m = sel.match(/^([a-zA-Z][\w-]*)?((?:\.[-\w]+|\[[^\]]+\])*)$/);
  if (!m) return false;
  if (m[1] && el.tagName !== m[1].toUpperCase()) return false;
  const rest = m[2] || '';
  for (const part of rest.match(/\.[-\w]+|\[[^\]]+\]/g) || []) {
    if (part[0] === '.') {
      if (!(el.attrs.class || '').split(/\s+/).includes(part.slice(1))) return false;
    } else {
      const am = part.slice(1, -1).match(/^([-\w]+)(?:(\^?=)"([^"]*)")?$/);
      if (!am) return false;
      const v = el.getAttribute(am[1]);
      if (v === null) return false;
      if (am[2] === '=' && v !== am[3]) return false;
      if (am[2] === '^=' && !v.startsWith(am[3])) return false;
    }
  }
  return true;
}
const matches = (el, sel) => sel.split(',').some((s) => matchSimple(el, s));
class El {
  constructor(tag, attrs, text) {
    this.tagName = tag.toUpperCase(); this.attrs = attrs || {}; this._text = text || '';
    this.children = []; this.parentElement = null; this.nodeType = 1; this.rects = 1;
  }
  get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  append(...kids) { for (const k of kids) { k.parentElement = this; this.children.push(k); } return this; }
  get nextSibling() {
    if (!this.parentElement) return null;
    const i = this.parentElement.children.indexOf(this);
    return this.parentElement.children[i + 1] || null;
  }
  closest(sel) { let c = this; while (c) { if (matches(c, sel)) return c; c = c.parentElement; } return null; }
  querySelectorAll(sel) {
    const out = [];
    const walk = (n) => { for (const c of n.children) { if (matches(c, sel)) out.push(c); walk(c); } };
    walk(this); return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  getClientRects() { return this.rects ? [{}] : []; }
}
const el = (tag, attrs, text) => new El(tag, attrs, text);
function locate(main) {
  const seg = rr.slice(rr.indexOf('  function isVisibleReplyAllControl'),
    rr.indexOf('  let replyAllBar = null;'));
  const document = { querySelector: (s) => (s === 'main' ? main : null), body: main };
  return new Function('document', seg + '\nreturn locateReplyAllSlot;')(document)();
}
const inlineBtn = (label) => el('button', { 'data-testid': 'tweetButtonInline' }, label || 'Reply');
const editor = () => el('div', { contenteditable: 'true', 'data-testid': 'tweetTextarea_0' });

/* 1. 主落点：编辑器 cellInnerDiv 末尾 append（before=null）；
 *    cell 内含 article 也不改判（原版看 cell.closest，非 querySelector） */
{
  const cell = el('div', { 'data-testid': 'cellInnerDiv' });
  const form = el('form'); form.append(editor(), inlineBtn());
  cell.append(el('article'), form);
  const main = el('main'); main.append(el('section').append(cell));
  const slot = locate(main);
  t('cell 落点 append', slot && slot.parent === cell && slot.before === null);
}
/* 2. cell 在 article 内 → form 之后首个兄弟之前；已挂的本条被跳过 */
{
  const after = el('div'); const bar = el('div', { 'data-xam-reply-all': '1' });
  const form = el('form'); form.append(editor(), inlineBtn());
  const wrap = el('div'); wrap.append(form, bar, after);
  const cell = el('div', { 'data-testid': 'cellInnerDiv' }); cell.append(wrap);
  const main = el('main'); main.append(el('article').append(cell));
  const slot = locate(main);
  t('form 落点跳过本条', slot && slot.parent === wrap && slot.before === after);
}
/* 3. 发帖钮（Post）不算回复编辑器；大小写不敏感（原版 POST_SUBMIT_RE /i） */
{
  const cell = el('div', { 'data-testid': 'cellInnerDiv' });
  const form = el('form'); form.append(editor(), inlineBtn('post'));
  cell.append(form);
  const main = el('main'); main.append(cell);
  t('Post 钮不出条', locate(main) === null);
}
/* 4. 不可见候选：dialog / inert / article 内无 form / 无 rects 均排除 */
for (const [name, build] of [
  ['dialog', (b) => el('div', { role: 'dialog' }).append(b)],
  ['inert', (b) => el('div', { inert: '' }).append(b)],
  ['article 无 form', (b) => el('article').append(b)],
]) {
  const cell = el('div', { 'data-testid': 'cellInnerDiv' });
  cell.append(build(inlineBtn()));
  const main = el('main'); main.append(cell);
  t('排除 ' + name, locate(main) === null);
}
{
  const btn = inlineBtn(); btn.rects = 0;
  const cell = el('div', { 'data-testid': 'cellInnerDiv' });
  cell.append(el('form').append(editor(), btn));
  const main = el('main'); main.append(cell);
  // 原版口径：无 rects 候选被跳过，但 form 兜底（编辑器+Reply 钮）仍挂 cell
  const slot = locate(main);
  t('无 rects 候选跳过、form 兜底挂 cell', slot && slot.parent === cell && slot.before === null);
}
/* 5. 无 cell/form：含编辑器信号的祖先之后；祖先父级即 scope 时不出条；
 *    通用 contenteditable（无 tweetTextarea_ 前缀）不算信号 */
{
  const after = el('div');
  const host = el('div'); host.append(editor(), inlineBtn());
  const wrap = el('div'); wrap.append(host, after);
  const main = el('main'); main.append(wrap);
  const slot = locate(main);
  t('祖先落点', slot && slot.parent === wrap && slot.before === after);
}
{
  const host = el('div'); host.append(editor(), inlineBtn());
  const main = el('main'); main.append(host);
  t('祖先父级=scope 不出条', locate(main) === null);
}
{
  const host = el('div');
  host.append(el('div', { contenteditable: 'true' }), inlineBtn());
  const wrap = el('div'); wrap.append(host, el('div'));
  const main = el('main'); main.append(wrap);
  t('通用 contenteditable 非信号', locate(main) === null);
}
/* 6. form 兜底：无内联候选，带编辑器+回复提交钮的 form；
 *    咱们 AI/润色/内联钮即使文案像「回复」也不算提交钮 */
{
  const cell = el('div', { 'data-testid': 'cellInnerDiv' });
  const form = el('form');
  form.append(el('textarea'), el('button', {}, '回复'));
  cell.append(form);
  const main = el('main'); main.append(cell);
  const slot = locate(main);
  t('form 兜底 cell 落点', slot && slot.parent === cell && slot.before === null);
}
{
  const cell = el('div', { 'data-testid': 'cellInnerDiv' });
  const form = el('form');
  form.append(el('textarea'),
    el('button', { class: 'xam-polish-btn' }, '回复'),
    el('button', { class: 'xam-ai-btn' }, 'Reply'));
  cell.append(form);
  const main = el('main'); main.append(cell);
  t('form 兜底排除自有钮', locate(main) === null);
}
/* 7. 咱们内联回复钮（.xam-inline-reply-btn）同原版 data-xguru-inline-reply-btn 候选 */
{
  const cell = el('div', { 'data-testid': 'cellInnerDiv' });
  const form = el('form');
  form.append(editor(), el('button', { class: 'xam-eval-btn xam-inline-reply-btn' }, '帮我评价'));
  cell.append(form);
  const main = el('main'); main.append(cell);
  const slot = locate(main);
  t('内联回复钮候选', slot && slot.parent === cell && slot.before === null);
}

/* ---- 样式数值（原版 :382-400 逐字，类名映射后） ---- */
for (const rule of [
  '.xam-reply-all-bar{display:flex;align-items:center;flex-wrap:wrap;gap:12px;padding:12px 16px 10px;box-sizing:border-box;border-top:1px solid #eff3f4;border-bottom:1px solid #eff3f4;background:transparent}',
  '.xam-reply-all-bar.dark{border-top-color:#2f3336;border-bottom-color:#2f3336}',
  '.xam-reply-all-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:32px;padding:0 12px;border-radius:999px;',
  'font:700 13px/1 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"PingFang SC",sans-serif;white-space:nowrap;transition:background-color .15s ease,border-color .15s ease,color .15s ease,transform .1s ease}',
  '.xam-reply-all-btn:hover,.xam-reply-all-btn:focus-visible{background:rgba(29,155,240,.14);border-color:rgba(29,155,240,.5);color:#1d9bf0;outline:none}',
  '.xam-reply-all-btn:active{transform:scale(.97)}',
  '.xam-reply-all-btn svg{flex:none;width:22px;height:20px}',
  '.xam-reply-all-btn.is-like{background:rgba(249,24,128,.07);border-color:rgba(249,24,128,.3)}',
  '.xam-reply-all-btn.is-like.is-running{background:rgba(249,24,128,.16);border-color:rgba(249,24,128,.65);color:#d6146f}',
  '.xam-reply-all-bar.dark .xam-reply-all-btn.is-like:hover,.xam-reply-all-bar.dark .xam-reply-all-btn.is-like:focus-visible,.xam-reply-all-bar.dark .xam-reply-all-btn.is-like.is-running{background:rgba(249,24,128,.22);border-color:rgba(255,107,171,.6);color:#ff6bab}',
]) t('css ' + rule.slice(0, 48), css.includes(rule));
t('无 Pro 角标样式', !css.includes('.xguru-pro-corner{'));

/* ---- 图标/顺序/插入守卫 ---- */
t('回复气泡道具原版路径', rr.includes('M47 16h25a8 8 0 0 1 8 8v15a8 8 0 0 1-8 8H59l-9 7v-7h-3a8 8 0 0 1-8-8V24a8 8 0 0 1 8-8Z')
  && rr.includes("btn.innerHTML = replyAllSpirit() + '<span></span>'"));
t('不再误用 FEED_SPIRITS.post', !rr.includes('core.FEED_SPIRITS.post'));
t('点赞心形道具原版路径', rr.includes('M60 51C60 51 43 40.5 43 29.2a9.6 9.6 0 0 1 17-6.1 9.6 9.6 0 0 1 17 6.1C77 40.5 60 51 60 51Z'));
{
  const barSeg = rr.slice(rr.indexOf('function syncPostReplyAllBar'));
  t('两钮顺序 回复→点赞', barSeg.indexOf('replyAllBar.appendChild(btn)') >= 0
    && barSeg.indexOf('replyAllBar.appendChild(btn)') < barSeg.indexOf('replyAllBar.appendChild(likeBtnEl)'));
  t('插入守卫原版口径', barSeg.includes('const targetBefore = slot.before === replyAllBar ? replyAllBar.nextSibling : (slot.before || null);')
    && barSeg.includes('if (replyAllBar.parentElement !== slot.parent || (targetBefore && replyAllBar.nextSibling !== targetBefore))'));
  t('功能逻辑未动（巡检/点赞入口）', barSeg.includes('openPostPatrol(pid)') && barSeg.includes('runDomLikeShow({ postId: pid }, owner, runValid)'));
}
/* ---- 三语 ---- */
t('en 两钮', en['一键全部回复'] === 'Reply All' && en['一键全部点赞'] === 'Like All');
t('ja 两钮', ja['一键全部回复'] === 'すべてに返信' && ja['一键全部点赞'] === 'すべてにいいね');
t('不接 xguru.org', !rr.includes('xguru.org'));

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
