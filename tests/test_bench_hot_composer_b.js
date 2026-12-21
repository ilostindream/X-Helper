/* B路回归：对标导入芯片预览/固定底部同步栏/风格卡内联编辑 + 热点少看单帖 + 四按钮归位权限行 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

const content = read('content.js');
const wb = read('workbench.js');
const css = read('workbench.css');
const i18n = require('./helpers/i18n.js').virtualSource();
const C = require(path.join(__dirname, '..', 'src', 'workbench-core.js'));
globalThis.XAM = globalThis.XAM || {};
require(path.join(__dirname, '..', 'src', 'benchmarks-core.js'));
const BC = globalThis.XAM.BenchmarksCore;

/* ---------- 热点少看单帖粒度 ---------- */
ok('少看只隐藏该帖：同作者其他帖保留，可撤销', () => {
  const items = [{ id: '111', authorHandle: 'alice' }, { id: '222', authorHandle: 'alice' }, { id: '333', authorHandle: 'bob' }];
  let r = C.dismissHotPost(null, '111');
  assert.strictEqual(r.changed, true);
  assert.deepStrictEqual(C.filterDismissedHotPosts(items, r.lib).map((x) => x.id), ['222', '333'], '同作者 222 不应被误伤');
  r = C.undismissHotPost(r.lib, '111');
  assert.strictEqual(r.changed, true);
  assert.strictEqual(C.filterDismissedHotPosts(items, r.lib).length, 3, '撤销后恢复');
});

ok('少看归一：dismissedPosts 去重/限长/拒非法 id，旧作者级 dismissed 不再过滤', () => {
  const lib = C.normalizeLibrary({ dismissed: ['alice'], dismissedPosts: ['111', '111', 'bad id!', 222] });
  assert.deepStrictEqual(lib.dismissedPosts, ['111', '222']);
  const items = [{ id: '999', authorHandle: 'alice' }];
  assert.strictEqual(C.filterDismissedHotPosts(items, lib).length, 1, '旧作者级记录不得整作者隐藏');
  assert.strictEqual(C.dismissHotPost(lib, 'bad id!').changed, false);
});

ok('少看接线：按钮传帖子 id、toast 可撤销、热点列表与同类提示同口径', () => {
  assert.ok(wb.includes('data-act="hot-less" data-v="\' + esc(x.id)'), '传帖子 id 非作者');
  assert.ok(wb.includes('C.dismissHotPost(studioLib, v,') && wb.includes('C.undismissHotPost(studioLib, v, lessHandle)'), '隐藏/撤销（per-account 分账）');
  assert.ok(wb.includes("showUndo(t('已隐藏这条帖子')"), '可撤销 toast');
  assert.strictEqual((wb.match(/filterDismissedHotPosts/g) || []).length, 3, '列表+peek 两处');
  assert.ok(!wb.includes('dismissed.has(String(x.authorHandle'), '无作者级过滤残留');
});

/* ---------- 对标导入芯片预览 ---------- */
ok('导入只导勾选子集（core 按过滤后 creators 导入）', () => {
  const pack = BC.exportBenchmarkPack([
    { handle: 'alice', name: 'Alice', track: 'custom', styleCard: { text: '开场：a\n节奏：b\n口吻：c' } },
    { handle: 'bob', name: 'Bob', track: 'custom' },
    { handle: 'carol', name: 'Carol', track: 'custom' }
  ], {});
  const parsed = BC.parseBenchmarkPack(pack.shareText);
  assert.strictEqual(parsed.ok, true);
  const sel = new Set(['alice', 'carol']);
  const chosen = parsed.creators.filter((c) => sel.has(c.handle.toLowerCase()));
  const st = BC.ensureState(null);
  const r = BC.importBenchmarkPack(st, Object.assign({}, parsed, { creators: chosen }), { updateExistingStyleCard: true });
  assert.deepStrictEqual(r.addedHandles.slice().sort(), ['alice', 'carol']);
  assert.ok(!BC.findBenchmark(st, 'bob'), '未勾选不导入');
});

ok('导入芯片接线：预览默认全选/可勾选移除/标注已在库与含风格卡/空选禁用确认/文本不丢', () => {
  assert.ok(wb.includes("data-act=\"bm-import-chip\""), '芯片按钮');
  assert.ok(wb.includes('aria-pressed='), '勾选语义');
  assert.ok(wb.includes("sel: new Set(creators.map"), '默认全选');
  assert.ok(wb.includes("t('已在库')") && wb.includes("t('含风格卡')"), '芯片标注');
  assert.ok(wb.includes("(selN ? '' : ' disabled')"), '空选禁用确认');
  assert.ok(wb.includes("esc(bmImportText)"), '重绘保留导入文本');
  assert.ok(wb.includes("showFlash(t('先勾选要导入的分身'))"), '空选提示');
});

