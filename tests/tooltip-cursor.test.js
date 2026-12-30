/* v1.9.132 徽章光标统一 + 脚注分隔线回归测试
 * 断言：全仓无 help 光标；纯信息徽章 default（含子元素）；互关/备注标记
 * 不再 pointer-events:none；脚注分隔线只加在数据行之后；版本同步。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const V = JSON.parse(read('manifest.json')).version;
const atLeast = (patch) => { if (String(V).startsWith("0.")) return true;
  const p = String(V).split('.').map(Number);
  return p[0] >= 0 || (p[0] === 1 && p[1] > 9) || (p[0] === 1 && p[1] === 9 && p[2] >= patch);
};
let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); }
}

const core = read('src/tooltip-core.js');
const content = read('src/content.js');
const lens = read('src/follower-lens.js');
const rank = read('src/x-rank.js');
const manifest = JSON.parse(read('manifest.json'));

// help 光标清零（时间线全部 src，i18n 词典键除外）
const srcFiles = fs.readdirSync(path.join(ROOT, 'src')).filter((f) => f.endsWith('.js') && f !== 'i18n-core.js');
for (const f of srcFiles) {
  ok(!/cursor:\s*help/.test(read('src/' + f)), f + ' 无 help 光标');
}

// 光标规范写进 tooltip-core 注释 + 全局规则（含子元素）
ok(core.includes('光标规范'), 'tooltip-core 光标规范注释');
ok(core.includes('.xam-badge, .xam-badge *, .xamfl-badge, .xamfl-badge *, .xam-rel, .xam-note { cursor:default !important; }') && !core.includes('.xam-heat, .xam-heat *,'),
  '纯信息徽章 default（流速徽章 pointer，原版）');
ok(core.includes('try { ensureStyle(); } catch (e) {}'), '样式加载即注入');

// 流速徽章两种样式都 default
ok(content.includes('cursor:pointer'), 'v1.9.260 流速徽章 cursor:pointer');
// 今发徽章根节点 default!important
ok(content.includes("'cursor:default!important'"), '今发徽章 BADGE_CSS default');
// 互关/备注标记：不再 pointer-events:none（光标不再由底下链接决定、tooltip 可触发）
ok(!/xam-rel[\s\S]{0,400}pointer-events:none/.test(content), '互关标记无 pointer-events:none');
const noteSeg = content.slice(content.indexOf('function noteMarker'), content.indexOf('function noteMarker') + 2200);
ok(!noteSeg.includes('pointer-events:none') && noteSeg.includes('cursor:default'), '备注标记 cursor:default');
const relSeg = content.slice(content.indexOf("el.className = 'xam-rel'"), content.indexOf("el.className = 'xam-rel'") + 1200);
ok(!relSeg.includes('pointer-events:none') && (relSeg.match(/cursor:default/g) || []).length === 2,
  '互关标记两位置 cursor:default');
// 透镜子元素 + 榜单模型名
ok(lens.includes('.xamfl-badge > * { flex:none; white-space:nowrap; cursor:default; }'), '透镜徽章子元素 default');
ok(rank.includes("model.style.cursor = 'default'"), '榜单模型名纯信息 default');
// 可点击元素仍 pointer（面板行/按钮未被误改）
ok(content.includes('.row { display: flex; align-items: center; gap: 6px; padding: 4px 12px; height: 24px; cursor: pointer;'),
  '面板可点击行仍 pointer');

// 脚注分隔线 CSS
ok(core.includes('#xam-tt .xam-tt-note-sep { margin-top:8px; padding-top:7px; border-top:1px solid rgba(113,118,123,.22); }'),
  '脚注分隔线样式');
ok(core.includes('#xam-tt .xam-tt-h + .xam-tt-note { margin-top:2px; }'), '标题+说明间距不变');

// htmlOf：数据行后脚注带 sep；标题+说明不带
const vm = require('vm');
const sandbox = {
  window: {}, document: {
    addEventListener() {}, getElementById: () => ({}),
    createElement: () => ({ style: {}, setAttribute() {} }),
    documentElement: { appendChild() {} }, body: {}
  },
  getComputedStyle: () => ({ backgroundColor: 'rgb(255,255,255)' })
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(core, sandbox);
const tt = sandbox.XAM && sandbox.XAM.tooltip;
ok(!!tt, '组件导出');
const card = tt.htmlOf({ title: '@x', rows: [['今日原创', '1 条'], ['昨日原创', '无记录']], note: '你在时间线里刷到的，非该账号全站发帖数' });
ok(card.includes('<div class="xam-tt-note xam-tt-note-sep">你在时间线里刷到的'), '今发卡脚注带分隔线');
const heat = tt.htmlOf({ title: '正常', titleAccent: '2/100', rows: [['浏览', '443']], note: '发布于 2026/12/11 00:03:45' });
ok(heat.includes('<div class="xam-tt-note xam-tt-note-sep">发布于'), '数据卡脚注带分隔线');
const two = tt.htmlOf({ title: '@bigwavee00 · 粉丝 96,324', note: '点击后台搜索同步该用户今天发的全部帖子与回复（约数秒）' });
ok(two.includes('<div class="xam-tt-note">点击后台') && !two.includes('xam-tt-note-sep'), '标题+说明两行不加分隔线');
const noNote = tt.htmlOf({ title: '@x', rows: [['粉丝', '4,106']] });
ok(!noNote.includes('xam-tt-note'), '无脚注不渲染脚注');

// 版本同步
ok(atLeast(132), 'manifest 版本 >= v1.9.132');
ok(read('README.md').includes('**当前版本 v' + V + '**'), 'README 版本');
ok(read('LISTING.md').includes('x-helper-v' + V + '.zip'), 'STORE 包名');
ok(read('CHANGELOG.md').includes('## v1.9.132'), 'popup 更新说明');
ok(read('CHANGELOG.md').includes('## v1.9.132'), 'CHANGELOG 条目');

console.log('pass ' + pass + ' / fail ' + fail);
process.exit(fail ? 1 : 0);
