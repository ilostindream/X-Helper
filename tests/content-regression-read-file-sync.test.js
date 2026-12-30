'use strict';
/* 第十一轮 D 区：content/inject/路由/悬浮点击对原版（商店版 0.1.26 出处见各注释） */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const content = read('content.js');
const inject = read('inject.js');
const translate = read('translate.js');
const tip = read('tip.js');
const rr = read('reply-review.js');
const fl = read('follower-lens.js');
const mutual = read('mutual.js');
const xrank = read('x-rank.js');
const hover = read('hover-intent.js');

// hover-intent 与原版逐字一致（仅命名空间/头注释），防回滚锚点
assert.ok(hover.includes('closeDelay') && hover.includes('towardSlope') || hover.includes('0.35'));
assert.ok(hover.includes('root.XAM.hoverIntent = api;'));

// net-tap.js:798-819 路由即时发出 + main.js:3376/3627-3658 路由收悬浮
{
  assert.ok(inject.includes("const ROUTE_MSG = '__XAM_ROUTE__';"), 'route msg');
  assert.ok(inject.includes("for (const fnName of ['pushState', 'replaceState'])"), 'history wrap');
  assert.ok(inject.includes("window.addEventListener('popstate', notifyRouteChange);"), 'popstate');
  assert.ok(inject.includes('if (location.pathname === lastEmittedPath) return;'), '同路径不发');
  const seg = content.slice(content.indexOf("d.source === '__XAM_ROUTE__'"), content.indexOf('d.source === DIAG'));
  assert.ok(seg.includes('closeRouteFloatingLayers();'), '路由收悬浮（第十四轮助手含三件+bk/AI菜单）');
  assert.ok(seg.includes('applyArticlesRoutePanels();') && seg.includes('detectSelf();') && seg.includes('scheduleScan(0);'), '路由即时同步');
}

// main.js 信息流装饰无侧栏路由门：content scan / translate / follower-lens / x-rank
{
  const gate = '/^\\/(i\\/account_analytics|i\\/jf\\/|settings\\/|messages)/.test(location.pathname)';
  assert.ok(content.includes(gate), 'content scan 路由门');
  const scanSeg = content.slice(content.indexOf('relMarker(art, hl);'), content.indexOf('bookmarkCountMark(art, tid);'));
  assert.ok(scanSeg.indexOf('account_analytics') < scanSeg.indexOf('heatMarker(art, tid);'), '门在 heat 之前');
  assert.ok(scanSeg.includes('feedWriteBtn(art, tid);') && scanSeg.includes('bindFeedActionHoverMenus(art, tid);'), '创作钮/悬停菜单同门');
  for (const [name, s] of [['translate', translate], ['follower-lens', fl], ['x-rank', xrank]]) {
    assert.ok(s.includes('compose\\/articles|articles'), name + ' 文章页门');
    assert.ok(s.includes('i\\/account_analytics'), name + ' 无侧栏门');
  }
  assert.ok(translate.includes('{ removeAll(); return; }'), 'translate 切入清译钮');
  assert.ok(fl.includes('{ cleanup(); return; }'), 'follower 切入清徽章');
  assert.ok(xrank.includes('isNoSidebarRoute'), 'x-rank 出处标注');
}

// main.js:10553-10565 创作钮 mouseleave 安全走廊 + 点击先收菜单/现取目标
{
  assert.ok(content.includes("btn.addEventListener('mouseleave', (ev) => {"), '创作钮 mouseleave');
  assert.ok(content.includes('writeMenuHover.leaveTrigger(ev);'), 'leaveTrigger 走廊');
  const clickAt = content.indexOf('点击先 hideWriteMenu(true)');
  const clickSeg = content.slice(clickAt, content.indexOf("btn.addEventListener('mouseenter'", clickAt));
  assert.ok(clickSeg.includes('hideWriteMenu(true);'), '点击先收菜单');
  assert.ok(clickSeg.includes('writeBtnMetaMap.get(btn)'), '点击现取 meta');
  assert.ok(clickSeg.includes('feedBtnMode(curArt, curId)'), '点击现算模式');
  assert.ok(content.includes("if (mode === 'reply' && writeActiveBtn === btn) hideWriteMenu(true);"), '模式变 reply 收菜单（0.1.36 quote 保留 extra 菜单）');
  assert.ok(content.includes('hideHeatTip(); // openFloatingActionMenu'), '开菜单收流速浮层');
}

// main.js injectFeedVelocityBadges aria-label=`${velocityLabel} · ${score}/100`
{
  const hits = content.split("'/h · ' + (heatScore(d, vph)").length - 1;
  assert.strictEqual(hits, 2, '本体+引用徽章 aria 同口径（通知徽章已删）');
  assert.ok(!content.includes("t('平均每小时浏览约 ')"), '旧 aria 文案已清');
}

// main.js:250-281 findAccountSwitcherBtn 兜底链
{
  for (const k of ['Account menu', '账号菜单', '帳戶選單', 'アカウントメニュー',
    'header button[aria-haspopup]', 'pbs.twimg.com/profile_images/',
    "b.closest('main, [data-testid=\"primaryColumn\"]')"]) {
    assert.ok(content.includes(k), 'switcher 兜底含 ' + k);
  }
}

