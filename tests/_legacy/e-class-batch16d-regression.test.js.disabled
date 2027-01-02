/* E 类切除第十六批追加轨 D 回归：自定义上传 SVG 皮肤。
 * core 净化器恶意样本全覆盖 + register/setSkin/skinSvg img 隔离渲染 +
 * 分层变体派生/无分层降级 + settings 新键往返 + 三表面 UI 槽接线。
 * 默认 robot-v2 小机器人，五款内置行为不变（16a 覆盖，第十九批轨H 精简）。 */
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
const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const C = require('../src/ai-sprite-core.js');
const WB = src('workbench.js');
const FRONT = src('ai-sprite-front.js');
const SPRITE_JS = src('ai-sprite.js');
const OPTIONS = src('options.js');
const wrap = (inner, attrs) => '<svg viewBox="0 0 120 120" ' + (attrs || '') + '>' + inner + '</svg>';
const CIRCLE = '<circle cx="60" cy="60" r="40" fill="#f97316"/>';
const clean = (s) => {
  const r = C.sanitizeCustomSvg(s);
  assert.ok(r.ok, '应通过净化: ' + (r.reason || ''));
  return r.svg;
};
const noBad = (svg, bads) => {
  const low = svg.toLowerCase();
  for (const b of bads) assert.ok(!low.includes(b.toLowerCase()), '净化后仍含 ' + b + ' :: ' + svg.slice(0, 300));
};

/* ---------- 净化器：拒绝类 ---------- */
test('净化拒绝：空/无 svg 根/无图形/超 200KB', () => {
  for (const bad of ['', '   ', null, undefined, 123]) {
    const r = C.sanitizeCustomSvg(bad);
    assert.ok(!r.ok && /为空/.test(r.reason), '空内容中文原因');
  }
  assert.ok(/未找到 <svg>/.test(C.sanitizeCustomSvg('<div><circle r="4"/></div>').reason));
  assert.ok(/没有可显示的图形/.test(C.sanitizeCustomSvg(wrap('<defs><linearGradient id="g"/></defs>')).reason));
  assert.ok(/没有可显示的图形/.test(C.sanitizeCustomSvg('<svg viewBox="0 0 10 10"/>').reason));
  assert.ok(/没有可显示的图形/.test(C.sanitizeCustomSvg(wrap('<script>alert(1)</script>')).reason), '只剩 script 无图形');
  const big = wrap('<!--' + 'x'.repeat(201 * 1024) + '-->' + CIRCLE);
  assert.ok(/200KB/.test(C.sanitizeCustomSvg(big).reason), '超 200KB 拒绝');
  const bigUtf8 = wrap('<text>' + '狐'.repeat(70 * 1024) + '</text>'); // 210KB UTF-8
  assert.ok(/200KB/.test(C.sanitizeCustomSvg(bigUtf8).reason), 'UTF-8 字节口径');
});

