'use strict';
/* 保留项存在性：扩展重新加载/更新后旧 content script 断连时，页面提示
   刷新重连（含刷新前保存草稿提醒与刷新按钮）。Stone 2026-12-29 定为
   保留功能，后续 E 类切除不得误删（决策日志 D005）。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const content = fs.readFileSync(path.join(ROOT, 'src/content.js'), 'utf8');

let pass = 0;
const t = (name, fn) => { fn(); pass++; console.log('  ✓ ' + name); };

t('断连判定与提示卡函数在场', () => {
  assert.ok(content.includes('function ctxInvalidated('), '缺 ctxInvalidated');
  assert.ok(content.includes('function ctxReloadCard('), '缺 ctxReloadCard');
  assert.ok(/extension context invalidated/i.test(content), '缺断连错误匹配');
});
t('提示文案含保存草稿提醒与刷新动作', () => {
  assert.ok(content.includes('刷新前请先保存草稿'), '缺保存草稿提醒');
  assert.ok(content.includes('刷新本页'), '缺刷新按钮文案');
  assert.ok(content.includes('location.reload()'), '缺刷新动作');
});
t('幂等只提示一次且多处断连触发', () => {
  assert.ok(content.includes('__XAM_CTX_DEAD'), '缺幂等标记');
  assert.ok((content.match(/ctxReloadCard\(\)/g) || []).length >= 4, '断连触发点不足');
});
console.log(pass + ' passed, 0 failed');

/* D030 真执行：顶部胶囊提示条主动巡检断连（旧 update-peek 随更新提示组
   删除时连带删了主动判定，只剩 AI 调用时底部卡，Stone 反馈不提醒了）。
   模拟 chrome.runtime.id 消失 → 切回标签页应弹条，关闭后本页不再弹。 */
t('顶部提示条真执行：断连弹条/文案/不重复/关闭闩锁', () => {
  const vm = require('vm');
  const code = fs.readFileSync(path.join(ROOT, 'src/context-reload-banner.js'), 'utf8');
  const manifest = fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8');
  assert.ok(manifest.includes('"src/context-reload-banner.js"'), 'manifest 未接线提示条模块');
  function makeEl(tag) {
    return { tagName: tag, children: [], isConnected: false, id: '',
      appendChild(c) { c.isConnected = true; this.children.push(c); return c; },
      remove() { this.isConnected = false; },
      addEventListener() {},
      attachShadow() {
        const nodes = { b: { textContent: '' }, small: { textContent: '' },
          refresh: { textContent: '' }, dismiss: { setAttribute() {} } };
        this.shadowRoot = { innerHTML: '', nodes, _listeners: {},
          querySelector(s) { return s === 'b' ? nodes.b : s === 'small' ? nodes.small : s === '[data-refresh]' ? nodes.refresh : nodes.dismiss; },
          addEventListener(k, f) { this._listeners[k] = f; } };
        return this.shadowRoot;
      },
      getAttribute() { return null; } };
  }
  const docEl = makeEl('html');
  const listeners = {};
  const chrome = { runtime: { id: 'ext123' } };
  const ctx = { console, chrome,
    document: { documentElement: docEl, body: makeEl('body'), hidden: false,
      createElement: makeEl,
      getElementById(id) { return docEl.children.find((c) => c.id === id && c.isConnected) || null; },
      addEventListener(k, f) { listeners[k] = f; } },
    navigator: { language: 'zh-CN', languages: ['zh-CN'] },
    location: { reload() {} },
    getComputedStyle: () => ({ backgroundColor: 'rgb(255, 255, 255)' }),
    setInterval(f, ms) { ctx._poll = f; ctx._pollMs = ms; return 1; }, clearInterval() {} };
  ctx.globalThis = ctx; ctx.addEventListener = (k, f) => { listeners[k] = f; };
  vm.createContext(ctx); vm.runInContext(code, ctx);
  assert.strictEqual(ctx._pollMs, 1200, '巡检间隔应为 1.2s');
  assert.strictEqual(docEl.children.length, 0, '未断连不应弹');
  chrome.runtime.id = undefined;
  listeners.visibilitychange();
  assert.strictEqual(docEl.children.length, 1, '断连后切回标签应弹提示条');
  const host = docEl.children[0];
  assert.strictEqual(host.shadowRoot.nodes.b.textContent, '请刷新页面，重新连接 X助手');
  assert.strictEqual(host.shadowRoot.nodes.small.textContent, '刷新前请先保存草稿');
  assert.strictEqual(host.shadowRoot.nodes.refresh.textContent, '刷新页面');
  ctx._poll();
  assert.strictEqual(docEl.children.length, 1, '同一页面不重复弹');
  host.shadowRoot._listeners.click({ isTrusted: true, target: { closest: (s) => (s === '[data-dismiss]' ? {} : null) } });
  assert.strictEqual(host.isConnected, false, '点关闭应移除');
  assert.strictEqual(ctx.XAM.contextReloadBanner.check(), false, '关闭后本页不再弹');
});
console.log(pass + ' passed, 0 failed (含 D030)');
