/* E 类切除第十一批回归：workbench 创作技能屏/写作偏好屏/分身选择器组与
 * content 动态速览面板拖拽/拉伸组自有重写后口径不变。两段均用源码切片
 * 真执行，不是静态扫描。 */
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

function libOf(extra) {
  return C.normalizeLibrary(Object.assign({
    topic: [{ id: 't1', title: '选题', text: '正文', authorHandle: 'Alice',
      url: 'https://x.com/Alice/status/111', views: 10, at: NOW - 3600000 }],
    draft: [{ id: 'd1', title: '草稿', text: '草稿正文', at: NOW - 1800000 }],
    signals: [{ id: 's1', kind: 'save', text: '加入了选题', at: NOW - 3000000 }],
    skills: ['hook', 'custom-skill-x'], paused: false,
    profile: { audience: '新手', tone: '', method: '', extra: '忌空话' },
    personas: [{ name: '命名甲', look: 'cloud' }],
    skillPack: { name: '导入包', keys: ['k1', 'k2'], selected: ['原文行一'], article: true, quote: false, disabled: false },
  }, extra || {}));
}
function studioSandbox(lg, extra) {
  const sb = Object.assign({
    esc, C, lang: () => lg, t: (s) => s,
    L3: (zh, en, ja) => (lg === 'en' ? en : lg === 'ja' ? ja : zh),
    ic: (n) => '<i data-ic="' + n + '"></i>',
    Sprite: { draftSpirit: () => '<svg data-draft></svg>', SCHOLAR_MASCOT_SVG: '<svg data-scholar></svg>' },
    SKILL_COVER_SVG: '<svg data-cover></svg>',
    benchmarks: [{ handle: 'Bob', name: '博主乙', avatar: 'https://pbs.twimg.com/b.jpg' }],
    voiceSel: null, activePersona: null, personaLookSel: 'cloud',
    studioLib: libOf(), studioKind: 'topic', studioQuery: '', studioDay: '',
    learnHistoryOpen: false, resetArm: false, libRemoveArm: '', studioScreen: 'skills',
    voicePickerOpen: true, myPosts: [], earnings: {}, isAnalyticsLocked: () => false,
    thumbUrl: (u) => u + '?thumb', studioDraftInputs: {}, articleWorkId: 'x',
    skillPreview: null, wbAiBusy: false, skillPackRemoveArm: false, skillImportMsg: '',
    articleOut: '', articleProposalText: '', compareOut: null, contrastOut: '',
    renderArticleMedia: () => '<div data-media></div>',
    voiceLookLabel: (lk) => lk.id, Date: fixedDate, console,
  }, extra || {});
  vm.runInNewContext(slice(wb, '  /* 创作「作品」屏组装', '  /* 趋势解读动效')
    + '\nthis.__api={renderStudio,studioSkillChipsHtml,voiceRowHtml,voiceMenuHtml,studioHeadHtml,'
    + 'studioProfileHtml,skillPreviewHtml,studioSkillsHtml,studioProfileFullHtml};', sb);
  return sb.__api;
}
const preview = { title: '预览包', candidates: ['hook', 'new-skill'], selectedLines: ['写法一'],
  lines: ['写法一', '写法二'],
  parsed: { excerpt: '摘录<文>', summary: '摘要', reviewed: false, quote: true, article: true } };

ok('技能屏三语渲染：选择器/技能架/当前技能/写文章/对比试写', () => {
  for (const lg of ['zh', 'en', 'ja']) {
    const html = studioSandbox(lg).renderStudio();
    for (const frag of ['xwb-voice-menu', 'data-act="studio-voice-add"', 'data-act="studio-voice-creator"',
      'xwb-voice-chosen', 'aria-controls="xwbVoiceMenu"', 'data-v="skills" aria-pressed="true"',
      'xwb-skill-shelf', 'data-act="skill-bundle"', 'data-act="skill-zip-btn"', 'xwb-skill-current',
      'data-act="skill-pack-disable"', 'data-act="skill-pack-uninstall"', 'xwbSkillImport', 'xwbSkillFile',
      'xwbArticleTopic', 'maxlength="500"', 'xwbArticleMaterial', 'maxlength="24000"',
      'data-act="article-run"', 'xwbCompareTopic', 'maxlength="120"', 'data-act="compare-run"',
      'custom-skill-x'])
      assert.ok(html.includes(frag), lg + ' ' + frag);
  }
  const zh = studioSandbox('zh').renderStudio();
  for (const frag of ['我的分身', '对标博主', '博主乙', '装配技能 · 已装配 2', '精选技能', '免费',
    '导入包', '原文行一', '1 篇草稿'])
    assert.ok(zh.includes(frag), '中文 ' + frag);
});