/* ---------- 净化器：恶意样本剥除 ---------- */
test('净化剥除：script 与 on* 事件属性（大小写/空白/斜杠变体）', () => {
  const svg = clean(wrap('<script>alert(1)</script>' + CIRCLE, 'onload="alert(2)"'));
  noBad(svg, ['script', 'onload', 'alert']);
  const svg2 = clean('<svg viewBox="0 0 120 120" ONLOAD = "x()"><circle cx="60" cy="60" r="40" OnError="y()" /onmouseover="z()"/></svg>');
  noBad(svg2, ['onload', 'onerror', 'onmouseover']);
  assert.ok(svg2.includes('<circle'), '图形保留');
});
test('净化剥除：foreignObject/iframe/object/embed/form 等非图形可执行元素整树删', () => {
  const inner = '<foreignObject><div xmlns="http://www.w3.org/1999/xhtml"><p>hi</p></div></foreignObject>'
    + '<iframe src="https://evil.example"></iframe><object data="x.swf"></object><embed src="x.swf">'
    + '<form action="https://evil.example"><input type="text"><button>go</button></form>'
    + '<audio src="a.mp3"></audio><video src="v.mp4"><source src="v.mp4"></video>'
    + '<handler>evil</handler><listener event="load"/>'
    + '<link rel="stylesheet" href="https://evil.example/a.css"><meta charset="utf-8"><base href="https://evil.example/">'
    + CIRCLE;
  const svg = clean(wrap(inner));
  noBad(svg, ['foreignobject', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'audio',
    'video', 'source', 'handler', 'listener', 'link', 'meta', 'base', 'evil.example']);
  assert.ok(svg.includes('<circle'), '图形保留');
});
test('净化剥除：DOCTYPE/ENTITY/处理指令/注释条件内容', () => {
  const svg = clean('<?xml version="1.0"?><?xml-stylesheet href="https://evil.example/a.css"?>'
    + '<!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>'
    + wrap('<!--[if IE]><script>alert(1)</script><![endif]--><text>&xxe;</text>' + CIRCLE));
  noBad(svg, ['doctype', 'entity', 'xml-stylesheet', 'evil.example', 'script', '/etc/passwd']);
  assert.ok(svg.includes('<circle'));
});
test('净化剥除：href 只留 #fragment（javascript:/实体编码/外部/data:text/html/vbscript:）', () => {
  const cases = [
    '<a href="javascript:alert(1)">' + CIRCLE + '</a>',
    '<a href="&#x6a;avascript:alert(1)">' + CIRCLE + '</a>',
    '<a href="&#106;avascript:alert(1)">' + CIRCLE + '</a>',
    '<a href="java&#x09;script:alert(1)">' + CIRCLE + '</a>',
    '<a xlink:href="https://evil.example/x">' + CIRCLE + '</a>',
    '<a href="data:text/html,<script>alert(1)</script>">' + CIRCLE + '</a>',
    '<a href="vbscript:msgbox(1)">' + CIRCLE + '</a>',
    '<use href="https://evil.example/sprite.svg#x"/>' + CIRCLE,
  ];
  for (const inner of cases) {
    const svg = clean(wrap(inner, 'xmlns:xlink="http://www.w3.org/1999/xlink"'));
    noBad(svg, ['javascript:', 'vbscript:', 'evil.example', 'data:text/html', 'href=']);
  }
  const ok = clean(wrap('<defs><path id="p" d="M0 0h10v10z"/></defs><use href="#p"/><a href="#frag">' + CIRCLE + '</a>'));
  assert.ok(ok.includes('href="#p"') && ok.includes('href="#frag"'), 'fragment 保留');
});
test('净化剥除：image 外链与 data:image/svg+xml 剥，data:image/png 内嵌保留', () => {
  const ext = clean(wrap('<image href="https://evil.example/x.png" width="10" height="10"/>' + CIRCLE));
  noBad(ext, ['evil.example']);
  const nested = clean(wrap('<image href="data:image/svg+xml;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==" width="10" height="10"/>' + CIRCLE));
  noBad(nested, ['data:image/svg']);
  const png = clean(wrap('<image href="data:image/png;base64,iVBORw0KGgo=" width="10" height="10"/>'));
  assert.ok(png.includes('data:image/png;base64,iVBORw0KGgo='), 'png 内嵌保留');
  assert.ok(!C.sanitizeCustomSvg(wrap('<image href="https://evil.example/x.png" width="10" height="10"/>')).ok,
    '只有外链 image 净化后无图形拒绝');
});
test('净化剥除：style 元素 @import/外链 url，style 属性危险声明', () => {
  const svg = clean(wrap('<style>@import url(https://evil.example/a.css); @import "https://evil.example/b.css";'
    + ' .a{fill:url(https://evil.example/p);stroke:red} .b{fill:url(#g)}</style>'
    + '<rect class="a" width="9" height="9" style="fill:url(https://evil.example/q);stroke:blue;behavior:url(x.htc)"/>'
    + '<rect width="8" height="8" style="width:expression(alert(1));fill:green"/>'));
  noBad(svg, ['@import', 'evil.example', 'expression', 'behavior']);
  assert.ok(svg.includes('stroke:red'), 'style 元素正常声明保留');
  assert.ok(svg.includes('fill:url(#g)'), 'fragment url 保留');
  assert.ok(svg.includes('stroke:blue') && svg.includes('fill:green'), 'style 属性正常声明保留');
});
test('净化剥除：SMIL 带 href/on*/危险 attributeName 整元素删，正常动画保留', () => {
  const svg = clean(wrap(CIRCLE
    + '<animate attributeName="href" values="javascript:alert(1)"/>'
    + '<set attributeName="xlink:href" to="https://evil.example"/>'
    + '<animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="2s" repeatCount="indefinite" onbegin="alert(1)"/>'
    + '<rect width="9" height="9"><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="2s" repeatCount="indefinite"/></rect>'));
  noBad(svg, ['javascript:', 'evil.example', 'onbegin']);
  assert.strictEqual((svg.match(/animateTransform/g) || []).length, 1, '只留正常 SMIL');
  assert.ok(svg.includes('attributeName="transform"'), '大小写敏感属性名规范');
});
test('净化保留：图形/渐变/clipPath/mask/defs/图层 id/class，viewBox 合成', () => {
  const svg = clean('<svg width="240" height="240"><defs>'
    + '<linearGradient id="g"><stop offset="0" stop-color="#f97316"/></linearGradient>'
    + '<clipPath id="cp"><circle cx="60" cy="60" r="50"/></clipPath>'
    + '<mask id="mk"><rect width="120" height="120" fill="#fff"/></mask></defs>'
    + '<g id="layer-character" class="hero"><circle cx="60" cy="60" r="40" fill="url(#g)" clip-path="url(#cp)" mask="url(#mk)"/></g></svg>');
  for (const keep of ['linearGradient', 'clipPath', 'mask', 'defs', 'id="layer-character"', 'class="hero"',
    'fill="url(#g)"', 'viewBox="0 0 240 240"', 'xmlns="http://www.w3.org/2000/svg"']) {
    assert.ok(svg.includes(keep), '保留 ' + keep + ' :: ' + svg.slice(0, 200));
  }
  const fillExt = clean(wrap('<rect width="9" height="9" fill="url(https://evil.example/p)"/>'));
  noBad(fillExt, ['evil.example', 'fill=']);
});

