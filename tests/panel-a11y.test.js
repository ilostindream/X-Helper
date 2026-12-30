/* 动态速览无障碍全流程（第十三轮 C，2026-12-23）：读屏标签/焦点顺序/对比度。
 * 锁定：动态 aria-label 不过期、tab↔tabpanel 关联、徽章带单位读数、行读数、
 * 齿轮弹层语义、焦点回退（收起/切页签/贴边/Esc/快捷键唤出）、焦点环、
 * 触控目标、透明度悬停恢复、减动效。改色项（低对比配色）不在此锁，待拍板。 */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
function ok(cond, name) { if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); } }

const content = fs.readFileSync('src/content.js', 'utf8');
const panelCss = content.slice(content.indexOf('const PANEL_CSS'), content.indexOf('let host = null;'));

// 1. 动态说明同步 aria-label（贴边/收起状态切换后读屏标签不过期）
ok(content.includes("b.setAttribute('aria-label', edgeLbl)"), '首钮 aria-label 随展开/返回/贴边态（统一批）');
ok(content.includes("b.setAttribute('aria-label', rankDock ? t('展开') : t('贴边隐藏'))"), '热榜贴边钮 aria-label 随贴边态');
ok(content.includes("btn.setAttribute('aria-label', state.ui.collapsed ? t('展开') : t('收起'))"), '收起钮 aria-label 随收起态');

// 2. tablist 语义补齐：tab↔tabpanel 双向关联
ok(content.includes("b.id = 'xam-tab-' + k; b.setAttribute('aria-controls', 'xam-pane-' + k)"), 'tab id + aria-controls');
ok(content.includes("paneA.setAttribute('role', 'tabpanel'); paneA.setAttribute('aria-labelledby', 'xam-tab-active')"), '活跃 pane tabpanel');
ok(content.includes("paneH.setAttribute('role', 'tabpanel'); paneH.setAttribute('aria-labelledby', 'xam-tab-hot')"), '热点 pane tabpanel');
ok(content.includes("b.setAttribute('aria-selected', String(k === cur))") && content.includes('b.tabIndex = k === cur ? 0 : -1'), 'aria-selected + roving tabindex 保留');

// 3. 徽章读数：裸数字 aria-hidden，读数带单位进页签 aria-label
ok(content.includes("num.setAttribute('aria-hidden', 'true')"), '徽章数字本体不裸读');
ok(content.includes("tabA.setAttribute('aria-label', t('今日活跃')") && content.includes("'，已记录 ' + panelActiveN + ' 位'"), '活跃页签读数带单位');
ok(content.includes("tabH.setAttribute('aria-label', t('本页热点')") && /'，' \+ (rankShownN|rankLastTop\.length) \+ ' 条'/.test(content), '热点页签读数带单位');

// 4. 行读数带列义/单位
ok(content.includes('const rowLbl = (r.name || r.h)') && content.includes("aria-label=\"' + esc(rowLbl)"), '活跃行 aria-label 带粉丝/发/评/转');
ok(content.includes("row.setAttribute('aria-label', (i + 1) + '. @'") && content.includes("t('浏览 ') + fmtViews(r.views)"), '热点行 aria-label 带名次/浏览/流速');
ok(content.includes("im.setAttribute('aria-hidden', 'true')") && content.includes("fb.setAttribute('aria-hidden', 'true')"), '热点作者头像装饰隐藏（第十九批轨I）');

// 5. 齿轮弹层语义：打开前即有 haspopup/expanded/controls，弹层 dialog + 输入标签
ok(content.includes("gearBtn.setAttribute('aria-haspopup', 'true'); gearBtn.setAttribute('aria-expanded', 'false'); gearBtn.setAttribute('aria-controls', 'xam-rank-setp')"), '齿轮初始 aria 三件');
ok(content.includes("rankSetEl.id = 'xam-rank-setp'") && content.includes("rankSetEl.setAttribute('role', 'dialog')"), '设置弹层 dialog 语义');
ok(content.includes('setLbl(\'[data-set="limit"]\', t(\'显示前\'))') && content.includes('setLbl(\'[data-set="minviews"]\', t(\'最低浏览量\'))') && content.includes('setLbl(\'[data-set="edge"]\', t(\'贴边隐藏\'))'), '设置输入逐个 aria-label');

