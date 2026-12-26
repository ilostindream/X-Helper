/* 第十六轮 C：剪贴板与拖放深挖回归。
 * 复制：统一 copyText（空不覆盖、拒绝降级 execCommand、还原焦点选区）、
 * 不可见字符净化、双格式 toHtml 空格保真、合成 paste 补 text/html。
 * 粘贴图片：文章导入类型白名单+魔数嗅探+流式封顶、重试防重复图。
 * 拖拽：popup 列排序中点插前/后（旧恒插前：向下相邻空操作、末位不可达）、
 * 键盘替代、drag-over 残留清理；工作台/文章面板拖拽失焦收尾。 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let n = 0;
const ok = (c, m) => { n++; assert.ok(c, m); };
const eq = (a, b, m) => { n++; assert.deepStrictEqual(a, b, m); };

/* ---- paste-format ---- */
const pfCtx = { console };
vm.createContext(pfCtx);
vm.runInContext(read('src/paste-format.js'), pfCtx);
const PF = pfCtx.XAM.PasteFormat;
eq(PF.toHtml('a\nb'), '<div>a</div><div>b</div>', 'toHtml 基本');
eq(PF.toHtml('  ind\nx  y\nz '),
  '<div>&nbsp;&nbsp;ind</div><div>x&nbsp;&nbsp;y</div><div>z&nbsp;</div>',
  'toHtml 行首/连续/行尾空格保真（HTML 折叠防丢）');
eq(PF.toHtml('a b'), '<div>a b</div>', '词间单空格保持可折行');
ok(PF.toHtml('\tcode').includes('&nbsp;&nbsp;&nbsp;&nbsp;code'), 'Tab 转空格保真');
eq(PF.cleanInvisible('a\u200bb\ufeffc\u202ed\u2060e'), 'abcde', '零宽/BOM/bidi 剥离');
eq(PF.cleanInvisible('a\u2028b\u2029c'), 'a\nb\nc', 'U+2028/2029 归一换行');
ok(PF.cleanInvisible('👨‍👩‍👧').includes('\u200d'), 'ZWJ 保留（emoji 家族序列）');
ok(!PF.toHtml('<b>\u200bx</b>').includes('\u200b'), 'toHtml 不带不可见字符');
ok(PF.toHtml('<script>x</script>').includes('&lt;script&gt;'), 'toHtml 仍转义');

/* ---- text-core copyText / cleanInvisible ---- */
global.window = global;
delete global.XAM;
require(path.join(root, 'src/text-core.js'));
const T = global.XAM.Text;
eq(T.cleanInvisible('a\u00a0b\u200bc\u2028d'), 'a b c\nd'.replace(' c', 'c'), 'NBSP 归一/零宽剥/2028 换行');
ok(T.sanitizeDraft('你好\u200b世界\u00a0呀').indexOf('\u200b') < 0, 'sanitizeDraft 剥零宽');
ok(!T.sanitizeDraft('a\u0007b').includes('\u0007'), 'sanitizeDraft 剥控制符');
ok(T.sanitizeDraft('👨‍👩‍👧').includes('\u200d'), 'sanitizeDraft 保留 ZWJ');

function fakeDoc(execOk) {
  const state = { copied: null, focused: null, ranges: [], removed: false };
  const prev = { isConnected: true, focus() { state.focused = 'prev'; } };
  const range = { cloneRange() { return { id: 'r1' }; } };
  const sel = {
    rangeCount: 1,
    getRangeAt: () => range,
    removeAllRanges() { state.ranges = []; },
    addRange(r) { state.ranges.push(r.id); },
  };
  const doc = {
    activeElement: prev,
    body: { appendChild() {} },
    createElement() {
      return {
        value: '', style: {},
        setAttribute() {}, focus() { state.focused = 'ta'; },
        select() {}, setSelectionRange() {},
        remove() { state.removed = true; },
      };
    },
    execCommand(cmd) { state.copied = cmd; return execOk; },
    getSelection: () => sel,
  };
  return { doc, state };
}

