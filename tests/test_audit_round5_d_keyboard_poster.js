'use strict';
/* 第五轮 D：键盘全流程 + 海报导出 + 数值对照抽查回归。
 * 键盘：导入面板 Esc/Enter/焦点交接、设置页 intel tabs roving+方向键、
 * 通知菜单 ArrowUp 首尾/边缘钮不藏焦点/关注回焦、深度解读引用层 Esc
 * 分层、工作台 render 焦点恢复选择器注入与 busy pending、fan 钻入回焦、
 * 分享弹窗双开竞态/busy 回焦/空默认钮。
 * 海报：fitText 字素切分+二分（超长不 O(n²)）、wrapLines 早停、头像
 * _400x400 高清重试回退、toBlob null 明示失败、深色只跟 X 主题。
 * 数值：posterMetrics 与原版 0.1.36 share.js 逐数、深色 .dk 色值、
 * 粉丝洞察 topics 钮 margin-top 3px（原版 ins-topic-btn）。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

let pass = 0, fail = 0;
function t(name, fn) {
  try { const r = fn(); if (r && r.then) return r.then(() => { pass++; console.log('  ✓ ' + name); }, (e) => { fail++; console.log('  ✗ ' + name + ' → ' + (e && e.message)); });
    pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' → ' + (e && e.message)); }
}

const api = require(path.join(root, 'src/share-poster.js'));
const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const mockG = (counter) => ({ measureText: (s) => { if (counter) counter.n++; return { width: [...seg.segment(s)].length * 10 }; } });

async function main() {
  await t('fitText 不劈字素簇（ZWJ 家庭 emoji 完整保留或整簇截断）', () => {
    const fam = '👨‍👩‍👧‍👦';
    assert.strictEqual(api.fitText(mockG(), 'ab' + fam + 'cd', 45), 'ab' + fam + '…');
    assert.strictEqual(api.fitText(mockG(), 'ab' + fam + 'cd', 35), 'ab…');
    assert.ok(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(api.fitText(mockG(), fam.repeat(50), 55)));
  });
  await t('fitText 超长文本二分测量（10 万字测量次数有界）', () => {
    const c = { n: 0 };
    const out = api.fitText(mockG(c), 'x'.repeat(100000), 100);
    assert.strictEqual(out, 'x'.repeat(9) + '…');
    assert.ok(c.n < 40, 'measureText 次数 ' + c.n);
  });
  await t('wrapLines 超 maxLines 早停且末行省略号', () => {
    const c = { n: 0 };
    const lines = api.wrapLines(mockG(c), '字'.repeat(50000), 100, 2);
    assert.strictEqual(lines.length, 2);
    assert.ok(lines[1].endsWith('…'));
    assert.ok(c.n < 500, 'measureText 次数 ' + c.n);
  });
  await t('loadBitmap 头像先试 _400x400、失败回退原图、再失败降级 null', async () => {
    const seen = [];
    global.Image = class {
      set src(v) { this._src = v; seen.push(v); queueMicrotask(() => {
        if (v.includes('_400x400')) this.onerror && this.onerror();
        else if (v.includes('ok_normal')) this.onload && this.onload();
        else this.onerror && this.onerror();
      }); }
      get src() { return this._src; }
    };
    const img = await api.loadBitmap('https://pbs.twimg.com/profile_images/1/ok_normal.jpg');
    assert.ok(img);
    assert.deepStrictEqual(seen, [
      'https://pbs.twimg.com/profile_images/1/ok_400x400.jpg',
      'https://pbs.twimg.com/profile_images/1/ok_normal.jpg',
    ]);
    seen.length = 0;
    const none = await api.loadBitmap('https://pbs.twimg.com/profile_images/1/bad_normal.jpg');
    assert.strictEqual(none, null);
    assert.strictEqual(seen.length, 2);
    delete global.Image;
  });
  await t('posterMetrics 数值与原版 0.1.36 share.js 逐项一致', () => {
    assert.deepStrictEqual(
      (({ width, height, ty, rowH, th, qy, qs }) => ({ width, height, ty, rowH, th, qy, qs }))(api.posterMetrics({ topPosts: [{}, {}, {}] })),
      { width: 1080, height: 1478, ty: 950, rowH: 68, th: 310, qy: 1294, qs: 140 });
    assert.strictEqual(api.posterMetrics({}).height, 956 + 140 + 44);
    const exp = api.posterMetrics({ cardType: 'exposure', chart: { points: [1, 2] }, items: [{}, {}] });
    assert.deepStrictEqual([exp.cy, exp.ch, exp.ty, exp.rowH, exp.th, exp.qy, exp.qs, exp.height],
      [230, 690, 950, 72, 252, 1236, 140, 1420]);
    assert.strictEqual(api.posterMetrics({ cardType: 'payout' }).height, 956 + 140 + 44); // payout 卡已删，回落数据卡口径
  });
  await t('海报弹窗：双开竞态守卫、blob 空明示、busy 回焦、空默认钮隐藏', () => {
    const s = read('src/share-poster.js');
    assert.ok(s.includes('const mySeq = ++openSeq'));
    assert.strictEqual((s.match(/mySeq !== openSeq/g) || []).length, 2);
    assert.ok(s.includes("sayNote(L('生成失败，请稍后重试'"));
    assert.ok(s.includes('busyFocus'));
    assert.ok(s.includes("querySelector('.xsp-style-default').hidden = true"));
    assert.ok(s.includes('img.referrerPolicy'));
  });
  await t('海报深色只跟 X 主题（无 OS 深色媒体块误深色），.dk 色值保留', () => {
    const css = read('src/share-poster.css');
    assert.ok(!css.includes('@media (prefers-color-scheme'));
    for (const v of ['background:#16181c;color:#e7e9ea', 'background:#202327', 'color:#5bc0ff',
      'border-color:#536471', 'animation:xsp-pop .2s ease', 'animation:xsp-fade .18s ease',
      'transition:opacity .24s ease', 'left .22s cubic-bezier(.34,1.35,.64,1)']) {
      assert.ok(css.includes(v), v);
    }
    assert.ok(css.includes('.xsp-style-default:focus-visible'));
  });
  await t('导入面板键盘：Esc 关层回焦、Enter 导入、aria 关联、焦点交接、focus 环', () => {
    const s = read('src/article-import.js');
    assert.ok(s.includes("btn.setAttribute('aria-expanded', 'false')"));
    assert.ok(s.includes("aria-controls=\"xam-art-body\""));
    assert.ok(s.includes('role="log" aria-live="polite"'));
    assert.ok(s.includes("e.key !== 'Escape' || e.isComposing"));
    assert.ok(s.includes("if (e.key === 'Enter' && !e.isComposing"));
    assert.ok(s.includes("ae.id === 'xam-art-stop'"));
    assert.ok(s.includes('#xam-art-btn:focus-visible'));
  });
  await t('设置页键盘：intel tabs roving+方向键+aria 关联、语言 aria-pressed、柱图 aria-label', () => {
    const s = read('src/options.js');
    assert.ok(s.includes("b.tabIndex = on ? 0 : -1"));
    assert.ok(s.includes("['ArrowLeft', 'ArrowRight', 'Home', 'End']"));
    assert.ok(s.includes("pn.setAttribute('aria-labelledby', b.id)"));
    assert.ok(s.includes("b.setAttribute('aria-pressed', on ? 'true' : 'false')"));
    assert.ok(s.includes('role="img" aria-label="'));
    assert.ok(s.includes('data-bar-detail aria-live="polite"'));
  });
  await t('通知人物卡键盘：菜单方向键首尾、边缘钮焦点不藏、关注回焦', () => {
    const a = read('src/store/notification-people/actions.js');
    assert.ok(a.includes("['ArrowDown','ArrowUp','Home','End']"));
    assert.ok(a.includes("i<0?(e.key==='ArrowDown'?0:all.length-1)"));
    assert.ok(a.includes('dialog.children[0]?.focus'));
    const s = read('src/store/notification-people/index.js');
    assert.ok(s.includes('back.contains(ae) || next.contains(ae)'));
    assert.ok((s.match(/wasFocused/g) || []).length >= 3);
  });
  await t('深度解读引用悬浮层 Esc 分层（cancel 只关层不关窗）', () => {
    const s = read('src/pro/post-deep-read/index.js');
    assert.ok(s.includes("current.addEventListener('cancel'"));
    assert.ok(s.includes('pop.isConnected && !pop.hidden'));
  });
  await t('工作台焦点恢复：data-v 遍历匹配防选择器注入、busy pending、fan/set-tab 回焦', () => {
    const s = read('src/workbench.js');
    assert.ok(!s.includes("'[data-v=\"' + focusV"));
    assert.ok(s.includes('pendingFocus'));
    assert.ok(s.includes("root.querySelector('[data-act=\"fan-list\"][data-v=\"\"]')"));
    assert.ok(s.includes("'.xwb-set-tabs [role=\"tab\"]'") && s.includes("'#xwbTabs [role=\"tab\"]'")); // r22a 回焦限定 tablist，主页签 display:none 仍在 DOM
    assert.ok(s.includes('tabindex="\' + (wbSetTab === \'general\' ? \'0\' : \'-1\')'));
  });
  await t('数值抽查：粉丝洞察 topics 钮 margin-top 3px、通知/深度解读样式关键值', () => {
    assert.ok(read('src/store/follower-insights/index.js').includes('.fi-topics-btn{margin-top:3px}'));
    const n = read('src/store/notification-people/index.js');
    for (const v of ['transition:opacity .15s ease,transform .15s ease', 'animation:spirit-jump 1.28s both',
      'animation:spirit-love 1.36s both', 'outline:2px solid #1d9bf0; outline-offset:-3px']) {
      assert.ok(n.includes(v), v);
    }
    const d = read('src/pro/post-deep-read/styles.js');
    assert.ok(d.includes('button:focus-visible{outline:2px solid var(--blue);outline-offset:3px}'));
  });
  console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
  process.exit(fail ? 1 : 0);
}
main();
