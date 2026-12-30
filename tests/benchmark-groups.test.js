/* 对标分组自设置回归（2026-12-29 Stone 定）：新建/重命名/删除分组、
 * 账号移入/移出、删组不删账号回未分组、随 benchState 持久化往返不丢、
 * 分组段 UI 入口与行内移组下拉真执行渲染。 */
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

function seed() {
  const st = BC.emptyState();
  BC.addBenchmark(st, { handle: 'alice', name: 'Alice' }, 100);
  BC.addBenchmark(st, { handle: 'bob', name: 'Bob' }, 200);
  BC.addBenchmark(st, { handle: 'carol', name: 'Carol' }, 300);
  return st;
}

ok('建组：空名/重名拒绝，正常建组 id 唯一', () => {
  const st = seed();
  assert.strictEqual(BC.createGroup(st, '   ', 1000).error, 'empty');
  const a = BC.createGroup(st, ' 重点关注 ', 1000);
  assert.ok(a.ok && a.group.name === '重点关注' && /^g_/.test(a.group.id));
  assert.strictEqual(BC.createGroup(st, '重点关注', 1001).error, 'dup');
  assert.strictEqual(BC.createGroup(st, '重点关注'.toUpperCase(), 1001).error, 'dup');
  const b = BC.createGroup(st, '同行', 1000);
  assert.ok(b.ok && b.group.id !== a.group.id, '同毫秒建组 id 不撞');
  assert.strictEqual(st.groups.length, 2);
});

ok('移账号：移入/移出/未知组与未知账号拒绝', () => {
  const st = seed();
  const g = BC.createGroup(st, '重点关注', 1000).group;
  assert.ok(BC.setBenchmarkGroup(st, 'alice', g.id, 1001).ok);
  assert.strictEqual(BC.findBenchmark(st, 'alice').groupId, g.id);
  assert.strictEqual(BC.setBenchmarkGroup(st, 'alice', 'g_nope', 1002).error, 'missing-group');
  assert.strictEqual(BC.findBenchmark(st, 'alice').groupId, g.id, '拒绝不改归属');
  assert.strictEqual(BC.setBenchmarkGroup(st, 'nobody', g.id, 1002).error, 'missing');
  assert.ok(BC.setBenchmarkGroup(st, 'alice', '', 1003).ok);
  assert.strictEqual(BC.findBenchmark(st, 'alice').groupId, '', '移出回未分组');
});

ok('重命名：改名生效、重名/空名/未知组拒绝', () => {
  const st = seed();
  const a = BC.createGroup(st, '重点关注', 1000).group;
  BC.createGroup(st, '同行', 1001);
  assert.ok(BC.renameGroup(st, a.id, '核心圈', 1002).ok);
  assert.strictEqual(st.groups[0].name, '核心圈');
  assert.strictEqual(BC.renameGroup(st, a.id, '同行', 1003).error, 'dup');
  assert.strictEqual(BC.renameGroup(st, a.id, ' ', 1003).error, 'empty');
  assert.strictEqual(BC.renameGroup(st, 'g_nope', 'x', 1003).error, 'missing');
  assert.ok(BC.renameGroup(st, a.id, '核心圈', 1004).ok, '改回同名（自身）放行');
});

ok('删组不删账号：组内账号回未分组，其余组不动', () => {
  const st = seed();
  const a = BC.createGroup(st, '重点关注', 1000).group;
  const b = BC.createGroup(st, '同行', 1001).group;
  BC.setBenchmarkGroup(st, 'alice', a.id, 1002);
  BC.setBenchmarkGroup(st, 'bob', a.id, 1002);
  BC.setBenchmarkGroup(st, 'carol', b.id, 1002);
  const r = BC.deleteGroup(st, a.id, 1003);
  assert.deepStrictEqual([r.ok, r.moved], [true, 2]);
  assert.strictEqual(st.list.length, 3, '账号一个不少');
  assert.strictEqual(BC.findBenchmark(st, 'alice').groupId, '');
  assert.strictEqual(BC.findBenchmark(st, 'bob').groupId, '');
  assert.strictEqual(BC.findBenchmark(st, 'carol').groupId, b.id, '其他组归属不动');
  assert.strictEqual(BC.deleteGroup(st, a.id, 1004).error, 'missing');
});

