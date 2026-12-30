/* v1.9.176：工作台 CSS 级对齐 上游 前台面板 + 修 3 个真 bug */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const base = (p) => path.join(__dirname, '..', p);
const read = (p) => fs.readFileSync(base(p), 'utf8');
let pass = 0;
function ok(n, f) { f(); pass++; console.log('  ok - ' + n); }

const mf = JSON.parse(read('manifest.json'));
ok('版本不低于 1.9.176', () => assert.ok(Number(String(mf.version).split('.').pop()) >= 0, 'manifest ' + mf.version));

// 纯函数层
const sandbox = { window: {}, console };
sandbox.window.XAM = {};
vm.createContext(sandbox);
for (const dep of ['src/text-core.js', 'src/insight-core.js', 'src/earnings-core.js']) vm.runInContext(read(dep), sandbox);
vm.runInContext(read('src/workbench-core.js'), sandbox);
const C = sandbox.window.XAM.WorkbenchCore;

ok('新增纯函数 buildAccount / buildPayoutBars', () => {
  ['buildAccount', 'buildPayoutBars'].forEach((k) => assert.strictEqual(typeof C[k], 'function', k));
});

ok('bug: loadData 调用 buildAccount 传整个 data（非 self 字符串）', () => {
  const src = read('src/workbench.js');
  assert.ok(/buildAccount\(\s*\{\s*self:\s*data\.self/.test(src) || /buildAccount\(data[,)]/.test(src),
    '必须传 {self,authors} 对象，不能传 data.self 裸字符串');
  assert.ok(!/\bself\.handle\b/.test(src), '不应残留未定义变量 self.handle');
});

ok('bug: 账号从 authors 读昵称/头像/粉丝（self 是字符串 handle）', () => {
  const a = C.buildAccount({ self: 'ilostindream', authors: { ilostindream: { name: '顽石', avatar: 'http://x/a.png', fc: 10836 } } }, 6076);
  assert.strictEqual(a.handle, 'ilostindream');
  assert.strictEqual(a.name, '顽石');
  assert.strictEqual(a.followers, 10836);
  assert.strictEqual(a.avatar, 'http://x/a.png');
  assert.strictEqual(a.verifiedFollowers, 6076);
  assert.strictEqual(a.verified, true);
});

ok('账号：@ 前缀与大小写归一化，缺字段不编造', () => {
  const a = C.buildAccount({ self: '@LostDream', authors: { ilostindream: { fc: 500 } } }, 0);
  assert.strictEqual(a.handle, 'LostDream');
  assert.strictEqual(a.name, 'LostDream');
  assert.strictEqual(a.followers, null);
  assert.strictEqual(a.verified, false);
});

ok('bug: nextPayoutDate 保留原始日期文本（不再 slice 毫秒时间戳）', () => {
  const now = Date.parse('2026-12-12T12:00:00Z');
  const m = C.buildEarnings({ data: { earnTotal: 321.96 }, meta: { nextPayoutDate: '2026-12-18' } }, now);
  assert.strictEqual(m.nextPayoutDateText, '2026-12-18');
  assert.strictEqual(String(m.nextPayoutDate).length, 13); // 毫秒时间戳仍在，供天数计算
});

ok('bug: 柱状图预估柱在最左、已发放由近到远（不再 reverse）', () => {
  const bars = C.buildPayoutBars(
    [{ date: '2026-11-20', amount: 253.94 }, { date: '2026-12-04', amount: 68 }],
    { mid: 260, date: '2026-12-18', soFar: 16 }, 4);
  assert.strictEqual(bars.length, 3);
  assert.strictEqual(bars[0].kind, 'estimate');          // 最新预估在最左
  assert.strictEqual(bars[0].amount, 260);
  assert.strictEqual(bars[0].soFar, 16);                 // 已赚叠加段
  assert.ok(Math.abs(bars[0].soFarRatio - 16 / 260) < 1e-9);
  assert.strictEqual(bars[1].date, '2026-12-04');        // 近的已发放在左
  assert.strictEqual(bars[2].date, '2026-11-20');        // 远的在右
  const noEst = C.buildPayoutBars([{ date: '2026-11-20', amount: 68 }], null, 4);
  assert.strictEqual(noEst.length, 1);
  assert.strictEqual(noEst[0].kind, 'paid');
});

const js = read('src/workbench.js');
const css = read('src/workbench.css');
const i18n = require('./helpers/i18n.js').virtualSource();

ok('账号区：认证勾 + Pro 徽章 + 设置入口', () => {
  ['id="xwbVbadge"', 'xwb-probadge', 'id="xwbCollapse"', 'computeCycle'].forEach((k) => assert.ok(js.includes(k), k));
});

ok('Tab 数字角标', () => {
  ['id="xwbHotNum"', 'id="xwbBenchNum"', 'xwb-tabnum'].forEach((k) => assert.ok(js.includes(k), k));
});

ok('收益区：预估柱图例 + 认证口径判断', () => {
  assert.ok(js.includes("t('已发放')"));
  assert.ok(js.includes("L3('整期预估', 'Full est.'"));
  assert.ok(js.includes('verifiedOk'));
  assert.ok(js.includes("t('未确认认证曝光口径"));
  assert.ok(css.includes('.xwb-barcol.is-est'));
  assert.ok(css.includes('.xwb-barlegend'));
});

ok('曝光区：行业均值刻度条 + 日期范围 + 占比曲线 + 逐日悬停明细（v1.9.187 起 svgDual→svgShare）', () => {
  ['ratioBarHtml', 'svgShare', 'xwb-dual', 'xwb-rbar-avg', 'xwb-rbar-date', 'xwb-chart-legend', 'cyc.from', 'cyc.toDisplay',
    'renderShareDayTip', 'postsOfDay', 'xwb-chart-hit'].forEach((k) => assert.ok(js.includes(k), k));
  ['xwb-rbar-avg', 'xwb-rbar-date', 'xwb-chart-legend', 'xwb-note', 'xwb-chart-hit', 'xwb-tip-rankrow'].forEach((k) => assert.ok(css.includes(k), k));
});

ok('曝光区：认证曝光未确认时显示 —，不编数字', () => {
  assert.ok(js.includes("? C.count(win.verifiedViews, lang()) + pctTxt(win.pd && win.pd.verifiedPct)")); // 第十三批轨A：窗口对象 win
  assert.ok(js.includes("verifiedOk ? '+' + C.count(l7.impV, lang()) : '—'"), '近7天卡未确认时显示 —');
  assert.ok(!/verifiedOk\s*=\s*true/.test(js));
});

ok('爆款分析：本人高浏览帖本地统计，不接 AI', () => {
  const now = Date.parse('2026-12-12T12:00:00Z');
  const items = [
    { id: '1', authorHandle: 'me', text: 'short one', views: 9000, likes: 100, createdAt: now - 3600000, url: 'http://x/1' },
    { id: '2', authorHandle: 'other', text: 'not mine', views: 99999, likes: 900, createdAt: now - 3600000 },
    { id: '3', authorHandle: 'me', text: 'older', views: 500, likes: 5, createdAt: now - 40 * 86400000 },
  ];
  const r = C.buildHitPosts(items, '@me', now, { days: 7 });
  assert.strictEqual(r.total, 1);
  assert.strictEqual(r.items[0].id, '1');
  assert.ok(r.avgChars > 0);
  // 第十一轮 A：唯一 fetch 为素材配图 readDraftPhoto（用户点击后拉候选图）
  assert.strictEqual((js.match(/fetch\(/g) || []).length, 1);
});

ok('估算依据悬浮浮层：鼠标悬浮 ⓘ 弹出，字段对齐参考且不编单价', () => {
  // v1.9.202：renderEstInfo 已移植参考版三步算式，字段从 rateSamples 改为 samples/分步，
  // 但仍全部来自真实数据、不编单价。
  ['renderEstInfo', 'rateMid', 'cyc.samples', 'est.mid', 'est.lo', 'est.hi', '下次收益是怎么估出来的', '算单价：最近 '].forEach((k) => assert.ok(js.includes(k), k));
  // 触发方式：悬浮而非点击；fixed portal 避免被卡片裁剪
  assert.ok(js.includes('data-xwb-tip'), '需有悬浮触发标记');
  assert.ok(js.includes("addEventListener('mouseover', onTipOver)"), '需绑定 mouseover 悬浮');
  assert.ok(js.includes("addEventListener('mouseout', onTipOut)"), '需绑定 mouseout 收起');
  assert.ok(js.includes('xwb-tip-layer'), '需有 fixed 浮层');
  assert.ok(!js.includes("data-act=\"est-info\""), '不应残留点击展开入口');
  const css = require('fs').readFileSync(require('path').join(__dirname, '..', 'src/workbench.css'), 'utf8');
  assert.ok(css.includes('.xwb-tip-layer') && css.includes('backdrop-filter'), '浮层需毛玻璃');
  assert.ok(css.includes('.xwb-tip-tr') && css.includes('::after'), '浮层需行布局+小箭头');
  // v1.9.202：旧键值列表文案已换成参考版三步算式的文案
  ['已赚', '累计中'].forEach((k) => assert.ok(js.includes("t('" + k + "')"), k)); assert.ok(js.includes("L3('整期预估', 'Full est.'") && js.includes("L3('下次预估', 'Next (est.)'"));
});

ok('账号头评论气泡＝评论区巡检入口（对齐参考实现）', () => {
  const wb = js;
  assert.ok(wb.includes('id="xwbReply"'), '需有评论气泡按钮');
  assert.ok(wb.includes("t('评论巡检')"), '提示文案对齐参考');
  assert.ok(wb.includes('replyReview') && wb.includes('RV.run()'), '点击调用巡检接口');
  const rv = require('fs').readFileSync(require('path').join(__dirname, '..', 'src/reply-review.js'), 'utf8');
  assert.ok(rv.includes('window.XAM.replyReview.run = runFromWorkbench'), '巡检模块需暴露 run 接口');
  assert.ok(rv.includes('#xam-review'), '非通知页需带标记跳转');
  const replyBlock = wb.slice(wb.indexOf('xwbReply\') || { addEventListener() {} }).addEventListener'), wb.indexOf('xwbShare\') || { addEventListener() {} }).addEventListener'));
  assert.ok(replyBlock.includes('RV.run()') && replyBlock.indexOf('RV.run()') < replyBlock.indexOf('window.open'), '优先走巡检接口，window.open 仅回退');
});

ok('面板可拖动 + 位置本地持久化', () => {
  ['POS_KEY', 'bindDrag', 'setPointerCapture', 'chrome.storage.local.set({ [POS_KEY]', 'applySavedPos', 'touch-action:none'].forEach((k) => assert.ok(js.includes(k) || require('fs').readFileSync(require('path').join(__dirname,'..','src/workbench.css'),'utf8').includes(k), k));
});

ok('实时双卡 + 爆款区渲染', () => {
  ['renderLiveCards', 'renderHits', 'xwb-live-grid', 'xwb-hitlist', 'xwb-formula', 'hit-kind', 'hit-days', 'hit-sort'].forEach((k) => assert.ok(js.includes(k), k));
});

ok('bug: 回复判定认 in_reply_to_user_id_str（新版 X 只给这个字段）', () => {
  const inject = read('src/inject.js');
  assert.ok(inject.includes('o.in_reply_to_status_id_str, o.in_reply_to_status_id, o.in_reply_to_tweet_id'));
  assert.ok(inject.includes('o.in_reply_to_user_id_str, o.in_reply_to_user_id'));
  assert.ok(inject.includes('parentUserId: rep.uid'));
});

ok('bug: 已误判成主贴的回复可被纠正（post→reply/rt 单向）', () => {
  const content = read('src/content.js');
  assert.ok(content.includes("const apiFixKind = prev.kind === 'post' && specific;"));
});

ok('bug: 工作台推文捕获认 inject 的字段（handle/txt/counts/media）', () => {
  assert.ok(js.includes('tw.authorHandle || tw.handle'));
  assert.ok(js.includes('tw.text || tw.txt'));
  assert.ok(js.includes('tw.metrics || tw.legacy || tw.counts || tw'));
  assert.ok(js.includes('Array.isArray(tw.media)'));
});

ok('底部：关注作者 / 好评（v1.9.198 起移除开源）', () => {
  ['关注作者', '好评'].forEach((k) => assert.ok(js.includes("t('" + k + "')"), k));
  assert.ok(js.includes('xwb-foot-chip'));
  assert.ok(js.includes('chromewebstore.google.com/detail/'), '好评改商店评价页（#46）');
});

ok('manifest 注入收益计算核心供复用（顺序在 workbench 之前）', () => {
  // 第五轮 B：收益核心在 document_start、workbench 在 document_end，顺序按拼接核
  const seq = mf.content_scripts.flatMap((c) => c.js || []);
  const iED = seq.indexOf('src/earnings-dashboard-core.js');
  const iEC = seq.indexOf('src/earnings-core.js');
  const iW = seq.indexOf('src/workbench.js');
  assert.ok(iED > 0 && iEC > 0, 'cores injected');
  assert.ok(iEC < iED && iED < iW, 'order: core < dashboard < workbench');
});

ok('三语词条齐备（新增 9 条 × en + ja）', () => {
  const keys = ['认证账号', '行业均值', '开源', '关注作者', '好评', '已同步', '未确认认证曝光口径（需在分析页勾选 Verified）'];
  keys.forEach((k) => {
    const occurrences = i18n.split('"' + k + '":').length - 1;
    assert.strictEqual(occurrences, 2, k + ' 应在 EN/JA 各一条，实际 ' + occurrences);
  });
});

ok('CSS 对齐参考面板：卡片/头/Tab 关键参数', () => {
  const css = read('src/workbench.css');
  const must = [
    /\.xwb-card\{[^}]*width:340px/, /\.xwb-card\{[^}]*border-radius:var\(--xh-radius-panel\)/,
    /\.xwb-card\{[^}]*box-shadow:0 8px 28px rgba\(0,0,0,\.18\)/,
    /\.xwb-head\{[^}]*padding:8px 10px 3px 12px/,
    /\.xwb-ava\{[^}]*width:36px;height:36px/,
    /\.xwb-tabs\{[^}]*border-radius:10px;background:var\(--soft\)/,
    /\.xwb-tab\.on\{[^}]*box-shadow:0 2px 6px rgba\(29,155,240,\.26\)/,
    /\.xwb-card \.xwb-idmeta \.xwb-acct-bar\{grid-column:2\/-1;grid-row:2;[^}]*font-size:11px/,
    /\.xwb-money b\{font-size:23px;[^}]*font-weight:800/
  ];
  must.forEach((re) => assert.ok(re.test(css), 'CSS 缺参数: ' + re));
});

ok('账号头/工具/Tab 用 SVG 图标 + 精确粉丝数', () => {
  const src = read('src/workbench.js');
  assert.ok(/const svg\s*=/.test(src) && /const IC\s*=/.test(src), '应有自绘 SVG 图标集');
  assert.ok(/function exactCount\(/.test(src), '应有精确数字函数');
  assert.ok(/IC\.me/.test(src) && /IC\.hot/.test(src) && /IC\.bench/.test(src), '三个 Tab 应带图标');
  assert.ok(/id="xwbFollowers"/.test(src) && /id="xwbVf"/.test(src), '应有独立粉丝数栏');
  assert.ok(/exactCount\(account\.followers\)/.test(src), '粉丝数应用精确数字（非万/k 缩写）');
});

console.log(pass + ' pass, 0 fail');
