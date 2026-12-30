/* 文章导入原生代码块：围栏代码块抽成分段、驱动 Insert → Code、失败降级不丢内容
 * 纯逻辑 vm 切片实测 + 驱动静态断言（真机弹窗流程无法在 Node 里跑，靠日志实测）。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const mod = read('src/article-import.js');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + (e && e.message)); }
}

function loadPure() {
  const i = mod.indexOf('/* ART-IMPORT-PURE-START');
  const j = mod.indexOf('/* ART-IMPORT-PURE-END */');
  assert.ok(i >= 0 && j > i, '纯逻辑切片标记缺失');
  const ctx = { console };
  vm.createContext(ctx);
  vm.runInContext(mod.slice(i, j) +
    '\n;this.__api = { mdToHtml, extractImages, extractCodeBlocks, extractTitle, splitSegments };', ctx);
  return ctx.__api;
}
const api = loadPure();

t('extractCodeBlocks：带语言单行命令（No.8 实测形态）', () => {
  const ex = api.extractCodeBlocks('前文\n\n```powershell\nSet-WinHomeLocation -GeoId 244\n```\n\n后文');
  assert.strictEqual(ex.codes.length, 1);
  assert.strictEqual(ex.codes[0].lang, 'powershell');
  assert.strictEqual(ex.codes[0].code, 'Set-WinHomeLocation -GeoId 244');
  assert.ok(ex.md.includes('[[XAMCODE0]]'), '占位符应写回正文');
  assert.ok(!ex.md.includes('Set-WinHomeLocation'), '代码本体不应留在正文里');
});

t('extractCodeBlocks：不带语言、多行、语言名只取首词并小写', () => {
  const ex = api.extractCodeBlocks('```\na\nb\n```\n\n```PowerShell extra\nc\n```');
  assert.strictEqual(ex.codes.length, 2);
  assert.strictEqual(ex.codes[0].lang, '');
  assert.strictEqual(ex.codes[0].code, 'a\nb');
  assert.strictEqual(ex.codes[1].lang, 'powershell');
});

t('extractCodeBlocks：长围栏包住内部三反引号不提前截断', () => {
  const ex = api.extractCodeBlocks('````markdown\n```js\nconst x = 1;\n```\n````\n\n尾');
  assert.strictEqual(ex.codes.length, 1);
  assert.strictEqual(ex.codes[0].code, '```js\nconst x = 1;\n```');
  assert.ok(ex.md.includes('尾'));
});

t('extractCodeBlocks：代码内含行内反引号与图片语法不误抽', () => {
  const md = '```\necho `date` ![图](https://example.com/a.png)\n# 不是标题\n```';
  const ec = api.extractCodeBlocks(md);
  assert.strictEqual(ec.codes.length, 1);
  assert.ok(ec.codes[0].code.includes('`date`'));
  const ex = api.extractImages(ec.md);
  assert.strictEqual(ex.images.length, 0, '代码里的图片语法不应被抽成图片');
  const tt = api.extractTitle(ec.md);
  assert.strictEqual(tt.title, '', '代码里的 # 不应被当文章标题');
});

t('extractCodeBlocks：未闭合围栏收到文末不丢', () => {
  const ex = api.extractCodeBlocks('前\n\n```bash\necho hi');
  assert.strictEqual(ex.codes.length, 1);
  assert.strictEqual(ex.codes[0].code, 'echo hi');
});

t('分段顺序：文-码-文、图-码相邻、码-图相邻', () => {
  const md = ['开头', '', '![图一](https://example.com/1.png)', '',
    '```powershell', 'Get-WinHomeLocation', '```', '',
    '![图二](https://example.com/2.png)', '',
    '```powershell', 'Set-WinHomeLocation -GeoId 45', '```', '', '结尾'].join('\n');
  const ec = api.extractCodeBlocks(md);
  const ex = api.extractImages(ec.md);
  const html = api.mdToHtml(ex.md);
  assert.ok(!html.includes('<pre>'), '导入路径的 HTML 不应再产出 <pre>（会被 X 压成段落）');
  const parts = api.splitSegments(html);
  const kinds = parts.filter((p) => p.type !== 'html' || p.html.trim())
    .map((p) => p.type === 'html' ? 'html' : p.type + p.index);
  assert.strictEqual(kinds.join(','), 'html,img0,code0,img1,code1,html'); // vm 跨 realm 数组不能 deepStrictEqual
});

t('mdToHtml 围栏直转仍是 <pre>（仅作非导入路径的旧行为保留）', () => {
  const out = api.mdToHtml('```\n<x>\n```');
  assert.ok(out.includes('<pre>&lt;x&gt;</pre>'));
});

t('驱动：Insert → Code 菜单/弹窗/原生 setter/确认齐全', () => {
  assert.ok(mod.includes('async function insertNativeCode'), '缺原生代码插入驱动');
  assert.ok(/insert\|插入/.test(mod), 'Insert 按钮匹配须兼容中英文');
  assert.ok(/code\|代码\|代码块/.test(mod), 'Code 菜单项匹配须兼容中英文');
  assert.ok(mod.includes("querySelectorAll('[role=\"dialog\"]')"), '弹窗须按 role=dialog 重查');
  assert.ok(mod.includes('HTMLTextAreaElement.prototype'), 'textarea 须走原生 value setter');
  assert.ok(mod.includes('pickCodeLanguage'), '语言选择器尽力而为');
});

