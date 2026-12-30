/* E 类切除第十七批轨A 回归：workbench.js 余下 33 处提及所在段
 * 自有重写（bind 事件分发约 20、分析弹窗 4、热点雷达采集 5、
 * 迷你卡收益 pill 3、账号名 title 1），提及 33→0。
 * 行为逐字等价：功能/UI 文案/事件绑定/选择器/存储键/数值不变，
 * 只换代码表达（助手收口/表驱动/纯判定抽取/组装收口）。
 * 切片真执行各助手，迷你卡/粉丝解析期望值取改前金标准。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
let pass = 0, fail = 0;
const test = (name, fn) => {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); }
};
const WB = fs.readFileSync(path.join(__dirname, '..', 'src', 'workbench.js'), 'utf8');
const C = require(path.join(__dirname, '..', 'src', 'workbench-core.js'));
const J = (v) => JSON.parse(JSON.stringify(v));
function slice(from, to) {
  const i = WB.indexOf(from);
  assert.ok(i >= 0, '缺切片起点 ' + from);
  const j = WB.indexOf(to, i);
  assert.ok(j > i, '缺切片终点 ' + to);
  return WB.slice(i, j);
}
function load(code, sandbox, names) {
  vm.createContext(sandbox);
  vm.runInContext(code + '\nthis.api = { ' + names.join(', ') + ' };', sandbox);
  return sandbox.api;
}

test('提及清零且分发接线指向新助手', () => {
  assert.strictEqual((WB.match(/商店版/g) || []).length, 0);
  for (const frag of [
    "window.addEventListener('resize', settleFloatingLayers)",
    "{ capture: true, passive: true }",
    'if (dismissTzPickerOnOutsideClick(e)) return;',
    "else if (a === 'fan-fold') toggleFanTrend();",
    "else if (a === 'bm-drawer') toggleBenchmarkDrawer();",
    "else if (a === 'topic-draft') openFormulaTopic(v, act);",
    "else if (a === 'tz-toggle') toggleTzPicker();",
    "else if (a === 'lib-remove') removeLibraryItem(v);",
    "else if (a === 'learn-day') pickLearnDay(v);",
    "else if (a === 'learn-history') toggleLearnHistory();",
    "else if (a === 'celebrate-skip') skipCelebration();",
    "else if (a === 'skill-line') toggleSkillLine(v);",
    "else if (a === 'skill-pack-uninstall') uninstallSkillPack();",
    'handleBodyInput(e);',
    "root.addEventListener('keydown', imeGuardKeydown, true);",
    'if (bodyEnterShortcut(e)) return;',
    'if (globalEscBlocked(e)) return;',
    'if (closeTzPickerOnEsc(e)) return;',
    "histMenu.addEventListener('focusout', (e) => analysisHistFocusOut(e, histMenu, histBtn));",
    'if (analysisEnterToSend(e)) { e.preventDefault(); runAnalysis(); }',
    'sub = miniPayoutSubText(payDay, days);',
    'bar = miniBarHtml(elapsed, barPill);',
    'const hot = miniHotHtml();',
    'if (hotOutcomeNeedsVisibleScan(finalOutcome))',
    'if (visibleHomeScanBlocked()) return;',
    'nextHomeScanAt = Date.now() + 1500',
    "$('xwbName').title = accountTitleText();",
  ]) assert.ok(WB.includes(frag), frag);
});

/* ---------- bind 助手 ---------- */
function bindSandbox(over) {
  const log = [];
  const sb = {
    console, log,
    spiritMenu: null, tipFor: null, metricEl: null, spotlightStepShown: null,
    tzPopOpen: false, tzQuery: 'q', fanTrendOpen: false,
    bmDrawer: null, benchmarks: [], bmAddError: 'err',
    G: { XAM: {} }, hitKind: 'short', hitDays: 7, hitSort: 'views',
    myFormula: null, lang: () => 'zh',
    libRemoveArm: '', studioLib: { topics: [] }, studioKind: 'topics',
    studioDay: '', learnHistoryOpen: true, resetArm: true,
    celebrateStep: 0, skillPreview: null, skillPackRemoveArm: false,
    wbDraft: null, bmImportText: '', celebratePersonaDraft: '',
    studioDraftInputs: {}, bmCardEdit: null, wbSetOpen: false,
    root: { querySelector: () => null },
    document: { activeElement: null },
    C: {
      libraryRemove: (lib, kind, v) => { log.push(['libraryRemove', kind, v]); return { topics: [], removed: v }; },
      normalizeLibrary: (lib) => { log.push(['normalizeLibrary', J(lib)]); return lib; },
      isImeEvent: (e) => !!e.ime,
    },
    hideSpiritMenu: () => log.push('hideSpiritMenu'),
    hideTip: () => log.push('hideTip'),
    scheduleMetricPos: () => log.push('scheduleMetricPos'),
    scheduleSpotlight: () => log.push('scheduleSpotlight'),
    render: () => log.push('render'),
    saveUiPrefs: () => log.push('saveUiPrefs'),
    persistStudio: () => log.push('persistStudio'),
    showUndo: (msg, fn) => { log.push(['showUndo', msg]); sb.undoFn = fn; },
    t: (x) => x,
    L3: (zh) => zh,
    showFlash: (m) => log.push(['showFlash', m]),
    markCelebrated: () => log.push('markCelebrated'),
    setHomeHintPending: () => log.push('setHomeHintPending'),
    goHomeIfNeeded: () => log.push('goHomeIfNeeded'),
    onboardCore: () => null,
    activateLicense: () => log.push('activateLicense'),
    queueArticleSave: () => log.push('queueArticleSave'),
    tzListHtml: () => '<tzlist>',
    $: () => null,
    syntheticClick: (el) => log.push(['syntheticClick', el.id]),
  };
  Object.assign(sb, over || {});
  const api = load(slice('  // ---- 事件分发助手', '  function bind() {'), sb,
    ['settleFloatingLayers', 'anyFloatingLayerOpen', 'dismissTzPickerOnOutsideClick',
     'toggleFanTrend', 'toggleBenchmarkDrawer', 'openFormulaTopic', 'toggleTzPicker',
     'removeLibraryItem', 'pickLearnDay', 'toggleLearnHistory', 'skipCelebration',
     'toggleSkillLine', 'uninstallSkillPack', 'handleBodyInput', 'imeGuardKeydown',
     'bodyEnterShortcut', 'globalEscBlocked', 'closeTzPickerOnEsc']);
  return { sb, api, log };
}
const clickEv = (inside) => ({
  target: { closest: (sel) => (inside.includes(sel) ? {} : null) },
});

