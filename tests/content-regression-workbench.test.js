'use strict';
/* 第十三轮 C 区：content/悬浮/点击/路由遗漏对原版（商店版 0.1.26 出处见各注释） */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const wb = read('workbench.js');
const tt = read('tooltip-core.js');
const front = read('ai-sprite-front.js');
const rr = read('reply-review.js');
const content = read('content.js');
const sprite = read('ai-sprite.js');
const xrank = read('x-rank.js');

// main.js:4072-4111 bindAutoHideScrollbars：四处滚动区 JS 加 xp-scrolling（1100ms）
{ // S1-15 ahReveal 收口 settings 一份，四处只引用
  const st = read('settings.js');
  assert.ok(st.includes("classList.add('xp-scrolling')") && st.includes("classList.remove('xp-scrolling')"), 'settings ahReveal 加/摘类');
  assert.ok(st.includes('ahRevealMs: 1100'), 'settings 1100ms 阈值登记');
  for (const [name, s] of [['workbench', wb], ['front', front], ['reply-review', rr], ['x-rank', xrank]]) {
    assert.ok(s.includes('XAM.ahReveal'), name + ' 引用共用 ahReveal');
    assert.ok(s.includes(name === 'reply-review' ? '审查根事件守卫组' : name === 'workbench' ? 'xp-scrolling 露出滚动条' : 'bindAutoHideScrollbars'), name + ' 出处标注');
  }
}
assert.ok(rr.includes("scrollAreaOf(ev, '.rg-list, .rg-set-body, .rg-draft-inp')"), 'rg 滚轮选择器');
assert.ok(xrank.includes("cur.matches('.xrk-list')"), 'x-rank 滚轮选择器');

// main.js:3953-3981 setScrollLock：共享锁 html+body 双轴 important，wb/rr 共用
{
  assert.ok(tt.includes('window.XAM.scrollLock'), '共享滚动锁');
  assert.ok(tt.includes("['overflow-x', 'overflow-y']"), '双轴');
  assert.ok(tt.includes("setProperty(axis, 'hidden', 'important')"), 'hidden important');
  assert.ok(tt.includes("getPropertyPriority(it.axis) === 'important'"), '恢复守卫');
  assert.ok(wb.includes("shared.lock('wb:' + name)"), 'wb 走共享锁');
  assert.ok(rr.includes("shared.lock('reply-review')"), 'rr 走共享锁');
  assert.ok(!rr.includes('document.documentElement.style.overflow ='), 'rr 旧简写锁已清');
}

// main.js:9400-9402 / 5688 IME 守卫：Enter 提交与各 Esc 关层
{
  for (const k of ['submitQuickVoice(quickInp.value, false)', 'createVoice(); } });',
    "(activeTask === 'write' || activeTask === 'topics')", "$('xfDirection').addEventListener('keydown'"]) { // 十九轮 C 区：主题框 Enter 扩到 topics 任务
    const seg = front.slice(Math.max(0, front.indexOf(k) - 220), front.indexOf(k) + 160);
    assert.ok(seg.includes('isComposing'), 'front Enter IME: ' + k.slice(0, 24));
  }
  assert.ok(front.includes("e.key !== 'Escape' || e.isComposing || e.keyCode === 229"), 'front Esc IME');
  assert.ok(wb.includes("acctMenuOpen && e.isTrusted !== false && !e.defaultPrevented && !(C.isImeEvent && C.isImeEvent(e))"), 'wb 账号菜单 Esc IME+合成守卫');
  assert.ok(content.includes("if (!bkWrap || bkWrap.style.display === 'none') return;"), 'bk Esc 在');
  assert.ok((content.match(/e\.isComposing \|\| e\.keyCode === 229/g) || []).length >= 2, 'content Esc/menu IME');
  assert.ok(sprite.includes("!e.isComposing && e.keyCode !== 229 && e.isTrusted !== false && !e.defaultPrevented && !$('asPanel').hidden"), 'legacy sprite Esc IME+合成');
  assert.ok(rr.includes("ev.key === 'Escape' && !ev.isComposing") && rr.includes('ev.keyCode !== 229 && !syntheticEvent(ev)'), 'rr Esc IME');
}

// main.js:9414-9450 Esc 分层 + 6226/7668 点菜单外关（reply-review 静音菜单/peek）
{
  const esc = rr.slice(rr.indexOf("if (muteMenuOpen && root.querySelector('.cp-mute-menu'))"),
    rr.indexOf('closeModal(root);', rr.indexOf("'.cp-mute-menu'")));
  assert.ok(esc.includes('muteMenuOpen = false;'), 'Esc 先关菜单');
  assert.ok(esc.includes("root.querySelector('.xam-rv-peek')"), 'Esc 关 peek');
  assert.ok(rr.includes("ev.target.closest('.cp-mute-wrap')"), '外部点击判菜单内');
  assert.ok(rr.includes('lastPeekOpts = o;'), 'peek 重渲染留 opts');
}

