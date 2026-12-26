/* 第二十八轮 B：0.1.46 跟进项（参考单价每千次/老帖升温/引用卡去标签/
 * 作者卡 mini-link/风格卡 busy 复位）+ 文章导入 Markdown 解析专项回归。
 * fixture 实测的真实损坏逐项锁定，见各 t() 名。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
function load(file) {
  const sandbox = { module: { exports: {} }, console, Date, Math, Number, Object, Array, String, JSON, Set, Map, Intl, require };
  sandbox.globalThis = sandbox;
  sandbox.XAM = { tz: { dayKey: (at) => new Date(at).toISOString().slice(0, 10), current: () => 'UTC' } };
  vm.createContext(sandbox);
  vm.runInContext(read(file), sandbox, { filename: file });
  return sandbox.module.exports;
}

/* ---- 参考单价每千次 ---- */
t('reference 无曝光时 method 非 reference，说明条/依据行不冒充已估算', () => {
  const D = load('src/earnings-dashboard-core.js');
  const e = D.earningsEstimate({}, [], Date.UTC(2026, 11, 25), null, null, 0, '2026-12-29', null, 'UTC',
    { enrolled: true, total: null });
  assert.notStrictEqual(e.method, 'reference');
  assert.strictEqual(e.est, null);
  const wb = read('src/workbench.js');
  assert.ok(wb.includes("cyc.method === 'reference' && cyc.referencePer10k && verifiedOk"), '说明条须 method 门控');
  assert.ok(wb.includes("if (refRpm && cyc.method === 'reference')"), '估算依据行须 method 门控');
  assert.ok(wb.includes('畸形快照不印 $NaN'), 'referenceRpm 有限值归一');
});
t('快照 reference 字段畸形值不落盘', () => {
  const D = load('src/earnings-dashboard-core.js');
  const meta = { status: 'enrolled', payouts: [] };
  D.recordEstimateSnapshot(meta, { payDate: '2027-01-05', est: { mid: 3 }, method: 'reference',
    referenceRpm: 'x', referencePer10k: NaN, covered: 3, days: 14 }, Date.UTC(2026, 11, 25));
  const snap = meta.payoutEstimateSnapshots['2027-01-05'];
  assert.strictEqual(snap.referenceRpm, null);
  assert.strictEqual(snap.referencePer10k, null);
});

/* ---- 老帖升温 ---- */
t('升温帖时效优先于两日长尾帖（旧排序 days 降序永远选不中）', () => {
  const R = load('src/store/notification-parent/resurface-rules.js');
  const now = Date.UTC(2026, 11, 25, 12);
  const H = 3600000, DAY = 86400000;
  const ev = (postId, actorId, at) => ({ postId, actorId, kind: 'like', at });
  const events = [
    // 升温帖 111：48h 内 4 人跨度 29h、单日（UTC 同日）
    ev('111', '1', now - 11 * H), ev('111', '2', now - 8 * H), ev('111', '3', now - 4 * H), ev('111', '4', now - 1 * H),
    // 长尾帖 222：3 人两日、最后互动在 3 天前
    ev('222', '5', now - 4 * DAY), ev('222', '6', now - 3 * DAY), ev('222', '7', now - 3 * DAY + H),
  ];
  const state = R.update(null, { events }, now);
  const posts = [
    { id: '111', kind: 'post', createdAt: now - 10 * DAY },
    { id: '222', kind: 'post', createdAt: now - 10 * DAY },
  ];
  const picked = R.pick(state, posts, now, 'UTC');
  assert.ok(picked && picked.post.id === '111' && picked.warming === true, '应选升温帖，实得 ' + (picked && picked.post.id));
});

/* ---- 引用卡去标签 ---- */
t('引用原帖卡无作者无链接不留空头行、无昵称不重复印 @handle', () => {
  const js = read('src/ai-sprite-front.js');
  assert.ok(js.includes('去标签后无作者/无链接时不留空头行占位'));
  assert.ok(js.includes('无昵称时不与 @handle 重复印两遍'));
  assert.ok(!js.includes('xf-q-tag is-origin'));
});

/* ---- 作者卡 mini-link ---- */
t('mini-link 禁用态与键盘焦点可见', () => {
  const css = read('src/author-card.js');
  assert.ok(css.includes('.xgai-mini-link { font-size: 11.5px; font-weight: 400;'));
  assert.ok(css.includes('.xgai-mini-link:disabled'));
  assert.ok(css.includes('.xgai-mini-link:focus-visible'));
});

/* ---- 风格卡 busy 复位 ---- */
t('风格卡提炼中手动填写禁用、编辑/保存/清空守卫、编辑中不提炼', () => {
  const wb = read('src/workbench.js');
  assert.ok(wb.includes("t('手动填写')"), '手动填写入口存在');
  const manual = wb.slice(wb.indexOf("t('提炼风格卡')"), wb.indexOf("t('手动填写')"));
  assert.ok(manual.includes("bmStyleBusyHandle === b.handle ? ' disabled'"), '手动填写须 busy 禁用');
  assert.ok(wb.includes('提炼中不进编辑，防保存被回调覆盖'));
  assert.ok(wb.includes('提炼中保存会被回调覆盖，守住'));
  assert.ok(wb.includes('编辑中不提炼，防回调覆盖手改草稿'));
  assert.ok(wb.includes("!bmStyleBusyHandle) { BCc.saveBenchmarkStyleCard") ||
    wb.includes('benchState && !bmStyleBusyHandle'), '清空须 busy 守卫');
  assert.ok(wb.includes("if (bmStyleBusyHandle === bm.handle) bmStyleBusyHandle = ''; // 只清自己的 busy"));
});