ok('持久化往返：JSON 落盘再读回分组与归属不丢，脏数据归一', () => {
  const st = seed();
  const g = BC.createGroup(st, '重点关注', 1000).group;
  BC.setBenchmarkGroup(st, 'alice', g.id, 1001);
  const back = BC.ensureState(JSON.parse(JSON.stringify(st)));
  assert.deepStrictEqual(back.groups, st.groups);
  assert.strictEqual(BC.findBenchmark(back, 'alice').groupId, g.id);
  const dirty = BC.ensureState({ list: [{ handle: 'x', groupId: 'g_ghost', addedAt: 1, posts: [] }],
    groups: [{ id: 'bad id!', name: '坏组' }, { id: 'g_ok', name: '好组' }, { id: 'g_ok', name: '重 id' },
      { id: 'g_dup', name: '好组' }, null, { id: 'g_noname', name: ' ' }],
    candidates: [], dismissed: [], tombstones: {} });
  assert.deepStrictEqual(dirty.groups.map((x) => x.id), ['g_ok'], '脏分组归一去重');
  assert.strictEqual(dirty.list[0].groupId, '', '指向不存在组的归属回未分组');
  const legacy = BC.ensureState({ list: [{ handle: 'old', addedAt: 1, posts: [] }] });
  assert.deepStrictEqual(legacy.groups, [], '存量无 groups 字段兜底空表');
  assert.strictEqual(legacy.list[0].groupId, '');
});

ok('分组段 UI 真执行：全部/赛道/未分组/自设组/新建入口/管理行/移组下拉', () => {
  const wb = fs.readFileSync(path.join(__dirname, '..', 'src/workbench.js'), 'utf8');
  const slice = (a, b) => {
    const s = wb.indexOf(a), e = wb.indexOf(b, s);
    assert.ok(s >= 0 && e > s, a);
    return wb.slice(s, e);
  };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const st = seed();
  const g = BC.createGroup(st, '重点关注', 1000).group;
  BC.setBenchmarkGroup(st, 'alice', g.id, 1001);
  const benchmarks = st.list.map((b) => Object.assign({}, b, { posts: 0, stats: null }));
  function render(lg, extra) {
    const sb = Object.assign({ esc, C, lang: () => lg, t: (s) => s,
      L3: (zh, en, ja) => (lg === 'en' ? en : lg === 'ja' ? ja : zh),
      ic: (n) => '<i data-ic="' + n + '"></i>',
      G: { XAM: { BenchmarksCore: BC } },
      benchmarks, benchState: st, bmSync: null, bmRateLimitedUntil: 0, bmDetail: '',
      voiceSel: null, bmRange: 7, bmSort: 'views', bmLoading: {}, bmCardEdit: null,
      bmStyleBusyHandle: '', bmStyleError: null, bmFormulaBusyHandle: '', studioLib: {},
      myPosts: [], bmInsight: {}, bmDrawer: false, bmGroup: 'all', bmAddError: '',
      bmGroupEdit: null, bmGroupDelArm: '',
      bmImportOpen: false, bmImportText: '', bmImportPreview: null, bmImportUpdateCards: false,
      bmPresetOpen: false, bmShareOpen: false, bmShareSel: null, bmShareCards: true,
      trackLabel: (id) => id, formulaBulletsHtml: () => '', bmErrorText: (e) => e,
      voiceLookLabel: (lk) => lk.id, Date }, extra || {});
    vm.runInNewContext(
      slice('  // 自设对标分组：新建/重命名/删除/移账号', '  function addBenchmark() {')
      + slice('  function bmSyncBarHtml()', '  /* 精灵菜单 portal')
      + '\nthis.__api={renderBench,bmGroupEditorHtml,bmGroups};', sb);
    return sb.__api;
  }
  for (const lg of ['zh', 'en', 'ja']) {
    const html = render(lg).renderBench();
    for (const frag of ['data-v="all"', 'data-v="ungrouped"', 'data-v="' + g.id + '"',
      'data-act="bm-group-new"', 'xwb-bmgroupsel', 'data-handle="alice"',
      '<option value="' + g.id + '" selected>重点关注</option>'])
      assert.ok(html.includes(frag), lg + ' ' + frag);
  }
  const zh = render('zh').renderBench();
  assert.ok(zh.includes('未分组') && zh.includes('＋ 新建分组'), '中文入口文案');
  const inGroup = render('zh', { bmGroup: g.id }).renderBench();
  assert.ok(inGroup.includes('@alice') && !inGroup.includes('@bob'), '自设组只显组内账号');
  assert.ok(inGroup.includes('data-act="bm-group-rename"') && inGroup.includes('data-act="bm-group-del"'),
    '当前组管理行（重命名/删除）');
  const armed = render('zh', { bmGroup: g.id, bmGroupDelArm: g.id }).renderBench();
  assert.ok(armed.includes('确认删除（账号保留）'), '删组两段确认文案');
  const ungrouped = render('zh', { bmGroup: 'ungrouped' }).renderBench();
  assert.ok(!ungrouped.includes('@alice') && ungrouped.includes('@bob'), '未分组只显无归属账号');
  const editor = render('en', { bmGroupEdit: { mode: 'rename', id: g.id } }).bmGroupEditorHtml();
  assert.ok(editor.includes('xwbBmGroupName') && editor.includes('value="重点关注"')
    && editor.includes('data-act="bm-group-save"') && editor.includes('Save'), '重命名编辑行');
  const fresh = render('ja', { bmGroupEdit: { mode: 'new', id: '' } }).bmGroupEditorHtml();
  assert.ok(fresh.includes('グループ名'), '新建编辑行三语');
});

console.log('benchmark-groups ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
