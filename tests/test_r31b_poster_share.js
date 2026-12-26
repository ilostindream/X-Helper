'use strict';
/* 第三十一轮 B：海报/分享图生成链路深挖回归
 * loadBitmap 回退无限循环 / drawHeader 坏图降级 / 曝光满格 QR 卡底边裁切 /
 * QR 几何钳制 / 长图字素簇硬断行 / 畸形 result 归一 / 下载文件名消毒 /
 * 缩略图守卫与超时断载 / canvas backing store 释放。 */
const assert = require('assert');
const path = require('path');
const root = path.join(__dirname, '..');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' → ' + (e && e.message)); }
}
async function ta(name, fn) {
  try { await fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' → ' + (e && e.message)); }
}
function fakeCtx(rec, opts = {}) {
  const g = {};
  for (const m of ['save', 'restore', 'beginPath', 'closePath', 'fill', 'stroke', 'clip', 'arc', 'arcTo', 'moveTo', 'lineTo', 'bezierCurveTo', 'setLineDash', 'translate', 'scale', 'fillRect', 'roundRect']) g[m] = () => {};
  g.measureText = (s) => ({ width: [...String(s)].reduce((a, ch) => a + (ch.codePointAt(0) > 0x2e7f ? 21 : 11), 0) });
  g.createLinearGradient = () => ({ addColorStop: () => {} });
  g.fillText = (s) => { rec.push(String(s)); };
  g.drawImage = () => { if (opts.throwDraw) throw new Error('InvalidStateError'); rec.push('[drawImage]'); };
  return g;
}

const SP = require(path.join(root, 'src/share-poster.js'));
const QR = require(path.join(root, 'src/qr-core.js'));