t('驱动：失败降级普通段落、已确认不重复粘贴', () => {
  assert.ok(mod.includes('closeCodeDialog'), '降级前须关弹窗');
  assert.ok(mod.includes('已降级为普通段落粘贴代码文本'), '降级须有日志');
  assert.ok(mod.includes('unverified: true'), '已确认但未观测到代码块节点时不重复粘贴');
  assert.ok(mod.includes('seenCode'), '代码块后下一段须钉光标');
  assert.ok(mod.includes('pinCaretAfterImage'), '钉光标用125基线共用');
});

t('接线：importMarkdown 先抽代码再抽图，codes 传进分段导入', () => {
  const seg = mod.slice(mod.indexOf('async function importMarkdown'));
  assert.ok(seg.indexOf('extractCodeBlocks') < seg.indexOf('extractImages'), '抽代码必须在抽图之前');
  assert.ok(seg.includes('importSegments(parts, imgs, ec.codes, log)'), 'codes 未传进 importSegments');
});

t('驱动：Insert 按钮多策略（可见文本优先、Add Media 兜底、菜单验证、诊断日志）', () => {
  // v1.9.266 真机三块全降级根因：elLabel 只取 aria-label（Add Media/添加媒体），
  // 盖掉可见文本 Insert/插入。修复后所有标签一并收集、任一命中。
  assert.ok(mod.includes('function elLabels'), '须收集全部标签而非单一 label');
  assert.ok(mod.includes('function labelMatches'), '匹配须任一标签命中');
  assert.ok(mod.includes('function insertButtonCandidates'), 'Insert 按钮须多策略候选');
  assert.ok(/add media\|添加媒体/.test(mod), '须认 aria-label Add Media/添加媒体 兜底');
  assert.ok(mod.includes('aria-haspopup'), '须有工具栏下拉形态兜底');
  assert.ok(mod.includes('KNOWN_ITEM_RE'), '点开菜单须验已知项才算找对');
  assert.ok(mod.includes('closeMenu'), '点错候选须关菜单换下一个');
  assert.ok(mod.includes('logInsertDiagnostics'), '找不到时须打按钮诊断清单进日志');
  assert.ok(mod.includes('await pickCodeLanguage'), '语言 input 建议项流程须异步等待');
});

t('驱动 rev2：+钮/gutter/工具栏图标候选、hover 唤出、全按钮诊断、版本戳', () => {
  // v1.9.267 真机仍降级且日志无诊断行：触发钮疑为工具栏 + 图标钮（无文本/
  // 无 haspopup），六策略无一命中；且无法区分页面跑的是新旧 content script。
  assert.ok(mod.includes('INSERT_EXCLUDE_RE'), '格式化/发布类按钮须永不试开');
  assert.ok(mod.includes('＋'), '须认文本恰为 + 的触发钮');
  assert.ok(mod.includes('inGutter'), '须有光标块左侧 gutter 图标钮策略');
  assert.ok(mod.includes('inToolbarBand'), '须有工具栏带无标签图标钮策略');
  assert.ok(mod.includes('revealInsertTrigger'), '找钮前须 hover 唤出 + 钮');
  assert.ok(mod.includes('页面全部按钮'), '诊断须打全部按钮而非只可见/附近');
  assert.ok(mod.includes('回退125基线+原生代码块+内联注释'), '导入日志须打版本戳区分新旧脚本');
  assert.ok(mod.includes('getManifest().version'), '版本戳须取 manifest 版本');
});

t('驱动 rev2：菜单结构验证（代码/分割线/LaTeX 同级）与斜杠备选清理', () => {
  assert.ok(/分割线/.test(mod), '已知项须含真机菜单的分割线');
  assert.ok(mod.includes('findCodeMenuItem'), '须按菜单同级结构验证代码项');
  assert.ok(mod.includes('isCodeItem') && mod.includes('isKnownItem'), '代码/已知项判定须独立');
  assert.ok(mod.includes('trySlashMenu'), '按钮全失败后须有斜杠菜单备选');
  assert.ok(mod.includes('deleteContentBackward'), '斜杠备选失败须删斜杠恢复空行');
  assert.ok(mod.includes('Insert 触发候选'), '试开前须打候选数日志');
});

t('驱动 rev3：确认钮多策略+弹窗诊断（真机 268 卡 confirm 阶段）', () => {
  assert.ok(mod.includes('function findCodeConfirm'), '确认钮须多策略查找');
  assert.ok(/确认\|确定/.test(mod), '确认钮须认中文 确认/确定');
  assert.ok(mod.includes('CONFIRM_EXCLUDE_RE'), '取消/关闭永不点');
  assert.ok(mod.includes('saturatedBg'), '须有主按钮启发式（饱和背景色）');
  assert.ok(mod.includes('logDialogDiagnostics'), '找不到确认钮须打弹窗全部按钮清单');
  assert.ok(mod.includes('代码弹窗诊断（按钮共'), '诊断须含按钮总数与清单');
});

t('驱动 rev3：语言选择器大小写/别名归一+下拉搜索，不盲点建议项', () => {
  assert.ok(mod.includes('function normLang') && mod.includes('function langMatches'), '语言名须归一比较');
  assert.ok(mod.includes("powershell: 'PowerShell'"), '搜索词须用规范大小写 PowerShell');
  assert.ok(mod.includes('aria-haspopup'), '无 input 时须点开语言下拉触发器');
  assert.ok(!mod.includes('|| opts[0]'), '绝不盲点第一个建议项（会选错语言）');
  assert.ok(mod.includes('ArrowDown'), '建议列表命中时须有键盘选择兜底');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
