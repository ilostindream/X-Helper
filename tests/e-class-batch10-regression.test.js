/* E 类切除第十批回归：workbench 创作「作品」屏组与 content 热榜
 * 拖拽/拉伸/贴边组自有重写后口径不变。两段均用源码切片真执行，
 * 不是静态扫描。 */
'use strict';
process.env.TZ = 'Asia/Shanghai';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const C = require('../src/workbench-core.js');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const NOW = Date.parse('2026-12-29T12:00:00+08:00');
const wb = fs.readFileSync(path.join(__dirname, '..', 'src/workbench.js'), 'utf8');
const ct = fs.readFileSync(path.join(__dirname, '..', 'src/content.js'), 'utf8');
const slice = (src, a, b) => {
  const s = src.indexOf(a), e = src.indexOf(b, s);
  assert.ok(s >= 0 && e > s, a);
  return src.slice(s, e);
};
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fixedDate = Object.assign(function (...a) { return a.length ? new Date(...a) : new Date(NOW); },
  { now: () => NOW, parse: Date.parse, UTC: Date.UTC });

/* ---- workbench 创作「作品」屏切片真执行 ---- */
function studioSandbox(lg, extra) {
  const lib = C.normalizeLibrary({
    topic: [
      { id: 't1', title: '选题<一>', text: '正文一 & 内容', authorName: '作者甲', authorHandle: 'Alice',
        avatar: 'https://pbs.twimg.com/a.jpg', url: 'https://x.com/Alice/status/111',
        views: 52000, likes: 300, reposts: 40, replies: 12, bookmarks: 9,
        at: NOW - 3600000, postedAt: NOW - 7200000, isArticle: true,
        mediaItems: [
          { type: 'image', url: 'https://pbs.twimg.com/m1.jpg' },
          { type: 'video', url: 'https://pbs.twimg.com/v.jpg', durationMs: 75400 },
          { type: 'gif', url: '' },
          { type: 'image', url: 'https://pbs.twimg.com/m2.jpg' }] },
      { id: 't2', title: '', text: '无名选题', authorHandle: '', url: '', views: 0,
        at: NOW - 86400000, media: 'image' }],
    draft: [{ id: 'd1', title: '草稿标题', text: '草稿正文', authorHandle: 'Me',
      url: 'https://x.com/Me/status/222', views: 0, at: NOW - 1800000 }],
    work: [{ id: 'w1', title: '已发作品', text: '作品正文', authorHandle: 'Me',
      url: 'https://x.com/Me/status/333', views: 123456, at: NOW - 600000 }],
    signals: [
      { id: 's1', kind: 'save', text: '加入了选题甲', at: NOW - 3000000 },
      { id: 's2', kind: 'less', text: '少看某人', at: NOW - 86400000 - 3600000 }],
    skills: ['hook'], paused: false,
    profile: { audience: '新手', tone: '', method: '', extra: '' },
  });
  const sb = Object.assign({
    esc, C, lang: () => lg, t: (s) => s,
    L3: (zh, en, ja) => (lg === 'en' ? en : lg === 'ja' ? ja : zh),
    ic: (n) => '<i data-ic="' + n + '"></i>',
    Sprite: { draftSpirit: () => '<svg data-draft></svg>', SCHOLAR_MASCOT_SVG: '<svg data-scholar></svg>' },
    SKILL_COVER_SVG: '<svg data-cover></svg>',
    benchmarks: [], voiceSel: null, activePersona: null, personaLookSel: 'cloud',
    studioLib: lib, studioKind: 'topic', studioQuery: '', studioDay: '',
    learnHistoryOpen: false, resetArm: false, libRemoveArm: '', studioScreen: 'works',
    voicePickerOpen: false, myPosts: [], earnings: {}, isAnalyticsLocked: () => false,
    thumbUrl: (u) => u + '?thumb', studioDraftInputs: {}, articleWorkId: 'x',
    skillPreview: null, wbAiBusy: false, skillPackRemoveArm: false, skillImportMsg: '',
    articleOut: '', articleProposalText: '', compareOut: null, contrastOut: '',
    renderArticleMedia: () => '<div data-media></div>',
    voiceLookLabel: (lk) => lk.id, Date: fixedDate, console,
  }, extra || {});
  vm.runInNewContext(slice(wb, '  /* 创作「作品」屏组装', '  /* 趋势解读动效')
    + '\nthis.__api={renderStudio,learnKindLabel,libBtnsHtml,topicCardHtml};', sb);
  return sb.__api;
}