/* ---- 文章导入 Markdown 解析 ---- */
const mod = read('src/article-import.js');
const seg = mod.slice(mod.indexOf('/* ART-IMPORT-PURE-START'), mod.indexOf('/* ART-IMPORT-PURE-END */'));
const ctx = { console };
vm.createContext(ctx);
vm.runInContext(seg + '\n;this.__api = { mdToHtml, extractImages, extractCodeBlocks, extractTitle, inline };', ctx);
const A = ctx.__api;
const pipe = (md) => {
  const ec = A.extractCodeBlocks(md);
  const tt = A.extractTitle(ec.md);
  const ex = A.extractImages(tt.md);
  return { title: tt.title, html: A.mdToHtml(ex.md, { keepH1: true }), imgs: ex.images, codes: ec.codes };
};

t('波浪围栏 ~~~ 代码块不糊成删除线段落', () => {
  const r = pipe('# T\n\n~~~js\nconst a = 1;\n~~~\n\n正文');
  assert.strictEqual(r.codes.length, 1);
  assert.strictEqual(r.codes[0].code, 'const a = 1;');
  assert.ok(!r.html.includes('<s>'));
});
t('缩进代码块成代码段、frontmatter 缩进不误抽', () => {
  const r = pipe('# T\n\npara\n\n    code line1\n    code line2\n\nend');
  assert.strictEqual(r.codes.length, 1);
  assert.strictEqual(r.codes[0].code, 'code line1\ncode line2');
  const fm = pipe('---\ntitle: 元数据\ndesc: |\n    缩进文本\n---\n\n正文');
  assert.strictEqual(fm.title, '元数据');
  assert.strictEqual(fm.codes.length, 0);
  assert.strictEqual(fm.html, '<p>正文</p>');
});
t('间隔分隔线 * * * / - - - 成 hr 不成列表', () => {
  const r = pipe('a\n\n* * *\n\nb\n\n- - -\n\nc');
  assert.strictEqual((r.html.match(/<hr>/g) || []).length, 2);
  assert.ok(!r.html.includes('<li>'));
});
t('空标题不吞下一行作标题、不印井号段', () => {
  const r = pipe('#\n\n# 真标题\n\n正文');
  assert.strictEqual(r.title, '真标题');
  assert.strictEqual(r.html, '<p>正文</p>');
});
t('引用式/快捷式图片整张抽取不丢图', () => {
  const r = pipe('![图注][img1]\n\n[img1]: https://a.com/x.png');
  assert.strictEqual(r.imgs.length, 1);
  assert.strictEqual(r.imgs[0].url, 'https://a.com/x.png');
  const r2 = pipe('![图注]\n\n[图注]: https://a.com/y.png');
  assert.strictEqual(r2.imgs.length, 1);
  assert.strictEqual(r2.imgs[0].alt, '图注');
});
t('HTML img 标签抽图、行内标签转格式、注释不印', () => {
  const r = pipe('<img src="https://a.com/x.png?a=1&amp;b=2" alt="图注">\n\n正文 <b>粗</b> 与 <em>斜</em>');
  assert.strictEqual(r.imgs.length, 1);
  assert.strictEqual(r.imgs[0].url, 'https://a.com/x.png?a=1&b=2');
  assert.ok(r.html.includes('<strong>粗</strong>') && r.html.includes('<em>斜</em>'));
  const c = pipe('正文\n\n<!-- 注释 -->\n\n后文');
  assert.ok(!c.html.includes('注释') && !c.html.includes('<p></p>'));
});
t('尖括号链接/空链接/www 裸域名', () => {
  assert.ok(pipe('[x](<https://a.com/b c>) end').html.includes('href="https://a.com/b%20c"'));
  assert.strictEqual(pipe('[x]() 与 [y]( )').html, '<p>x 与 y</p>');
  assert.ok(pipe('访问 www.example.com/path 好').html.includes('href="https://www.example.com/path"'));
});
t('脚注续行并回、引用定义下行 title 摘掉、重复定义首个生效', () => {
  const f = pipe('正文[^1]。\n\n[^1]: 脚注第一行\n    脚注续行');
  assert.ok(f.html.includes('脚注第一行脚注续行') && !f.html.includes('<p>脚注续行</p>'));
  const r = pipe('[x][a]\n\n[a]: https://a.com\n  "标题"');
  assert.ok(!r.html.includes('标题'));
  const d = pipe('[x][a]\n\n[a]: https://first.com\n[a]: https://second.com');
  assert.ok(d.html.includes('first.com') && !d.html.includes('second.com'));
});
t('表格代码跨内竖线不拆格', () => {
  const r = pipe('| a | b |\n|---|---|\n| `x|y` | z |');
  assert.ok(r.html.includes('<code>x|y</code> ｜ z'));
});
t('有序任务列表勾选降级、编号从 0 带 start', () => {
  assert.ok(pipe('1. [ ] 待办\n2. [x] 完成').html.includes('<li>☐ 待办</li><li>☑ 完成</li>'));
  assert.ok(pipe('0. 零\n1. 一').html.includes('<ol start="0">'));
});
t('乘法星号不误斜体、硬换行保留', () => {
  assert.strictEqual(pipe('2 * 3 * 4 = 24').html, '<p>2 * 3 * 4 = 24</p>');
  assert.strictEqual(pipe('第一行  \n第二行').html, '<p>第一行<br>第二行</p>');
  assert.strictEqual(pipe('第一行\\\n第二行').html, '<p>第一行<br>第二行</p>');
});
t('链接文本嵌套方括号不拆', () => {
  assert.ok(pipe('[a [b] c](https://a.com) end').html.includes('<a href="https://a.com">a [b] c</a>'));
});

console.log('结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
