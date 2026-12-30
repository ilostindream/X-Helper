'use strict';
/* 第二十六轮 D 区（主面板）对齐商店版 0.1.26：文案/悬浮/点击遗漏。
 * 出处：原版 src/content/view.js、main.js 对应行（见各断言注释）。只改 workbench.js。 */
const fs = require('fs');
const assert = require('assert');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
let pass = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); pass++; };
const has = (s, msg) => ok(wb.includes(s), msg + ' :: ' + s.slice(0, 50));

// 热点落盘失败 storage 态 main.js:1010-1013 radarWriteFailed / view.js:4262
has('function markHotStorageFailed()', 'storage 失败标记函数');
has("hotRec = { ...(hotRec || {}), reason: 'storage' }", 'storage reason'); // 第十七批：展开组装
has("hotRec.reason === 'storage'", 'storage 状态行文案');
   has("L3('未能保存热点，请重新加载页面后重试。', 'Could not save posts. Reload the page and retry.'", 'storage 状态行文案三语');
ok((wb.match(/markHotStorageFailed\(\)/g) || []).length >= 4, '缓存/同步记录落盘失败都接线');
has("if (hotRec && hotRec.reason === 'storage') { hotRec = Object.assign({}, hotRec, { reason: '' })", '落盘恢复清 storage');
// 限流优先于 storage（原版 syncText limited > notice）
const noticeFn = wb.slice(wb.indexOf('function hotNoticeText'), wb.indexOf('function hotThumbHtml'));
ok(noticeFn.indexOf("hotSt.kind === 'cooldown'") >= 0 && noticeFn.indexOf("hotSt.kind === 'cooldown'") < noticeFn.indexOf("hotRec.reason === 'storage'"), 'cooldown 优先于 storage');

// 待估柱无悬浮/不可聚焦 view.js:2128-2130 pending 无 tip、2183 带 tip 才挂
has("const tipHtml = p.pending ? ''", '待估柱无 tip'); // 第十三批轨A：柱列抽函数后多行三元
has("(tipHtml ? ' data-xwb-tip=\"payout\" tabindex=\"0\"' : '')", '无 tip 不挂悬浮/聚焦');
ok(!wb.includes('xwb-barcol\' + estCls + (extraCls || \'\') + \'" data-xwb-tip="payout" tabindex="0" role="button"'), '收益柱不再冒充按钮');

// 占比热区无 role view.js:1559 since-wave-hit
ok(!wb.includes('data-xwb-tip="share-day" tabindex="0" role="button"'), 'share-day 无假按钮 role');
has('data-xwb-tip="share-day" tabindex="0"', 'share-day 仍可聚焦看明细');

// 图例英文 view.js:2198 Full est. / 2200 Next (est.)
has("L3('整期预估', 'Full est.', '期全体の推定')", '图例整期预估英文');
has("L3('下次预估', 'Next (est.)', '次回入金予測')", '图例下次预估英文');

// 热点徽章悬浮明细 view.js:4180 Trending now（标签 Trending）
has("why.kind === 'hot' ? L3('热点探索', 'Trending now', 'トレンド探索')", 'hot 徽章明细英文');

// 对标标题英文 view.js:4386/4387/4515
has("L3('刷新该账号', 'Refresh creator'", '刷新该账号英文');
has("L3('移出对标', 'Remove',", '移出对标英文');
has("L3('展开推荐博主', 'Browse recommended creators'", '展开推荐博主英文');
ok(!wb.includes('Refresh this account') && !wb.includes('Remove benchmark') && !wb.includes('Show recommended creators'), '旧英文标题已清');

console.log('round26-d-panel: ' + pass + ' passed');
