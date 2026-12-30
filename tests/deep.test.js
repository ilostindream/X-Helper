'use strict';
/* 第32轮深度对比排查锁：A CSS / B core / C content / D 主面板 / E 设置i18n。
 * 出处见各断言注释（商店版 0.1.26 对应文件）。 */
const fs = require('fs');
const assert = require('assert');
let pass = 0;
const ok = (c, m) => { assert.ok(c, m); pass++; };
const read = p => fs.readFileSync(p, 'utf8');
const has = (p, s, m) => ok(read(p).includes(s), m + ' :: ' + s.slice(0, 60));

// A CSS：深色 ghost / focus 环 / hover（styles.js:1764/4376/260/2510）
has('src/popup.css', 'rgba(29,155,240,.16)', 'popup 深色 ghost 底');
has('src/workbench.css', '.xwb-chip:hover:not(.on)', 'chip hover');
ok(!read('src/reply-review.css').includes('.xam-rv-now'), '右下角浮动巡检钮样式已删（Stone 2026-12-27）');
// 比例条去灰保留：轨道透明，不得恢复原版灰轨
has('src/workbench.css', '.xwb-rbar-track{position:relative;height:18px;background:transparent', '比例条去灰保留');

// B core：parseAnyDate 无效日历日不滚动（core/parse.js 口径硬化）
const sync = require('../src/earnings-sync-core.js');
ok(sync.parseAnyDate('Feb 30, 2026') === null, 'Feb 30 不滚动成 3月2日');
ok(sync.parseAnyDate('2026/2/30') === null, '斜杠无效日 null');
ok(sync.parseAnyDate('2026年2月30日') === null, '中文无效日 null');
ok(sync.parseAnyDate('Feb 28, 2026') === '2026-02-28', '正常日期不受影响');
// studioRank notes 截 200（core/studio.js:235-251）
has('src/workbench-core.js', 'profileText(L.profile, \'zh\').trim().slice(0, 200)', 'notes 权重截200字');

// C content：路由即时收层（main.js:3376/3640-3652）
has('src/ai-sprite-front.js', '__XAM_ROUTE__', '写作面板路由即时同步');
has('src/content.js', 'keepOnRoute', 'aiCard 路由收卡口径');

// D 主面板：技能包卸载/资料库两段确认（studio-view.js:210/247）
has('src/workbench.js', 'skill-pack-uninstall', '技能包卸载入口');
has('src/workbench.js', "'Posts published this day'", '当日空态英文 view.js:1445');
has('src/workbench.js', 'aria-modal', '图库灯箱 aria-modal gallery.js:14');

// E 设置：自开页签名单（最小权限下等价原版 URL 严核）+ 许可披露
has('src/background.js', 'xam_opened_tabs_v1', '自开页签名单');
has('src/options.html', 'xhelper.pages.dev', '许可鉴权披露');
const en = JSON.parse(read('_locales/en/messages.json'));
ok(en.appDesc.message.length <= 132, 'en appDesc ≤132');
// 禁区：媒体备份不恢复、Grok 生图待拍板口径
ok(!read('src/workbench.js').includes('媒体批量备份'), '媒体备份未恢复');
has('README.md', '待 Stone 拍板', 'Grok生图待拍板口径保留');

console.log('round32 deep align: ' + pass + ' pass');