ok('写作偏好屏三语渲染：分身设定/对照洞察/命名分身/学习开关', () => {
  for (const lg of ['zh', 'en', 'ja']) {
    const html = studioSandbox(lg, { studioScreen: 'profile', resetArm: true, contrastOut: '对照结果' }).renderStudio();
    for (const frag of ['xwbProfileCard', 'xwbProfAudience', 'xwbProfTone', 'xwbProfMethod',
      'xwbProfExtra', 'xwb-prof-active', 'data-act="profile-save"', 'data-act="contrast-run"',
      'xwb-lookrow', 'xwbPersonaName', 'data-act="persona-save-named"', 'data-act="persona-apply"',
      'data-act="learn-pause"', 'data-act="learn-reset"', '对照结果', '命名甲'])
      assert.ok(html.includes(frag), lg + ' ' + frag);
  }
  const bare = studioSandbox('zh', { studioLib: C.normalizeLibrary(null), benchmarks: [],
    voicePickerOpen: false, studioScreen: 'profile' }).renderStudio();
  assert.ok(!bare.includes('xwb-voice-menu') && !bare.includes('xwb-prof-active'), '关选择器/无设定不显菜单与已生效');
  assert.ok(bare.includes('<details class="xwb-prof-extra" open>'), '无三字段补充偏好默认展开');
});

ok('装配预览/busy/停用包状态：二次分类/原文行/busy 禁用/两段卸载', () => {
  const pv = studioSandbox('zh', { skillPreview: preview }).renderStudio();
  for (const frag of ['xwb-skill-preview', '将新增', '查看将发送的文字', '摘录&lt;文&gt;',
    'data-act="skill-analyze"', '生效范围', '选择要保留的原文写法', 'data-act="skill-line"',
    '确认替换', 'data-act="skill-confirm"', 'data-act="skill-preview-cancel"'])
    assert.ok(pv.includes(frag), '预览 ' + frag);
  const busy = studioSandbox('en', { wbAiBusy: true,
    skillPreview: Object.assign({}, preview, { parsed: Object.assign({}, preview.parsed, { reviewed: true }) }),
    compareOut: { a: 'A版', b: 'B版' }, skillImportMsg: '导入提示', articleProposalText: '提案文',
    studioDraftInputs: { xwbArticleMaterial: '正文草稿', xwbCompareTopic: '选题乙' } }).renderStudio();
  for (const frag of ['Analyzed', 'data-act="compare-save" data-v="a"', 'data-act="article-apply"',
    'aria-busy="true"'])
    assert.ok(busy.includes(frag), 'busy ' + frag);
  const dis = studioSandbox('zh', { skillPackRemoveArm: true,
    studioLib: libOf({ skillPack: { name: '停用包', keys: [], selected: [], disabled: true } }) }).renderStudio();
  assert.ok(dis.includes('装配技能 · 已停用') && dis.includes('确认卸载') && dis.includes('已停用'),
    '停用包头部/行标/两段卸载');
});