ok('作品屏三语渲染：周历/当天明细/选题卡/资料库卡', () => {
  for (const lg of ['zh', 'en', 'ja']) {
    const html = studioSandbox(lg).renderStudio();
    for (const frag of ['xwb-studio-week', 'data-act="learn-day"', 'aria-current="date"',
      'xwb-learn-detail', 'data-act="learn-history"', 'xwb-topic-card', 'xwb-topic-gallery',
      'xwb-topic-pager', '1 / 4', 'data-act="topic-gallery-open"', 'data-act="lib-write"',
      'data-act="lib-link"', 'data-act="adopt-record"', 'data-act="lib-remove"',
      'xwbLibQuery', 'xwbLinkUrl', 'xwbLibNew', '选题&lt;一&gt;', '正文一 &amp; 内容'])
      assert.ok(html.includes(frag), lg + ' ' + frag);
  }
  const zh = studioSandbox('zh').renderStudio();
  for (const frag of ['学习日历', '当天明细', '加入选题 · ', '开始写', '关联发帖', '记录采纳',
    '01:15', 'GIF', '未知作者', '选题库 2', '草稿箱 1'])
    assert.ok(zh.includes(frag), '中文 ' + frag);
  assert.ok(zh.includes('data-v="work" aria-pressed="false">已发布</button>'), '已发布无计数徽章');
});

ok('作品屏状态：全部记录/暂停/空态/搜索空/锁定空态/草稿行两段移除', () => {
  const hist = studioSandbox('zh', { learnHistoryOpen: true, resetArm: true }).renderStudio();
  for (const frag of ['xwb-learn-detail all', '学习记录 2', '少看 · ', '返回当天',
    '只清除学习记录', '确认重置', 'data-act="learn-forget"'])
    assert.ok(hist.includes(frag), '全部记录 ' + frag);
  const paused = studioSandbox('en', { studioLib: C.normalizeLibrary({ paused: true }) }).renderStudio();
  assert.ok(paused.includes('>Resume</button>') && paused.includes('No activity yet'));
  const empty = studioSandbox('zh', { studioLib: C.normalizeLibrary(null), studioKind: 'draft' }).renderStudio();
  assert.ok(empty.includes('xwb-studio-empty') && !empty.includes('xwbLibQuery'), '无条目不显搜索框');
  const query = studioSandbox('zh', { studioQuery: '不存在的词' }).renderStudio();
  assert.ok(query.includes('没找到匹配的内容') && query.includes('xwbLibQuery'), '搜空仍可改词');
  const locked = studioSandbox('zh', { studioLib: C.normalizeLibrary(null), studioKind: 'work',
    isAnalyticsLocked: () => true }).renderStudio();
  assert.ok(locked.includes('开通 X 蓝V'));
  const draft = studioSandbox('zh', { studioKind: 'draft', libRemoveArm: 'd1' }).renderStudio();
  assert.ok(draft.includes('xwb-librow') && draft.includes('继续写') && draft.includes('确认移除'));
  const api = studioSandbox('en');
  assert.strictEqual(api.learnKindLabel('save'), 'Added to Topics');
  assert.strictEqual(api.learnKindLabel('weird'), 'weird');
});

