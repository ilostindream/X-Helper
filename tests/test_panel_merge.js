/* 整合面板（Stone 2026-12-22）：今日活跃 + 本页热点合一，工作台式选项卡。
 * 锁定：单外壳、选项卡数值照搬工作台、两页签功能保留、开关映射、位置/贴边归外壳。 */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
function ok(cond, name) { if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); } }

const content = fs.readFileSync('src/content.js', 'utf8');
const settings = fs.readFileSync('src/settings.js', 'utf8');
const optionsJs = fs.readFileSync('src/options.js', 'utf8');
const popupJs = fs.readFileSync('src/popup.js', 'utf8');
const EN = JSON.parse(fs.readFileSync('src/i18n-en.json', 'utf8'));
const JA = JSON.parse(fs.readFileSync('src/i18n-ja.json', 'utf8'));

// 1. 选项卡骨架与工作台数值
ok(content.includes("tabs.className = 'tabs'") && content.includes("setAttribute('role', 'tablist')"), 'tablist 骨架');
ok(content.includes("['active', t('今日活跃')], ['hot', t('本页热点')]"), '两页签文案用现有词');
ok(content.includes('margin: 4px 14px 6px; padding: 3px') && content.includes('border-radius: 10px'), 'tabs 数值照搬工作台');
ok(content.includes('padding: 5px 2px; border: 0; border-radius: 7px'), 'tab 数值照搬工作台');
ok(content.includes('.tab.on { background: #1d9bf0; color: #fff; font-weight: 700; box-shadow: 0 2px 6px rgba(29,155,240,.26); }'), '选中态照搬工作台');
ok(content.includes('transition: background .15s ease, color .15s ease'), '切换动效 .15s 照搬工作台');
ok(content.includes("['ArrowLeft', 'ArrowRight', 'Home', 'End']"), 'tablist 键盘左右/Home/End');

// 2. 两页签功能保留
ok(content.includes("paneA.className = 'pane pane-active'") && content.includes("paneH.className = 'pane pane-hot'"), '两页签容器');
ok(content.includes("['.sum', '.list', '.more', '.diag']"), '今日活跃原节点搬入（汇总/表/诊断）');
ok(content.includes("if (ft) (toast || paneH).after(ft);"), '底栏两页签共用、切换不跳高');
ok(content.includes('function attachRankList()') && content.includes('pane.appendChild(rankListEl)'), '热点列表移入热点页签');
ok(content.includes("data-act', 'hotset'") && content.includes("data-act', 'hotback'"), '齿轮/返回进整合标题栏');
ok(content.includes("act === 'hotset'") && content.includes('toggleRankSettings()'), '齿轮开热榜设置');
ok(content.includes("act === 'hotback'") && content.includes('rankGoBack()'), '返回按钮接原逻辑');
ok(content.includes('.pane-hot .row') && content.includes('.pane-hot .vel.t1'), '热点行样式迁入整合面板作用域');

// 3. 单外壳：热榜宿主不单独显示，位置/贴边归外壳
ok(content.includes("rankHost.style.display = 'none';   // 整合面板：列表已移入热点页签"), 'renderRank 不再单独显示热榜面板');
ok(content.includes('rankDock = null; rankDockOpen = false; rankDockPinned = false;\n    if (rankHost) rankHost.style.display = \'none\';\n    return;'), 'applyRankLayout 整合口径清存量贴边');
ok(content.includes('.wrap.collapsed .tabs, .wrap.collapsed .pane, .wrap.collapsed .ft { display: none; }'), '收起最小化藏选项卡/页签/底栏');
ok(content.includes("rankClosed = true;   // 整合面板整体关闭"), '关闭按钮两页签一起关');

// 4. 开关映射与上次选项卡
ok(settings.includes("panelTab: 'active'") && settings.includes("s.panelTab = s.panelTab === 'hot' ? 'hot' : 'active'"), 'panelTab 默认与归一');
ok(content.includes('active: S.panelEnabled !== false, hot: S.showRank !== false'), '两开关映射两页签');
ok(content.includes('if (S.panelEnabled === false && S.showRank === false) return;'), '全关外壳不建');
ok(content.includes("SET.saveSettings({ panelTab: k })"), '切页签落盘记忆');
ok(content.includes('tabs.hidden = !(en.active && en.hot)'), '只剩一个页签时藏选项卡条');
ok(optionsJs.includes('panelPos: e.target.value, panelPosFree: null, panelHiddenEdge: null'), '设置页热榜四角映射整合外壳');
ok(popupJs.includes('panelEdgeHide: e.target.checked'), '弹窗贴边映射整合外壳');