test('浮层收起顺序与任一打开判定', () => {
  const { sb, api, log } = bindSandbox();
  assert.strictEqual(api.anyFloatingLayerOpen(), false);
  sb.tipFor = {}; assert.strictEqual(api.anyFloatingLayerOpen(), true);
  api.settleFloatingLayers();
  assert.deepStrictEqual(log, ['hideSpiritMenu', 'hideTip', 'scheduleMetricPos', 'scheduleSpotlight']);
});
test('时区选择器外点：空白吞点击、动作钮照常、选择器内不关', () => {
  let r = bindSandbox({ tzPopOpen: true });
  assert.strictEqual(r.api.dismissTzPickerOnOutsideClick(clickEv([])), true);
  assert.strictEqual(r.sb.tzPopOpen, false); assert.strictEqual(r.sb.tzQuery, '');
  assert.deepStrictEqual(r.log, ['render']);
  r = bindSandbox({ tzPopOpen: true });
  assert.strictEqual(r.api.dismissTzPickerOnOutsideClick(clickEv(['[data-act]'])), false);
  assert.strictEqual(r.sb.tzPopOpen, false); assert.deepStrictEqual(r.log, []);
  r = bindSandbox({ tzPopOpen: true });
  assert.strictEqual(r.api.dismissTzPickerOnOutsideClick(clickEv(['.xwb-tz-picker'])), false);
  assert.strictEqual(r.sb.tzPopOpen, true);
  r = bindSandbox({ tzPopOpen: false });
  assert.strictEqual(r.api.dismissTzPickerOnOutsideClick(clickEv([])), false);
});
test('fan-fold / bm-drawer 切换口径（含 bmDrawer 未定态）', () => {
  const { sb, api, log } = bindSandbox();
  api.toggleFanTrend();
  assert.strictEqual(sb.fanTrendOpen, true);
  assert.deepStrictEqual(log, ['saveUiPrefs', 'render']);
  const cases = [[null, [], false], [null, [{}], true], [true, [], false], [false, [], true]];
  for (const [drawer, bench, want] of cases) {
    const r = bindSandbox({ bmDrawer: drawer, benchmarks: bench });
    r.api.toggleBenchmarkDrawer();
    assert.strictEqual(r.sb.bmDrawer, want, JSON.stringify([drawer, bench.length]));
    assert.strictEqual(r.sb.bmAddError, '');
    assert.deepStrictEqual(r.log, ['render']);
  }
});
test('公式选题：切片 idea 拼接、无写作口不动作、无公式空 idea', () => {
  const opened = [];
  const W = { openWriting: (v, act, opts) => opened.push([v, act, opts]) };
  const BC = { formulaSliceKey: (o) => { assert.deepStrictEqual(J(o),
    { kind: 'short', rangeDays: 7, sortBy: 'views', lang: 'zh' }); return 'sk1'; } };
  let r = bindSandbox({ G: { XAM: { workbench: W, BenchmarksCore: BC } },
    myFormula: { slices: { sk1: { bullets: ['一', '二'] } } } });
  r.api.openFormulaTopic('选题', 'ACT');
  assert.deepStrictEqual(J(opened), [['选题', 'ACT',
    { sourceType: 'formula-topic', freeWrite: true, topic: '选题', idea: '一\n二' }]]);
  r = bindSandbox({ G: { XAM: {} } });
  r.api.openFormulaTopic('选题', 'ACT');
  assert.strictEqual(opened.length, 1);
  r = bindSandbox({ G: { XAM: { workbench: W } }, myFormula: null });
  r.api.openFormulaTopic('选题', 'ACT');
  assert.strictEqual(opened[1][2].idea, '');
});
test('时区选择器开关：开聚焦+选中滚入、关清搜索', () => {
  const calls = [];
  const inp = { focus: () => calls.push('focus') };
  const on = { scrollIntoView: (o) => calls.push(['scroll', o]) };
  const r = bindSandbox({ $: (id) => (id === 'xwbTzQuery' ? inp : null),
    root: { querySelector: () => on } });
  r.api.toggleTzPicker();
  assert.strictEqual(r.sb.tzPopOpen, true);
  assert.deepStrictEqual(J(calls), ['focus', ['scroll', { block: 'nearest' }]]);
  r.sb.tzQuery = 'abc';
  r.api.toggleTzPicker();
  assert.strictEqual(r.sb.tzPopOpen, false); assert.strictEqual(r.sb.tzQuery, '');
  assert.strictEqual(calls.length, 2);
});
test('资料库移除两段确认与撤销恢复', () => {
  const before = { topics: [{ id: 'a' }] };
  const r = bindSandbox({ studioLib: before });
  r.api.removeLibraryItem('a');
  assert.strictEqual(r.sb.libRemoveArm, 'a'); assert.strictEqual(r.sb.studioLib, before);
  r.api.removeLibraryItem('a');
  assert.strictEqual(r.sb.libRemoveArm, '');
  assert.deepStrictEqual(J(r.sb.studioLib), { topics: [], removed: 'a' });
  r.sb.undoFn();
  assert.strictEqual(r.sb.studioLib, before);
});
test('learn-day / learn-history / celebrate-skip 顺序', () => {
  const r = bindSandbox();
  r.api.pickLearnDay('2026-12-29');
  assert.strictEqual(r.sb.studioDay, '2026-12-29');
  assert.strictEqual(r.sb.learnHistoryOpen, false); assert.strictEqual(r.sb.resetArm, false);
  r.api.toggleLearnHistory();
  assert.strictEqual(r.sb.learnHistoryOpen, true); assert.strictEqual(r.sb.resetArm, false);
  r.log.length = 0;
  r.api.skipCelebration();
  assert.strictEqual(r.sb.celebrateStep, 1);
  assert.deepStrictEqual(r.log, ['markCelebrated', 'setHomeHintPending', 'render', 'goHomeIfNeeded']);
});
test('技能原文勾选：加/取消/满 5 提示/无预览与空行不动作', () => {
  const r = bindSandbox({ skillPreview: { lines: ['a', 'b', ''], selectedLines: [] } });
  r.api.toggleSkillLine('0');
  assert.deepStrictEqual(J(r.sb.skillPreview.selectedLines), ['a']);
  r.api.toggleSkillLine('0');
  assert.deepStrictEqual(J(r.sb.skillPreview.selectedLines), []);
  r.sb.skillPreview = { lines: ['x'], selectedLines: ['1', '2', '3', '4', '5'] };
  r.log.length = 0;
  r.api.toggleSkillLine('0');
  assert.deepStrictEqual(J(r.log), [['showFlash', '最多保留 5 条原文写法']]);
  assert.strictEqual(r.sb.skillPreview.selectedLines.length, 5);
  const r2 = bindSandbox({ skillPreview: null });
  r2.api.toggleSkillLine('0'); assert.deepStrictEqual(r2.log, []);
  const r3 = bindSandbox({ skillPreview: { lines: [''], selectedLines: [] } });
  r3.api.toggleSkillLine('0'); assert.deepStrictEqual(r3.log, []);
});
test('技能包卸载两段确认：清包并摘规则、无包只落盘重绘', () => {
  const r = bindSandbox({ studioLib: { skillPack: { rules: ['r1', 'r2'] }, skills: ['r1', 'keep'] } });
  r.api.uninstallSkillPack();
  assert.strictEqual(r.sb.skillPackRemoveArm, true);
  r.api.uninstallSkillPack();
  assert.strictEqual(r.sb.skillPackRemoveArm, false);
  assert.deepStrictEqual(J(r.sb.studioLib), { skillPack: null, skills: ['keep'] });
  const r2 = bindSandbox({ studioLib: { skills: [] }, skillPackRemoveArm: true });
  r2.api.uninstallSkillPack();
  assert.deepStrictEqual(r2.log, ['persistStudio', 'render']);
});
test('input 表驱动：各 id 路由、粘贴激活守卫、persona 封顶、未知 id 不动作', () => {
  const list = { innerHTML: '' };
  const count = { textContent: '' };
  const r = bindSandbox({ wbDraft: {}, bmCardEdit: {},
    $: (id) => (id === 'xwbTzList' ? list : id === 'xwbBmCardCount' ? count : null) });
  const ev = (id, value, extra) => Object.assign({ target: { id, value } }, extra || {});
  r.api.handleBodyInput(ev('xwbSetReplyStyle', 's1'));
  r.api.handleBodyInput(ev('xwbSetPersona', 'p1'));
  assert.strictEqual(r.sb.wbDraft.aiSpriteReplyStyle, 's1');
  assert.strictEqual(r.sb.wbDraft.persona, 'p1'); assert.strictEqual(r.sb.wbDraft.personaDirty, true);
  r.api.handleBodyInput(ev('xwbTzQuery', 'tokyo'));
  assert.strictEqual(r.sb.tzQuery, 'tokyo'); assert.strictEqual(list.innerHTML, '<tzlist>');
  r.api.handleBodyInput(ev('xwbBmImportText', 'imp'));
  assert.strictEqual(r.sb.bmImportText, 'imp');
  r.api.handleBodyInput(ev('xwbCelePersona', 'x'.repeat(3000)));
  assert.strictEqual(r.sb.celebratePersonaDraft.length, 2500);
  r.api.handleBodyInput(ev('xwbLicKey', 'k', { inputType: 'insertText', isComposing: false }));
  assert.ok(!r.log.includes('activateLicense'));
  r.api.handleBodyInput(ev('xwbLicKey', 'k', { inputType: 'insertFromPaste', isComposing: true }));
  assert.ok(!r.log.includes('activateLicense'));
  r.api.handleBodyInput(ev('xwbLicKey', 'k', { inputType: 'insertFromPaste', isComposing: false }));
  assert.ok(r.log.includes('activateLicense'));
  r.api.handleBodyInput(ev('xwbArticleTopic', '题'));
  r.api.handleBodyInput(ev('xwbArticleMaterial', '料'));
  assert.deepStrictEqual(J(r.sb.studioDraftInputs), { xwbArticleTopic: '题', xwbArticleMaterial: '料' });
  r.api.handleBodyInput(ev('xwbBmCardEdit', 'abc'));
  assert.strictEqual(r.sb.bmCardEdit.draft, 'abc'); assert.strictEqual(count.textContent, '3/800');
  const before = r.log.length;
  r.api.handleBodyInput(ev('constructor', 'x'));
  r.api.handleBodyInput(ev('__proto__', 'x'));
  r.api.handleBodyInput(ev('unknown', 'x'));
  assert.strictEqual(r.log.length, before);
  const r2 = bindSandbox({ wbDraft: null });
  r2.api.handleBodyInput(ev('xwbSetPersona', 'p')); // 无草稿不抛错
});
test('IME 守卫：组词 Esc/Enter 拦截口径', () => {
  const r = bindSandbox();
  const run = (e) => { let prevented = 0; e.preventDefault = () => prevented++;
    r.api.imeGuardKeydown(e); return prevented; };
  assert.strictEqual(run({ isComposing: true, key: 'Escape', target: { type: 'search' } }), 1);
  assert.strictEqual(run({ isComposing: true, key: 'Escape', target: { type: 'text', closest: () => null } }), 0);
  assert.strictEqual(run({ keyCode: 229, key: 'Escape', target: { type: 'text', closest: () => ({}) } }), 1);
  assert.strictEqual(run({ isComposing: true, key: 'Enter', target: { tagName: 'INPUT', form: {} } }), 1);
  assert.strictEqual(run({ isComposing: true, code: 'NumpadEnter', target: { tagName: 'INPUT', form: {} } }), 1);
  assert.strictEqual(run({ isComposing: true, key: 'Enter', target: { tagName: 'TEXTAREA', form: {} } }), 0);
  assert.strictEqual(run({ isComposing: false, key: 'Escape', target: { type: 'search' } }), 0);
  assert.strictEqual(run({ isComposing: true, key: 'Escape', target: null }), 0);
});
test('正文 Enter 快捷：时区首项/激活码/其余放行', () => {
  const first = { id: 'firstOpt' };
  const r = bindSandbox({ root: { querySelector: () => first } });
  const ev = (id, key) => { const e = { key, target: { id }, prevented: 0 };
    e.preventDefault = () => e.prevented++; return e; };
  let e = ev('xwbTzQuery', 'Enter');
  assert.strictEqual(r.api.bodyEnterShortcut(e), true); assert.strictEqual(e.prevented, 1);
  assert.deepStrictEqual(J(r.log), [['syntheticClick', 'firstOpt']]);
  e = ev('xwbLicKey', 'Enter');
  assert.strictEqual(r.api.bodyEnterShortcut(e), true); assert.strictEqual(e.prevented, 1);
  assert.ok(r.log.includes('activateLicense'));
  assert.strictEqual(r.api.bodyEnterShortcut(ev('xwbBenchInput', 'Enter')), false);
  assert.strictEqual(r.api.bodyEnterShortcut(ev('xwbTzQuery', 'Escape')), false);
  const r2 = bindSandbox({ root: { querySelector: () => null } });
  assert.strictEqual(r2.api.bodyEnterShortcut(ev('xwbTzQuery', 'Enter')), true);
  assert.deepStrictEqual(r2.log, []);
});
test('全局 Esc 守卫与设置页时区 Esc 分层', () => {
  const r = bindSandbox();
  const base = { isTrusted: true, defaultPrevented: false, composedPath: () => [] };
  assert.strictEqual(r.api.globalEscBlocked(base), false);
  assert.strictEqual(r.api.globalEscBlocked({ ...base, isTrusted: false }), true);
  assert.strictEqual(r.api.globalEscBlocked({ ...base, defaultPrevented: true }), true);
  assert.strictEqual(r.api.globalEscBlocked({ ...base,
    composedPath: () => [{ tagName: 'DIALOG', open: true }] }), true);
  assert.strictEqual(r.api.globalEscBlocked({ ...base,
    composedPath: () => [{ tagName: 'DIALOG', open: false }] }), false);
  assert.strictEqual(r.api.globalEscBlocked({ ...base, ime: true }), true);
  r.sb.document.activeElement = { shadowRoot: {} };
  assert.strictEqual(r.api.globalEscBlocked(base), true);
  const trigLog = [];
  const trig = { focus: (o) => trigLog.push(['trigFocus', o]) };
  const r2 = bindSandbox({ tzPopOpen: true, wbSetOpen: true,
    root: { querySelector: () => trig } });
  const e = { key: 'Escape', prevented: 0, preventDefault() { this.prevented++; } };
  assert.strictEqual(r2.api.closeTzPickerOnEsc(e), true);
  assert.strictEqual(e.prevented, 1); assert.strictEqual(r2.sb.tzPopOpen, false);
  assert.deepStrictEqual(r2.log, ['render']);
  assert.deepStrictEqual(J(trigLog), [['trigFocus', { preventScroll: true }]]);
  assert.strictEqual(r2.api.closeTzPickerOnEsc(e), false);
});

