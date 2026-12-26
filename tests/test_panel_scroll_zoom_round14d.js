/* 第十四轮 D：长列表虚拟滚动与面板共存 + 浏览器缩放布局（headless 真加载实证后锁定）。
 * 实证口径：puppeteer-core 真加载扩展 + mock X 虚拟列表（绝对定位回收格，
 * 时间线/通知/主页三路由快速 wheel、停滚采样、开/收/贴边/拖/拉伸）——
 * 滚动量精确、无停滚漂移、无叠字、docH 不变、面板位置不漂；发现并修复：
 * 1) 鼠标点贴边钮后焦点非 focus-visible 仍触发键盘焦点守卫，悬停展开移开不收回；
 * 2) applyLayout 把钳制位回写 expanded，缩放 200%→100% 面板位置漂移不还原；
 * 3) 四角 bottom:96/左锚点不钳制，短/窄视口（高缩放）头部出屏、右缘出屏；
 * 4) 工作台卡 max-height 100vh-16 未扣底锚 bottom:20，150/200% 顶边 -4 出屏。 */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
function ok(cond, name) { if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); } }

const content = fs.readFileSync('src/content.js', 'utf8');
const wbCss = fs.readFileSync('src/workbench.css', 'utf8');

// 1. 贴边移开收回：焦点守卫只认 :focus-visible（键盘/输入框），鼠标焦点不保展开
ok(content.includes("aeDock.matches(':focus-visible')"), '贴边焦点守卫只认 focus-visible');
ok(!content.includes('if (aeDock && wr.contains(aeDock)) return;'), '旧无条件焦点守卫已删');

// 2. 缩放往返不漂移：applyLayout 只钳制摆放、不回写 expanded
ok(content.includes('if (!P.expanded) P.expanded = { left: free.left, top: free.top };'), '自由位 expanded 记原始记忆位');
ok(!content.includes('P.expanded = { left: clampX(free.left), top: clampY(free.top) };'), '钳制位回写 expanded 已删');
ok(content.includes('? { left: f.left, top: f.top }'), '贴边恢复 expanded 记原始记忆位');

// 3. 四角位钳进视口（边距 8，照工作台 clampPanelPos 口径）
ok(content.includes('const left = Math.max(Math.min(32, window.innerWidth - pw - 8), Math.min(leftAnchor(), window.innerWidth - pw - 8));'), '四角左锚点钳制（左下限 32 预留手柄，第二十二轮 E）');
ok(content.includes('const bottom = Math.max(8, Math.min(96, window.innerHeight - ph - 8));'), '四角 bottom 钳制');
ok(!content.includes("if (S.panelPos === 'bl') css += 'left:' + leftAnchor() + 'px;bottom:96px;'"), '整合面板写死 bottom:96px 已删（热榜旧布局 return 后死代码不计）');
ok(content.includes("css += 'left:' + left + 'px;bottom:' + bottom + 'px;'"), 'bl 用钳制 left/bottom');
ok(content.includes("css += 'right:' + off + 'px;bottom:' + bottom + 'px;'"), 'br 用钳制 bottom');

// 4. 工作台卡高扣底锚：100vh-36（bottom:20 + 顶边距 16）
ok(wbCss.includes('max-height:min(640px,calc(100vh - 36px))'), '工作台卡高扣底锚与顶边距');
ok(!wbCss.includes('max-height:min(640px,calc(100vh - 16px))'), '旧 100vh-16 卡高已删');
ok(wbCss.includes('.xwb-root{position:fixed;right:96px;bottom:20px;'), '工作台底锚 bottom:20 未动');

// 5. 长列表共存既有守卫未被本轮破坏（滚动抑制/通知页延迟装饰/顶部保护）
ok(content.includes('if (/^\\/notifications(?:\\/|$)/.test(location.pathname) && Date.now() - lastScrollAt < 300)'), '通知页滚动中延迟装饰守卫在');
ok(content.includes('const TOP_ZONE = 160;'), '顶部保护区在');
ok(content.includes("window.addEventListener('scroll', (e) => { if (e.isTrusted !== false) scheduleRankLink(); }"), '连线滚动重绘合成事件守卫在');

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