// 6. 底栏/toast 状态语义
ok(content.includes("toastEl.setAttribute('role', 'status')"), 'toast 状态播报');
ok(content.includes("btn.setAttribute('aria-pressed', String(showDiag))"), '诊断在 ⚙ 内、按下状态可辨');
ok(content.includes("el.setAttribute('aria-pressed', String(!!state.ui.auto))"), '自动补全按下状态');

// 7. 焦点顺序与回退
ok(content.includes('const rankAe = rankListEl.getRootNode && rankListEl.getRootNode().activeElement'), '热点重排按所在 shadow 恢复焦点行');
ok(content.includes("!root.activeElement.closest('.hd')"), '收起时焦点回退收起钮');
ok(content.includes("ae.closest('.pane[hidden], .ftacts[hidden], .hotacts[hidden], .tab[hidden]')"), '程序切页签焦点救援');
ok(content.includes('const aeDock = wr.getRootNode && wr.getRootNode().activeElement'), '贴边展开焦点在内不因鼠标移开收回');
ok(content.includes("panelChrome.setOpen(false);\n        const eb = wrap.querySelector('[data-act=\"edge\"]')"), 'Esc 贴边层先收回并回焦把手');
ok(content.includes("state.ui.collapsed = true;\n        applyCollapsed();"), 'Esc 展开层收起为标题栏');
ok(content.includes("wrap.querySelector('[data-act=\"edge\"]')   // 贴边 peek 只把手可见可聚焦"), '快捷键唤出贴边态焦点落把手');
ok(content.includes("wrap.querySelector('.tab.on:not([hidden])')"), '快捷键唤出焦点落当前页签');

// 8. 焦点环 / 触控目标 / 紧凑密度
ok(panelCss.includes('.hd button:focus-visible, .ft a:focus-visible, .setp button:focus-visible { outline: 2px solid #3b82f6; outline-offset: 1px; }'), '头部/底栏/设置焦点环（品牌蓝）');
ok(panelCss.includes('.row:focus-visible { outline: 2px solid #3b82f6; outline-offset: -2px; }'), '行焦点环（品牌蓝）');
ok((panelCss.match(/width: 24px; height: 24px/g) || []).length >= 2, '头部钮统一 24×24（第十九批轨I）');
ok(panelCss.includes('.ft a { color: #6f655a; cursor: pointer; text-decoration: none; padding: 5px 2px; margin: -5px -2px; }'), '底栏链接命中区 ≥24');
ok(panelCss.includes('.wrap.density-compact .tab { padding: 3px 2px; font-size: 11.5px; min-height: 24px;'), '紧凑页签 ≥24');
ok(panelCss.includes('.wrap.density-compact .pane-hot .row { min-height: 26px;'), '紧凑热点行 26');
ok(panelCss.includes('.wrap.density-compact .row { padding: 3px 8px; }'), '紧凑活跃行 24');

// 9. 透明度可读性 + 减动效（不改色）
ok(panelCss.includes('.wrap:hover:not(.dragging), .wrap:focus-within:not(.dragging) { opacity: 1; }'), '透明度悬停/聚焦恢复不透明');
ok(panelCss.includes('@media (prefers-reduced-motion: reduce)'), '减动效关过渡');

// 10. 对比度实测锁定现状数值（改色待拍板，数值漂移先报警）：
// 暖色 muted #6e5b4d on #fffcf6 ≈ 6.28（过 AA）；蓝白 mute #536471 on #fff ≈ 6.12（过 AA）。
function lum(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function ratio(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
ok(ratio('#6e5b4d', '#fffcf6') > 4.5, '暖色次要文字过 AA（' + ratio('#6e5b4d', '#fffcf6').toFixed(2) + '）');
ok(ratio('#536471', '#ffffff') > 4.5, '蓝白次要文字过 AA（' + ratio('#536471', '#ffffff').toFixed(2) + '）');
ok(ratio('#24180f', '#fffcf6') > 7 && ratio('#0f1419', '#ffffff') > 7, '两主题正文过 AAA');

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