/* ---------- 分析弹窗助手 ---------- */
function analysisSandbox(over) {
  const log = [];
  const sb = {
    console, log, analysisPortal: null, analysisBusy: false,
    analysisQ: '旧问', analysisTopic: 't0',
    analysisHistOpen: true, analysisHistAll: true,
    C: { isImeEvent: (e) => !!e.ime },
    renderAnalysis: () => log.push('renderAnalysis'),
  };
  Object.assign(sb, over || {});
  const api = load(slice('  // ---- 分析弹窗助手', '  function openInsight() {'), sb,
    ['focusAnalysisQuestion', 'switchAnalysisTopic', 'analysisHistFocusOut', 'analysisEnterToSend']);
  return { sb, api, log };
}
test('分析弹窗聚焦：preventScroll 两形态、无输入框不动作', () => {
  const calls = [];
  const inp = { focus: (o) => calls.push(o === undefined ? 'plain' : o) };
  const r = analysisSandbox({ analysisPortal: { querySelector: () => inp } });
  r.api.focusAnalysisQuestion(true);
  r.api.focusAnalysisQuestion(false);
  assert.deepStrictEqual(J(calls), [{ preventScroll: true }, 'plain']);
  const r2 = analysisSandbox({ analysisPortal: { querySelector: () => null } });
  r2.api.focusAnalysisQuestion(true);
});
test('分析切话题：存输入/换话题/焦点落选中钮，busy 不切', () => {
  const calls = [];
  const portal = { querySelector: (sel) => sel === '#xwbAnalysisQ'
    ? { value: '新问' } : { focus: (o) => calls.push(o) } };
  const r = analysisSandbox({ analysisPortal: portal });
  r.api.switchAnalysisTopic('t9');
  assert.strictEqual(r.sb.analysisQ, '新问'); assert.strictEqual(r.sb.analysisTopic, 't9');
  assert.deepStrictEqual(r.log, ['renderAnalysis']);
  assert.deepStrictEqual(J(calls), [{ preventScroll: true }]);
  const r2 = analysisSandbox({ analysisPortal: portal, analysisBusy: true });
  r2.api.switchAnalysisTopic('t9');
  assert.strictEqual(r2.sb.analysisTopic, 't0'); assert.deepStrictEqual(r2.log, []);
});
test('分析历史菜单 focusout：内/触发钮不关，外关并按身份恢复焦点', () => {
  const btn = { id: 'histBtn' };
  const menu = { contains: (n) => n === 'inside' };
  const r = analysisSandbox();
  r.api.analysisHistFocusOut({ relatedTarget: 'inside' }, menu, btn);
  r.api.analysisHistFocusOut({ relatedTarget: btn }, menu, btn);
  assert.deepStrictEqual(r.log, []); assert.strictEqual(r.sb.analysisHistOpen, true);
  const back = { focus: (o) => r.log.push(['backFocus', o]) };
  const seen = [];
  r.sb.analysisPortal = { querySelector: (sel) => { seen.push(sel); return back; } };
  const to = { id: 'xwbAnalysisQ', getAttribute: () => null };
  r.api.analysisHistFocusOut({ relatedTarget: to }, menu, btn);
  assert.strictEqual(r.sb.analysisHistOpen, false); assert.strictEqual(r.sb.analysisHistAll, false);
  assert.deepStrictEqual(seen, ['#xwbAnalysisQ']);
  assert.deepStrictEqual(J(r.log), ['renderAnalysis', ['backFocus', { preventScroll: true }]]);
  const r2 = analysisSandbox();
  const seen2 = [];
  r2.sb.analysisPortal = { querySelector: (sel) => { seen2.push(sel); return null; } };
  const to2 = { id: '', getAttribute: (k) => (k === 'data-analysis' ? 'hist-del' : '3') };
  r2.api.analysisHistFocusOut({ relatedTarget: to2 }, menu, btn);
  assert.deepStrictEqual(seen2, ['[data-analysis="hist-del"][data-v="3"]']);
});
test('分析 Enter 发送判定矩阵', () => {
  const { api } = analysisSandbox();
  assert.strictEqual(api.analysisEnterToSend({ key: 'Enter', shiftKey: false, isTrusted: true }), true);
  assert.strictEqual(api.analysisEnterToSend({ key: 'Enter', shiftKey: true, isTrusted: true }), false);
  assert.strictEqual(api.analysisEnterToSend({ key: 'Enter', shiftKey: false, isTrusted: false }), false);
  assert.strictEqual(api.analysisEnterToSend({ key: 'Enter', shiftKey: false, ime: true }), false);
  assert.strictEqual(api.analysisEnterToSend({ key: 'a', shiftKey: false, isTrusted: true }), false);
});

