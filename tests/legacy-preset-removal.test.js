/* 一键移除旧预设、保留风格卡回归（2026-12-29 Stone 拍板）：
 * 只移原 14 预设 handle（大小写不敏感），自加账号与 @lostindream 不动；
 * 风格卡与已存帖整包进 archivedPresets 归档不真删，归档区可看可恢复，
 * 重新添加同 handle 自动回填；分组归属随行清掉、自设分组本身保留；
 * 无旧预设入口隐藏，执行后入口消失且有真实计数反馈；两段确认。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
global.window = global;
require('../src/benchmarks-core.js');
const BC = global.XAM.BenchmarksCore;
const C = require('../src/workbench-core.js');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

const LEGACY = ['op7418', 'dotey', 'oran_ge', 'Vista8', 'levelsio', 'marc_louvion',
  'tdinh_me', 'gregisenberg', 'benchmarkdemo', 'EXM7777', 'bentossell',
  'karpathy', 'swyx', 'rowancheung'];

function seed() {
  const st = BC.emptyState();
  // 14 旧预设（混大小写）+ 站长本人 + 2 个自加账号
  LEGACY.forEach((h, i) => BC.addBenchmark(st,
    { handle: i % 3 === 0 ? h.toUpperCase() : h, name: '旧预设' + i }, 1000 + i));
  BC.addBenchmark(st, { handle: 'lostindream', name: '顽石' }, 2000);
  BC.addBenchmark(st, { handle: 'alice', name: 'Alice' }, 2001);
  BC.addBenchmark(st, { handle: 'bob', name: 'Bob' }, 2002);
  // 风格卡：op7418/karpathy/swyx 三张；已存帖：op7418 两条、karpathy 一条、自加 alice 一条
  for (const h of ['op7418', 'karpathy', 'swyx'])
    BC.saveBenchmarkStyleCard(st, h, '开场：' + h + ' 短句\n节奏：快\n语气：冷',
      { now: 3000, isEdited: false, raw: true });
  BC.findBenchmark(st, 'op7418').posts = [
    { id: 'p1', text: '帖一', createdAt: 10, views: 5 },
    { id: 'p2', text: '帖二', createdAt: 20, views: 6 }];
  BC.findBenchmark(st, 'karpathy').posts = [{ id: 'p3', text: '帖三', createdAt: 30, views: 7 }];
  BC.findBenchmark(st, 'alice').posts = [{ id: 'p4', text: '自加帖', createdAt: 40, views: 8 }];
  // 分组：重点组含 op7418+alice，空转组只含 karpathy
  const g1 = BC.createGroup(st, '重点关注', 4000).group;
  const g2 = BC.createGroup(st, '同行', 4001).group;
  BC.setBenchmarkGroup(st, 'op7418', g1.id, 4002);
  BC.setBenchmarkGroup(st, 'alice', g1.id, 4002);
  BC.setBenchmarkGroup(st, 'karpathy', g2.id, 4002);
  st.candidates = [{ handle: 'dotey', name: '宝玉' }, { handle: 'charlie', name: 'Charlie' }];
  return { st, g1, g2 };
}

ok('名单口径：恰原 14 预设，lostindream 不在内', () => {
  assert.deepStrictEqual(BC.LEGACY_PRESET_HANDLES, LEGACY);
  assert.ok(!BC.LEGACY_PRESET_HANDLES.some((h) => h.toLowerCase() === 'lostindream'));
});

ok('预览：只数在库旧预设，风格卡/已存帖计数真实', () => {
  const { st } = seed();
  const pv = BC.legacyPresetPreview(st);
  assert.strictEqual(pv.count, 14);
  assert.strictEqual(pv.styleCards, 3);
  assert.strictEqual(pv.posts, 3);
  assert.deepStrictEqual(pv.entries.map((x) => x.handle.toLowerCase()).sort(),
    LEGACY.map((h) => h.toLowerCase()).sort());
  const clean = BC.emptyState();
  BC.addBenchmark(clean, { handle: 'lostindream' }, 1);
  BC.addBenchmark(clean, { handle: 'alice' }, 2);
  assert.strictEqual(BC.legacyPresetPreview(clean).count, 0, '无旧预设预览为 0');
});

ok('移除范围仅 14 预设：自加与 lostindream 保留，分组本身保留、归属清理无悬空', () => {
  const { st, g1, g2 } = seed();
  const r = BC.removeLegacyPresets(st, 5000);
  assert.strictEqual(r.removedCount, 14);
  assert.deepStrictEqual(st.list.map((x) => x.handle).sort(), ['alice', 'bob', 'lostindream']);
  assert.deepStrictEqual(st.groups.map((g) => g.id), [g1.id, g2.id], '自设分组本身保留');
  assert.strictEqual(BC.findBenchmark(st, 'alice').groupId, g1.id, '自加账号分组归属不动');
  assert.ok(st.list.every((x) => !x.groupId || st.groups.some((g) => g.id === x.groupId)),
    '在库账号无悬空 groupId');
  assert.ok(st.archivedPresets.every((x) => x.groupId === ''), '归档条目分组归属已清');
  assert.strictEqual(st.updatedAt, 5000);
  for (const h of LEGACY) assert.ok(st.tombstones[h.toLowerCase()] === 5000, '墓碑 ' + h);
  assert.deepStrictEqual(st.candidates.map((c) => c.handle), ['charlie'], '旧预设候选撤下、自加候选保留');
  assert.ok(LEGACY.every((h) => st.dismissed.includes(h.toLowerCase())), '防候选再推荐');
});

ok('风格卡与已存帖保留：整包归档不真删，计数如实', () => {
  const { st } = seed();
  const r = BC.removeLegacyPresets(st, 5000);
  assert.deepStrictEqual([r.keptStyleCards, r.keptPosts, r.archivedCount], [3, 3, 14]);
  const arch = Object.fromEntries(st.archivedPresets.map((x) => [x.handle.toLowerCase(), x]));
  assert.ok(arch.op7418.styleCard.text.includes('op7418 短句'), '风格卡原文保留');
  assert.deepStrictEqual(arch.op7418.posts.map((p) => p.id), ['p1', 'p2'], '已存帖保留');
  assert.strictEqual(arch.karpathy.posts.length, 1);
  assert.strictEqual(arch.swyx.styleCard.text.includes('swyx'), true);
  assert.strictEqual(BC.findBenchmark(st, 'alice').posts.length, 1, '自加账号帖不动');
  // 持久化往返不丢
  const back = BC.ensureState(JSON.parse(JSON.stringify(st)));
  assert.strictEqual(back.archivedPresets.length, 14);
  assert.ok(back.archivedPresets.find((x) => x.handle.toLowerCase() === 'op7418')
    .styleCard.text.includes('op7418'));
});

ok('无旧预设再执行零副作用：不写墓碑不推进 updatedAt', () => {
  const { st } = seed();
  BC.removeLegacyPresets(st, 5000);
  const tomb = JSON.stringify(st.tombstones);
  const r = BC.removeLegacyPresets(st, 9000);
  assert.deepStrictEqual([r.removedCount, r.keptStyleCards, r.keptPosts], [0, 0, 0]);
  assert.strictEqual(st.updatedAt, 5000);
  assert.strictEqual(JSON.stringify(st.tombstones), tomb);
  assert.strictEqual(st.archivedPresets.length, 14, '归档不被二次执行冲掉');
});

ok('恢复：重新添加同 handle 自动回填风格卡与已存帖，清墓碑/dismissed', () => {
  const { st } = seed();
  BC.removeLegacyPresets(st, 5000);
  const entry = BC.addBenchmark(st, { handle: 'OP7418' }, 6000);
  assert.ok(entry && entry.styleCard.text.includes('op7418 短句'), '风格卡回填');
  assert.deepStrictEqual(entry.posts.map((p) => p.id), ['p1', 'p2'], '已存帖回填');
  assert.strictEqual(st.archivedPresets.length, 13, '归档消费一条');
  assert.ok(!st.tombstones.op7418 && !st.dismissed.includes('op7418'), '显式恢复清墓碑与 dismissed');
  assert.strictEqual(entry.addedAt, 6000, '加入时刻为恢复时刻，不被旧墓碑误杀');
  assert.strictEqual(BC.legacyPresetPreview(st).count, 1, '恢复后该账号重新计入旧预设（入口回来）');
});

ok('脏归档归一：非旧预设/重复条目丢弃，与在库并存时卡帖并回不丢', () => {
  const st = BC.ensureState({
    list: [{ handle: 'karpathy', name: 'K', addedAt: 1, posts: [{ id: 'live', text: '在库帖' }] }],
    candidates: [], dismissed: [], tombstones: {}, groups: [],
    archivedPresets: [
      { handle: 'alice', name: '自加不该进归档', posts: [], styleCard: { text: 'x' } },
      { handle: 'swyx', name: 'Swyx', posts: [], styleCard: { text: '卡一' } },
      { handle: 'SWYX', name: '重复', posts: [], styleCard: { text: '卡二' } },
      { handle: 'karpathy', name: 'K旧', groupId: 'g_ghost',
        posts: [{ id: 'arch', text: '归档帖' }, { id: 'live', text: '旧版在库帖' }],
        styleCard: { text: '归档卡' } },
    ],
  });
  assert.deepStrictEqual(st.archivedPresets.map((x) => x.handle), ['swyx'], '只留合法不重复归档');
  const k = BC.findBenchmark(st, 'karpathy');
  assert.strictEqual(k.styleCard.text, '归档卡', '并存时风格卡并回在库账号');
  assert.deepStrictEqual(k.posts.map((p) => p.id).sort(), ['arch', 'live'], '帖按 id 并集');
  assert.strictEqual(k.posts.find((p) => p.id === 'live').text, '在库帖', '同 id 在库条目优先');
});

/* ---- UI 切片真执行 ---- */
const wb = fs.readFileSync(path.join(__dirname, '..', 'src/workbench.js'), 'utf8');
const slice = (a, b) => {
  const s = wb.indexOf(a), e = wb.indexOf(b, s);
  assert.ok(s >= 0 && e > s, a);
  return wb.slice(s, e);
};
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function renderBench(st, lg, extra) {
  const benchmarks = st.list.map((b) => Object.assign({}, b,
    { posts: (b.posts || []).length, rawPosts: b.posts || [], stats: null }));
  const sb = Object.assign({ esc, C, lang: () => lg, t: (s) => s,
    L3: (zh, en, ja) => (lg === 'en' ? en : lg === 'ja' ? ja : zh),
    ic: (n) => '<i data-ic="' + n + '"></i>',
    G: { XAM: { BenchmarksCore: BC } },
    benchmarks, benchState: st, bmSync: null, bmRateLimitedUntil: 0, bmDetail: '',
    voiceSel: null, bmRange: 7, bmSort: 'views', bmLoading: {}, bmCardEdit: null,
    bmStyleBusyHandle: '', bmStyleError: null, bmFormulaBusyHandle: '', studioLib: {},
    myPosts: [], bmInsight: {}, bmDrawer: false, bmGroup: 'all', bmAddError: '',
    bmGroupEdit: null, bmGroupDelArm: '', bmLegacyArm: false,
    bmImportOpen: false, bmImportText: '', bmImportPreview: null, bmImportUpdateCards: false,
    bmPresetOpen: false, bmShareOpen: false, bmShareSel: null, bmShareCards: true,
    trackLabel: (id) => id, formulaBulletsHtml: () => '', bmErrorText: (e) => e,
    voiceLookLabel: (lk) => lk.id, Date }, extra || {});
  vm.runInNewContext(
    slice('  // 自设对标分组：新建/重命名/删除/移账号', '  function addBenchmark() {')
    + slice('  function bmSyncBarHtml()', '  /* 精灵菜单 portal')
    + '\nthis.__api={renderBench,bmLegacyHtml,bmArchivedHtml};', sb);
  return sb.__api.renderBench();
}