(async () => {
  // 空文本不碰剪贴板
  let writeCalls = 0;
  const envOk = { navigator: { clipboard: { writeText: async () => { writeCalls++; } } }, document: fakeDoc(true).doc };
  eq(await T.copyText('', envOk), false, '空复制返回 false');
  eq(await T.copyText(null, envOk), false, 'null 复制返回 false');
  eq(writeCalls, 0, '空复制不调用 writeText（不覆盖用户剪贴板）');
  eq(await T.copyText('hi', envOk), true, 'writeText 成功');
  eq(writeCalls, 1, 'writeText 调用一次');

  // writeText 拒绝 → execCommand 降级 + 还原焦点选区
  const f1 = fakeDoc(true);
  const envReject = {
    navigator: { clipboard: { writeText: async () => { throw new Error('not focused'); } } },
    document: f1.doc,
  };
  eq(await T.copyText('降级文本', envReject), true, 'writeText 拒绝后降级成功');
  eq(f1.state.copied, 'copy', '降级走 execCommand copy');
  eq(f1.state.focused, 'prev', '降级后焦点还原');
  eq(f1.state.ranges, ['r1'], '降级后选区还原');
  ok(f1.state.removed, '临时 textarea 已移除');

  // clipboard API 缺失 → 降级；降级失败 → false
  const f2 = fakeDoc(false);
  eq(await T.copyText('x', { navigator: {}, document: f2.doc }), false, '双路皆败返回 false');
  const f3 = fakeDoc(true);
  eq(await T.copyText('x', { navigator: {}, document: f3.doc }), true, 'API 缺失走降级');
  eq(await T.copyText('x', { navigator: {}, document: null }), false, '无 document 不抛错');

  /* ---- popup reorderCols 纯逻辑（源码切片真执行） ---- */
  const popup = read('src/popup.js');
  const m = popup.match(/function reorderCols\(order, from, to, after\) \{[\s\S]*?\n  \}/);
  ok(m, 'popup 有 reorderCols');
  const reorderCols = vm.runInNewContext('(' + m[0].replace('function reorderCols', 'function') + ')');
  const cols = ['rank', 'icon', 'user', 'preview', 'views', 'vel'];
  eq(reorderCols(cols, 'rank', 'icon', true),
    ['icon', 'rank', 'user', 'preview', 'views', 'vel'], '向下相邻拖动真交换（旧恒插前为空操作）');
  eq(reorderCols(cols, 'rank', 'vel', true),
    ['icon', 'user', 'preview', 'views', 'vel', 'rank'], '可拖到末位（旧不可达）');
  eq(reorderCols(cols, 'vel', 'rank', false),
    ['vel', 'rank', 'icon', 'user', 'preview', 'views'], '可拖到首位');
  eq(reorderCols(cols, 'user', 'user', true), cols, '同列不动');
  eq(reorderCols(cols, 'nope', 'rank', false), cols, '未知列不动');
  eq(reorderCols(cols, 'rank', 'nope', false), cols, '未知目标不动');
  eq(cols, ['rank', 'icon', 'user', 'preview', 'views', 'vel'], '不改入参');

  /* ---- 源码守卫：复制调用点统一通道 ---- */
  const files = ['src/content.js', 'src/workbench.js', 'src/ai-sprite-front.js',
    'src/ai-sprite.js', 'src/share-poster.js', 'src/translate.js', 'src/article-import.js'];
  for (const f of files) {
    const src = read(f);
    const bare = (src.match(/navigator\.clipboard\.writeText/g) || []).length;
    eq(bare, 1, f + ' 裸 writeText 只剩 copyTextShared 回退一处');
    ok(src.includes('copyTextShared'), f + ' 走统一复制通道');
  }
  ok(read('src/options.js').includes('T.copyText(txt)'), 'options 走统一复制通道');
  ok(!read('src/options.js').includes("status(t('草稿已复制——请到 X 上自行粘贴发送；本功能不会替你发送。'));\n        }else"),
    'options 不再未等复制结果先报已复制');

  /* ---- 合成 paste 双格式 ---- */
  for (const f of ['src/content.js', 'src/ai-sprite-front.js', 'src/share-poster.js']) {
    ok(read(f).includes("dt.setData('text/html', PF.toHtml(text))"),
      f + ' 合成多行 paste 补 text/html 防塌段落');
  }
  ok(read('src/content.js').includes('PF.cleanInvisible'), '复制原文双格式同剥不可见字符');
  ok(read('src/ai-sprite-front.js').includes("filter(([, v]) => v)"),
    '拆解复制缺段不拼 undefined');

  /* ---- 文章导入图片 ---- */
  const art = read('src/article-import.js');
  ok(art.includes("image\\/(jpeg|png|gif|webp|avif)"), '图片类型白名单');
  ok(art.includes('getReader'), '图片流式读封顶（无 content-length 不整包入内存）');
  ok(art.includes('sniffed'), 'octet-stream 真图魔数嗅探');
  ok(art.includes('countImgs(ed) > beforeCount || await pasteImageAtCaret'),
    '图片重试前回读计数防重复图');
  ok(!art.includes("type: blob.type || 'image/png'"), '不再谎报 png 类型');

  /* ---- 拖拽残留/键盘 ---- */
  ok(popup.includes("grip.tabIndex = 0"), '列握把可聚焦');
  ok(popup.includes("'ArrowDown'") && popup.includes("'Home'") && popup.includes("'End'"),
    '列排序键盘替代（方向键/Home/End）');
  ok(popup.includes('clearDragOver'), 'dragend/drop 清 drag-over 残留');
  ok(popup.includes('dropAfter'), '落点中点判定插前/插后');
  ok(!/^"/m.test(read('src/popup.css')), 'popup.css 无 stray 引号行');
  ok(read('src/popup.css').includes('.col-item.drag-over.drag-after'), '落点指示线 CSS');
  const wb = read('src/workbench.js');
  ok(wb.includes('wbDragEnd'), '工作台拖拽失焦收尾单槽');
  ok(wb.includes('e.buttons === 0'), '工作台拖拽无按键 move 收尾');
  ok(wb.includes("strip.addEventListener('click', suppress"), '洞察条拖卡吞尾随 click');
  ok(art.includes("window.addEventListener('blur', up)"), '文章面板拖拽失焦收尾');

  /* ---- i18n 新键三语齐 ---- */
  const en = JSON.parse(read('src/i18n-en.json'));
  const ja = JSON.parse(read('src/i18n-ja.json'));
  for (const k of ['按住拖动排序，或聚焦后用上下方向键移动', '剪贴板不可用']) {
    ok(en[k] && ja[k], 'i18n 键三语齐：' + k);
  }

  console.log('test_clipboard_drag_round16c: ' + n + ' 项通过');
})().catch((e) => { console.error(e); process.exit(1); });