/* ---------- 迷你卡助手（金标准） ---------- */
function miniSandbox(over) {
  const sb = {
    console, esc: (x) => String(x), t: (x) => x, L3: (zh) => zh, lang: () => 'zh',
    earnHidden: () => false, hitDays: 7, hitKind: 'short', hitPool: () => [],
    account: { handle: 'lostindream' },
    C: Object.assign({}, C, { count: (v) => 'N' + v, money: (v) => '$' + v,
      buildHitPosts: () => ({ items: [{ views: 9999, text: '爆款帖' }] }) }),
  };
  Object.assign(sb, over || {});
  const api = load(slice('  // ---- 迷你卡助手', '  function paintFabIdentity() {'), sb,
    ['miniPayoutSubText', 'miniBarPillHtml', 'miniBarHtml', 'miniHotHtml']);
  return { sb, api };
}
test('迷你卡发放副行三语口径（改前金标准）', () => {
  const { api } = miniSandbox();
  assert.strictEqual(api.miniPayoutSubText('2027-01-15', 3), '01.15 发放 · 3 天后');
  assert.strictEqual(api.miniPayoutSubText('2027-01-15', 0), '01.15 发放 · 今天');
  assert.strictEqual(api.miniPayoutSubText('2027-01-15', null), '01.15 发放');
  assert.strictEqual(api.miniPayoutSubText('2027-01-15', -1), '01.15 发放');
  assert.strictEqual(api.miniPayoutSubText('', 3), '');
  const en = miniSandbox({ L3: (zh, en2) => en2 }).api;
  assert.strictEqual(en.miniPayoutSubText('2027-01-15', 3), 'Payout 01.15 · in 3d');
  assert.strictEqual(en.miniPayoutSubText('2027-01-15', 0), 'Payout 01.15 · today');
  const ja = miniSandbox({ L3: (zh, en2, ja2) => ja2 }).api;
  assert.strictEqual(ja.miniPayoutSubText('2027-01-15', 3), '01.15 入金 · 3 日後');
});
test('迷你卡胶囊：累计/计费中/已赚/隐藏/空（改前金标准）', () => {
  const { api } = miniSandbox();
  assert.strictEqual(
    api.miniBarPillHtml(true, { payDate: '2027-02-01' }, null, true, true, { soFar: 10 }),
    '<span class="xwb-mini-acc-pill">02.01 计费中</span>');
  assert.strictEqual(
    api.miniBarPillHtml(true, { payDate: '2027-02-01' }, 25, false, false, {}),
    '<span class="xwb-mini-acc-pill">02.01 累计 $25</span>');
  assert.strictEqual(
    api.miniBarPillHtml(false, null, null, true, false, { soFar: 10 }),
    '<span class="xwb-mini-earned-pill">已赚 $10</span>');
  assert.strictEqual(api.miniBarPillHtml(false, null, null, true, true, { soFar: 10 }), '');
  assert.strictEqual(api.miniBarPillHtml(false, null, null, false, false, {}), '');
  const hidden = miniSandbox({ earnHidden: () => true }).api;
  assert.strictEqual(
    hidden.miniBarPillHtml(false, null, null, true, false, { soFar: 10 }),
    '<span class="xwb-mini-earned-pill">已赚 ****</span>');
});
test('迷你卡进度条：elapsed 空不挂胶囊、14 段与同行组装', () => {
  const { api } = miniSandbox();
  assert.strictEqual(api.miniBarHtml(null, '<pill>'), '');
  const full = api.miniBarHtml(14, '');
  assert.strictEqual((full.match(/class="on"/g) || []).length, 14);
  assert.ok(full.startsWith('<div class="xwb-mini-bar xwb-mini-seg14">'));
  const row = api.miniBarHtml(11, '<span class="xwb-mini-earned-pill">已赚 $10</span>');
  assert.ok(row.startsWith('<div class="xwb-mini-bar-row">'));
  assert.strictEqual((row.match(/class="on"/g) || []).length, 11);
  assert.ok(row.endsWith('<span class="xwb-mini-earned-pill">已赚 $10</span></div>'));
});
test('迷你卡爆款行：有帖/无帖/抛错（改前金标准）', () => {
  const { api } = miniSandbox();
  assert.strictEqual(api.miniHotHtml(),
    '<div class="xwb-mini-hot" data-mini-hot-url=""><button type="button" class="xwb-mini-tag" data-mini-hot-toggle="1" aria-label="切换今日最高/7天爆款">今日最高</button><b>N9999</b>' +
    '<span class="xwb-mini-txt">爆款帖</span></div>');
  const none = miniSandbox({ C: Object.assign({}, C,
    { buildHitPosts: () => ({ items: [] }) }) }).api;
  assert.strictEqual(none.miniHotHtml(), '');
  const boom = miniSandbox({ C: Object.assign({}, C,
    { buildHitPosts: () => { throw new Error('x'); } }) }).api;
  assert.strictEqual(boom.miniHotHtml(), '');
});

