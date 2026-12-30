/* v1.9.20 回归：热榜连线 / 设置面板 / 拖动贴边 / 生效范围 / 显示列 */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + e.message); }
}

/* ---------- 1. settings.js 归一化 ---------- */
console.log('[1] settings 归一化');
const ctx = { chrome: undefined, window: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/settings.js'), 'utf8'), ctx);
const norm = (raw) => vm.runInContext('window.XAM.settings.normSettings(' + JSON.stringify(raw) + ')', ctx);

const jeq = (a, b) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b));

t('默认值齐全', () => {
  const s = norm(null);
  assert.strictEqual(s.rankPosFree, null);
  assert.strictEqual(s.rankHiddenEdge, null);
  assert.strictEqual(s.rankEdgeHide, true);
  jeq(s.rankCols, { rank: true, icon: true, user: false, preview: true, views: true, vel: true });
  jeq(s.rankScopes, { home: true, list: true, profile: true, detail: true });
});
t('非法 rankPosFree 被清空，合法值取整收敛', () => {
  assert.strictEqual(norm({ rankPosFree: 'x' }).rankPosFree, null);
  assert.strictEqual(norm({ rankPosFree: { left: 'a', top: 3 } }).rankPosFree, null);
  const p = norm({ rankPosFree: { left: 12.7, top: -5 } }).rankPosFree;
  assert.strictEqual(p.left, 13); assert.strictEqual(p.top, 0);
});
t('非法 rankHiddenEdge 归 null', () => {
  assert.strictEqual(norm({ rankHiddenEdge: 'diagonal' }).rankHiddenEdge, null);
  assert.strictEqual(norm({ rankHiddenEdge: 'left' }).rankHiddenEdge, 'left');
});
t('rankEdgeHide 显式 false 保留', () => {
  assert.strictEqual(norm({ rankEdgeHide: false }).rankEdgeHide, false);
});
t('rankCols 部分覆盖：缺省列回到默认，显式值保留', () => {
  jeq(norm({ rankCols: { user: true, vel: false } }).rankCols,
    { rank: true, icon: true, user: true, preview: true, views: true, vel: false });
});
t('rankScopes 部分覆盖', () => {
  jeq(norm({ rankScopes: { detail: false } }).rankScopes,
    { home: true, list: true, profile: true, detail: false });
});
t('saveSettings 深合并 rankCols 不丢列', () => {
  const store = {};
  const ctx2 = {
    chrome: {
      storage: {
        local: {
          get: (keys, cb) => cb(store),
          set: (obj, cb) => { Object.assign(store, obj); cb && cb(); },
        }
      }
    },
    window: {}
  };
  vm.createContext(ctx2);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/settings.js'), 'utf8'), ctx2);
  vm.runInContext(`
    window.XAM.settings.saveSettings({ rankCols: { user: true, vel: false } });
    window.XAM.settings.saveSettings({ rankCols: { user: false } });
  `, ctx2);
  const saved = JSON.parse(JSON.stringify(store.xam_settings_v1));
  assert.strictEqual(saved.rankCols.user, false);
  assert.strictEqual(saved.rankCols.vel, false);   // 第一次的 false 不被第二次部分补丁洗掉
});

/* ---------- 2. content.js 静态断言 ---------- */
console.log('[2] content.js 关键逻辑');
const src = fs.readFileSync(path.join(__dirname, '../src/content.js'), 'utf8').replace(/\r\n/g, '\n');