/* ---- content 动态速览面板拖拽/拉伸切片真执行 ---- */
function panelSandbox() {
  const start = ct.indexOf('function makePanelChrome(cfg)');
  let depth = 0, end = -1;
  for (let j = ct.indexOf('{', start); j < ct.length; j++) {
    if (ct[j] === '{') depth++;
    else if (ct[j] === '}') { depth--; if (!depth) { end = j; break; } }
  }
  assert.ok(start >= 0 && end > start, 'makePanelChrome 可抽取');
  function fakeEl() {
    const map = new Map(), classes = new Set();
    const el = { dataset: {}, style: {}, focused: 0,
      classList: { add: (...c) => c.forEach((x) => classes.add(x)),
        remove: (...c) => c.forEach((x) => classes.delete(x)),
        toggle: (c, f) => { if (f) classes.add(c); else classes.delete(c); },
        contains: (c) => classes.has(c) },
      addEventListener(t, f) { if (!map.has(t)) map.set(t, []); map.get(t).push(f); },
      removeEventListener() {},
      fire(t, e) { (map.get(t) || []).slice().forEach((f) => f(e)); },
      setPointerCapture() {}, releasePointerCapture() {}, focus() { el.focused++; },
      matches: () => false, querySelector: () => null, querySelectorAll: () => [],
      contains: () => false, getRootNode: () => ({ activeElement: null }) };
    return el;
  }
  const win = fakeEl(); win.innerWidth = 1200; win.innerHeight = 800;
  const doc = fakeEl();
  const rect = { left: 700, top: 100, width: 308, height: 380, right: 1008, bottom: 480 };
  const wrap = fakeEl(); wrap.getBoundingClientRect = () => ({ ...rect });
  const hd = fakeEl(), edgeBtn = fakeEl(), grip = fakeEl();
  grip.getBoundingClientRect = () => ({ left: rect.left - 24, top: rect.top + 10, width: 24, height: 38, right: rect.left, bottom: rect.top + 48 });
  grip.closest = () => grip;
  const handles = ['l', 'r', 't', 'b'].map((d) => { const h = fakeEl(); h.dataset.rsz = d; return h; });
  wrap.querySelector = (s) => (s === '.hd' ? hd : s === '[data-act="edge"]' ? edgeBtn : null);
  wrap.querySelectorAll = (s) => (s === '.rsz' ? handles : []);
  const host = fakeEl();
  Object.defineProperty(host.style, 'cssText', {
    get: () => host.__css || '',
    set: (v) => { host.__css = v;
      const ml = /left:(-?[\d.]+)px/.exec(v), mt = /top:(-?[\d.]+)px/.exec(v);
      if (ml) { rect.left = +ml[1]; rect.right = rect.left + rect.width; }
      if (mt) { rect.top = +mt[1]; rect.bottom = rect.top + rect.height; } },
  });
  const log = [];
  let free = null, edge = null, W = 306, H = 380;
  const timers = [];
  const rST = global.setTimeout, rCT = global.clearTimeout;
  global.setTimeout = (f) => { timers.push(f); return timers.length; };
  global.clearTimeout = () => {};
  const factory = new Function('window', 'document', 'hideHeatTip', 'hideBadgeTip',
    'requestAnimationFrame', 'cancelAnimationFrame',
    'let dragClickSuppressUntil = 0; return (' + ct.slice(start, end + 1) + ');');
  const make = factory(win, doc, () => log.push('hideHeat'), () => log.push('hideBadge'),
    (cb) => { cb(); return 1; }, () => {});
  const chrome = make({ host: () => host, wrap: () => wrap, grip: () => grip, baseCss: '',
    peek: 34, snap: 14, pinPt: 8, minW: 260, maxW: 560, minH: 180, edgeEnabled: () => true,
    freeGet: () => free, freeSet: (p) => { free = p; },
    edgeGet: () => edge, edgeSet: (e) => { edge = e; },
    savePos: (f, e) => log.push(['savePos', f, e]), saveWH: () => log.push(['saveWH', W, H]),
    getW: () => W, getH: () => H,
    setWH: (w, h) => { W = w; H = h; rect.width = w; rect.height = h;
      rect.right = rect.left + w; rect.bottom = rect.top + h; log.push(['setWH', w, h]); },
    applySize: () => {}, cornerCss: () => '', defaultPos: () => ({ left: 700, top: 100 }),
    onDockChange: () => log.push('dockChange') });
  chrome.installDrag(); chrome.installResize(); chrome.bind();
  return { chrome, log, rect, wrap, hd, grip, handles, win, doc, timers,
    get free() { return free; }, get edge() { return edge; },
    get W() { return W; }, get H() { return H; },
    restore() { global.setTimeout = rST; global.clearTimeout = rCT; } };
}
const pev = (x, y, extra) => Object.assign({ button: 0, isPrimary: true, isTrusted: true,
  pointerId: 1, buttons: 1, clientX: x, clientY: y, target: null,
  preventDefault() {}, stopPropagation() {} }, extra || {});

ok('面板拖拽真执行：3px 阈值/起拖收卡/第二指不抢/松手落盘/取消恢复', () => {
  const r = panelSandbox();
  try {
    r.hd.fire('pointerdown', pev(800, 110, { target: r.hd }));
    r.hd.fire('pointermove', pev(802, 111));
    assert.strictEqual(r.rect.left, 700, '阈值内不动');
    r.hd.fire('pointermove', pev(850, 160));
    r.hd.fire('pointermove', pev(900, 200, { pointerId: 2 }));
    r.hd.fire('pointerup', pev(850, 160, { buttons: 0 }));
    while (r.timers.length) r.timers.shift()();
    assert.deepStrictEqual(r.log.slice(0, 2), ['hideHeat', 'hideBadge'], '起拖收悬浮卡');
    assert.ok(r.free && r.free.left === 750 && r.free.top === 150, '松手落盘自由位');
    r.hd.fire('pointerdown', pev(800, 160, { target: r.hd, isTrusted: false }));
    r.hd.fire('pointermove', pev(900, 300));
    assert.strictEqual(r.rect.left, 750, '合成 pointerdown 不拖');
    r.hd.fire('pointerdown', pev(800, 160, { target: r.hd }));
    r.hd.fire('pointermove', pev(700, 260));
    r.hd.fire('pointercancel', pev(700, 260, { type: 'pointercancel', buttons: 0 }));
    assert.strictEqual(r.rect.left, 750, 'pointercancel 恢复起拖位');
    assert.strictEqual(r.free.left, 750, '取消不落盘半路位');
  } finally { r.chrome.destroy(); r.restore(); }
});

