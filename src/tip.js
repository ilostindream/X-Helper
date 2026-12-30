/* X助手 · 黑底小气泡悬浮说明（v1.9.95 面板式，2026-12-15 改黑气泡与全站统一）
 * 只作用于扩展自身页面（设置页 options / 弹窗 popup），不注入 X 页面。
 *
 * 为什么需要它：浏览器原生 title 提示无法用 CSS 改样式。这里把 [title] 转成
 * [data-xam-tip] 并移除原生 title（不移除会两个一起弹），用事件委托 + 一个
 * 单例浮层显示与 X 页面 tooltip-core 相同规格的黑底小气泡（无面板标题头）。
 *
 * 动态生成的元素（设置的 render() 用 innerHTML 重建列表）靠 MutationObserver 增量转换。
 */
(function () {
  'use strict';
  const ATTR = 'data-xam-tip';
  const SEL = '[' + ATTR + ']';
  const SHOW_DELAY = 160, HIDE_DELAY = 120;
  let tip = null, cur = null, showTimer = 0, hideTimer = 0, observer = null, inited = false;

  // title -> data-xam-tip。原生 title 必须移除，否则两个提示会一起出现。
  function convertOne(el) {
    if (!el || el.nodeType !== 1 || !el.getAttribute) return;
    const t = el.getAttribute('title');
    if (t == null || !String(t).trim()) return;
    if (el.getAttribute(ATTR) === String(t)) {   // JS 反复写同一个 title，别重复覆盖
      el.removeAttribute('title');
      return;
    }
    el.setAttribute(ATTR, String(t));
    el.removeAttribute('title');                  // 触发的 attributes 回调里已无 title，不会死循环
  }
  function convert(root) {
    if (!root) return;
    if (root.nodeType === 1) convertOne(root);
    if (root.querySelectorAll) {
      const list = root.querySelectorAll('[title]');   // 静态 NodeList，遍历中移除属性安全
      for (let i = 0; i < list.length; i++) convertOne(list[i]);
    }
  }

  function ensure() {
    if (tip) return tip;
    tip = document.createElement('div');
    tip.className = 'xam-tip';
    tip.id = 'xamTip';
    tip.setAttribute('role', 'tooltip');
    const bd = document.createElement('div');
    bd.className = 'xam-tip-bd';
    const ar = document.createElement('span');
    ar.className = 'xam-tip-arrow';
    tip.appendChild(bd); tip.appendChild(ar);
    (document.body || document.documentElement).appendChild(tip);
    return tip;
  }

  // 统一黑气泡规格（三套实现一致）：优先上方、空间不够翻下方；gap10/pad8；
  // 箭头 10x10、偏移 -4、ax 夹 [14,w-14]；显示延迟160/隐藏120（聚焦立即）。
  const SPEC = { showDelay: 160, hideDelay: 120, gap: 10, pad: 8, arrow: 10, axClamp: 14 };
  function place(el, t, vw, vh) {
    const r = el.getBoundingClientRect();
    const tw = t.offsetWidth || 220, th = t.offsetHeight || 64;
    const W = vw || window.innerWidth || 1024, H = vh || window.innerHeight || 768;
    let left = r.left + r.width / 2 - tw / 2;
    left = Math.max(SPEC.pad, Math.min(left, W - tw - SPEC.pad));
    const above = (r.top - th - SPEC.gap) >= SPEC.pad ||
      (r.top - th - SPEC.gap) > (H - r.bottom - th - SPEC.gap);
    let top = above ? r.top - th - SPEC.gap : r.bottom + SPEC.gap;
    top = Math.max(SPEC.pad, Math.min(top, H - th - SPEC.pad));
    const side = above ? 'top' : 'bottom';
    const ax = Math.max(SPEC.axClamp, Math.min(r.left + r.width / 2 - left, tw - SPEC.axClamp));
    t.style.left = Math.round(left) + 'px';
    t.style.top = Math.round(top) + 'px';
    t.style.setProperty('--ax', Math.round(ax) + 'px');
    t.setAttribute('data-side', side);
    t.setAttribute('data-arrow', side === 'top' ? 'bottom' : 'top'); // 兼容旧属性
    return { left: Math.round(left), top: Math.round(top), side: side, arrow: side === 'top' ? 'bottom' : 'top', ax: Math.round(ax) };
  }

  function clearTimers() { clearTimeout(showTimer); clearTimeout(hideTimer); }
  /* 合成事件守卫一处收口：
   * 合成 mouseover 不弹气泡、合成 mouseout 不排关气泡、
   * 合成 focusin 不弹气泡、合成 focusout 不排关气泡、
   * 合成 scroll/resize 不关气泡、合成 click 不关气泡；
   * 内部无参 hide() 不带事件，不受守卫影响。拖拽中
   * （buttons 非 0）同样不弹，免得拖选时气泡乱跳。 */
  const syntheticEvent = (e) => !!e && e.isTrusted === false;
  const hoverBlocked = (e) => syntheticEvent(e) || !!(e && e.buttons);
  /* Esc 收气泡的放行判定：只认真实 Esc——IME 组词中、合成、
   * 已被别处处理过的 Esc 不关层、不抢焦点；无当前气泡不动作。 */
  const escCloseOk = (e) => !!cur && !!e && e.key === 'Escape'
    && !e.isComposing && e.keyCode !== 229
    && !syntheticEvent(e) && !e.defaultPrevented;
  function hide(e) { if (syntheticEvent(e)) return; clearTimers(); cur = null; if (tip) tip.classList.remove('on'); }
  function scheduleHide(e) { if (syntheticEvent(e)) return; clearTimeout(showTimer); hideTimer = setTimeout(hide, HIDE_DELAY); }
  function show(el) {
    const txt = el && el.getAttribute ? el.getAttribute(ATTR) : '';
    if (!txt) return;
    clearTimers();
    cur = el;
    const t = ensure();
    t.querySelector('.xam-tip-bd').textContent = txt;
    t.style.left = '-9999px'; t.style.top = '-9999px';   // 先移出视口再量尺寸
    t.classList.add('on');
    place(el, t);
  }
  function onOver(e) {
    if (hoverBlocked(e)) return;
    const target = e && e.target;
    const el = target && target.closest ? target.closest(SEL) : null;
    if (!el) { scheduleHide(); return; }
    if (el === cur) { clearTimeout(hideTimer); return; }
    clearTimers();
    // 延时回调复检 isConnected：等待期内元素被摘除就不弹脱离文档的气泡
    showTimer = setTimeout(function () { if (el.isConnected !== false) show(el); }, SHOW_DELAY);
  }
  function onOut(e) {
    if (syntheticEvent(e)) return;
    const target = e && e.target;
    const el = target && target.closest ? target.closest(SEL) : null;
    if (el && el === cur) {
      const to = e && e.relatedTarget;
      if (to && el.contains && el.contains(to)) return;   // 移到内部子元素，不算离开
    }
    scheduleHide();
  }

  function init() {
    if (inited) return; // 重复 init 不叠加监听/观察器
    if (!document || !document.addEventListener) return;
    inited = true;
    convert(document);
    document.addEventListener('mouseover', onOver, true);
    document.addEventListener('mouseout', onOut, true);
    document.addEventListener('focusin', function (e) {
      if (syntheticEvent(e)) return;
      const el = e.target && e.target.closest ? e.target.closest(SEL) : null;
      if (el) show(el);
    }, true);
    document.addEventListener('focusout', scheduleHide, true);
    // Esc 收气泡并把焦点还给触发元素；点击后气泡立即收起，
    // 不滞留遮挡触发元素本身。click 必须把事件传给 hide，
    // 否则合成 click 会绕过守卫误关气泡。
    document.addEventListener('keydown', function (e) {
      if (!escCloseOk(e)) return;
      var el = cur;
      hide();
      if (el && el.focus) el.focus({ preventScroll: true });
    }, true);
    document.addEventListener('click', function (e) { hide(e); }, true);
    document.addEventListener('scroll', hide, { capture: true, passive: true }); // r54a passive 不阻塞滚动
    window.addEventListener('resize', hide, { passive: true });
    if (typeof MutationObserver !== 'undefined' && document.body) {
      observer = new MutationObserver(function (recs) {
        for (let i = 0; i < recs.length; i++) {
          const r = recs[i];
          if (r.type === 'childList') {
            for (let j = 0; j < r.addedNodes.length; j++) convert(r.addedNodes[j]);
          } else if (r.type === 'attributes' && r.attributeName === 'title') {
            convertOne(r.target);
          }
        }
      });
      observer.observe(document.body, {
        childList: true, subtree: true, attributes: true, attributeFilter: ['title']
      });
    }
  }

  window.XamTip = {
    convert: convert, convertOne: convertOne, place: place,
    show: show, hide: hide, init: init, SPEC: SPEC
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