// mutual/reply-review detectHandle 全链：抽真实函数实跑
{
  const mkBtn = (txt) => ({ textContent: txt, querySelector: () => null, closest: () => null });
  const mkLink = (href) => ({ getAttribute: () => href });
  const docStub = (switcher, profile) => ({
    querySelector: (sel) => sel.includes('SideNav') ? switcher : sel.includes('AppTabBar') ? profile : null,
    querySelectorAll: () => [],
  });
  // mutual：DOM 优先于手动（切号不串号），无 DOM 才手动，保留路径不认
  const mStart = mutual.indexOf('const MUT_RESERVED');
  const mEnd = mutual.indexOf('async function onScanDone');
  assert.ok(mStart > 0 && mEnd > mStart, 'mutual selfHandle 切片');
  const mSlice = mutual.slice(mStart, mEnd);
  const runMutual = (doc, manual) => new Function('document', 'S',
    mSlice + '\nreturn selfHandle();')(doc, { selfHandle: manual });
  assert.strictEqual(runMutual(docStub(mkBtn('Stone @newacct'), null), 'oldacct'), 'newacct', 'DOM 切换钮优先');
  assert.strictEqual(runMutual(docStub(null, mkLink('/profiler')), 'oldacct'), 'profiler', 'profile 链接次之');
  assert.strictEqual(runMutual(docStub(null, mkLink('/home')), 'oldacct'), 'oldacct', '保留路径跳过退手动');
  assert.strictEqual(runMutual(docStub(null, null), '@manual1'), 'manual1', '无 DOM 手动兜底');
  // reply-review：同链，保留路径不认
  const rStart = rr.indexOf('const RV_RESERVED');
  const rEnd = rr.indexOf('async function scanMentions');
  assert.ok(rStart > 0 && rEnd > rStart, 'rr ensureSelfHandle 切片');
  const rSlice = rr.slice(rStart, rEnd);
  const low = (s) => String(s || '').trim().replace(/^@+/, '').toLowerCase();
  const runRr = (doc) => new Function('document', 'low',
    'let selfHandle = "";\n' + rSlice + '\nreturn ensureSelfHandle();')(doc, low);
  assert.strictEqual(runRr(docStub(mkBtn('x @Alice'), null)), 'alice');
  assert.strictEqual(runRr(docStub(null, mkLink('/Bob/status/1'))), 'bob');
  assert.strictEqual(runRr(docStub(null, mkLink('/lists'))), '', '保留路径不认');
  assert.ok(rr.includes('if (!selfHandle) ensureSelfHandle();'), 'autoCheck 复用全链');
}

// core/copilot.js:1369 parseStatusHref 锚定：routeTick 离帖判定
{
  const m = rr.match(/STATUS_PATH_RE = \/\^\\\/\(\?:i\\\/web\|\[A-Za-z0-9_\]\{1,30\}\)\\\/status\\\/\(\\d\+\)\(\?=\[\/\?#\]\|\$\)\/i/);
  assert.ok(m, 'routeTick 锚定正则在');
  const re = /^\/(?:i\/web|[A-Za-z0-9_]{1,30})\/status\/(\d+)(?=[/?#]|$)/i;
  assert.strictEqual(re.exec('/alice/status/123/photo/1')[1], '123', '子路由同帖');
  assert.strictEqual(re.exec('/i/web/status/456')[1], '456', 'i/web 同帖');
  assert.strictEqual(re.exec('/foo/bar/status/789'), null, '非锚定位置不命中');
}

// translate：bio 保留路径全集 + tweetId analytics 优先
{
  const bStart = translate.indexOf('function bioHandle()');
  const bEnd = translate.indexOf('function bioTextOf');
  const bioHandle = (pathname) => new Function('location',
    translate.slice(bStart, bEnd) + '\nreturn bioHandle();')({ pathname });
  assert.strictEqual(bioHandle('/alice'), 'alice');
  for (const p of ['/lists', '/premium', '/grok', '/bookmarks', '/communities', '/articles', '/home']) {
    assert.strictEqual(bioHandle(p), null, p + ' 不挂 bio 译钮');
  }
  const tSeg = translate.slice(translate.indexOf('function tweetIdOf'), translate.indexOf('function tweetTextEl'));
  assert.ok(tSeg.indexOf('/analytics') < tSeg.indexOf("own('a[href*=\"/status/\"]')"), 'analytics 链接优先');
}

// follower-lens 悬停离开走 260 安全走廊（velHover 口径）
assert.ok(fl.includes('tt.leave(ev)') && fl.includes('tt.hideDelayed(260)'), 'fl leave corridor');

// x-rank 键盘可达链接 + tip Escape/点击收气泡
{
  assert.ok(xrank.includes("n.setAttribute('role', 'link');") && xrank.includes("n.setAttribute('tabindex', '0');"), 'x-rank link 键盘可达');
  assert.ok(xrank.includes("shadow.addEventListener('keydown'"), 'x-rank Enter/Space 打开');
  assert.ok(tip.includes("e.key === 'Escape'") && tip.includes('escCloseOk(e)') && tip.includes('el.focus({ preventScroll: true })'), 'tip Escape 回焦');
  assert.ok(tip.includes("document.addEventListener('click', function (e) { hide(e); }, true);"), 'tip 点击收起');
}

console.log('round11_d_content ok');