// 5. 迁移：只开热点的人沿用热榜位置（第十一轮 B：boot 默认设置先建外壳，
// ensurePanel 内迁移跑不到真设置，改 settings normSettings 一次性迁移）
ok(settings.includes('panelMergeV: 1') && settings.includes('strictNum(raw.panelMergeV) >= 1'), '迁移版本标记 panelMergeV');
ok(settings.includes('raw.panelEnabled === false && !s.panelPosFree'), '只开热点且无面板自由位才迁移');
ok(settings.includes('s.panelPosFree = s.rankPosFree') && settings.includes('s.panelPos = s.rankPos'), '存量热榜自由位置/四角迁移');
ok(settings.includes('s.panelHiddenEdge = s.rankHiddenEdge') && settings.includes('s.panelEdgeHide = s.rankEdgeHide'), '存量贴边状态/开关迁移');
ok(settings.includes('s.panelWidth = clampInt(s.rankW, 260, 560, 306)') && settings.includes('s.panelH = Math.min(960, Math.max(180, s.rankH))'), '存量热榜尺寸迁移');
ok(!content.includes('S.panelPosFree = S.rankPosFree'), 'ensurePanel 死迁移已删');

// 6. i18n 新词条三语齐
['本页热点', '面板分类', '热度榜设置', '返回之前的滚动位置'].forEach((k) => {
  ok(typeof EN[k] === 'string' && typeof JA[k] === 'string', '词条三语齐: ' + k);
});
ok(content.includes('root.appendChild(rankSetEl)'), '热榜设置弹层迁入整合面板 shadow');
ok(content.includes('.setp { position: fixed; z-index: 3; width: 254px'), '设置弹层样式迁入');
// 7. 热点页签缩放修复（Stone 2026-12-22 实测无法上下左右缩放）：
// rest 必须量当前可见页签列表，量 hidden 的活跃列表会把 listH 钳死
ok(content.includes("const visList = (panelTabCur === 'hot' && rankListEl"), 'applyPanelSize 按可见页签选列表量 rest');
ok(content.includes('const rest = Math.max(0, wrap.offsetHeight - visList.offsetHeight);'), 'rest 量可见列表高');
ok(!content.includes('const rest = Math.max(0, wrap.offsetHeight - listEl.offsetHeight);'), '旧钳死写法已删');
ok(content.includes("rankListEl.style.height = listH + 'px';"), '两页签列表同高、切换不跳');

// 8. 头部信息行学工作台（Stone 2026-12-22）：账号卡+状态点/更新时刻+页签徽章，全真实数据
ok(content.includes('<span class="hdmeta-id"></span>'), '头部身份行骨架（.hd 内）');
ok(content.includes('function updatePanelHead()'), '头部刷新函数');
ok(content.includes("num.className = 'tabnum'"), '页签数字徽章骨架');
ok(content.includes('.tabnum { display: inline-flex;') && content.includes('height: 16px; min-width: 16px'), '徽章数值照工作台 .xwb-tabnum');
ok(content.includes('.hdmeta-st.st-ok i { background: #00ba7c; box-shadow: 0 0 0 3px rgba(0,186,124,.16); }'), '状态点照工作台 .xwb-sync-st');
ok(content.includes('panelActiveN = n;'), '活跃徽章取已记录人数');
ok(content.includes('rankLastTop.length > 999'), '热点徽章取榜单条数（999+ 封顶）');
ok(content.includes('panelHeadAt = Date.now();'), '更新时刻取真实渲染时间');
ok(content.includes('.wrap.single .ttl, .wrap.collapsed .ttl { display: inline; }'), '标题只在单页签/收起出现，双页签不与页签重名');
ok(!content.includes('<span class="grip">⋮⋮</span>\n        <button class="edge"'), '整合面板头部去 grip（整头可拖，照工作台）');
ok(content.includes('padding: 8px 10px 3px 12px') && content.includes('cursor: grab'), '头部 padding/光标照工作台 .xwb-head');
ok(content.includes('width: 26px; height: 26px') && content.includes('border-radius: 16px'), '工具钮 26px/圆角 16 照工作台');
ok(content.includes("ftacts.hidden = cur !== 'active'"), '底栏操作区随页签、状态常驻');
ok(content.includes('@container (max-width: 300px) { .hdmeta-fans { display: none; } }'), '窄宽藏粉丝数保昵称');
ok(content.includes("lab.className = 'tablabel'"), '页签文案可截断不挤徽章');
['粉丝', '更新', '本地数据'].forEach((k) => {
  ok(typeof EN[k] === 'string' && typeof JA[k] === 'string', '头部词条三语齐: ' + k);
});

