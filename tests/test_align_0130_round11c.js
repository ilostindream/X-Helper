'use strict';
/* 0.1.30 第十一轮 C 区锁定：idle 延后 no-op 窗口——share-poster/qr-core 在
 * document_idle（round10），document_start 消费方极速点击须排队等就绪，
 * 不静默吞点击、不立刻降级；超时回退既有降级/既有文案，不自创。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

/* manifest 前提不变：三模块+css 仍 document_idle，版本未升 */
const mf = JSON.parse(read('manifest.json'));
ok(mf.version === '1.9.279', '未升版');
const idleJs = mf.content_scripts.filter((c) => c.run_at === 'document_idle').flatMap((c) => c.js || []);
const startJs = mf.content_scripts.filter((c) => c.run_at === 'document_start').flatMap((c) => c.js || []);
for (const f of ['src/article-import.js', 'src/qr-core.js', 'src/share-poster.js']) {
  ok(idleJs.includes(f) && !startJs.includes(f), f + ' 仍 document_idle');
}
/* idle 块内顺序：qr-core 在 share-poster 前（海报内部 drawQr 依赖 QrCore 就绪） */
const idleBlock = mf.content_scripts.find((c) => (c.js || []).includes('src/share-poster.js'));
ok(idleBlock.js.indexOf('src/qr-core.js') < idleBlock.js.indexOf('src/share-poster.js'),
  'qr-core 先于 share-poster 注入');

/* 消费方清册锁定：article-import 无外部消费方（按钮自带，idle 前只是按钮未出现） */
const srcFiles = fs.readdirSync(path.join(ROOT, 'src')).filter((f) => f.endsWith('.js'));
for (const f of srcFiles) {
  if (f === 'article-import.js') continue;
  ok(!read('src/' + f).includes('XAM.ArticleImport'), f + ' 不消费 ArticleImport API');
}

/* 静态接线：各入口走排队，不再静默 no-op */
const wb = read('src/workbench.js');
ok(wb.includes('function queueSharePoster(open)'), 'workbench 分享排队入口');
ok(wb.includes('queueSharePoster((SP) => SP.openSharePoster(sharePosterData(), { lang: lang() }))'),
  'xwbShare 点击排队');
ok(wb.includes('payoutCelebration: pl }));'), '发薪分享排队');
ok(!/ev\.detail\.handled = true;\s*\n\s*const SP = G\.XAM && G\.XAM\.SharePoster;\s*\n\s*if \(SP\)/.test(wb),
  '发薪 handled=true 后不再静默吞点击');
ok(wb.includes('share.whenPoster().then((ready) => { if (ready) shareExposure(); else copyExposureSummary(d); })'),
  '曝光分享先排队、超时才复制摘要降级');
ok(wb.includes('function ensureOnboardQr()') && wb.includes("document.querySelector('.xwb-ob-qr')"),
  '引导横幅二维码就绪补绘');
/* 既有文案不增不改：未就绪提示仍原文（排队失败才出现） */
ok((wb.match(/分享海报模块未就绪，请刷新页面/g) || []).length === 2, '未就绪提示沿用既有文案两处');

const earn = read('src/earnings-ui.js');
ok(earn.includes('window.XAM.share.whenPoster().then(openPayoutPoster)'), 'earnings 兜底直开排队');

const ar = read('src/annual-report-render.js');
ok((ar.match(/qrWait\.whenReady\(15000\)/g) || []).length === 2,
  '年报 renderCanvas/drawAnnualThumbs 出图前等 qr-core（15s 上限）');

const sa = read('src/store-adapter.js');
ok(sa.includes('whenPoster: (timeoutMs, isCancelled)') && sa.includes('whenReady: (timeoutMs)'),
  'store-adapter 提供 whenPoster/whenReady');
ok(sa.includes('await X.share.whenPoster(15000, opts && opts.isCancelled)'),
  'postToX 排队等海报模块（年报/XBTI 填入不再立刻 no-composer）');

/* 行为：vm 装配 store-adapter，模拟 idle 模块晚到 */
async function behavior() {
  const sandbox = { console, setInterval, clearInterval, setTimeout, clearTimeout, Date, Promise };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(sa, sandbox);
  const X = sandbox.XAM;
  ok(X && X.share && X.qr, 'store-adapter 装配 XAM.share/qr');

  /* 模块未到 → 排队；晚到后 resolve 且拿到模块 */
  const waiting = X.share.whenPoster(5000);
  setTimeout(() => { X.SharePoster = { openSharePoster() {}, fillComposer: async () => ({ ok: true, image: true }) }; }, 250);
  const ready = await waiting;
  ok(ready && ready === X.SharePoster, 'whenPoster 等到晚到的 SharePoster');

  /* 已就绪 → 立即 resolve */
  ok((await X.share.whenPoster(10)) === X.SharePoster, 'whenPoster 已就绪立即返回');

  /* 超时 → null（消费方走既有降级） */
  const t0 = Date.now();
  ok((await X.qr.whenReady(300)) === null && Date.now() - t0 >= 300, 'whenReady 超时返回 null');

  /* qr 晚到 → resolve */
  const qw = X.qr.whenReady(5000);
  setTimeout(() => { X.QrCore = { draw() {}, toSvg: () => '<svg/>' }; }, 200);
  ok((await qw) === X.QrCore, 'whenReady 等到晚到的 QrCore');

  /* postToX：模块未到时排队，晚到后真填入（不再 no-composer） */
  delete X.SharePoster;
  const posting = X.share.postToX({ size: 1 }, 'hi', {});
  setTimeout(() => { X.SharePoster = { openSharePoster() {}, fillComposer: async () => ({ ok: true, image: true }) }; }, 250);
  const r = await posting;
  ok(r.ok === true && r.reason === '', 'postToX 排队后填入成功');

  /* postToX：等待中取消 → 放弃等待，no-composer（不挂满 15s） */
  delete X.SharePoster;
  const t1 = Date.now();
  const rc = await X.share.postToX({ size: 1 }, 'hi', { isCancelled: () => true });
  ok(rc.ok === false && rc.reason === 'no-composer' && Date.now() - t1 < 3000,
    'postToX 等待中取消即放弃');
}

behavior().then(() => {
  console.log('round11c idle-window: ' + n + ' pass, 0 fail');
}).catch((e) => { console.error(e); process.exit(1); });