/* ---- content 热榜拖拽/拉伸/贴边切片真执行 ---- */
function fakeEl(rect) {
  return {
    _ls: {}, style: {}, dataset: {}, hidden: false,
    classList: { _s: new Set(),
      add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); },
      toggle(c, f) { if (f) this._s.add(c); else this._s.delete(c); },
      contains(c) { return this._s.has(c); } },
    addEventListener(t, f) { (this._ls[t] = this._ls[t] || []).push(f); },
    removeEventListener() {},
    setAttribute() {}, getAttribute() { return null; },
    getBoundingClientRect() { return rect; },
    setPointerCapture() {}, releasePointerCapture() {},
    closest() { return null; }, matches() { return false; },
    querySelector() { return null; }, querySelectorAll() { return []; },
    fire(t, e) { (this._ls[t] || []).slice().forEach((f) => f(e)); },
  };
}
function rankSandbox() {
  const log = [];
  const rect = { left: 700, top: 100, right: 980, bottom: 440, width: 280, height: 340 };
  const hd = fakeEl(rect); hd.offsetHeight = 34;
  const handles = ['l', 'r', 't', 'b'].map((d) => { const h = fakeEl(rect); h.dataset.rsz = d; return h; });
  const wrap = fakeEl(rect);
  wrap.querySelector = (s) => (s === '.hd' ? hd : null);
  wrap.querySelectorAll = (s) => (s === '.rsz' ? handles : []);
  const doc = fakeEl(rect), win = fakeEl(rect);
  win.innerWidth = 1200; win.innerHeight = 800;
  const sb = {
    console, Date: fixedDate, window: win, document: doc,
    rankWrap: wrap, rankHost: fakeEl(rect), rankListEl: fakeEl(rect), rankSetEl: null,
    rankResize: null, rankResizeBlur: null, rankDragBlur: null, rankDragRaf: 0,
    rankCloseT: null, rankDock: null, rankDockOpen: false, rankDockPinned: false,
    rankDragging: false, rankExpanded: null, rankLink: null, rankLastPt: null,
    rankGlobalBound: false, rankStale: false, dragClickSuppressUntil: 0,
    S: { rankW: 280, rankH: 340, rankEdgeHide: true },
    SET: { saveSettings: (o) => log.push(['save', o]) },
    RANK_PEEK: 18, RANK_SNAP: 14, RANK_PIN_PT: 6,
    clampRankX: (l) => Math.max(8, Math.min(l, 912)),
    clampRankY: (t) => Math.max(8, Math.min(t, 452)),
    placeRank: (l, t) => log.push(['place', Math.round(l), Math.round(t)]),
    applyRankSize: () => log.push(['size']),
    applyRankLayout: () => log.push(['layout']),
    positionRankSettings: () => log.push(['posSet']),
    scheduleRankLink: () => log.push(['link']),
    hideHeatTip: () => log.push(['hideHeat']), hideBadgeTip: () => log.push(['hideBadge']),
    hideRankSettings: (f) => log.push(['hideSet', !!f]),
    clearRankLink: () => log.push(['clearLink']),
    dockRank: (e) => log.push(['dock', e]),
    setRankDockOpen: (o) => log.push(['dockOpen', o]),
    saveRankPos: () => log.push(['savePos']),
    rankDockOpenPos: () => ({ left: 920, top: 100 }),
    renderRank: () => log.push(['render']),
    requestAnimationFrame: (f) => { f(); return 1; },
    cancelAnimationFrame: () => {},
    setTimeout: (f) => { sb.__timer = f; return 7; },
    clearTimeout: () => {},
  };
  const code = slice(ct, '  /* 热榜拖拽/拉伸/贴边纯判定', '  /* 贴边模型')
    + slice(ct, '  // 拖动移动 + 贴边吸附', '  /* 贴边开关按钮');
  vm.runInNewContext(code
    + '\nthis.__api={rankPointerStartOk,rankResizeDims,rankClickOk,rankKeyOk,rankEscAction,'
    + 'installRankResize,installRankDrag,snapEdgeAt,bindRankGlobal};', sb);
  return { sb, log, hd, handles, wrap, doc, win };
}
const ev = (o) => Object.assign({ button: 0, isPrimary: true, isTrusted: true, pointerId: 1,
  clientX: 0, clientY: 0, buttons: 1, target: fakeEl({}),
  preventDefault() {}, stopPropagation() {} }, o || {});

