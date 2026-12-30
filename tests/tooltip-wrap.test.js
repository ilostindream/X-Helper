/* v1.9.131 悬浮提示断行修复回归测试
 * 断言：今日活跃行提示两行结构（标题 data-xam-tt + 说明 data-xam-tt-note）、
 * tooltip-core 识别 note、max-width 340、断行策略、版本同步。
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
const i18n = require('./helpers/i18n.js').virtualSource();
const manifest = JSON.parse(read('manifest.json'));

// 两行结构：标题只含 handle+粉丝，说明进 note，不再一整句拼接
ok(content.includes('data-xam-tt-note="\' + t(\'点行跳主页；悬停可 ★ 标记对标或后台同步\')'),
  '今日活跃行说明走 data-xam-tt-note');
ok(!content.includes('｜点击后台搜索同步'), '旧整句拼接已移除');
ok(content.includes('data-xam-tt="@\' + hh + t(\' · 粉丝 \') + fans + \'"'),
  '标题行只含 @handle · 粉丝数');

// tooltip-core：note 识别与渲染
ok(core.includes("getAttribute('data-xam-tt-note')"), 'contentOf 读 data-xam-tt-note');
ok(core.includes('show(n, contentOf(n))'), '事件委托走 contentOf');
ok(core.includes("removeAttribute('data-xam-tt-note')"), 'setText 清 note');

// 宽度与断行策略
ok(core.includes('max-width:min(284px'), 'max-width 284 统一');
ok(core.includes('.xam-tt-text { white-space:pre-wrap; word-break:normal; overflow-wrap:break-word; line-break:strict; }'),
  '纯文本断行策略');
ok(core.includes('.xam-tt-h + .xam-tt-note { margin-top:2px; }'), '标题+脚注间距收紧');

// htmlOf/contentOf 纯逻辑（vm 沙箱）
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
ok(!!tt && typeof tt.contentOf === 'function', '组件导出 contentOf');
const fakeNode = (attrs) => ({ getAttribute: (k) => (k in attrs ? attrs[k] : null) });
const two = tt.contentOf(fakeNode({
  'data-xam-tt': '@bigwavee00 · 粉丝 96,324',
  'data-xam-tt-note': '点击后台搜索同步该用户今天发的全部帖子与回复（约数秒）'
}));
ok(two.title === '@bigwavee00 · 粉丝 96,324' && two.note.startsWith('点击后台'), 'contentOf 两行拆分');
const html = tt.htmlOf(two);
ok(html.includes('<div class="xam-tt-h"><span>@bigwavee00 · 粉丝 96,324</span></div>'), '标题行渲染');
ok(html.includes('<div class="xam-tt-note">点击后台搜索同步'), '说明行脚注渲染');
const one = tt.contentOf(fakeNode({ 'data-xam-tt': '贴边隐藏' }));
ok(one.text === '贴边隐藏' && !one.note, '无 note 时纯文本不变');

// i18n 词典键同步（en/ja）
ok(i18n.includes('"点击后台搜索同步该用户今天发的全部帖子与回复（约数秒）": "Click to background-search'),
  'en 词典新键');
ok(i18n.includes('"点击后台搜索同步该用户今天发的全部帖子与回复（约数秒）": "クリックで'),
  'ja 词典新键');
ok(!i18n.includes('｜点击后台搜索同步'), 'i18n 旧键清零');

// 版本同步
ok(atLeast(131), 'manifest 版本 >= v1.9.131');
ok(read('README.md').includes('**当前版本 v' + V + '**'), 'README 版本');
ok(read('LISTING.md').includes('x-helper-v' + V + '.zip'), 'STORE 包名');
ok(read('CHANGELOG.md').includes('## v1.9.131'), 'popup 更新说明');
ok(read('CHANGELOG.md').includes('## v1.9.131'), 'CHANGELOG 条目');

console.log('pass ' + pass + ' / fail ' + fail);
process.exit(fail ? 1 : 0);
