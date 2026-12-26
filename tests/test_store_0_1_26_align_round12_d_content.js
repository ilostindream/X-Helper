'use strict';
/* 第十二轮 D 区：content/悬浮/点击/路由遗漏对原版（商店版 0.1.26 出处见各注释） */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const content = read('content.js');
const tooltip = read('tooltip-core.js');
const front = read('ai-sprite-front.js');
const translate = read('translate.js');
const fl = read('follower-lens.js');
const xrank = read('x-rank.js');
const wb = read('workbench.js');

// main.js:9905-9918 流速徽章是 button[type=button]，引用徽章 mouseenter stopPropagation
{
  const hits = (content.match(/createElement\('button'\);\s+el\.type = 'button';\s+el\.className = 'xam-heat/g) || []).length;
  assert.strictEqual(hits, 2, '本体+引用流速徽章均为 button');
  assert.ok(content.includes('function bindHeatBadge(el, d, vph, art, quoted)'), 'bindHeatBadge quoted 参数');
  assert.ok(content.includes('if (quoted) ev.stopPropagation(); showHeatTip(el, d, vph, art);'), '引用徽章 stopPropagation');
  assert.ok(content.includes('bindHeatBadge(el, d, vph, card, true);'), '引用徽章传 quoted');
  assert.ok(!content.includes("createElement('span');\n    el.className = 'xam-heat"), '旧 span 徽章已清');
}

// main.js tipHover 安全走廊：账号徽章 mouseleave 不再立即 hide
{
  assert.ok(!content.includes("badge.addEventListener('mouseleave', hideBadgeTip);"), '徽章立即 hide 已清');
  const seg = content.slice(content.indexOf("badge.addEventListener('mouseleave'"), content.indexOf('un.appendChild(badge);'));
  assert.ok(seg.includes('tt.leave(ev)') && seg.includes('tt.hideDelayed(260)'), '徽章走廊 260');
}

// main.js syncFeedVelocityBadges/syncFeedWriteButtons/removeAllFeedViewsSlots：关开关清浮层
{
  assert.ok(content.includes("art.querySelectorAll('.xam-heat-q').forEach((b) => b.remove());"), '关流速清引用徽章');
  const heatAt = content.indexOf('function heatMarker');
  const heatOff = content.slice(heatAt, content.indexOf('const idKey', heatAt));
  assert.ok(heatOff.includes('hideHeatTip();'), '关流速收浮层');
  const writeOff = content.slice(content.indexOf('function feedWriteBtn'), content.indexOf('const target = feedHeaderTarget'));
  assert.ok(writeOff.includes('hideWriteMenu(true);'), '关创作入口收菜单');
  assert.ok(content.includes('viewsSlotsCleared = true; removeAllFeedViewsSlots(); hideHeatTip();'), '关浏览量收浮层（第四轮：只清一次）');
}

// fitFeedButton compact tooltip：feedWriteBtn 不再 fit 后无条件摘 data-xam-tt
{
  const seg = content.slice(content.indexOf('writeBtnMetaMap.set(btn, { target, art, id });'),
    content.indexOf('// 流速徽章归位到创作按钮左侧'));
  assert.ok(!seg.includes("removeAttribute('data-xam-tt')"), 'compact tooltip 不被摘掉');
  assert.ok(seg.includes('fitFeedButton(btn);'), 'fit 仍在');
}

// main.js:3661-3688 800ms 轮询兜底 handleRouteChange
{
  assert.ok(content.includes('let lastRoutePath = location.pathname;'), 'lastRoutePath');
  const poll = content.slice(content.indexOf('800ms 轮询兜底 handleRouteChange'));
  const seg = poll.slice(0, poll.indexOf('}, 800);'));
  assert.ok(seg.includes('location.pathname !== lastRoutePath'), '轮询感知路径变化');
  assert.ok(seg.includes('closeRouteFloatingLayers();'), '轮询收悬浮（第十四轮助手含三件+bk/AI菜单）');
  assert.ok(seg.includes('scheduleScan(0);'), '轮询即时重扫');
  const routeMsg = content.slice(content.indexOf("d.source === '__XAM_ROUTE__'"), content.indexOf('d.source === DIAG'));
  assert.ok(routeMsg.includes('lastRoutePath = location.pathname;'), '路由消息同步 lastRoutePath 防双触发');
}

// main.js:9400-9410 Escape 守卫 + ensureTip 回焦 + :9803 pointerdown 外部收浮层
{
  assert.ok(tooltip.includes('e.isComposing || e.keyCode === 229 || e.defaultPrevented'), 'Escape IME/已处理守卫');
  assert.ok(tooltip.includes("n.matches('dialog[open]')"), 'Escape dialog 守卫');
  assert.ok(tooltip.includes('wasFocused') && tooltip.includes('a.focus({ preventScroll: true })'), 'Escape 仅焦点在内时回焦');
  assert.ok(tooltip.includes("document.addEventListener('pointerdown'"), 'pointerdown 外部收浮层');
  assert.ok(tooltip.includes('path.indexOf(el) >= 0 || path.indexOf(anchor) >= 0'), '浮层/锚点除外');
}

// core/copilot.js parseStatusHref 锚定：精灵路由 + 内联回复详情判定
{
  const anchored = '/^\\/(?:i\\/web|[A-Za-z0-9_]{1,30})\\/status\\/(\\d+)(?=[/?#]|$)/i';
  assert.ok(front.includes(anchored), 'sprite routePostId 锚定');
  assert.ok(!front.includes('match(/\\/status\\/(\\d{1,25})/)'), 'sprite 旧未锚定已清');
  assert.ok(content.includes('const inlineDetail = /^\\/(?:i\\/web|[A-Za-z0-9_]{1,30})\\/status\\/\\d+(?=[/?#]|$)/i'), 'inlineDetail 锚定');
  assert.ok(content.includes('const detailM = /^\\/(?:i\\/web|([A-Za-z0-9_]{1,30}))\\/status\\/(\\d+)(?=[/?#]|$)/i'), 'openInlineReplyWriting 锚定');
  const re = /^\/(?:i\/web|([A-Za-z0-9_]{1,30}))\/status\/(\d+)(?=[/?#]|$)/i;
  assert.strictEqual(re.exec('/alice/status/123/photo/1')[2], '123');
  assert.strictEqual(re.exec('/i/web/status/456')[2], '456');
  assert.strictEqual(re.exec('/foo/bar/status/789'), null);
}

// handleRouteChange 即时同步：translate/follower-lens/x-rank 听路由消息
for (const [name, s] of [['translate', translate], ['follower-lens', fl], ['x-rank', xrank]]) {
  assert.ok(s.includes("e.data.source !== '__XAM_ROUTE__'"), name + ' 路由消息监听');
  assert.ok(s.includes('e.source !== window'), name + ' 路由消息来源校验');
}
assert.ok(translate.includes('scheduleScan(0);'), 'translate 路由即时扫');
assert.ok(fl.includes('scheduleRender();'), 'follower 路由即时渲染');

// main.js:9492-9500 window scroll 收精灵菜单
assert.ok(wb.includes("window.addEventListener('scroll', () => {") && wb.includes('hideSpiritMenu(); hideTip();'), 'window scroll 收精灵菜单（r42 rAF 合并）');

console.log('round12_d_content ok');