// 9. 第十一轮 B 全组合回归（headless 真加载实证后锁定）
// 收起态上下缩放毁 panelH 记忆（520→180）：CSS 藏手柄 + JS 守卫双保险，左右改宽保留
ok(content.includes('.wrap.collapsed .rsz-t, .wrap.collapsed .rsz-b { display: none; }'), '收起态藏上下缩放手柄');
ok(content.includes("if ((dir === 't' || dir === 'b') && w.classList.contains('collapsed')) return;"), '收起态上下缩放 JS 守卫');
// 展开重排钳位+重套高度；收起期间跳过采集、展开补采
ok(content.includes('if (panelChrome) applyPanelLayout();\n    // 收起期间跳过的热点采集'), 'applyCollapsed 展开重排');
ok(content.includes("wrap.classList.contains('collapsed')) ||\n        (typeof panelChrome !== 'undefined' && panelChrome && panelChrome.state.dock && !panelChrome.state.open)"), 'renderRank 收起/贴边收起不采集');
ok(content.includes('if (rankStale && (!docked || panelChrome.state.open)'), '贴边展开/undock 补采');
ok(content.includes('if (!state.ui.collapsed && rankStale'), '最小化展开补采');
// 左/上缩放松手跳回：expanded 同步 + 位置落盘
ok(content.includes("P.expanded = { left: nl, top: nt }; }"), 'l/t 缩放同步 expanded');
ok(content.includes("if (dir === 'l' || dir === 't') savePos();"), 'l/t 缩放松手落盘位置');
// savePos 内存同步写，防抖窗口内重排不把 undock 面板贴回去
ok(content.includes('cfg.edgeSet(P.dock);'), 'savePos 同步写贴边内存');
ok(content.includes('const saveFree = pos || cfg.freeGet() || null, saveEdge = P.dock;') &&
   content.includes('cfg.savePos(saveFree, saveEdge)'), 'savePos 落盘值调用时捕获不读防抖后 S');
// 热点变空徽章残留 / 范围外旧榜
ok(content.includes('rankLastTop = top.length ? top : null;'), '空榜清徽章缓存');
ok(content.includes("rankListEl.__xamSig !== 'scope-off'"), '范围外页面清旧榜回空态');
// showRank 开关孤儿 .setp 累积
ok(content.includes('if (rankSetEl && rankSetEl.parentNode) rankSetEl.remove();'), 'dropRank 摘设置弹层孤儿');
ok(content.includes('if (rankListEl && rankListEl.parentNode) rankListEl.remove();'), 'dropRank 摘列表');
// 设置页改四角已打开面板不动
ok(content.includes('function resetPos()') && content.includes('resetPos: resetPos'), 'chrome resetPos 导出');
ok(content.includes('if (prev && prev.panelPos !== S.panelPos && panelChrome) panelChrome.resetPos();'), 'panelPos 外部变更重置位置态');
ok(content.includes('applySettings(prev);'), 'onSettings 传 prev');

// 9b. 迁移行为实测：真跑 normSettings（只开热点存量 / 已迁移不覆盖 / 双开不迁）
{
  const vm = require('vm');
  const ctx = { window: {}, console };
  vm.createContext(ctx);
  vm.runInContext(settings, ctx);
  const norm = ctx.window.XAM.settings.normSettings;
  const onlyHot = norm({ panelEnabled: false, showRank: true, panelPos: 'tr', panelPosFree: null,
    rankPos: 'bl', rankPosFree: { left: 111, top: 222 }, rankHiddenEdge: 'right',
    rankW: 340, rankH: 444, rankEdgeHide: false });
  ok(onlyHot.panelPosFree && onlyHot.panelPosFree.left === 111 && onlyHot.panelPosFree.top === 222, '迁移行为: 自由位置');
  ok(onlyHot.panelHiddenEdge === 'right' && onlyHot.panelEdgeHide === false, '迁移行为: 贴边状态/开关');
  ok(onlyHot.panelWidth === 340 && onlyHot.panelH === 444 && onlyHot.panelMergeV === 1, '迁移行为: 尺寸+标记');
  const corner = norm({ panelEnabled: false, panelPos: 'tr', rankPos: 'bl' });
  ok(corner.panelPos === 'bl' && !corner.panelPosFree, '迁移行为: 无自由位迁四角');
  const done = norm({ panelEnabled: false, panelMergeV: 1, panelPos: 'tl', panelPosFree: null, rankPosFree: { left: 1, top: 2 } });
  ok(done.panelPos === 'tl' && !done.panelPosFree, '迁移行为: 已标记不覆盖用户四角');
  const both = norm({ panelEnabled: true, panelPos: 'tr', rankPosFree: { left: 1, top: 2 }, rankW: 340 });
  ok(!both.panelPosFree && both.panelWidth === 306, '迁移行为: 双开不迁');
  const hasFree = norm({ panelEnabled: false, panelPosFree: { left: 9, top: 9 }, rankPosFree: { left: 1, top: 2 } });
  ok(hasFree.panelPosFree.left === 9, '迁移行为: 已有面板位置不迁');
}

ok(content.includes('TAB_ICON') && content.includes('M7 20V11M12 20V5M17 20v-6'), '页签图标: 今日活跃照工作台 IC.me');
ok(content.includes('M12 3c1 3.5 4 5.5 4 9a4 4 0 0 1-8 0'), '页签图标: 本页热点照工作台 IC.hot');
ok(content.includes('.tab svg { width: 13px; height: 13px; flex: none; }'), '页签图标 13px 照 .xwb-tab svg');
ok(content.includes('.wrap.docked:not(.docked-open) .hd [data-act="edge"] { visibility: visible;'), '贴边把手必可见');
ok(content.includes('panelChrome.state.dock && !panelChrome.state.open) { togglePanelEdge(); return; }'), '点 peek 条展开');
ok(content.includes('设置页关开今日活跃/本页热点开关强制唤回贴边面板'), '设置开关强制唤回');
ok(!content.includes('xguru.org'), '无 xguru.org 请求');

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
