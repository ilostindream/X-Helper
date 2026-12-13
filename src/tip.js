/* X助手 · 面板式悬浮说明（v1.9.95）
 * 只作用于扩展自身页面（设置页 options / 弹窗 popup），不注入 X 页面。
 *
 * 为什么需要它：浏览器原生 title 提示无法用 CSS 改样式，长说明挤成一条细框，
 * 截图里那种几十字的要求说明读起来很吃力。这里把 [title] 转成 [data-xam-tip]
 * 并移除原生 title（不移除会两个一起弹），用事件委托 + 一个单例浮层显示统一面板。
 *
 * 动态生成的元素（设置的 render() 用 innerHTML 重建列表）靠 MutationObserver 增量转换。
 */
(function () {
  'use strict';
  const t = (s) => { try { const g = (typeof window !== 'undefined' && window) || (typeof globalThis !== 'undefined' && globalThis); const f = g && g.XAM && g.XAM.t; return f ? f(s) : s; } catch (e) { return s; } }; // i18n v1.9.127：实时查当前语言，未加载 i18n-core 时恒等回退
  const ATTR = 'data-xam-tip';
  const SEL = '[' + ATTR + ']';
  const SHOW_DELAY = 160, HIDE_DELAY = 120;
  let tip = null, cur = null, showTimer = 0, hideTimer = 0, observer = null;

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

  function ensure() { try { if (typeof t !== 'function') t = function (s) { try { var f = (typeof window !== 'undefined' && window.XAM && window.XAM.t) || (typeof globalThis !== 'undefined' && globalThis.XAM && globalThis.XAM.t); return f ? f(s) : s; } catch (e) { return s; } }; } catch (e) {}
    if (tip) return tip;
    tip = document.createElement('div');
    tip.className = 'xam-tip';
    tip.id = 'xamTip';
    tip.setAttribute('role', 'tooltip');
    const hd = document.createElement('div');
    hd.className = 'xam-tip-hd';
    hd.textContent = t('说明');
    const bd = document.createElement('div');
    bd.className = 'xam-tip-bd';
    const ar = document.createElement('span');
    ar.className = 'xam-tip-arrow';
    tip.appendChild(hd); tip.appendChild(bd); tip.appendChild(ar);
    (document.body || document.documentElement).appendChild(tip);
    return tip;
  }

  // 定位：优先贴元素下方，空间不够翻到上方；水平居中并夹在视口内。
  // 箭头水平位置跟随元素中心（同样夹住，避免跑到圆角外面）。
  function place(el, t, vw, vh) {
    const r = el.getBoundingClientRect();
    const tw = t.offsetWidth || 220, th = t.offsetHeight || 64;
    const W = vw || window.innerWidth || 1024, H = vh || window.innerHeight || 768;
    let left = r.left + r.width / 2 - tw / 2;
    left = Math.max(8, Math.min(left, W - tw - 8));
    const below = r.bottom + 10;
    let top = below, arrow = 'top';
    if (top + th > H - 8) { top = r.top - th - 10; arrow = 'bottom'; }
    if (top < 8) { top = Math.max(8, Math.min(below, H - th - 8)); arrow = 'top'; }
    const ax = Math.max(16, Math.min(r.left + r.width / 2 - left, tw - 16));
    t.style.left = Math.round(left) + 'px';
    t.style.top = Math.round(top) + 'px';
    t.style.setProperty('--ax', Math.round(ax) + 'px');
    t.setAttribute('data-arrow', arrow);
    return { left: Math.round(left), top: Math.round(top), arrow: arrow, ax: Math.round(ax) };
  }

  function clearTimers() { clearTimeout(showTimer); clearTimeout(hideTimer); }
  function hide() { clearTimers(); cur = null; if (tip) tip.classList.remove('on'); }
  function scheduleHide() { clearTimeout(showTimer); hideTimer = setTimeout(hide, HIDE_DELAY); }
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
    const target = e && e.target;
    const el = target && target.closest ? target.closest(SEL) : null;
    if (!el) { scheduleHide(); return; }
    if (el === cur) { clearTimeout(hideTimer); return; }
    clearTimers();
    showTimer = setTimeout(function () { show(el); }, SHOW_DELAY);
  }
  function onOut(e) {
    const target = e && e.target;
    const el = target && target.closest ? target.closest(SEL) : null;
    if (el && el === cur) {
      const to = e && e.relatedTarget;
      if (to && el.contains && el.contains(to)) return;   // 移到内部子元素，不算离开
    }
    scheduleHide();
  }

  function init() {
    if (!document || !document.addEventListener) return;
    convert(document);
    document.addEventListener('mouseover', onOver, true);
    document.addEventListener('mouseout', onOut, true);
    document.addEventListener('focusin', function (e) {
      const el = e.target && e.target.closest ? e.target.closest(SEL) : null;
      if (el) show(el);
    }, true);
    document.addEventListener('focusout', scheduleHide, true);
    document.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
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
    show: show, hide: hide, init: init
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
