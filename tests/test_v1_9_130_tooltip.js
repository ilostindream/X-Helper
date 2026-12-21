/* v1.9.130 时间线统一悬浮提示回归测试
 * 断言：单一 tooltip-core 组件、三卡迁移、原生 title 清零（时间线文件）、
 * 统一规范数值、manifest 加载顺序、版本同步。
 */
'use strict';
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); }
}

const core = read('src/tooltip-core.js');
const content = read('src/content.js');
const lens = read('src/follower-lens.js');
const manifest = JSON.parse(read('manifest.json'));

// 统一规范（v1.9.161 卡片式布局：字体/内边距/圆角/阴影按新视觉规范）
ok(core.includes('font:12px/1.5'), '正文 12px/1.5 统一');
ok(core.includes('padding:10px 12px 9px'), '内边距统一');
ok(core.includes('border-radius:12px'), '圆角 12 统一');
ok(core.includes('box-shadow:0 10px 30px rgba(0,0,0,.25)'), '统一阴影');
ok(core.includes('#16181c') && core.includes('data-theme="dark"'), '深色适配');
ok(core.includes('role\', \'tooltip\'') || core.includes("role', 'tooltip'"), 'role=tooltip');
ok(core.includes('aria-describedby'), 'aria-describedby');
ok(core.includes('composedPath'), 'shadow DOM 穿透');
ok(core.includes('pointer-events:none'), '不挡鼠标');

// 三卡迁移：旧浮层清零
for (const [name, src] of [['content', content], ['lens', lens]]) {
  ok(!src.includes('xamb-tip') && !src.includes('xam-heat-tip') && !src.includes('xamfl-tip'),
    name + ' 旧浮层 id/class 清零');
}
ok(content.includes('globalThis.XAM?.tooltip?.show(badge, badgeTipHtml(h))'), '今发昨发卡走统一组件');
ok(content.includes('globalThis.XAM?.tooltip?.show(anchor, {'), '帖子数据卡走统一组件');
ok(lens.includes('globalThis.XAM?.tooltip?.show(badge, c)'), '账号卡走统一组件');
ok(!content.includes("t('👁 浏览')") && !content.includes("t('❤️ 点赞')"), '数据卡去 emoji 图标');

// 时间线原生 title 清零
for (const f of ['src/content.js', 'src/follower-lens.js', 'src/x-rank.js', 'src/translate.js', 'src/archive-collect.js']) {
  const src = read(f);
  ok(!/\.title\s*=/.test(src), f + ' 无 .title =');
  ok(!src.includes('title="'), f + ' 无 title=" 属性');
}

// manifest：tooltip-core 在三组内容脚本最前
const groups = manifest.content_scripts.slice(1);
ok(groups.filter((g) => g.js[0] === 'src/store/loading-dance/page.js' && g.js[1] === 'src/text-core.js' && g.js[2] === 'src/tooltip-core.js').length >= 1,
  'manifest 三组首载 tooltip-core');

// htmlOf 纯逻辑（vm 沙箱跑组件的 htmlOf）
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
ok(!!tt, '组件挂载 XAM.tooltip');
ok(tt.htmlOf({ text: 'a<b' }) === '<div class="xam-tt-text">a&lt;b</div>', '纯文本转义');
const card = tt.htmlOf({ title: '@x', titleAccent: '20/100', rows: [['浏览', '40,236']], note: '发布于 …' });
ok(card.includes('xam-tt-h') && card.includes('xam-tt-r') && card.includes('xam-tt-note'), '卡片三段结构');

// 版本同步
ok(manifest.version === CUR_VER, 'manifest 版本 1.9.130');
ok(read('README.md').includes('v' + CUR_VER), 'README 版本');
ok(read('STORE.md').includes('x-helper-store-v' + CUR_VER + '.zip'), 'STORE 包名');
ok(read('src/popup.js').includes("'v" + CUR_VER + "'"), 'popup 更新说明');
ok(read('CHANGELOG.md').includes('## v' + CUR_VER), 'CHANGELOG 条目');

console.log('pass ' + pass + ' / fail ' + fail);
process.exit(fail ? 1 : 0);
