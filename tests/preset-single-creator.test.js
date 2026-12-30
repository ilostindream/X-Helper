/* 对标默认预设只放站长本人回归（2026-12-29 Stone 定）：预设仅
 * @lostindream 一人、冷启动只装他自己、推荐抽屉/精选包只剩一人时
 * 版式正常无空洞死按钮、存量旧预设账号不擅自删除。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
global.window = global;
require('../src/benchmarks-core.js');
const BC = global.XAM.BenchmarksCore;
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

ok('预设仅一人：lostindream 顽石，简介中性、无编造粉丝数/头像', () => {
  assert.strictEqual(BC.PRESET_CREATORS.length, 1);
  const p = BC.PRESET_CREATORS[0];
  assert.strictEqual(p.handle, 'lostindream');
  assert.strictEqual(p.name, '顽石');
  assert.ok(BC.PRESET_TRACKS.some((t) => t.id === p.track), '赛道归属在赛道表内');
  assert.ok(p.bioZh && p.bioEn && !/\d/.test(p.bioZh + p.bioEn), '简介不带数字');
  assert.strictEqual(p.avatar, '', '头像不编造 URL，加入后拉取回填');
  for (const gone of ['op7418', 'dotey', 'oran_ge', 'Vista8', 'levelsio', 'marc_louvion',
    'tdinh_me', 'gregisenberg', 'benchmarkdemo', 'EXM7777', 'bentossell', 'karpathy',
    'swyx', 'rowancheung'])
    assert.ok(!BC.PRESET_CREATORS.some((c) => c.handle === gone), '旧预设已去掉 ' + gone);
});

ok('冷启动装载只装他自己，重复装载不增', () => {
  const st = BC.emptyState();
  const r = BC.addPresetTrack(st, null, 1000);
  assert.deepStrictEqual(r.added, ['lostindream']);
  assert.strictEqual(st.list.length, 1);
  assert.strictEqual(st.list[0].name, '顽石');
  const again = BC.addPresetTrack(st, null, 2000);
  assert.strictEqual(again.total, 0);
  assert.deepStrictEqual(again.existing, ['lostindream']);
  assert.strictEqual(st.list.length, 1);
  const ps = BC.computePresetInstallState(st);
  assert.deepStrictEqual([ps.total, ps.installed, ps.missing, ps.allInstalled], [1, 1, 0, true]);
});

ok('存量旧预设账号不擅自删除：ensureState/addPresetTrack 均保留', () => {
  const st = BC.ensureState({ list: [
    { handle: 'op7418', name: '归藏', track: 'ai_tools', addedAt: 1, posts: [] },
    { handle: 'karpathy', name: 'Andrej Karpathy', track: 'ai_global', addedAt: 2, posts: [] },
  ], candidates: [], dismissed: [], tombstones: {} });
  assert.strictEqual(st.list.length, 2, '存量保留');
  BC.addPresetTrack(st, null, 3000);
  assert.deepStrictEqual(st.list.map((x) => x.handle).sort(),
    ['karpathy', 'lostindream', 'op7418'], '只新增站长本人，旧账号不动');
});

ok('抽屉/精选包渲染：只剩一人版式正常，空赛道无卡无加入钮', () => {
  const wb = fs.readFileSync(path.join(__dirname, '..', 'src/workbench.js'), 'utf8');
  const slice = (a, b) => {
    const s = wb.indexOf(a), e = wb.indexOf(b, s);
    assert.ok(s >= 0 && e > s, a);
    return wb.slice(s, e);
  };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const C = require('../src/workbench-core.js');
  function render(bmGroup, benchmarks) {
    const sb = { esc, C, t: (s) => s, L3: (zh) => zh, lang: () => 'zh',
      ic: (n) => '<i data-ic="' + n + '"></i>',
      bmGroup, benchmarks, benchState: BC.ensureState({ list: benchmarks, candidates: [], dismissed: [], tombstones: {} }),
      bmPresetOpen: true, console };
    vm.runInNewContext(
      slice('  // 对标列表：推荐抽屉', '  // 对标列表：导入分身分享包面板')
      + '\nthis.__api={bmDrawerHtml,bmPresetPanelHtml};', sb);
    const bmSet = new Set(benchmarks.map((b) => b.handle.toLowerCase()));
    return { drawer: sb.__api.bmDrawerHtml(true, BC, bmSet),
      panel: sb.__api.bmPresetPanelHtml(BC, bmSet) };
  }
  const all = render('all', []);
  assert.ok(all.drawer.includes('@lostindream') && all.drawer.includes('顽石'), '抽屉显站长本人');
  assert.strictEqual((all.drawer.match(/xwb-bmpreset"/g) || []).length
    + (all.drawer.match(/xwb-bmpreset added/g) || []).length, 1, '抽屉只有一张预设卡');
  assert.ok(all.panel.includes('0/1'), '精选包计数 0/1');
  assert.strictEqual((all.panel.match(/xwb-bm-opack-card/g) || []).length, 1, '精选包只有一张赛道卡');
  assert.ok(all.panel.includes('data-act="bm-add-track"'), '有成员赛道加入钮在');
  assert.ok(all.panel.includes('补齐未加入'), '补齐钮在');
  const emptyTrack = render('ai_tools', []);
  assert.ok(!emptyTrack.drawer.includes('bm-add-track'), '空赛道抽屉无一键加入死按钮');
  const joined = render('growth', [{ handle: 'lostindream', name: '顽石', track: 'growth', posts: [] }]);
  assert.ok(joined.panel.includes('1/1') && joined.panel.includes('全部已加入'), '已加入态正常');
  assert.ok(joined.drawer.includes('disabled'), '已加入卡禁用');
});

console.log('preset-single-creator ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
