/* 文章页卡死回归：/compose/articles 是真实页面不是浮层路由。
 * 本页热点/今日活跃不得浮在文章页，四路扫描在此页停，残留全屏
 * portal 路由切换时清理，导入按钮 tick 不无条件写字触发扫描自激。 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const content = read('src/content.js');
const settings = read('src/settings.js');
const articleImport = read('src/article-import.js');
const workbench = read('src/workbench.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); }
}

console.log('[articles-route-freeze]');

t('isArticlesRoute 覆盖 compose/articles 与 articles', () => {
  assert.ok(content.includes('function isArticlesRoute()'));
  assert.ok(content.includes('/^\\/(compose\\/articles|articles)(\\/|$)/'));
});

t('rankPageType 文章页返回 null，不沿用浮层类型', () => {
  const m = content.match(/function rankPageType\(\) \{[\s\S]*?\n  \}/);
  assert.ok(m, '找不到 rankPageType');
  assert.ok(m[0].includes('if (isArticlesRoute()) { rankLastRealType = null; return null; }')); // 第十三轮 D：文章页同时清浮层沿用类型
  assert.ok(m[0].indexOf('isArticlesRoute') < m[0].indexOf("seg0 === 'compose'"), '文章页判定须在 compose 浮层判定之前');
});

t('ufHomeScope 文章页判 false', () => {
  assert.ok(content.includes('if (/^\\/(compose\\/articles|articles)(\\/|$)/.test(p)) { ufLastHome = false; return false; }'));
});

t('scan/obsCb/定时器文章页停扫描', () => {
  assert.ok(content.includes('if (isArticlesRoute()) return;   // 文章页不扫推文'));
  assert.ok(content.includes('if (isArticlesRoute()) return;   // 文章页 DOM 变更不触发扫描'));
  // 第十轮 D 区：800ms 轻轮询跑 applyArticlesRoutePanels+detectSelf（文章页跳过识别），
  // 2.5s 扫描兜底文章页直接 return——两段分离后断言随之更新
  assert.ok(content.includes('applyArticlesRoutePanels();\n      if (!isArticlesRoute()) detectSelf();'));
  assert.ok(content.includes('if (isArticlesRoute()) return;\n      scheduleScan(0, null, true);')); // r9-perf 周期兜底软全量
});

t('浮动面板文章页隐藏、离开恢复', () => {
  assert.ok(content.includes('function applyArticlesRoutePanels()'));
  assert.ok(content.includes("if (host) host.style.display = 'none';"));
  assert.ok(content.includes("if (rankHost) rankHost.style.display = 'none';"));
  assert.ok(content.includes('if (host && !panelClosed)'));
  assert.ok(content.includes('const hide = panelClosed || isArticlesRoute() || !panelScopeOn();'));   // 统一显隐（动态速览生效范围，Stone 2026-12-23）
  assert.ok(content.includes('applyPanelVisibility();   // 布局重放 cssText 后仍保持文章页/范围外隐藏'));
});

t('scheduleRank/render 文章页不渲染', () => {
  assert.ok(content.includes('if (!S.showRank || rankClosed || isArticlesRoute()) return;')); // r9-perf rankTimer 合并升级单独判
  assert.ok(content.includes('if (!wrap || isArticlesRoute()) return;'));
});

t('共享扫描调度器文章页停四路扫描', () => {
  assert.ok(settings.includes('const onArticlesRoute = function ()'));
  assert.ok(settings.includes('if (onArticlesRoute()) return out;'));
  assert.ok(settings.includes('if (onArticlesRoute()) { t.dirty.clear(); t.full = false; t.softOnly = true; return; }')); // r9-perf 软门状态一并重置
});

t('导入按钮自有标记 + tick 只在文案变化时写字', () => {
  assert.ok(articleImport.includes("btn.setAttribute('data-xam-owned', '1')"));
  assert.ok(articleImport.includes('if (b.textContent !== label) b.textContent = label;'));
});

t('工作台隐藏路由清残留全屏 portal', () => {
  assert.ok(workbench.includes('if (root.hidden) hidePanelLayers();') && workbench.includes('closePatrolSettings, closeBreakdown, hideTip, hideSpotlight'));
});

console.log(`\narticles-route-freeze: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
