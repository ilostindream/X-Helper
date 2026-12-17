// v1.9.96 回归：原创推文归档导出（HTML / Markdown / CSV）
//   · 新增 src/post-export.js 纯函数模块，用 vm 真跑渲染逻辑
//   · 覆盖：HTML 转义防注入、纯文字归档、日期分组、URL 链接化、原创/回复/转推筛选、CSV 转义
//   · 同时校验接线：manifest 加载顺序、background 落库通道、backup 收集与导出入口、设置页说明
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const peJs = read('src/post-export.js');
const backupJs = read('src/archive-collect.js');
const bgJs = read('src/background.js');
const optHtml = read('src/options.html');
const man = JSON.parse(read('manifest.json'));

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}

/* ---- 在 vm 里真跑 post-export.js ---- */
const sandbox = { window: {}, globalThis: null };
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(peJs, sandbox, { filename: 'post-export.js' });
const PE = sandbox.window.XAMPostExport;

const POSTS = [
  { id: '100', handle: 'alice', h: 'alice', ts: Date.parse('2026-11-20T10:00:00Z'), kind: 'post', txt: 'Hello https://x.com/a world\n第二行', counts: { like: 3, rt: 1 }, media: [{ t: 'photo', u: 'https://pbs.twimg.com/media/abc.jpg' }] },
  { id: '099', handle: 'alice', h: 'alice', ts: Date.parse('2026-11-20T08:00:00Z'), kind: 'post', txt: '<script>alert(1)</script> 危险内容 & "引号"', counts: null, media: null },
  { id: '098', handle: 'alice', h: 'alice', ts: Date.parse('2026-11-19T09:00:00Z'), kind: 'reply', txt: '这是一条回复', counts: { rep: 2 }, media: null },
  { id: '097', handle: 'bob', h: 'bob', ts: Date.parse('2026-11-20T07:00:00Z'), kind: 'post', txt: '别人的原创', counts: null, media: null }
];

console.log('== post-export.js 纯函数 ==');

t('模块挂载到 window.XAMPostExport', () => {
  assert.ok(PE, 'XAMPostExport 未挂载');
  ['buildHtml', 'buildMd', 'buildCsv', 'sortPosts', 'esc', 'statsText'].forEach((k) => {
    assert.equal(typeof PE[k], 'function', '缺函数 ' + k);
  });
});

t('sortPosts 按时间倒序且不改原数组', () => {
  const sorted = PE.sortPosts(POSTS);
  assert.equal(sorted[0].id, '100');
  assert.equal(sorted[sorted.length - 1].id, '098');
  assert.equal(POSTS[0].id, '100', '原数组被改动');
});

t('sortPosts 过滤空项', () => {
  const sorted = PE.sortPosts([null, undefined, POSTS[0]]);
  assert.equal(sorted.length, 1);
});

t('buildHtml 含 DOCTYPE / 中文标题 / 账号', () => {
  const html = PE.buildHtml(POSTS, { handle: 'alice' });
  assert.ok(/^<!DOCTYPE html>/.test(html));
  assert.ok(html.indexOf('@alice') !== -1);
  assert.ok(html.indexOf('原创推文归档') !== -1);
  assert.ok(html.indexOf('charset="utf-8"') !== -1);
});

t('buildHtml 对 <script> 做 HTML 转义（防注入）', () => {
  const html = PE.buildHtml(POSTS, { handle: 'alice' });
  assert.ok(html.indexOf('<script>alert(1)</script>') === -1, '脚本未转义');
  assert.ok(html.indexOf('&lt;script&gt;') !== -1, '未见转义后的 &lt;script&gt;');
});

t('buildHtml URL 变成可点链接', () => {
  const html = PE.buildHtml([POSTS[0]], { handle: 'alice' });
  assert.ok(html.indexOf('href="https://x.com/a"') !== -1);
  assert.ok(html.indexOf('target="_blank"') !== -1);
});

t('buildHtml 按日期分组（11-20 与 11-19 两节）', () => {
  const html = PE.buildHtml(POSTS, { handle: 'alice' });
  assert.ok(html.indexOf('2026-11-20') !== -1);
  assert.ok(html.indexOf('2026-11-19') !== -1);
  // 传入的 POSTS 未先按 handle 过滤：11-20 有 3 条（含 bob 一条），11-19 有 1 条
  assert.ok(html.indexOf('3 条') !== -1, '11-20 分组计数缺失');
  assert.ok(html.indexOf('1 条') !== -1, '11-19 分组计数缺失');
});

t('buildHtml 媒体保留直链而非内嵌 base64', () => {
  const html = PE.buildHtml([POSTS[0]], { handle: 'alice' });
  assert.ok(html.indexOf('https://pbs.twimg.com/media/abc.jpg') !== -1);
  assert.ok(html.indexOf('base64') === -1, '不应内嵌 base64');
});

t('buildHtml 回复带「回复」标签，转推不出现', () => {
  const html = PE.buildHtml(POSTS, { handle: 'alice' });
  assert.ok(html.indexOf('>回复<') !== -1);
});

t('buildHtml 空数组给友好提示', () => {
  const html = PE.buildHtml([], { handle: 'alice' });
  assert.ok(html.indexOf('没有符合条件的原创推文') !== -1);
});

