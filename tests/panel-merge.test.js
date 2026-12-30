/* 动态速览（Stone 2026-12-22）：今日活跃 + 本页热点合一，工作台式选项卡。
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
ok(content.includes('margin: 5px 13px 7px; padding: 3px') && content.includes('border-radius: 11px'), 'tabs 自有数值');
ok(content.includes('padding: 5px 3px; border: 0; border-radius: 8px'), 'tab 自有数值');
ok(content.includes('.tab.on { background: #3b82f6; color: #fff; font-weight: 700; box-shadow: 0 2px 7px rgba(59,130,246,.28); }'), '选中态品牌蓝（第十九批轨I）');
ok(content.includes('transition: background .15s ease, color .15s ease'), '切换动效 .15s 照搬工作台');
ok(content.includes("['ArrowLeft', 'ArrowRight', 'Home', 'End']"), 'tablist 键盘左右/Home/End');

// 2. 两页签功能保留
ok(content.includes("paneA.className = 'pane pane-active'") && content.includes("paneH.className = 'pane pane-hot'"), '两页签容器');
ok(content.includes("['.sum', '.list', '.more', '.diag']"), '今日活跃原节点搬入（汇总/表/诊断）');
ok(content.includes("if (ft) (toast || paneH).after(ft);"), '底栏两页签共用、切换不跳高');
ok(content.includes('function attachRankList()') && content.includes('pane.appendChild(rankListEl)'), '热点列表移入热点页签');
ok(content.includes("data-act', 'hotset'") && content.includes('data-act="edge"') && !content.includes('hotback'), '齿轮进标题栏、返回并入首钮 <（统一批 5 图标）');
ok(content.includes("act === 'hotset'") && content.includes('toggleRankSettings()'), '齿轮开热榜设置');
ok(content.includes('rankSavedScrollY !== null') && content.includes('rankGoBack();'), '首钮有保存位先返回、否则贴边');
ok(content.includes('.pane-hot .row') && content.includes('.pane-hot .vel.vhi'), '热点行样式迁入动态速览作用域');

// 3. 单外壳：热榜宿主不单独显示，位置/贴边归外壳
ok(content.includes("rankHost.style.display = 'none';   // 动态速览：列表已移入热点页签"), 'renderRank 不再单独显示热榜面板');
ok(content.includes('rankDock = null; rankDockOpen = false; rankDockPinned = false;\n    if (rankHost) rankHost.style.display = \'none\';\n    return;'), 'applyRankLayout 整合口径清存量贴边');
ok(content.includes('.wrap.collapsed .tabs, .wrap.collapsed .pane, .wrap.collapsed .ft { display: none; }'), '收起最小化藏选项卡/页签/底栏');
ok(content.includes("rankClosed = true;   // 动态速览整体关闭"), '关闭按钮两页签一起关');

// 4. 开关映射与上次选项卡
ok(settings.includes("panelTab: 'active'") && settings.includes("s.panelTab = s.panelTab === 'hot' ? 'hot' : 'active'"), 'panelTab 默认与归一');
ok(content.includes('active: S.panelEnabled !== false, hot: S.showRank !== false'), '两开关映射两页签');
ok(content.includes('if (S.panelEnabled === false && S.showRank === false) return;'), '全关外壳不建');
ok(content.includes("SET.saveSettings({ panelTab: k })"), '切页签落盘记忆');
ok(content.includes('tabs.hidden = !(en.active && en.hot)'), '只剩一个页签时藏选项卡条');
ok(optionsJs.includes('panelPos: e.target.value, panelPosFree: null, panelHiddenEdge: null, rankPos: e.target.value'), '设置页位置单入口映射整合外壳（rankPos 同写保旧口径）');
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
ok(content.includes('root.appendChild(rankSetEl)'), '热榜设置弹层迁入动态速览 shadow');
ok(content.includes('.setp { position: fixed; z-index: 3; width: 252px'), '设置弹层样式迁入');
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
ok(content.includes('.tabnum { display: inline-flex;') && content.includes('height: 17px; min-width: 17px'), '徽章自有数值');
ok(content.includes('.hdmeta-st.st-ok i { background: #00ba7c; box-shadow: 0 0 0 3px rgba(0,186,124,.16); }'), '状态点照工作台 .xwb-sync-st');
ok(content.includes('panelActiveN = n;'), '活跃徽章取已记录人数');
ok(content.includes('rankShownN > 999'), '热点徽章取实际显示行数（999+ 封顶，第十三轮 B 改口径）');
ok(content.includes('panelHeadAt = Date.now();'), '更新时刻取真实渲染时间');
ok(content.includes('.wrap.single .ttl, .wrap.collapsed .ttl { display: inline; }'), '标题只在单页签/收起出现，双页签不与页签重名');
ok(!content.includes('<span class="grip">⋮⋮</span>\n        <button class="edge"'), '动态速览头部去 grip（整头可拖，照工作台）');
ok(content.includes('padding: 8px 10px 3px 12px') && content.includes('cursor: grab'), '头部 padding/光标照工作台 .xwb-head');
ok(content.includes('width: 24px; height: 24px') && content.includes('border-radius: 16px'), '工具钮 24px 统一/圆角 16');
ok(content.includes("ftacts.hidden = cur !== 'active'"), '底栏操作区随页签、状态常驻');
ok(content.includes('@container (max-width: 400px) { .hdmeta-panel { display: none; } }'), '窄宽藏面板名保昵称与粉丝数');
ok(content.includes('<span class="hdmeta-panel">动态速览</span>'), '头部面板名标识（Stone 2026-12-28）');
ok(content.includes('.ttl, .hdmeta-panel { font-weight: 700; font-size: 11px;'), '面板名小字样式与标题一致');
ok(typeof EN['动态速览'] === 'string' && typeof JA['动态速览'] === 'string', '面板名词条三语齐');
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

// 10. 贴边方向就近（Stone 2026-12-23：头部箭头只会向右隐藏）
ok(content.includes('function nearestSideEdge()'), '就近边判定函数');
ok(content.includes("return r.left <= window.innerWidth - r.right ? 'left' : 'right';"), '按两缘到屏幕两缘距离判就近边');
ok(content.includes('panelChrome.dock(panelChrome.nearestSideEdge())'), '按钮贴边走就近边');
ok(!content.includes("panelChrome.dock('right')"), '写死向右贴边已删');
ok(content.includes("dock === 'left' ? 'rot-r' : dock === 'right' ? 'rot-l' : dock === 'top' ? '' : 'rot-u'"), '已贴边 chevron 指向展开方向');
ok(content.includes('<path d="M15 5l-7 7 7 7"/>'), '未贴边首钮为 < 返回箭头（统一批）');
ok(content.includes('wEl.dataset.dock = P.dock;'), '贴边边写入 dataset 供把手定位');
ok(content.includes('.wrap.docked[data-dock="left"]:not(.docked-open) .hd [data-act="edge"] { order: 99; }'), '左贴边把手排到头部末尾露在 peek 条内');
ok(content.includes('.wrap.docked[data-dock="top"]:not(.docked-open) .hd [data-act="edge"] { position: absolute; left: 6px; bottom: 6px; }'), '上贴边把手钉底部 peek 条');
ok(content.includes('拖过中线后贴边箭头方向随就近边刷新'), '拖动后箭头方向刷新');
ok(!content.includes('上游域名'), '无 上游域名 请求');

// 11. 设置页跟进（Stone 2026-12-23：合二为一后后台设置相应修改）
const optionsHtml = fs.readFileSync('src/options.html', 'utf8');
const popupHtml = fs.readFileSync('src/popup.html', 'utf8');
ok(!optionsHtml.includes('id="rankPos"') && !optionsJs.includes("$('rankPos')"), '设置页重复位置选择已删，只剩动态速览位置单入口');
ok(optionsHtml.includes('<b>动态速览</b>') && optionsHtml.includes('<div class="card-sec">今日活跃</div>') && optionsHtml.includes('<div class="card-sec">本页热点</div>') && !optionsHtml.includes('动态速览 · 今日活跃') && !optionsHtml.includes('动态速览 · 本页热点'), '设置页前两卡整合为动态速览一张卡内分两段');
ok(optionsHtml.includes('显示「今日活跃」页签') && optionsHtml.includes('显示「本页热点」页签'), '两开关文案明示各管一页签');
ok(optionsHtml.includes('两个页签都关，面板整体消失'), '全关行为已写明');
ok(optionsHtml.includes('按离哪边近向哪边收起'), '贴边文案含就近边口径');
ok(popupHtml.includes('id="qPanelEnabled"') && popupJs.includes("saveSettings({ panelEnabled: e.target.checked }"), '弹窗补今日活跃页签开关');
ok(popupHtml.includes('重置动态速览位置') && !popupHtml.includes('流速榜详情'), '弹窗旧称流速榜已改动态速览');
['动态速览', '显示「今日活跃」页签', '显示「本页热点」页签', '重置动态速览位置'].forEach((k) => {
  ok(typeof EN[k] === 'string' && typeof JA[k] === 'string', '设置跟进词条三语齐: ' + k);
});

// 12. 设置增强（Stone 2026-12-23 拍板：默认打开页签 + 仔细检查可增设置）
ok(settings.includes("panelDefaultTab: 'last'") && settings.includes("['last', 'active', 'hot'].indexOf(s.panelDefaultTab)"), '默认页签默认记住上次、归一三档');
ok(content.includes('let panelTabInit = false') && content.includes("S.panelDefaultTab === 'active' || S.panelDefaultTab === 'hot'"), '起始页签按默认设置定、手切不弹回');
ok(content.includes('if (!en[cur]) cur = en.active ? \'active\' : \'hot\';   // 单页签自动落可用页签'), '单页签自动落可用页签');
ok(content.includes('prev.panelDefaultTab !== S.panelDefaultTab) panelTabInit = false'), '设置里改默认页签立即重定');
ok(optionsHtml.includes('id="panelDefaultTab"') && optionsJs.includes("bindSelect('panelDefaultTab', 'panelDefaultTab')"), '设置页默认页签控件');
ok(popupHtml.includes('id="qPanelDefaultTab"') && popupJs.includes('saveSettings({ panelDefaultTab: e.target.value }'), '弹窗默认页签控件口径一致');
ok(settings.includes('panelTabBadge: true') && content.includes('const badgeOn = S.panelTabBadge !== false'), '页签徽章开关');
ok(settings.includes('panelHeadId: true') && content.includes("wrap.classList.toggle('noid', S.panelHeadId === false)") && content.includes('.wrap.noid .hdmeta-id { display: none; }'), '头部账号行开关');
ok(settings.includes('panelHideSelf: false') && content.includes('selfKey && S.panelHideSelf !== true'), '今日活跃隐藏自己行开关（默认关）');
ok(content.includes("data-act', 'hotrefresh'") && content.includes("act === 'hotrefresh'"), '热点页签手动刷新钮');
['默认打开页签', '记住上次', '页签数字徽章', '头部账号行', '隐藏自己一行', '刷新榜单'].forEach((k) => {
  ok(typeof EN[k] === 'string' && typeof JA[k] === 'string', '设置增强词条三语齐: ' + k);
});

// 13. 六项全做（Stone 2026-12-23 拍板：生效范围/浏览量门槛/配色透明度密度/自动收起/快捷键/定时刷新）
ok(settings.includes("panelScopes: { home:true, list:true, profile:true, detail:true }"), '生效范围默认四类全开保现状');
ok(content.includes('function panelScopeOn()') && content.includes('if (!t) return true;'), '无类型页不受生效范围限制');
ok(content.includes('const hide = panelClosed || isArticlesRoute() || !panelScopeOn();'), '统一显隐含生效范围');
ok(settings.includes('rankMinViews: 0') && content.includes('d.views < S.rankMinViews'), '热点最低浏览量门槛默认 0 不设');
ok(content.includes('data-set="minviews"') && content.includes("patch.rankMinViews = n;"), '齿轮设置可改门槛');
ok(settings.includes("panelSkin: 'warm'") && content.includes("wrap.classList.toggle('skin-blue', S.panelSkin === 'blue')"), '配色默认暖色、蓝白可选');
ok(content.includes('.wrap.skin-blue { background: #fff; border-color: #eff3f4; color: #0f1419; }'), '蓝白数值照工作台变量');
ok(settings.includes('panelOpacity: 100') && content.includes("wrap.style.setProperty('--xh-panel-opacity'"), '透明度默认 100 不透明');
ok(settings.includes('panelCompact: false') && content.includes("wrap.classList.toggle('density-compact', S.panelCompact === true)"), '紧凑密度默认关');
ok(settings.includes('panelAutoCollapse: false') && content.includes('S.panelAutoCollapse === true && wrap && !panelClosed'), '自动收起默认关');
ok(content.includes('panelAutoCollapsed = true; applyCollapsed();') && content.includes('panelAutoCollapsed = false;   // 手动展开/收起后自动收起不再恢复覆盖'), '自动收起关弹窗恢复、手切优先');
ok(settings.includes("panelHotkey: ''") && content.includes('function bindPanelHotkey()'), '快捷键默认空关、可录制');
ok(content.includes("e.composedPath ? e.composedPath() : [e.target]") && content.includes("n.tagName === 'SELECT' || n.isContentEditable"), '快捷键输入框/下拉内不触发（composedPath 认 shadow 内控件）');
ok(settings.includes('rankRefreshSec: 0') && content.includes('Date.now() - rankLastRenderAt < S.rankRefreshSec * 1000'), '定时刷新默认关保滚动防抖');
ok(optionsHtml.includes('id="panelScopeHome"') && optionsHtml.includes('id="panelSkin"') && optionsHtml.includes('id="panelHotkey"') && optionsHtml.includes('id="rankMinViews"') && optionsHtml.includes('id="rankRefreshSec"'), '设置页六项控件齐');
ok(popupHtml.includes('id="qPanelScopeHome"') && popupHtml.includes('id="qPanelSkin"') && popupHtml.includes('id="qPanelHotkey"') && popupHtml.includes('id="qRankMinViews"') && popupHtml.includes('id="qRankRefreshSec"'), '弹窗六项控件口径一致');
['动态速览生效范围', '面板配色', '面板透明度', '紧凑密度', '发帖 / 回复时自动收起', '开关面板快捷键', '热点最低浏览量', '热点定时刷新'].forEach((k) => {
  ok(typeof EN[k] === 'string' && typeof JA[k] === 'string', '六项词条三语齐: ' + k);
});
{
  const vm = require('vm');
  const ctx = { window: {}, console };
  vm.createContext(ctx);
  vm.runInContext(settings, ctx);
  const norm = ctx.window.XAM.settings.normSettings;
  const dflt = norm({});
  ok(dflt.panelScopes.home && dflt.panelSkin === 'warm' && dflt.panelOpacity === 100 && !dflt.panelCompact && !dflt.panelAutoCollapse && dflt.panelHotkey === '' && dflt.rankMinViews === 0 && dflt.rankRefreshSec === 0, '六项默认保现有行为');
  ok(norm({ panelHotkey: 'p' }).panelHotkey === '', '快捷键单键作废防与 X 冲突');
  ok(norm({ panelHotkey: 'ALT+P' }).panelHotkey === 'alt+p', '快捷键规范形小写');
  ok(norm({ panelHotkey: 'shift+p' }).panelHotkey === '', '快捷键无 Ctrl/Alt/⌘ 作废');
  ok(norm({ panelOpacity: 30 }).panelOpacity === 60 && norm({ rankRefreshSec: 7 }).rankRefreshSec === 0, '透明度钳位/刷新档位枚举');
  ok(norm({ panelScopes: { home: 'false' } }).panelScopes.home === true, '生效范围非布尔回默认开');
}

// 13b. 第十二轮 B：r19-r22 新设置全组合回归（headless 真加载实证后锁定）
ok(content.includes('if (!panelTabManual) panelTabInit = false;'), '组合: 真设置后到按默认页签/记住上次重定起始页签');
ok(content.includes('panelTabManual = true;'), '组合: 手切页签不被后到设置覆盖');
ok(content.includes('if (isArticlesRoute() || !panelScopeOn()) return;'), '组合: 快捷键在生效范围外/文章页不空转关闭态');
ok(content.includes('panelAutoCollapseSuppressed = composerModalOpen();'), '组合: 自动收起弹窗期间手切置抑制');
ok(content.includes('modal && !state.ui.collapsed && !panelAutoCollapseSuppressed'), '组合: 自动收起巡检不打回手动展开');
ok(content.includes('function scheduleRank(force, soft)'), '组合: 定时刷新门控只管扫描/兜底、显式补采 force（r9-perf soft 周期兜底）');
ok(content.includes('location.pathname === rankLastRenderPath'), '组合: 换页不吃定时刷新门控');
ok(content.includes('rankScrollLastAt = Date.now()') && content.includes('scheduleRank(true);') && content.includes('滚动防抖不受定时刷新间隔限制'), '组合: 滚动防抖不受定时限制（设置口径，r54a 截止模式）');
ok(content.includes("if (panelTabCur === 'hot') renderRank(true);"), '组合: 手动刷新当前页签（热点真采）');
ok(content.includes('if (!panelScopeOn() ||'), '组合: 生效范围外停热点采集');
ok(content.includes('if (panelPrevHide === true && !hide && rankStale) scheduleRank(true);'), '组合: 回生效范围内补采');
ok(content.includes('.wrap.docked:not(.docked-open) { cursor: pointer; box-shadow: -2px 0 10px rgba(191,90,42,.35); opacity: 1; }'), '组合: 贴边 peek 豁免面板透明度把手必可见');

// 14. 第十二轮 C：设置迁移/备份往返/双向同步/异常值降级
{
  const vm = require('vm');
  const NEW = ['panelDefaultTab', 'panelTabBadge', 'panelHeadId', 'panelHideSelf', 'panelScopes',
    'panelSkin', 'panelOpacity', 'panelCompact', 'panelAutoCollapse', 'panelHotkey', 'rankMinViews', 'rankRefreshSec'];
  // 14a 迁移：1.9.281/282 定版存量（无 r21/r22 新键）自定义值不丢不串、新键默认保现有行为
  const ctx = { window: {}, console };
  vm.createContext(ctx);
  vm.runInContext(settings, ctx);
  const norm = ctx.window.XAM.settings.normSettings;
  const up282 = norm({ panelEnabled: false, showRank: true, panelTab: 'hot', panelPos: 'bl', posV: 3,
    rankScopes: { home: false, list: true, profile: false, detail: true }, rankLimit: 15, panelWidth: 400,
    relPos: 'name', relPosV: 2, heatRise: 500, heatHot: 5000, heatV: 2, timezone: 'Asia/Shanghai', tzV: 2 });
  ok(up282.panelEnabled === false && up282.panelTab === 'hot' && up282.panelPos === 'bl' && up282.rankLimit === 15 &&
     up282.panelWidth === 400 && up282.relPos === 'name' && !('heatRise' in up282) && up282.timezone === 'Asia/Shanghai',
     '迁移: 282 自定义旧键不丢');
  ok(up282.rankScopes.home === false && up282.rankScopes.profile === false &&
     up282.panelScopes.home === true && up282.panelScopes.profile === true,
     '迁移: rankScopes 不串进 panelScopes（动态速览范围默认全开保 282 显隐）');
  ok(up282.panelDefaultTab === 'last' && up282.panelTabBadge === true && up282.panelHeadId === true &&
     up282.panelHideSelf === false && up282.panelSkin === 'warm' && up282.panelOpacity === 100 &&
     up282.panelCompact === false && up282.panelAutoCollapse === false && up282.panelHotkey === '' &&
     up282.rankMinViews === 0 && up282.rankRefreshSec === 0, '迁移: r21/r22 新键默认保现有行为');
  // r19-r21 存量（有默认页签/徽章/账号行/隐藏自己、无六项）升级不丢
  const upR21 = norm({ panelDefaultTab: 'hot', panelTabBadge: false, panelHeadId: false, panelHideSelf: true, panelTab: 'active' });
  ok(upR21.panelDefaultTab === 'hot' && upR21.panelTabBadge === false && upR21.panelHeadId === false &&
     upR21.panelHideSelf === true && upR21.panelSkin === 'warm' && upR21.rankMinViews === 0,
     '迁移: r21 四键保留、六项默认');
  ok(JSON.stringify(norm(JSON.parse(JSON.stringify(up282)))) === JSON.stringify(up282), '迁移: norm 幂等');
  // 14b 异常值降级矩阵
  ok(norm({ rankMinViews: -5 }).rankMinViews === 0 && norm({ rankMinViews: 1e12 }).rankMinViews === 100000000 &&
     norm({ rankMinViews: 'abc' }).rankMinViews === 0 && norm({ rankMinViews: true }).rankMinViews === 0 &&
     norm({ rankMinViews: [5000] }).rankMinViews === 0 && norm({ rankMinViews: '3000abc' }).rankMinViews === 0 &&
     norm({ rankMinViews: '5000' }).rankMinViews === 5000, '异常: 门槛负数/超大/非数字降级');
  ok(norm({ panelOpacity: 0 }).panelOpacity === 60 && norm({ panelOpacity: 1000 }).panelOpacity === 100 &&
     norm({ panelOpacity: 'abc' }).panelOpacity === 100 && norm({ panelOpacity: true }).panelOpacity === 100,
     '异常: 透明度越界钳位、非数字回 100');
  ok(norm({ rankRefreshSec: 7 }).rankRefreshSec === 0 && norm({ rankRefreshSec: -5 }).rankRefreshSec === 0 &&
     norm({ rankRefreshSec: '10' }).rankRefreshSec === 10 && norm({ rankRefreshSec: true }).rankRefreshSec === 0,
     '异常: 定时刷新非法档位回关');
  ok(norm({ panelHotkey: 'ctrl+ctrl+p' }).panelHotkey === 'ctrl+p' &&
     norm({ panelHotkey: 'shift+ctrl+p' }).panelHotkey === 'ctrl+shift+p' &&
     norm({ panelHotkey: 'ctrl+shift+shift+p' }).panelHotkey === 'ctrl+shift+p' &&
     norm({ panelHotkey: 'ctrl + p' }).panelHotkey === '' && norm({ panelHotkey: 'ctrl+pp' }).panelHotkey === '',
     '异常: 快捷键重复修饰键去重、顺序规范化（死键修复）');
  const scBad = norm({ panelScopes: 'home' }).panelScopes;
  const scArr = norm({ panelScopes: [false] }).panelScopes;
  const scMix = norm({ panelScopes: { home: false, list: 0, extra: false } }).panelScopes;
  ok(scBad.home && scBad.detail && scArr.home && scMix.home === false && scMix.list === true && !('extra' in scMix),
     '异常: 生效范围畸形对象回默认、额外键剥离');
  ok(norm({ panelSkin: 'BLUE' }).panelSkin === 'warm' && norm({ panelDefaultTab: 'HOT' }).panelDefaultTab === 'last' &&
     norm({ panelTabBadge: 'false' }).panelTabBadge === true && norm({ panelHideSelf: 'true' }).panelHideSelf === false,
     '异常: 枚举/布尔字符串不冒充');
  // 14c saveSettings partial panelScopes 深合并（弹窗关 home 后设置页关 list 不串回）
  const store = { xam_settings_v1: norm({}) };
  const ctx2 = { window: {}, console, setTimeout, clearTimeout,
    chrome: { runtime: {}, storage: { local: {
      get: (k, cb) => cb(JSON.parse(JSON.stringify(store))),
      set: (o, cb) => { Object.assign(store, JSON.parse(JSON.stringify(o))); cb && cb(); }
    }, onChanged: { addListener() {} } } } };
  vm.createContext(ctx2);
  vm.runInContext(settings, ctx2);
  const S2 = ctx2.window.XAM.settings;
  let chain = Promise.resolve();
  const save = (p) => { chain = chain.then(() => new Promise((r) => S2.saveSettings(p, r))); };
  save({ panelScopes: { home: false } });
  save({ panelScopes: { list: false } });
  chain.then(() => {
    const sc = store.xam_settings_v1.panelScopes;
    ok(sc.home === false && sc.list === false && sc.profile === true && sc.detail === true,
       '同步: panelScopes partial patch 深合并两处改动都保留');
    finish14();
  });
  function finish14() {
    // 14d 备份往返：导出补齐全部新键、非默认往返相等、crafted 异常不落盘
    const opt = optionsJs;
    const a = opt.indexOf('/* EXPORT-PURE-START'), b = opt.indexOf('/* EXPORT-PURE-END');
    const c3 = { console, t: (s) => s, URL, JSON, Date };
    c3.window = c3; c3.globalThis = c3;
    vm.createContext(c3);
    vm.runInContext(settings, c3);   // 同 options 页加载顺序：settings 先行
    vm.runInContext(opt.slice(a, b) + '\nglobalThis.__x = { buildExportPayload, parseImport };', c3);
    const EX = c3.__x;
    const oldExp = EX.buildExportPayload({ xam_settings_v1: { panelEnabled: false, rankLimit: 15, _rev: 7 } }, {});
    ok(NEW.every((k) => k in oldExp.settings) && oldExp.settings.panelEnabled === false && oldExp.settings.rankLimit === 15,
       '备份: 旧存量导出补齐全部新键且旧值保留');
    const custom = norm({ panelDefaultTab: 'hot', panelTabBadge: false, panelHeadId: false, panelHideSelf: true,
      panelScopes: { home: false, list: true, profile: false, detail: true }, panelSkin: 'blue', panelOpacity: 75,
      panelCompact: true, panelAutoCollapse: true, panelHotkey: 'alt+p', rankMinViews: 5000, rankRefreshSec: 30 });
    const rt = norm(EX.parseImport(JSON.stringify(EX.buildExportPayload({ xam_settings_v1: custom }, {}))).patch.xam_settings_v1);
    ok(NEW.every((k) => JSON.stringify(rt[k]) === JSON.stringify(custom[k])), '备份: 全部新键非默认往返相等');
    const dirtyExp = EX.buildExportPayload({ xam_settings_v1: { panelOpacity: 5, panelHotkey: 'p', rankMinViews: -1, proEmail: 'x@y.z', _rev: 'bad' } }, {});
    ok(dirtyExp.settings.panelOpacity === 60 && dirtyExp.settings.panelHotkey === '' &&
       dirtyExp.settings.rankMinViews === 0 && !('proEmail' in dirtyExp.settings) && !('_rev' in dirtyExp.settings),
       '备份: 脏存量异常值不进备份文件');
    const crafted = norm(EX.parseImport(JSON.stringify({ _export: 'xam', _ver: 2, ai: {}, settings: {
      panelDefaultTab: 'HOT', panelScopes: { home: 'false' }, panelOpacity: 5, panelHotkey: 'ctrl+ctrl+p',
      rankMinViews: -999, rankRefreshSec: 7, proActive: true } })).patch.xam_settings_v1);
    ok(crafted.panelDefaultTab === 'last' && crafted.panelScopes.home === true && crafted.panelOpacity === 60 &&
       crafted.panelHotkey === 'ctrl+p' && crafted.rankMinViews === 0 && crafted.rankRefreshSec === 0 &&
       !('proActive' in crafted), '备份: crafted 异常值导入归一不落盘');
    // 14e 双向同步接线
    ok(popupJs.includes('XAM.settings.onSettings(renderAllSettings)'), // 第二十六轮 B：由只回填动态速览扩到全页签
       '同步: 弹窗 onSettings 跟随设置页/齿轮');
    ok(optionsJs.includes('SET.onSettings(fill)'), '同步: 设置页 onSettings 跟随弹窗');
    ok(popupHtml.includes('id="qPanelTabBadge"') && popupHtml.includes('id="qPanelHeadId"') &&
       popupHtml.includes('id="qPanelHideSelf"') && popupJs.includes('saveSettings({ panelTabBadge: e.target.checked }') &&
       popupJs.includes('saveSettings({ panelHeadId: e.target.checked }') &&
       popupJs.includes('saveSettings({ panelHideSelf: e.target.checked }'),
       '同步: 弹窗补徽章/账号行/隐藏自己三开关');
    ok(optionsJs.includes('SET.saveSettings({ panelScopes: { [k.toLowerCase()]: e.target.checked } }') &&
       popupJs.includes('XAM.settings.saveSettings({ panelScopes: { [k.toLowerCase()]: e.target.checked } }') &&
       content.includes('patch.rankScopes = { [t.getAttribute(\'data-scope\')]: !!t.checked };'),
       '同步: 生效范围三处 partial patch 不全量回写');
    ok(content.includes('if (rankSetEl && !rankSetEl.hidden) syncRankSettingsUI();') &&
       content.includes('rankSetEl.getRootNode().activeElement'),
       '同步: 已打开齿轮弹层跟随外部改动且不抢输入');
    ok(optionsJs.includes("if (e.key === 'Tab') return;") && popupJs.includes("if (e.key === 'Tab') return;"),
       '异常: 快捷键录制框 Tab 放行不困焦');
    // 面板配色归位（Stone 2026-12-28）：工作台通用区即时切换，完整设置页在其他设置/外观卡，不在动态速览区
    const wbJs = fs.readFileSync('src/workbench.js', 'utf8');
    ok(wbJs.includes("['set-skin', 'warm', '暖色'") && wbJs.includes("['set-skin', 'blue', '蓝白'") &&
       wbJs.includes("saveSettings({ panelSkin: skin })") && wbJs.includes("setAttribute('data-xam-skin', skin)"),
       '配色: 工作台通用区暖色/蓝白即时生效同一 panelSkin 键');
    ok(optionsHtml.indexOf('id="panelSkin"') > optionsHtml.indexOf('id="g-sync"') &&
       optionsHtml.indexOf('id="panelSkin"') < optionsHtml.indexOf('id="g-earn"'),
       '配色: 完整设置页 panelSkin 在其他设置/外观区');
    console.log(pass + ' passed, ' + fail + ' failed');
    process.exit(fail ? 1 : 0);
  }
}