/* ---------- 注册 / 渲染隔离 ---------- */
const LAYERED = wrap('<g id="layer-shadow"><ellipse cx="62" cy="103" rx="28" ry="6" fill="#fed7aa"/></g>'
  + '<g id="layer-stars"><path d="M98 20l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="#f59e0b"/></g>'
  + '<g id="layer-character"><circle cx="62" cy="55" r="30" fill="#f97316"/>'
  + '<g id="eyes-default"><circle cx="50" cy="48" r="4"/><circle cx="74" cy="48" r="4"/></g>'
  + '<g id="mouth-default"><path d="M55 62q7 5 14 0" fill="none" stroke="#431407"/></g></g>');
const decodeImg = (img) => {
  assert.ok(img.startsWith('<img src="data:image/svg+xml;charset=utf-8,'), 'img data URI 隔离: ' + img.slice(0, 80));
  assert.ok(!img.includes('<svg'), '原文不内联');
  return decodeURIComponent(img.slice(img.indexOf(',') + 1, img.indexOf('" class=')));
};
test('注册/切换：custom 无图兜底默认 robot-v2，登记后 setSkin/skinSvg img 隔离', () => {
  C.registerCustomSkin('');
  assert.strictEqual(C.normalizeSkin('custom'), 'robot-v2', '无图 normalize 回默认');
  assert.strictEqual(C.setSkin('custom'), 'robot-v2');
  assert.strictEqual(C.DEFAULT_SKIN, 'robot-v2', '默认小机器人');
  assert.deepStrictEqual(C.SKINS.map((s) => s.id), ['fox', 'robot-v2', 'crown-ghost', 'lucky-cat', 'retro-tv'], 'SKINS 五款');
  assert.strictEqual(C.CUSTOM_SKIN_ID, 'custom');
  const r = C.registerCustomSkin(LAYERED.replace('</svg>', '<script>alert(1)</script></svg>'));
  assert.ok(r.ok && !r.svg.includes('script'), '登记存净化后文本');
  assert.ok(C.hasCustomSkin());
  assert.strictEqual(C.normalizeSkin('custom'), 'custom');
  assert.strictEqual(C.setSkin('custom'), 'custom');
  assert.strictEqual(C.getSkin(), 'custom');
  const main = C.skinSvg('custom', 'main');
  assert.ok(main.includes('class="xh-mascot-svg cp-mascot-svg hs-svg xh-custom-skin"'), '尺寸类名随 variant');
  assert.ok(main.includes('alt=""'));
  const decoded = decodeImg(main);
  assert.ok(decoded.includes('id="layer-character"') && !decoded.includes('script'), '派生图含图层无脚本');
});
test('分层派生：mini 删阴影星星裁切、pro 皇冠、casting 表情、徽记叠加', () => {
  const mini = decodeImg(C.skinSvg('custom', 'mini'));
  assert.ok(!mini.includes('layer-shadow') && !mini.includes('layer-stars'), 'mini 删层');
  assert.ok(mini.includes('viewBox="14 4 96 76"'), 'mini 裁切');
  assert.ok(decodeImg(C.skinSvg('custom', 'pro')).includes('xh-pm-crown'), 'pro 皇冠叠加');
  assert.ok(decodeImg(C.skinSvg('custom', 'scholar')).includes('xh-sm-cap'), 'scholar 博士帽');
  assert.notStrictEqual(decodeImg(C.skinSvg('custom', 'casting')), decodeImg(C.skinSvg('custom', 'main')), 'casting 表情派生');
  assert.ok(decodeImg(C.PERK_MASCOT_SVGS.sync).includes('xh-perk-badge'), 'perk 徽记');
  assert.ok(decodeImg(C.ENGINE_MASCOT_SVGS.grok).includes('xh-eng-badge'), '引擎徽记');
  for (const f of [C.SPRITE_SVG, C.HERO_SPIRIT_SVG, C.HERO_SPIRIT_BROOM_SVG, C.MASCOT_MINI_SVG,
    C.THINKING_MASCOT_SVG, C.SCHOLAR_MASCOT_SVG, C.PRO_MASCOT_SVG, C.PRO_MASCOT_MINI_SVG, C.GIFT_SPIRIT_SVG,
    C.FEED_SPIRITS.post, C.VELOCITY_MASCOT_SVGS.viral, C.renderPeekSpirit('today', false, ''),
    C.actionSpirit('<circle r="3"/>')]) {
    decodeImg(f); // 全部表面 img 隔离
  }
  assert.ok(C.loadingSpirit('scout').includes('<img '), 'loading 槽 img');
  assert.ok(C.draftSpirit().includes('<img '), 'draft 槽 img');
});
test('无分层降级：全 variant 同一张图，尺寸类名随 variant', () => {
  C.registerCustomSkin(wrap('<circle cx="60" cy="60" r="40" fill="#0ea5e9"/><text x="40" y="65">HI</text>'));
  C.setSkin('custom');
  const mains = ['main', 'mini', 'pro', 'casting', 'thinking'].map((v) => decodeImg(C.skinSvg('custom', v)));
  for (const m of mains) assert.strictEqual(m, mains[0], '同一张图');
  assert.ok(C.skinSvg('custom', 'mini').includes('width="22" height="22"'), 'mini 尺寸');
  assert.ok(C.skinSvg('custom', 'main').includes('width="66" height="66"'), 'main 尺寸');
  decodeImg(C.HERO_SPIRIT_SVG); decodeImg(C.GIFT_SPIRIT_SVG); decodeImg(C.HERO_SPIRIT_BROOM_SVG);
});
test('替换/删除：净化失败不动既有登记，删除回默认 robot-v2，替换即时刷新', () => {
  const before = C.SPRITE_SVG;
  const bad = C.registerCustomSkin('<div>nope</div>');
  assert.ok(!bad.ok && bad.reason, '失败中文原因');
  assert.strictEqual(C.SPRITE_SVG, before, '失败不刷新不动登记');
  C.registerCustomSkin(wrap('<rect x="10" y="10" width="100" height="100" fill="#22c55e"/>'));
  assert.notStrictEqual(C.SPRITE_SVG, before, '当前 custom 替换即时刷新');
  assert.strictEqual(C.getSkin(), 'custom');
  C.registerCustomSkin('');
  assert.strictEqual(C.getSkin(), 'robot-v2', '删除登记回默认');
  assert.ok(!C.hasCustomSkin());
  assert.strictEqual(C.normalizeSkin('custom'), 'robot-v2');
  assert.ok(C.SPRITE_SVG.startsWith('<svg'), '回内置小机器人内联');
});