ok('热榜纯判定：指针/拉伸尺寸/点击/键盘/Esc 分层', () => {
  const { sb } = rankSandbox();
  const api = sb.__api;
  assert.strictEqual(api.rankPointerStartOk(ev({})), true);
  assert.strictEqual(api.rankPointerStartOk(ev({ button: 2 })), false);
  assert.strictEqual(api.rankPointerStartOk(ev({ isPrimary: false })), false);
  assert.strictEqual(api.rankPointerStartOk(ev({ isTrusted: false })), false);
  const st = { rect: { left: 700, top: 100, right: 980, bottom: 440 }, w0: 280, h0: 340 };
  assert.deepStrictEqual({ ...api.rankResizeDims('r', ev({ clientX: 1100 }), st, 800) }, { w: 400, h: 340 });
  assert.deepStrictEqual({ ...api.rankResizeDims('r', ev({ clientX: 2000 }), st, 800) }, { w: 560, h: 340 });
  assert.deepStrictEqual({ ...api.rankResizeDims('l', ev({ clientX: 100 }), st, 800) }, { w: 560, h: 340 });
  assert.deepStrictEqual({ ...api.rankResizeDims('l', ev({ clientX: 600 }), st, 800) }, { w: 380, h: 340 });
  assert.deepStrictEqual({ ...api.rankResizeDims('t', ev({ clientY: 20 }), st, 800) }, { w: 280, h: 420 });
  assert.deepStrictEqual({ ...api.rankResizeDims('b', ev({ clientY: 900 }), st, 800) }, { w: 280, h: 692 });
  assert.deepStrictEqual({ ...api.rankResizeDims('b', ev({ clientY: 150 }), st, 800) }, { w: 280, h: 170 });
  assert.strictEqual(api.rankClickOk(ev({ detail: 1 }), NOW + 350, NOW), false);
  assert.strictEqual(api.rankClickOk(ev({ detail: 0 }), NOW + 350, NOW), true);
  assert.strictEqual(api.rankClickOk(ev({ detail: 1, isTrusted: false }), 0, NOW), false);
  assert.strictEqual(api.rankKeyOk(ev({ key: 'Enter' })), true);
  assert.strictEqual(api.rankKeyOk(ev({ key: ' ', repeat: true })), false);
  assert.strictEqual(api.rankKeyOk(ev({ key: 'Enter', isComposing: true })), false);
  assert.strictEqual(api.rankKeyOk(ev({ key: 'a' })), false);
  assert.strictEqual(api.rankEscAction(true, true), 'settings');
  assert.strictEqual(api.rankEscAction(false, true), 'link');
  assert.strictEqual(api.rankEscAction(false, false), '');
});

ok('热榜拉伸真执行：四向夹取/第二指不抢/blur 与无按键收尾落盘', () => {
  const r = rankSandbox();
  r.sb.__api.installRankResize();
  const [hl, hr, ht, hb] = r.handles;
  hr.fire('pointerdown', ev({ clientX: 980, clientY: 200, target: hr }));
  hr.fire('pointermove', ev({ clientX: 1100, clientY: 200 }));
  hr.fire('pointermove', ev({ clientX: 1100, clientY: 200, pointerId: 2 }));
  hr.fire('pointermove', ev({ clientX: 1100, clientY: 200, isTrusted: false }));
  hr.fire('pointerup', ev({ clientX: 1100, clientY: 200 }));
  hl.fire('pointerdown', ev({ clientX: 700, clientY: 200, target: hl }));
  hl.fire('pointermove', ev({ clientX: 600, clientY: 200 }));
  r.win.fire('blur', ev({}));
  ht.fire('pointerdown', ev({ clientX: 800, clientY: 100, target: ht }));
  ht.fire('pointermove', ev({ clientX: 800, clientY: 20 }));
  ht.fire('pointermove', ev({ clientX: 800, clientY: 20, buttons: 0 }));
  hb.fire('pointerdown', ev({ clientX: 800, clientY: 440, target: hb, isTrusted: false }));
  const saves = r.log.filter((x) => x[0] === 'save').map((x) => [x[1].rankW, x[1].rankH]);
  assert.deepStrictEqual(saves, [[400, 340], [380, 340], [280, 420]]);
  assert.ok(r.log.some((x) => x[0] === 'place' && x[1] === 600 && x[2] === 100), 'l 拉左缘停 right-w');
  assert.strictEqual(r.sb.dragClickSuppressUntil, NOW + 350);
  assert.strictEqual(r.wrap.classList.contains('resizing'), false);
});