ok('入口三语：有旧预设显入口，两段确认明示名单与保留项', () => {
  const { st } = seed();
  const zh = renderBench(st, 'zh');
  assert.ok(zh.includes('data-act="bm-legacy-arm"') && zh.includes('一键移除旧预设')
    && zh.includes('14 个旧预设账号'), '中文入口');
  assert.ok(!zh.includes('bm-legacy-remove'), '未确认前无执行钮');
  const armed = renderBench(st, 'zh', { bmLegacyArm: true });
  for (const frag of ['移除这 14 个旧预设账号', '@rowancheung',
    '风格卡 3 张', '已存帖 3 条', '@lostindream 不动', '分组本身保留',
    'data-act="bm-legacy-remove"', '确认移除（保留风格卡）', 'data-act="bm-legacy-cancel"'])
    assert.ok(armed.includes(frag), '确认面板 ' + frag);
  assert.ok(armed.toLowerCase().includes('@op7418'), '确认面板名单含 op7418（存量大小写原样显示）');
  const en = renderBench(st, 'en', { bmLegacyArm: true });
  assert.ok(en.includes('Remove these 14 legacy preset creators')
    && en.includes('Confirm removal (keep style cards)'), '英文确认面板');
  const ja = renderBench(st, 'ja');
  assert.ok(ja.includes('旧プリセットを一括削除'), '日文入口');
});