(async () => {
  console.log('第三十一轮 B 海报/分享图链路');

  await ta('loadBitmap 含空格 URL 回退只试一次不无限重设 src', async () => {
    let srcSets = 0;
    global.Image = class {
      set src(v) { srcSets++; this._src = String(v).replace(/ /g, '%20'); const self = this; if (srcSets < 60) setTimeout(() => self.onerror && self.onerror(), 0); }
      get src() { return this._src || ''; }
    };
    try {
      const r = await SP.loadBitmap('https://pbs.twimg.com/profile_images/1/a b_normal.jpg');
      assert.strictEqual(r, null);
      assert.strictEqual(srcSets, 2, '高清版+原图各一次，实际 ' + srcSets);
    } finally { delete global.Image; }
  });

  t('drawHeader 头像 drawImage 抛错降级首字母不崩', () => {
    const rec = [];
    SP.drawHeader(fakeCtx(rec, { throwDraw: true }), { displayName: 'Alice', handle: 'alice' }, { naturalWidth: 100, naturalHeight: 100 }, null, 'zh');
    assert.ok(rec.includes('A'), '首字母兜底已画：' + JSON.stringify(rec));
  });

  t('drawHeader logo drawImage 抛错降级徽章不崩', () => {
    const rec = [];
    SP.drawHeader(fakeCtx(rec, { throwDraw: true }), { displayName: 'Alice', handle: 'alice' }, null, { naturalWidth: 128, naturalHeight: 128 }, 'zh');
    assert.ok(rec.some((s) => s.includes('Alice')));
  });

  t('曝光满格（图+5条）海报高容纳 QR 卡底边不裁切', () => {
    const pm = SP.posterMetrics({ cardType: 'exposure', chart: { points: [1, 2] }, items: [{}, {}, {}, {}, {}] });
    assert.strictEqual(pm.qy, 1452);
    assert.ok(pm.height >= pm.qy + pm.qs + 12, 'QR 卡底 ' + (pm.qy + pm.qs + 12) + ' ≤ 画布高 ' + pm.height);
    assert.strictEqual(pm.height, 1636);
    assert.strictEqual(SP.posterMetrics({ topPosts: [{}, {}, {}] }).height, 1478, '数据卡高度不变');
  });

  t('QR computeLayout pad/quiet 畸形钳制模块不压没', () => {
    const layQ = QR.computeLayout(0, 0, 140, 33, { pad: 12, quietModules: 100000 });
    assert.ok(layQ.gx[33] - layQ.gx[0] >= 60, 'quiet 钳制后矩阵仍有宽：' + (layQ.gx[33] - layQ.gx[0]));
    const layP = QR.computeLayout(0, 0, 140, 33, { pad: 1e9 });
    assert.ok(layP.cardSize <= 420, 'pad 钳制 cardSize=' + layP.cardSize);
    const layOk = QR.computeLayout(0, 0, 140, 33, { pad: 12 });
    assert.strictEqual(layOk.cell, 4, '海报实参 cell 整数不变');
  });

  t('QR draw cardRadius NaN / logoBleed 畸形不静默消失', () => {
    const rec = [];
    const lay = QR.draw(fakeCtx(rec), 'https://xhelper.yoxp.com/', 0, 0, 140, { pad: 12, cardRadius: NaN, logo: {}, logoBleed: -5 });
    assert.ok(lay && lay.cell > 0);
  });

  /* ---- 深读长图 ---- */
  const texts = [];
  let lastCanvas = null;
  global.document = {
    createElement: () => {
      const c = {
        width: 0, height: 0,
        getContext: () => fakeCtx(texts),
        toBlob: (cb) => cb(new Blob(['x'], { type: 'image/png' })),
      };
      lastCanvas = c;
      return c;
    },
  };
  require(path.join(root, 'src/pro/post-deep-read/share.js'));
  const longImage = globalThis.XAM.deepReadShare.longImage;
  const L = (zh) => zh;
  const mkEntry = (over = {}) => ({
    post: { id: '123', authorName: 'A', authorHandle: 'a', url: 'https://x.com/a/status/123', thumbnail: '', ...(over.post || {}) },
    result: {
      insight: '标题', postSummary: '摘要',
      branches: [0, 1, 2, 3].map(() => ({ points: ['要点'] })),
      analysis: [[{ text: '分析' }]],
      ...(over.result || {}),
    },
  });

  await ta('长图正常文件名不变且画布释放', async () => {
    const f = await longImage(mkEntry(), L);
    assert.strictEqual(f.name, 'XHelper-123.png');
    assert.strictEqual(lastCanvas.width, 0);
    assert.strictEqual(lastCanvas.height, 0);
  });

  await ta('长图下载文件名消毒（穿越/undefined/超长 id）', async () => {
    assert.strictEqual((await longImage(mkEntry({ post: { id: '../../etc/passwd' } }), L)).name, 'XHelper-etcpasswd.png');
    assert.strictEqual((await longImage(mkEntry({ post: { id: undefined } }), L)).name, 'XHelper.png');
    assert.ok((await longImage(mkEntry({ post: { id: 'x'.repeat(300) } }), L)).name.length <= 44);
  });

  await ta('长图畸形 result 不抛错不画 null/undefined', async () => {
    texts.length = 0;
    await longImage(mkEntry({ result: { branches: [{ points: ['a'] }], analysis: ['纯字符串段', null, [{ text: null }]], insight: null, postSummary: undefined } }), L);
    assert.ok(!texts.some((s) => /null|undefined/.test(s)), JSON.stringify(texts));
    await longImage(null, L);
    await longImage({}, L);
  });

  await ta('长图 ZWJ/国旗/组合字硬断行不劈字素簇', async () => {
    texts.length = 0;
    await longImage(mkEntry({ result: { insight: '👨‍👩‍👧‍👦'.repeat(40) } }), L);
    const lines = texts.filter((s) => s.includes('👨'));
    assert.ok(lines.length > 1);
    assert.ok(lines.every((s) => s.endsWith('👦')), '每行以完整家庭 emoji 结尾：' + JSON.stringify(lines[0]));
    texts.length = 0;
    await longImage(mkEntry({ result: { insight: '🇯🇵👍🏽é'.repeat(60) } }), L);
    const fl = texts.filter((s) => s.includes('🇯'));
    assert.ok(fl.every((s) => !/[\uD83C-\uD83E]$/.test(s) && !s.endsWith('🇯') && !s.endsWith('👍')), '国旗/肤色不劈：' + JSON.stringify(fl[0]));
  });

  await ta('长图缩略图非字符串不喂 Image 不白等超时', async () => {
    let srcSet = null;
    global.Image = class { set src(v) { srcSet = v; } get src() { return srcSet; } };
    try {
      const t0 = Date.now();
      await longImage(mkEntry({ post: { thumbnail: { evil: 1 } } }), L);
      assert.strictEqual(srcSet, null);
      assert.ok(Date.now() - t0 < 1000, '不应等 3s 超时');
    } finally { delete global.Image; }
  });

  await ta('drawPoster getContext 为 null 诚实回 null 且释放画布', async () => {
    let c = null;
    global.document = { createElement: () => (c = { width: 0, height: 0, getContext: () => null, toBlob: (cb) => cb(null) }) };
    global.chrome = { runtime: { getURL: () => 'chrome-extension://x/icon128.png' } };
    const blob = await SP.drawPoster({ displayName: 'A' }, { lang: 'zh' });
    assert.strictEqual(blob, null);
    assert.strictEqual(c.width, 0);
  });

  console.log('r31b_poster_share: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