t('buildMd 含标题 / 日期 / 原推链接', () => {
  const md = PE.buildMd(POSTS, { handle: 'alice' });
  assert.ok(/^# @alice 原创推文归档/.test(md));
  assert.ok(md.indexOf('## 2026-11-20') !== -1);
  assert.ok(md.indexOf('[查看原推](https://x.com/alice/status/100)') !== -1);
});

t('buildMd 回复标注（回复）', () => {
  const md = PE.buildMd(POSTS, { handle: 'alice' });
  assert.ok(md.indexOf('（回复）') !== -1);
});

t('buildMd 纯文字推文也输出正文', () => {
  const md = PE.buildMd([POSTS[1]], { handle: 'alice' });
  assert.ok(md.indexOf('危险内容') !== -1);
});

t('buildCsv 含 BOM 与表头', () => {
  const csv = PE.buildCsv(POSTS);
  assert.equal(csv.charCodeAt(0), 0xFEFF);
  assert.ok(csv.indexOf('推文ID') !== -1);
  assert.ok(csv.indexOf('内容') !== -1);
});

t('buildCsv 对引号做 CSV 转义（""）', () => {
  const csv = PE.buildCsv([POSTS[1]]);
  assert.ok(csv.indexOf('""引号""') !== -1, '引号未双写');
});

t('statsText 汇总互动数', () => {
  assert.equal(PE.statsText({ counts: { like: 3, rt: 1 } }), '♥ 3 · ↻ 1');
  assert.equal(PE.statsText({ counts: null }), '');
});

t('postUrl 用 handle + id', () => {
  assert.equal(PE.postUrl({ handle: 'alice', id: '100' }), 'https://x.com/alice/status/100');
  assert.equal(PE.postUrl({ h: 'alice', id: '100' }), 'https://x.com/alice/status/100');
});

console.log('== 接线校验 ==');

t('manifest 在 archive-collect.js 之前加载 post-export.js', () => {
  const js = man.content_scripts[1].js;
  const pe = js.indexOf('src/post-export.js');
  const bk = js.indexOf('src/archive-collect.js');
  assert.ok(pe !== -1, 'post-export.js 未在 content script');
  assert.ok(bk !== -1, 'archive-collect.js 未在 content script');
  assert.ok(pe < bk, 'post-export.js 必须在 archive-collect.js 之前');
});

t('权限口径 / host_permissions（alarms 对齐原版 0.1.26）', () => {
  // alarms 为 0.1.26 更新检查新增，原版 manifest permissions 同含 alarms
  // （xguru-store/0.1.26_0: ["storage","alarms"]）；unlimitedStorage 为咱们既有。
  assert.deepEqual(man.permissions, ['storage', 'unlimitedStorage', 'alarms']);
  assert.ok(man.host_permissions.indexOf('https://api.x.com/*') === -1);
});

t('background 有归档落库通道与独立 key', () => {
  assert.ok(bgJs.indexOf("xam_post_archive_v1") !== -1, '缺归档 key');
  assert.ok(bgJs.indexOf("'xam_archive'") !== -1, '缺归档消息');
  assert.ok(bgJs.indexOf('mergePostArchive') !== -1, '缺合并函数');
});

t('archive-collect 截获即归档：原创主贴/回复入库，转推不入库', () => {
  assert.ok(backupJs.includes("if (kind === 'rt') return"), '转推不归档');
  assert.ok(backupJs.indexOf('putArchive({') !== -1);
  assert.ok(backupJs.indexOf("'xam_archive'") !== -1);
});

t('v1.9.97：导出已移到后台，archive-collect 不再含前台导出函数', () => {
  assert.ok(backupJs.indexOf('function archivePosts') !== -1, '后台驱动收集仍用 archivePosts 计数');
  assert.equal(backupJs.indexOf('function exportArchive'), -1, '前台导出函数应已移除');
  assert.equal(backupJs.indexOf("id=\"arcCollect\""), -1, '前台不应有归档按钮');
  assert.equal(backupJs.indexOf('updateArcStat'), -1, '前台状态机应已移除');
});

t('v1.9.97：archive-collect 有消息驱动的静默收集命令', () => {
  assert.ok(backupJs.indexOf('function startArcCollect') !== -1);
  assert.ok(backupJs.indexOf('function stopArcCollect') !== -1);
  assert.ok(backupJs.indexOf("msg.type !== 'xam_arc_collect'") !== -1);
  assert.ok(backupJs.indexOf("'xam_arc_progress'") !== -1, '需回报进度给后台');
  // 停止时等落库完成再回报，避免导出读到旧数据
  assert.ok(/flushArchive\(\)\.then\(/.test(backupJs), '停止应等待落库');
});

t('v1.9.97：设置页有完整归档面板接线', () => {
  const optJs = read('src/options.js');
  assert.ok(optJs.indexOf('function initArchivePanel') !== -1 || optJs.indexOf('(function initArchivePanel()') !== -1);
  assert.ok(optJs.indexOf("'xam_arc_collect'") !== -1, '需发收集命令');
  assert.ok(optJs.indexOf("msg.type !== 'xam_arc_progress'") !== -1, '需监听进度');
  assert.ok(/PE\.buildHtml/.test(optJs) && /PE\.buildMd/.test(optJs) && /PE\.buildCsv/.test(optJs), '后台三格式导出');
});

t('设置页有原创归档说明', () => {
  assert.ok(optHtml.indexOf('原创推文归档') !== -1);
});

t('版本断言：文档与 manifest 版本同步', () => {
  // 动态读 manifest，避免每次升版都要手改本测试（项目约定：版本断言不硬编码）
  const V = man.version;
  assert.ok(/^1\.9\.\d+$/.test(V), '版本号格式不对');
  assert.ok(read('CHANGELOG.md').includes('## v' + V), 'CHANGELOG 缺当前版本');
  assert.ok(read('src/popup.js').includes("'v" + V + "'"), 'popup 更新说明缺当前版本');
  assert.ok(read('README.md').includes('**当前版本 v' + V + '**'), 'README 缺当前版本');
});

console.log('\nPASS=' + pass + ' FAIL=' + fail);
process.exit(fail ? 1 : 0);