ok('面板拉伸真执行：四向夹取/收起守卫/blur 落盘/手柄方向键', () => {
  const r = panelSandbox();
  try {
    const [hl, hr, ht, hb] = r.handles;
    hr.fire('pointerdown', pev(r.rect.right, 200, { target: hr }));
    hr.fire('pointermove', pev(r.rect.right + 100, 200, { target: hr }));
    hr.fire('pointerup', pev(r.rect.right, 200, { target: hr, buttons: 0 }));
    assert.strictEqual(r.W, 408, '右拉加宽');
    hb.fire('pointerdown', pev(800, r.rect.bottom, { target: hb }));
    hb.fire('pointermove', pev(800, 900, { target: hb }));
    r.win.fire('blur', { isTrusted: true });
    assert.strictEqual(r.H, 692, '下拉夹到屏内并 blur 落盘');
    assert.ok(r.log.some((x) => x[0] === 'saveWH'), 'blur 落盘尺寸');
    hl.fire('pointerdown', pev(r.rect.left, 200, { target: hl }));
    hl.fire('pointermove', pev(r.rect.left - 500, 200, { target: hl }));
    hl.fire('pointerup', pev(r.rect.left, 200, { target: hl, buttons: 0 }));
    assert.strictEqual(r.W, 560, '左拉夹到 maxW');
    r.wrap.classList.add('collapsed');
    const hBefore = r.H;
    ht.fire('pointerdown', pev(800, r.rect.top, { target: ht }));
    ht.fire('pointermove', pev(800, 20, { target: ht }));
    assert.strictEqual(r.H, hBefore, '收起态上下拉伸不毁记忆高');
    r.wrap.classList.remove('collapsed');
    const leftBefore = r.rect.left;
    r.grip.fire('keydown', { key: 'ArrowRight', isTrusted: true, preventDefault() {}, stopPropagation() {} });
    while (r.timers.length) r.timers.shift()();
    assert.strictEqual(r.rect.left, leftBefore + 16, '手柄方向键 16px');
  } finally { r.chrome.destroy(); r.restore(); }
});

ok('面板贴边悬停真执行：悬停展开/拖拽中不展开/移开收起/外点收回', () => {
  const r = panelSandbox();
  try {
    r.chrome.dock('right');
    r.wrap.fire('mouseenter', { isTrusted: true, buttons: 1 });
    assert.strictEqual(r.chrome.state.open, false, '拖拽中悬停不展开');
    r.wrap.fire('mouseenter', { isTrusted: true, buttons: 0 });
    assert.strictEqual(r.chrome.state.open, true, '悬停展开');
    r.wrap.fire('mouseleave', { isTrusted: true });
    while (r.timers.length) r.timers.shift()();
    assert.strictEqual(r.chrome.state.open, false, '移开收起');
    r.wrap.fire('mouseenter', { isTrusted: true, buttons: 0 });
    r.doc.fire('pointerdown', { isTrusted: true, composedPath: () => [] });
    assert.strictEqual(r.chrome.state.open, false, '外点收回');
    assert.strictEqual(r.chrome.state.dock, 'right', '仍贴边');
  } finally { r.chrome.destroy(); r.restore(); }
});

ok('本批段落商店版出处注释已清', () => {
  const studioSeg = slice(wb, '  /* 创作技能屏/写作偏好屏/分身选择器组装', '  function renderStudio() {');
  assert.ok(!studioSeg.includes('商店版') && !studioSeg.includes('原版') && !studioSeg.includes('studio-view'),
    '技能/偏好/选择器组装段出处注释清零');
  const panelSeg = slice(ct, '    /* 动态速览面板拖拽/拉伸纯判定', '    // 面板拆除');
  assert.ok(!panelSeg.includes('商店版'), '面板拖拽组出处注释清零');
});

console.log('e-class-batch11 ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