t('连线：setRankLink / clearRankLink / updateRankLinkGeo / scheduleRankLink 齐备', () => {
  for (const fn of ['function setRankLink(', 'function clearRankLink(', 'function updateRankLinkGeo(', 'function scheduleRankLink(']) {
    assert.ok(src.includes(fn), '缺少 ' + fn);
  }
});
t('连线 SVG 挂 documentElement + 页面级样式注入一次', () => {
  assert.ok(src.includes("document.documentElement.appendChild(svg)"));
  assert.ok(src.includes('function injectRankPageStyle('));
  assert.ok(src.includes('rankPageStyleDone = true'));
});
t('拖动：pointerdown/move/up + rAF 节流 + 贴边吸附', () => {
  for (const fn of ['function installRankDrag(', 'function snapEdgeAt(', 'function dockRank(', 'function undockRank(', 'function rankDockOpenPos(']) {
    assert.ok(src.includes(fn), '缺少 ' + fn);
  }
  assert.ok(src.includes('requestAnimationFrame(flush)'));
});
t('贴边参数：PEEK=34；吸附阈值收紧到 14px（v1.9.23 起不再用 30px 宽判）', () => {
  assert.ok(src.includes('const RANK_PEEK = 34;'));
  assert.ok(src.includes('const RANK_SNAP = 14;'));
});
t('悬停展开改为沿边滑入（不再瞬移回旧位置，避免 mouseleave 死循环）', () => {
  assert.ok(src.includes("rankWrap.addEventListener('mouseenter'"));
  assert.ok(src.includes('if (rankDock && !rankDragging) setRankDockOpen(true)'));
  assert.ok(src.includes('if (rankDockPinned) return;'));
  assert.ok(!src.includes('rankTempDock'), '旧 rankTempDock 状态机应已移除');
});
t('渲染期间拖动中不重放布局（防抖回弹）', () => {
  assert.ok(src.includes('if (rankDragging) { /* 拖动中不重放 */ }'));
  assert.ok(src.includes('else if (rankDock) applyRankDock();'));
});
t('生效范围：rankPageType 覆盖 home/list/profile/detail，renderRank 先判范围', () => {
  assert.ok(src.includes('function rankPageType('));
  assert.ok(src.includes("if (!S.showRank || rankClosed || !rankScopeOn())"));
  // notifications/messages/intent 不显示榜单（compose 与 /i/web/status 已改为浮层路由沿用底层页面，v1.9.27）
  const m = src.match(/\['settings', 'messages', 'notifications', 'intent'\]\.indexOf\(seg0\) !== -1\) \{ rankLastRealType = null; return null; \}/);
  assert.ok(m, '排除页类型缺失');
});
t('显示列：rank/icon/user/preview/views/vel 六列按开关渲染', () => {
  for (const col of ['data-col="rank"', 'data-col="icon"', 'data-col="user"', 'data-col="preview"', 'data-col="views"', 'data-col="vel"']) {
    assert.ok(src.includes(col), '缺少 ' + col);
  }
  assert.ok(src.includes("if (!Object.keys(cols).some((k) => cols[k])) { t.checked = true; return; }"), '至少保留一列');
});
t('行点击：再次点击取消连线', () => {
  assert.ok(src.includes('if (rankLink && rankLink.id === String(id)) { clearRankLink(); return; }'));
});
t('jumpToTweet 改为连线模式（旧 boxShadow 闪烁已移除）', () => {
  assert.ok(!src.includes("art.style.boxShadow = 'inset 3px 0 0 #1d9bf0'"));
});
t('设置面板：显示前/生效范围/贴边隐藏/显示列 + 自动保存', () => {
  for (const s of ['热度榜设置', '首页 / 推荐流', '列表 / 搜索', '个人主页', '推文详情页', '贴边隐藏', '设置会自动保存']) {
    assert.ok(src.includes(s), '缺少文案 ' + s);
  }
});
t('观察器忽略连线 SVG 与新增标记，避免自激扫描（v1.9.68 升级为通用规则）', () => {
  // 旧实现把 12 个 class 硬编码在 t.closest(...) 里，新增控件容易漏；
  // 现在改为「data-xam-owned 标记 + xam 前缀类名」通用判定，旧名单保留兜底。
  assert.ok(src.includes('const XAM_OWNED_SELECTOR'), '缺自有节点选择器常量');
  assert.ok(src.includes("node.closest('[data-xam-owned], ' + XAM_OWNED_SELECTOR)"), '缺 data-xam-owned 通用标记');
  assert.ok(src.includes('OWNED_ANY_SEL'), '缺登记表单源派生');
  assert.ok(src.includes('.xamfl-badge, .xamfl-line') && src.includes('#xam-tt'), '旧忽略名单未保留作兜底');
  assert.ok(src.includes('function isXamOwned('), '缺自有节点判定函数');
});
t('applySettings：贴边开关关闭时立即展开', () => {
  assert.ok(src.includes('panelChrome.state.dock && S.panelEdgeHide === false) panelChrome.undock(true)'));   // 动态速览：贴边归外壳
});
t('options.js：四角位置变更清除拖动记忆', () => {
  const o = fs.readFileSync(path.join(__dirname, '../src/options.js'), 'utf8').replace(/\r\n/g, '\n');
  assert.ok(o.includes('rankPosFree: null, rankHiddenEdge: null'));
});
t('既有 8 项 AI 风格布局未受影响', () => {
  assert.ok(src.includes("'智能匹配'") && src.includes("'极简回复'") && src.includes("'赞同共鸣'"));
});
t('流速档位三档固定对齐原版（<1000 刚发芽 / 1000–9999 起量中 / ≥10000 核爆级）', () => {
  assert.ok(src.includes('classifyVelocity'), '分档走 insight 单源（S2-15）');
  const ins = fs.readFileSync(path.join(__dirname, '../src/insight-core.js'), 'utf8');
  assert.ok(ins.includes('HEAT_HOT = 10000') && ins.includes('HEAT_RISE = 1000'), '固定阈值');
});

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