/* ---------- 热点雷达 ---------- */
test('热点落盘失败标记：合并旧记录、仅热点页重绘', () => {
  const log = [];
  const sb = { console, hotRec: { successAt: 5, reason: 'visible' }, tab: 'hot',
    render: () => log.push('render') };
  const api = load(slice('  function markHotStorageFailed()', '  let hotCacheTimer'), sb,
    ['markHotStorageFailed']);
  api.markHotStorageFailed();
  assert.deepStrictEqual(J(sb.hotRec), { successAt: 5, reason: 'storage' });
  assert.deepStrictEqual(log, ['render']);
  sb.hotRec = null; sb.tab = 'me';
  api.markHotStorageFailed();
  assert.deepStrictEqual(J(sb.hotRec), { reason: 'storage' });
  assert.deepStrictEqual(log, ['render']);
});
function fakeEl(art, attrs, text) {
  return {
    textContent: text || '',
    getAttribute: (k) => (attrs && k in attrs ? attrs[k] : null),
    closest: (sel) => (sel === 'article[data-testid="tweet"]' ? art : null),
  };
}
test('首页可见帖采集：字段/键序/指标表驱动、非首页与无 id 跳过', () => {
  const nowIso = new Date(Date.now() - 3600000).toISOString();
  const art = { closest: () => null };
  const timeEl = fakeEl(art, { datetime: nowIso });
  timeEl.closest = (sel) => (sel === 'article[data-testid="tweet"]' ? art
    : { getAttribute: () => '/alice/status/123456' });
  const spans = ['Alice', '@alice', '·'].map((tx) => ({ textContent: tx }));
  const bySel = {
    'time[datetime]': [timeEl],
    '[data-testid="User-Name"]': [{ textContent: '', closest: () => art,
      querySelectorAll: () => spans }],
    'a[href*="/analytics"], [data-testid="analytics"]': [fakeEl(art, { 'aria-label': '6,000 views' })],
    '[data-testid="like"], [data-testid="unlike"]': [fakeEl(art, { 'aria-label': '12 likes' })],
    '[data-testid="retweet"], [data-testid="unretweet"]': [fakeEl(art, { 'aria-label': '3 reposts' })],
    '[data-testid="reply"]': [fakeEl(art, { 'aria-label': '2 replies' })],
    '[data-testid="bookmark"], [data-testid="removeBookmark"]': [fakeEl(art, { 'aria-label': '1 bookmark' })],
    '[data-testid="tweetText"]': [fakeEl(art, {}, 'hello hot')],
    'img[src*="profile_images"]': [fakeEl(art, { src: 'https://x/a.jpg' })],
  };
  art.querySelectorAll = (sel) => bySel[sel] || [];
  const noId = { closest: () => null, querySelectorAll: () => [] };
  const inLayers = { closest: (sel) => (sel === '#layers' ? {} : null),
    querySelectorAll: () => [] };
  const sb = { console, C, account: { handle: 'me' },
    location: { pathname: '/home' },
    document: { body: {}, querySelectorAll: () => [art, noId, inLayers] } };
  const api = load(slice('  const VISIBLE_METRIC_SPECS', '  let nextHomeScanAt'), sb,
    ['collectVisibleHomeTweets']);
  const rows = api.collectVisibleHomeTweets();
  assert.strictEqual(rows.length, 1);
  assert.deepStrictEqual(Object.keys(rows[0]),
    ['id', 'authorHandle', 'authorName', 'avatar', 'text', 'isArticle', 'views',
     'likes', 'reposts', 'replies', 'bookmarks', 'createdAt', 'thumb',
     'mediaCount', 'promoted', 'socialContext', 'url']);
  const r = rows[0];
  assert.strictEqual(r.id, '123456'); assert.strictEqual(r.authorHandle, 'alice');
  assert.strictEqual(r.authorName, 'Alice'); assert.strictEqual(r.text, 'hello hot');
  assert.strictEqual(r.views, 6000); assert.strictEqual(r.likes, 12);
  assert.strictEqual(r.reposts, 3); assert.strictEqual(r.replies, 2);
  assert.strictEqual(r.bookmarks, 1); assert.strictEqual(r.isArticle, false);
  assert.strictEqual(r.url, 'https://x.com/alice/status/123456');
  sb.location.pathname = '/explore';
  assert.deepStrictEqual(J(api.collectVisibleHomeTweets()), []);
});
test('同步收尾分型与首页轮扫门控矩阵', () => {
  const sb = { console, document: { visibilityState: 'visible' },
    location: { pathname: '/home' }, tab: 'hot', hotSyncing: false,
    wbSetOpen: false, radarItems: [], hotRec: null, account: { handle: 'me' },
    C: { hasCurrentHotItems: () => sb.hasHot } };
  sb.hasHot = false;
  const api = load(
    slice('  function hotOutcomeNeedsVisibleScan', '  function hotSyncOnce') +
    slice('  function visibleHomeScanBlocked()', '  function startHotSync()'),
    sb, ['hotOutcomeNeedsVisibleScan', 'visibleHomeScanBlocked']);
  for (const o of ['ok', 'limited', 'login']) {
    assert.strictEqual(api.hotOutcomeNeedsVisibleScan(o), false, o);
  }
  for (const o of ['visible', 'no_template', 'timeout', 'network', 'filtered', '']) {
    assert.strictEqual(api.hotOutcomeNeedsVisibleScan(o), true, o);
  }
  assert.strictEqual(api.visibleHomeScanBlocked(), false);
  sb.hasHot = true;
  assert.strictEqual(api.visibleHomeScanBlocked(), true);
  sb.hotRec = { reason: 'visible' };
  assert.strictEqual(api.visibleHomeScanBlocked(), false);
  sb.hotRec = null; sb.hasHot = false; sb.tab = 'me';
  assert.strictEqual(api.visibleHomeScanBlocked(), true);
  sb.tab = 'hot'; sb.location.pathname = '/explore';
  assert.strictEqual(api.visibleHomeScanBlocked(), true);
  sb.location.pathname = '/home'; sb.document.visibilityState = 'hidden';
  assert.strictEqual(api.visibleHomeScanBlocked(), true);
  sb.document.visibilityState = 'visible'; sb.hotSyncing = true;
  assert.strictEqual(api.visibleHomeScanBlocked(), true);
  sb.hotSyncing = false; sb.wbSetOpen = true;
  assert.strictEqual(api.visibleHomeScanBlocked(), true);
});
test('粉丝数解析金标准（改前逐值）', () => {
  const sb = { console, C };
  const api = load(slice('  function parseFollowersCountText(raw)',
    '  function scrapeFollowersDom'), sb, ['parseFollowersCountText']);
  const cases = [['12,345', { n: 12345, approx: false }],
    ['3.4万 粉丝', { n: 34000, approx: true }],
    ['1,2万', { n: 12000, approx: true }],
    ['3.4萬', { n: 34000, approx: true }],
    ['1,234 Followers', { n: 1234, approx: false }],
    ['0', null], ['abc', null], ['', null]];
  for (const [input, want] of cases) {
    assert.deepStrictEqual(J(api.parseFollowersCountText(input)), want, input);
  }
});
test('账号名 title：有 handle 带 (@handle)，无 handle 只名字', () => {
  const sb = { console, account: { name: '顽石', handle: 'lostindream' } };
  const api = load(slice('  function accountTitleText()', '  function loadData('), sb,
    ['accountTitleText']);
  assert.strictEqual(api.accountTitleText(), '顽石 (@lostindream)');
  sb.account = { name: '顽石', handle: '' };
  assert.strictEqual(api.accountTitleText(), '顽石');
});

console.log('e-class-batch17a ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