/* ---------- settings 新键 ---------- */
test('settings：aiSpriteCustomSvg 登记/归一/custom 无图回默认/往返/备份整包', () => {
  const sandbox = { console, URL };
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(src('settings.js'), sandbox);
  const SET = sandbox.XAM.settings;
  assert.strictEqual(SET.DEFAULTS.aiSpriteCustomSvg, '');
  assert.strictEqual(SET.DEFAULTS.aiSpriteSkin, 'robot-v2');
  const svg = '<svg viewBox="0 0 120 120"><circle r="40"/></svg>';
  const kept = SET.normSettings({ aiSpriteSkin: 'custom', aiSpriteCustomSvg: svg });
  assert.strictEqual(kept.aiSpriteSkin, 'custom');
  assert.strictEqual(kept.aiSpriteCustomSvg, svg);
  const round = SET.normSettings(JSON.parse(JSON.stringify(kept)));
  assert.strictEqual(round.aiSpriteSkin, 'custom', '往返不漂移');
  assert.strictEqual(round.aiSpriteCustomSvg, svg);
  assert.strictEqual(SET.normSettings({ aiSpriteSkin: 'custom' }).aiSpriteSkin, 'robot-v2', 'custom 无图回默认');
  assert.strictEqual(SET.normSettings({ aiSpriteSkin: 'custom', aiSpriteCustomSvg: '' }).aiSpriteSkin, 'robot-v2');
  assert.strictEqual(SET.normSettings({ aiSpriteSkin: 'custom', aiSpriteCustomSvg: 123 }).aiSpriteCustomSvg, '', '非字符串作废');
  const over = SET.normSettings({ aiSpriteSkin: 'custom', aiSpriteCustomSvg: 'x'.repeat(256 * 1024 + 1) });
  assert.strictEqual(over.aiSpriteCustomSvg, '', '超上限整串作废不截断');
  assert.strictEqual(over.aiSpriteSkin, 'robot-v2');
  assert.ok(sandbox.XAM.storageKeys.EXPORT_BASE_KEYS.includes('xam_settings_v1'),
    '备份导出整包 xam_settings_v1，新键随行');
});