ok('热榜拖拽真执行：3px 阈值/起拖收卡/贴边/未动恢复/blur 收尾', () => {
  const r = rankSandbox();
  r.sb.__api.installRankDrag();
  r.hd.fire('pointerdown', ev({ clientX: 800, clientY: 110, target: r.hd }));
  r.hd.fire('pointermove', ev({ clientX: 802, clientY: 111 }));
  assert.strictEqual(r.log.length, 0, '阈值内不动');
  r.hd.fire('pointermove', ev({ clientX: 850, clientY: 160 }));
  r.hd.fire('pointerup', ev({ clientX: 850, clientY: 160 }));
  assert.deepStrictEqual(r.log.slice(0, 2), [['hideHeat'], ['hideBadge']]);
  assert.ok(r.log.some((x) => x[0] === 'savePos'));
  r.hd.fire('pointerdown', ev({ clientX: 800, clientY: 110, target: r.hd }));
  r.hd.fire('pointermove', ev({ clientX: 1195, clientY: 110 }));
  r.hd.fire('pointerup', ev({ clientX: 1195, clientY: 110 }));
  assert.ok(r.log.some((x) => x[0] === 'dock' && x[1] === 'right'), '拖到右缘贴边');
  r.sb.rankDock = 'right'; r.sb.rankDockOpen = true;
  const before = r.log.length;
  r.hd.fire('pointerdown', ev({ clientX: 1000, clientY: 110, target: r.hd }));
  r.hd.fire('pointerup', ev({ clientX: 1000, clientY: 110 }));
  assert.deepStrictEqual(r.log.slice(before), [['place', 920, 100], ['dock', 'right'], ['dockOpen', true]],
    '未动恢复贴边展开');
  const snap = r.sb.__api.snapEdgeAt;
  assert.strictEqual(snap(600, 400, { left: 700, top: 100, right: 980, bottom: 440 }), null);
  assert.strictEqual(snap(3, 400, { left: 700, top: 100, right: 980, bottom: 440 }), 'left');
  assert.strictEqual(snap(NaN, NaN, { left: 10, top: 100, right: 290, bottom: 440 }), 'left');
});

ok('热榜全局真执行：悬停展开/移开收起/外点关设置/Esc 分层', () => {
  const r = rankSandbox();
  r.sb.__api.bindRankGlobal();
  r.sb.rankDock = 'right';
  r.wrap.fire('mouseenter', ev({ buttons: 0 }));
  r.wrap.fire('mouseenter', ev({ buttons: 1 }));
  r.sb.rankDockOpen = true;
  r.wrap.fire('mouseleave', ev({ buttons: 0 }));
  if (r.sb.__timer) r.sb.__timer();
  r.sb.rankSetEl = fakeEl({}); r.sb.rankSetEl.hidden = false;
  r.doc.fire('pointerdown', ev({ composedPath: () => [] }));
  r.doc.fire('keydown', ev({ key: 'Escape', composedPath: () => [] }));
  r.sb.rankLink = { id: '9' };
  r.doc.fire('keydown', ev({ key: 'Escape', composedPath: () => [] }));
  r.doc.fire('keydown', ev({ key: 'Escape', isComposing: true, composedPath: () => [] }));
  assert.deepStrictEqual(r.log, [['dockOpen', true], ['dockOpen', false], ['dockOpen', false],
    ['hideSet', false], ['hideSet', true], ['hideSet', true]]);
});

ok('本批段落商店版出处注释已清', () => {
  const worksSeg = slice(wb, '  /* 创作「作品」屏组装', '  function renderStudio() {');
  assert.ok(!worksSeg.includes('商店版') && !worksSeg.includes('原版') && !worksSeg.includes('移植'),
    '作品屏组装段出处注释清零');
  const rankSeg = slice(ct, '  /* 热榜拖拽/拉伸/贴边纯判定', '  /* 贴边开关按钮');
  assert.ok(!rankSeg.includes('商店版'), '热榜拖拽组出处注释清零');
  const guardSeg = slice(ct, "    rankWrap.addEventListener('click'", '    installRankDrag();');
  assert.ok(!guardSeg.includes('商店版'), '热榜点击/键盘守卫段出处注释清零');
});

console.log('e-class-batch10 ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
