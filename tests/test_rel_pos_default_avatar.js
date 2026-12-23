'use strict';
/* 互关标记「标记位置」默认值改「头像上方」（Stone 2026-12-22 截图定规）。
 * 口径：新用户默认 avatar；无 relPosV 标记的存量（含已存「名字后面」name）
 * 一次性迁 avatar 并写 relPosV=2；迁移后用户再改回 name 必须尊重、只迁一次
 * （同 settings.js posV/heatV/tzV 一次性迁移口径）。设置页/弹窗选中态都由
 * getSettings→normSettings 驱动，迁移后自动显示「头像上方」选中。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.strictEqual(a, b, m); n++; };

/* ---- 加载 settings.js（同 test_align_0129_round9c 沙箱口径） ---- */
const clone = (v) => JSON.parse(JSON.stringify(v));
const store = {};
const sandbox = { console, setTimeout: () => 0, clearTimeout, URL };
sandbox.window = sandbox; sandbox.globalThis = sandbox;
sandbox.document = { documentElement: null, visibilityState: 'visible', addEventListener() {} };
sandbox.location = { pathname: '/' };
sandbox.chrome = {
  runtime: {},
  storage: {
    local: {
      get(keys, cb) { const r = {}; (Array.isArray(keys) ? keys : [keys]).forEach((k) => { if (k in store) r[k] = clone(store[k]); }); if (cb) cb(r); },
      set(obj, cb) { Object.assign(store, clone(obj)); if (cb) cb(); },
    },
    onChanged: { addListener() {} },
  },
};
vm.createContext(sandbox);
vm.runInContext(read('src/settings.js'), sandbox);
const S = sandbox.XAM.settings;

/* ---- 默认值 ---- */
eq(S.DEFAULTS.relPos, 'avatar', 'DEFAULTS 标记位置默认头像上方');
eq(S.DEFAULTS.relPosV, 2, 'DEFAULTS 带 relPosV=2 迁移标记');
for (const raw of [null, undefined, {}, 'junk', 42, [1]]) {
  const s = S.normSettings(raw);
  eq(s.relPos, 'avatar', '无存量/脏存量默认头像上方: ' + JSON.stringify(raw));
  eq(s.relPosV, 2, '规范化后写 relPosV=2');
}

/* ---- 一次性迁移：存量已存「名字后面」升级后变「头像上方」 ---- */
const legacy = S.normSettings({ relPos: 'name' });
eq(legacy.relPos, 'avatar', '存量 name（无标记）一次性迁 avatar');
eq(legacy.relPosV, 2, '迁移后写 relPosV=2');
eq(S.normSettings({ relPos: 'avatar' }).relPos, 'avatar', '存量 avatar 保持');
eq(S.normSettings({ relPos: 'name', relPosV: 1 }).relPos, 'avatar', 'relPosV<2 仍迁移');
eq(S.normSettings({ relPos: 'name', relPosV: [2] }).relPos, 'avatar', '数组 relPosV 不冒充标记（同 strictNum 口径）');

/* ---- 只迁一次：迁移后用户改回「名字后面」必须尊重 ---- */
eq(S.normSettings({ relPos: 'name', relPosV: 2 }).relPos, 'name', 'relPosV=2 后手选 name 尊重、不再覆盖');
eq(S.normSettings({ relPos: 'name', relPosV: '2' }).relPos, 'name', '数字串 relPosV=2 同认（同 posV/heatV）');
const roundTrip = S.normSettings({ relPos: 'name' }); // 先迁移
roundTrip.relPos = 'name';                            // 用户再改回
eq(S.normSettings(roundTrip).relPos, 'name', '迁移→改回→再规范化仍 name（只跑一次）');
eq(S.normSettings({ relPos: 'junk', relPosV: 2 }).relPos, 'avatar', '脏值回默认 avatar');

/* ---- saveSettings 落盘：迁移标记持久化，之后手选 name 不被冲掉 ---- */
store[S.SET_KEY] = { relPos: 'name' }; // Stone 本人存量：已存名字后面、无标记
let got = null;
S.getSettings((s) => { got = s; });
eq(got.relPos, 'avatar', 'getSettings 读存量即迁头像上方（设置页/弹窗选中态同步）');
S.saveSettings({ relEnabled: true }, () => {}); // 任意一次保存把迁移落盘
eq(store[S.SET_KEY].relPos, 'avatar', '保存后落盘 avatar');
eq(store[S.SET_KEY].relPosV, 2, '保存后落盘 relPosV=2');
S.saveSettings({ relPos: 'name' }, () => {}); // 用户之后改回名字后面
eq(store[S.SET_KEY].relPos, 'name', '改回 name 落盘');
S.getSettings((s) => { got = s; });
eq(got.relPos, 'name', '改回后重读仍 name，迁移不再覆盖');

/* ---- 兜底默认值与选中态接线（源码锁定，防漂移回 name） ---- */
ok(read('src/content.js').includes("relPos: 'avatar'"), 'content.js 无 settings 时兜底头像上方');
ok(read('src/popup.js').includes("renderPos(s.relPos || 'avatar')"), 'popup 选中态兜底头像上方');
ok(read('src/popup.js').includes("b.classList.toggle('on', b.dataset.v === v)"), 'popup 选中态按 relPos 渲染');
ok(read('src/options.js').includes("b.classList.toggle('on', b.dataset.v === s.relPos)"), 'options 选中态按 relPos 渲染');
for (const f of ['src/settings.js', 'src/content.js', 'src/popup.js', 'src/options.js']) {
  ok(!/relPos:\s*'name'|\|\|\s*'name'/.test(read(f)), f + ' 无名字后面默认值残留');
}

console.log('test_rel_pos_default_avatar: ' + n + ' passed, 0 failed');