// main.js:4285-4297/7658/9429 时区选择器 Enter/Esc 分层/外部点击
{
  assert.ok(wb.includes('function bodyEnterShortcut(e)') && wb.includes("e.target.id === 'xwbTzQuery'"), 'tz Enter'); // 第十七批：Enter 快捷收口 bodyEnterShortcut
  assert.ok(wb.includes("root.querySelector('#xwbTzList [data-act=\"tz-pick\"]')"), 'tz Enter 首项');
  assert.ok(wb.includes("e.key !== 'Escape' || !tzPopOpen || !wbSetOpen"), 'tz Esc 分层'); // 第十七批：收口 closeTzPickerOnEsc
  assert.ok(wb.includes('function dismissTzPickerOnOutsideClick(e)') && wb.includes("e.target.closest('.xwb-tz-picker')"), 'tz 外部点击关');
}

// studio-actions.js:137-174/183-185 分身选择器 focusin/resize/scroll 关、悬浮 Esc、选中露出
{
  assert.ok(wb.includes('closeVoicePickerAny'), 'voice 外部关');
  assert.ok(wb.includes("window.addEventListener('resize', closeVoicePickerAny)"), 'voice resize 关');
  assert.ok(wb.includes('!voicePickerOpen || !voicePickerHover'), 'voice 悬浮 Esc');
  assert.ok(wb.includes('menu.scrollTop = sel.offsetTop - 48'), 'voice 选中露出 -48');
  assert.ok((wb.match(/revealVoiceSelected\(\)/g) || []).length >= 2, 'voice 露出双入口');
}

// 共享滚动锁实跑：双模块叠加、单轴原值、恢复守卫
{
  const mkStyle = (init) => {
    const m = new Map(Object.entries(init || {}));
    return {
      getPropertyValue: (k) => (m.get(k) || {}).v || '',
      getPropertyPriority: (k) => (m.get(k) || {}).p || '',
      setProperty: (k, v, p) => { if (v) m.set(k, { v, p: p || '' }); else m.delete(k); },
      _m: m,
    };
  };
  const html = { style: mkStyle({ 'overflow-y': { v: 'scroll', p: '' } }) };
  const body = { style: mkStyle({}) };
  const listeners = {};
  const fakeDoc = {
    documentElement: Object.assign(html, { dataset: {}, appendChild() {} }),
    body,
    getElementById: () => null,
    createElement: () => ({ style: {}, setAttribute() {}, addEventListener() {} }),
    addEventListener: (t, fn) => { listeners[t] = fn; },
  };
  const fakeWin = { addEventListener() {}, XAM: { Text: { esc: (s) => String(s) } } };
  fakeWin.window = fakeWin;
  const src = tt;
  new Function('window', 'document', 'getComputedStyle', src)(
    fakeWin, fakeDoc, () => ({ backgroundColor: 'rgb(255,255,255)' }));
  const lock = fakeWin.XAM.scrollLock;
  assert.ok(lock, 'scrollLock 导出');
  lock.lock('wb:gallery');
  lock.lock('reply-review');
  assert.strictEqual(html.style.getPropertyValue('overflow-y'), 'hidden');
  assert.strictEqual(body.style.getPropertyValue('overflow-x'), 'hidden');
  lock.unlock('wb:gallery');
  assert.strictEqual(html.style.getPropertyValue('overflow-y'), 'hidden', '叠加关一不解锁');
  lock.unlock('reply-review');
  assert.strictEqual(html.style.getPropertyValue('overflow-y'), 'scroll', '单轴原值恢复');
  assert.strictEqual(body.style.getPropertyValue('overflow-x'), '', 'body 恢复空');
  lock.unlock('reply-review'); // 重复关不负数/不误恢复
  assert.strictEqual(html.style.getPropertyValue('overflow-y'), 'scroll');
}

// main.js:4113-4148 withSegmentMotion/animateSegment 分段切换动画
{
  assert.ok(wb.includes('function captureSegmentMotion(ev)'), 'seg motion');
  assert.ok(wb.includes("pseudoElement: '::before', duration: 170, easing: 'cubic-bezier(.25,.55,.25,1)'"), 'seg timing 原值');
  assert.ok(wb.includes("scale(.9, .96)"), 'seg inset 原值');
  assert.ok((wb.match(/queueMicrotask\(segMotion\)/g) || []).length >= 2, 'seg 双委托入口');
  assert.ok(wb.includes("prefers-reduced-motion: reduce"), 'seg reduced-motion');
}

console.log('round13_c_content ok');