/* ---------- UI 接线 ---------- */
test('UI 接线：workbench 自定义槽/上传/替换/删除/规格表/图层说明', () => {
  assert.ok(WB.includes('skinList.map(skinCard).join(\'\') + customCard'), '自定义槽在五款之后');
  assert.ok(WB.includes('accept=".svg,image/svg+xml"'), '文件选择只收 svg');
  assert.ok(WB.includes("data-act=\"set-sprite-custom-upload\"") && WB.includes("data-act=\"set-sprite-custom-delete\""));
  assert.ok(WB.includes('Sprite.sanitizeCustomSvg(text)'), '上传走 core 净化');
  assert.ok(WB.includes("saveSettings({ aiSpriteCustomSvg: r.svg, aiSpriteSkin: 'custom' })"), '成功同键落盘');
  assert.ok(WB.includes("saveSettings({ aiSpriteCustomSvg: '', aiSpriteSkin: nextSkin })"), '删除清图回默认落盘');
  assert.ok(WB.includes("pickStr(['fox', 'robot-v2', 'crown-ghost', 'lucky-cat', 'retro-tv', 'custom'], 'robot-v2')"), '规格表 pickStr 五款+custom');
  assert.ok(WB.includes("['aiSpriteCustomSvg', (v) => (typeof v === 'string' && v.length <= 256 * 1024 ? v : ''), ns.aiSpriteCustomSvg]"),
    '规格表登记 aiSpriteCustomSvg 上限校验');
  assert.ok(WB.includes('applySpriteSkin(settings.aiSpriteSkin, settings.aiSpriteCustomSvg'), 'onSettings 先登记后切换');
  for (const id of ['layer-shadow', 'layer-stars', 'layer-character', 'eyes-default', 'mouth-default', '200KB']) {
    assert.ok(WB.includes(id), '图层规范说明含 ' + id);
  }
});
test('UI 接线：front 先 registerCustomSkin 再 setSkin，storage 变更跟随', () => {
  const seg = FRONT.slice(FRONT.indexOf('function applySkin'), FRONT.indexOf('function applySettings'));
  assert.ok(seg.indexOf('C.registerCustomSkin(customSvg)') >= 0, 'front 登记');
  assert.ok(seg.indexOf('C.registerCustomSkin(customSvg)') < seg.indexOf('C.setSkin(next)'), '先登记再切换');
  assert.ok(FRONT.includes('settings.aiSpriteCustomSvg'), 'front 读自定义图设置');
  assert.ok(FRONT.includes('G.XAM.settings.onSettings(applySettings)'), 'storage 变更入口');
});
test('UI 接线：options 选择器自定义槽同键同口径', () => {
  assert.ok(SPRITE_JS.includes("fileInp.accept = '.svg,image/svg+xml'"));
  assert.ok(SPRITE_JS.includes('C.sanitizeCustomSvg(text)'), 'options 上传走 core 净化');
  assert.ok(SPRITE_JS.includes("G.XAM.aiSpriteCustomPick(r.svg, 'custom')"), '上传回调');
  assert.ok(SPRITE_JS.includes("G.XAM.aiSpriteCustomPick('', next)"), '删除回调');
  assert.ok(OPTIONS.includes('window.XAM.aiSpriteCustomPick = (svg, id) => { SET.saveSettings({ aiSpriteCustomSvg: svg, aiSpriteSkin: id }, savedFlash); };'),
    'options 同键落盘');
  assert.ok(OPTIONS.includes('aiSpriteSkinUI.render(s.aiSpriteSkin, s.aiSpriteCustomSvg'), 'fill 回填自定义图');
  assert.ok(SPRITE_JS.includes('e.isTrusted === false'), '合成 click 守卫沿用');
});
test('CSS：img.xh-mascot-svg 尺寸约束三表面', () => {
  for (const f of ['workbench.css', 'ai-sprite-front.css', 'ai-sprite.css']) {
    assert.ok(src(f).includes('img.xh-mascot-svg{max-width:100%;max-height:100%'), f);
  }
});

C.registerCustomSkin('');
C.setSkin('robot-v2');
console.log('e-class-batch16d ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