ok('无旧预设入口隐藏；执行后入口消失、归档区显风格卡与恢复钮', () => {
  const clean = BC.emptyState();
  BC.addBenchmark(clean, { handle: 'lostindream', name: '顽石' }, 1);
  BC.addBenchmark(clean, { handle: 'alice' }, 2);
  const cleanHtml = renderBench(clean, 'zh');
  assert.ok(!cleanHtml.includes('bm-legacy-arm') && !cleanHtml.includes('xwb-bmlegacy'),
    '无旧预设不留死按钮');
  assert.ok(!cleanHtml.includes('xwb-bmarchived'), '无归档不显归档区');
  const { st } = seed();
  BC.removeLegacyPresets(st, 5000);
  const html = renderBench(st, 'zh');
  assert.ok(!html.includes('bm-legacy-arm'), '执行后移除入口消失');
  for (const frag of ['xwb-bmarchived', '已归档旧预设', '风格卡 3 张', '已存帖 3 条',
    'op7418 短句', 'data-act="bm-legacy-restore"', '恢复账号', '@lostindream', '@alice'])
    assert.ok(html.includes(frag), '归档区 ' + frag);
  assert.ok(!html.includes('data-v="op7418"><') || html.includes('bm-legacy-restore'),
    '旧预设账号行已不在列表（仅归档恢复钮引用）');
});