/* ---------- 固定底部同步栏 ---------- */
ok('同步栏：sticky 底栏含状态+同步按钮，列表与详情共用', () => {
  assert.ok(wb.includes('function bmSyncBarHtml()'), 'helper');
  assert.ok(wb.includes('xwb-bm-syncbar'), 'bar class');
  assert.ok((wb.match(/bmSyncBarHtml\(\)/g) || []).length >= 3, '定义+列表+详情');
  assert.ok(css.includes('.xwb-bm-syncbar{position:sticky;bottom:-12px'), 'sticky 贴底');
  assert.ok(css.includes('margin:10px -14px -12px'), '在流内占位不遮末尾');
  const seg = wb.slice(wb.indexOf('function bmSyncBarHtml'), wb.indexOf('function renderBench'));
  assert.ok(seg.includes("data-act=\"bm-fetch-all\""), '同步按钮');
  assert.ok(seg.includes('自动轮转更新') && seg.includes("'同步中 ' + bmSync.done") && !seg.includes("t('位待同步')"), '同步状态单行（round12 对齐 renderBenchmarksFoot）');
});

/* ---------- 风格卡内联编辑 ---------- */
ok('风格卡净化校验：空为空、多行截 3 行并补标签', () => {
  assert.strictEqual(BC.normalizeStyleCard('   ', 'zh'), '');
  const out = BC.normalizeStyleCard('1. 直接抛结论\n短句快打\n口吻：克制\n第四行不要', 'zh');
  assert.strictEqual(out.split('\n').length, 3);
  assert.ok(out.startsWith('开场：直接抛结论'));
});

ok('风格卡内编接线：卡上编辑/保存/取消还原/空不删卡/手动填写', () => {
  assert.ok(wb.includes('id="xwbBmCardEdit"'), '卡上 textarea');
  assert.ok(wb.includes("data-act=\"bm-card-save\"") && wb.includes("data-act=\"bm-card-cancel\""), '保存/取消');
  assert.ok(wb.includes('bmCardEdit = { handle: bm.handle, draft: original, original }'), '取消还原靠不落盘');
  assert.ok(wb.includes("showFlash(t('风格卡已清空'))") && wb.includes('bm-card-clear'), '空保存清卡+清空按钮（对齐原版）');
  assert.ok(wb.includes('isEdited: true'), '手动编辑标记');
  assert.ok(!wb.includes("window.prompt(t('编辑风格卡"), '不再用 prompt 编辑');
  assert.ok(wb.includes("t('手动填写')"), '无卡可手动填写');
});

/* ---------- 四按钮归位权限行 ---------- */
ok('四按钮一排：撤销/润色/中译英/AI写稿，图标+文案同款，润色无 Pro 徽章', () => {
  assert.ok(content.includes("COMPOSER_ROW_ORDER = ['.xam-undo-btn', '.xam-polish-btn', '.xam-a2e-btn', '.xam-ai-btn']"), '顺序');
  for (const k of ['undo', 'translate', 'aiWrite']) assert.ok(content.includes("composerActionIcon('" + k + "')"), '图标 ' + k);
  assert.ok(content.includes("t('AI写稿')"), 'AI写稿文案');
  assert.ok(content.includes('xam-act-label'), '统一文案 span');
  const seg = content.slice(content.indexOf('function decorateExtraBtns'), content.indexOf('function decorateAiBtn'));
  assert.ok(!seg.includes('proBadge') && seg.includes("t('润色')") && !content.includes('润色文案'), '润色无文案二字无 Pro 徽章');
  assert.ok(!content.includes("btn.textContent = t('↶ 撤销')"), '撤销不用字符图标');
});

ok('四按钮位置：权限行优先、找不到退工具栏、去重、评价留发送左侧', () => {
  assert.ok(content.includes('const target = slot || bar'), '权限行/工具栏二选一');
  assert.ok(content.includes('permissionSlotOf(bar, box)'), '权限行定位');
  assert.ok(content.includes('all.forEach((b) => { if (b !== keep) b.remove(); })'), '同类去重不重复');
  const seg = content.slice(content.indexOf('function ensureComposerActions'), content.indexOf('function decorateToolbars'));
  assert.ok(seg.includes("pick('.xam-eval-btn')") && seg.includes('placeEvalBtn(bar, box, ev)'), '帮我评价单独收口到发送同排左侧');
  assert.ok(!seg.includes("'.xam-eval-btn']") || seg.indexOf('COMPOSER_ROW_ORDER') < 0, '评价不进四按钮行');
});

ok('四按钮点击按所属 composer 反查工具栏（权限行内也能点）', () => {
  assert.ok(content.includes('function toolbarOfBtn(btn)'), '反查 helper');
  assert.ok((content.match(/toolbarOfBtn\(/g) || []).length >= 5, '撤销/中译英/润色/AI 四处');
  assert.ok(content.includes("if (!toolbar) return '';"), 'composerTyped 空守卫');
});

ok('新文案三语齐全', () => {
  const keys = ['AI写稿', '已隐藏这条帖子', '只隐藏这一条，不影响该作者其他帖子', '已在库', '含风格卡',
    '点击移除', '点击加入', '先勾选要导入的分身', '手动填写', '最多 3 行，保存时自动净化', '风格卡不能为空'];
  for (const k of keys) {
    assert.strictEqual((i18n.match(new RegExp('"' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '":', 'g')) || []).length, 2, k + ' en+ja');
  }
});

console.log('bench/hot/composer B: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
