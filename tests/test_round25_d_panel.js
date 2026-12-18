'use strict';
/* 第二十五轮 D 区（主面板渲染）对齐商店版 0.1.26。
 * 出处：原版 src/content/view.js render/renderTrend/renderTop/renderSkeleton/
 * renderPayoutCountdown/renderSince 对应行（见各断言注释）。只改 workbench.js。 */
const fs = require('fs');
const assert = require('assert');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
let pass = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); pass++; };
const has = (s, msg) => ok(wb.includes(s), msg + ' :: ' + s.slice(0, 50));

// 子视图/锁定态 chrome 显隐 view.js:5647 inSubView、5711-5712 showTabs、5740 panelActions
has('id="xwbHeadActions"', '快捷操作容器 id');
has('id="xwbTabs"', '页签容器 id');
has('const inSubView = !!(wbSetOpen || wbMemberOpen)', 'inSubView 口径');
has("headActions.style.display = inSubView ? 'none' : ''", '子视图藏快捷操作');
has("tabsEl.style.display = (inSubView || lockedNow) ? 'none' : ''", '子视图/锁定藏页签');
has('bar.hidden = inSubView || lockedForChrome || (!folKnown && !vfKnown)', '子视图/锁定藏账号栏');
has("shareBannerEl.hidden = !(tab === 'me' && !wbSetOpen && !wbMemberOpen && !lockedNow)", '锁定藏分享横幅');

// 占比条 share=null 不挂 0% view.js:1820-1822；去灰轨道保留（不改 CSS）
has("const pctTxt = verifiedOk && Number.isFinite(ratio) ? Math.round(r * 100) + '%' : ''", '占比空值不显 0%');
ok(!wb.includes("const pctTxt = verifiedOk ? Math.round(r * 100)"), '旧 0% 标签已清');

// 今日实时：单卡整行 view.js:1300-1343；sharePct=null 不挂百分比 view.js:1325-1330
has("((live && l7) ? '' : ' style=\"grid-template-columns:minmax(0,1fr)\"')", '单卡整行');
has('Number.isFinite(live.share) ? \'<span class="xwb-live-sub-pct">', '预估占比空值守卫');
ok(!wb.includes('Math.round((live.share || 0) * 100)'), '旧 (0%) 已清');

// 爆款榜正文全文 view.js:2308-2315；筛选 aria-pressed；公式 busy inert view.js:2349-2352
has('esc(x.text || (EX.kindOf(x)', '爆款正文全文入 DOM');
ok(!wb.includes('C.truncateText(x.text, 40)'), '硬截 40 字已清');
has('aria-pressed="\' + (String(cur) === String(v)) + \'"', '爆款筛选 aria-pressed');
has('aria-pressed="\' + (range === item.v) + \'"', '涨粉档位 aria-pressed');
has("'<div inert>' + formulaBulletsHtml(bullets) + '</div>'", '公式 busy 旧条目 inert');

// 骨架无可见文案 view.js:2922-2941
ok(!wb.includes("t('正在同步数据…')"), '骨架可见文案已清');
has("L3('正在同步数据', 'Syncing data'", '骨架 aria 保留');

// 倒计时无下次发放日不渲染 view.js:1734-1736
has('!/^\\d{4}-\\d{2}-\\d{2}$/.test(payDay)) return', '倒计时发放日守卫');

console.log('round25-d-panel: ' + pass + ' passed');