ok('两段确认逻辑：第一段只展开不执行，第二段执行并反馈真实计数、收尾分身', () => {
  const { st } = seed();
  const calls = { persist: 0, render: 0, flash: [], voice: [], studio: [] };
  const sb = { esc, G: { XAM: { BenchmarksCore: BC,
      benchmarks: { saveVoice: (v) => calls.voice.push(v) } } },
    benchState: st, bmLegacyArm: false, bmDetail: 'op7418',
    bmCardEdit: { handle: 'swyx' }, bmShareSel: new Set(['op7418', 'alice']),
    voiceSel: { mode: 'benchmark', handle: 'karpathy' },
    studioLib: { activeCard: '@karpathy' },
    L3: (zh) => zh, Date,
    persistBench: () => { calls.persist++; },
    render: () => { calls.render++; },
    showFlash: (m) => calls.flash.push(m),
    switchStudioCardUi: (id) => calls.studio.push(id) };
  vm.runInNewContext(
    slice('  // 自设对标分组：新建/重命名/删除/移账号', '  function addBenchmark() {')
    + '\nthis.__api={removeLegacyPresetsUi,restoreArchivedPreset};', sb);
  sb.__api.removeLegacyPresetsUi();
  assert.strictEqual(sb.bmLegacyArm, true, '第一段只展开确认');
  assert.strictEqual(st.list.length, 17, '第一段不移除任何账号');
  assert.strictEqual(calls.persist, 0);
  sb.__api.removeLegacyPresetsUi();
  assert.strictEqual(sb.bmLegacyArm, false);
  assert.deepStrictEqual(st.list.map((x) => x.handle).sort(), ['alice', 'bob', 'lostindream']);
  assert.strictEqual(st.archivedPresets.length, 14);
  assert.strictEqual(calls.persist, 1);
  assert.ok(calls.flash[0].includes('已移除 14 个旧预设')
    && calls.flash[0].includes('保留风格卡 3 张')
    && calls.flash[0].includes('已存帖 3 条'), '结果反馈真实计数：' + calls.flash[0]);
  assert.strictEqual(sb.voiceSel.mode, 'self', '当前分身被移时切回自己');
  assert.strictEqual(sb.voiceSel.handle, '');
  assert.strictEqual(calls.voice.length, 1);
  assert.strictEqual(calls.voice[0].mode, 'self');
  assert.strictEqual(calls.voice[0].handle, '');
  assert.deepStrictEqual(calls.studio, ['self']);
  assert.strictEqual(sb.bmDetail, '');
  assert.strictEqual(sb.bmCardEdit, null);
  assert.deepStrictEqual([...sb.bmShareSel], ['alice'], '分享勾选清掉被移账号');
  sb.__api.restoreArchivedPreset('karpathy');
  const k = BC.findBenchmark(st, 'karpathy');
  assert.ok(k && k.styleCard.text.includes('karpathy') && k.posts.length === 1,
    '归档恢复钮路径回填卡与帖');
  assert.ok(calls.flash[1].includes('已恢复 @karpathy'));
});

ok('接线与样式：点击动作四件、CSS 类齐全', () => {
  for (const a of ['bm-legacy-arm', 'bm-legacy-cancel', 'bm-legacy-remove', 'bm-legacy-restore'])
    assert.ok(wb.includes("a === '" + a + "'"), '点击接线 ' + a);
  const css = fs.readFileSync(path.join(__dirname, '..', 'src/workbench.css'), 'utf8');
  for (const cls of ['.xwb-bmlegacy', '.xwb-bmlegacy.is-armed', '.xwb-bmarchived',
    '.xwb-bmarchived-card', '.xwb-bmlegacy-confirm'])
    assert.ok(css.includes(cls), '样式 ' + cls);
});

console.log('legacy-preset-removal ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
