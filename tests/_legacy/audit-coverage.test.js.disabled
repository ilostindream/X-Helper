/* 审计高优先修复 + 对齐追加守卫（v1.9.249 未升版轮）
 * A unknown 透传 / B 发送前回读 / C settings err 透传 / D 对标回调 /
 * E 读失败不整包写回 / F 清空真实结果 / G 三语漏译与整段HTML防新增 /
 * H 主精灵博士帽+魔法棒无扫把 / 明细与公式图标 / 回复占比 / 趋势 / 热帖按钮行 */
'use strict';
const fs = require('fs'); const assert = require('assert'); const path = require('path'); const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) pass++; else { fail++; console.log('FAIL: ' + n); } };

const content = read('src/content.js'), rr = read('src/reply-review.js');
const settings = read('src/settings.js'), options = read('src/options.js'), popup = read('src/popup.js');
const bench = read('src/benchmarks-ui.js'), spriteFront = read('src/ai-sprite-front.js');
const earn = read('src/earnings-ui.js'), wb = read('src/workbench.js'), wbCss = read('src/workbench.css');

// A
ok(rr.includes("finish(reason === 'unknown' ? 'unknown' : !!ok)"), 'A inlineSend 透传 unknown');
ok(content.includes("if (!ed || !ed.isConnected || !toolbar.isConnected) return null;"), 'A 编辑器断开不判 sent');
ok(!content.includes("if (!ed || !ed.isConnected) return true;"), 'A 旧断开判 sent 已移除');
// B
ok(rr.includes('async function recheckBeforeSend(item)'), 'B 发送前回读复查存在');
ok((rr.match(/await recheckBeforeSend\(item\)/g) || []).length === 1, 'B 批量复查（sendSingle 死代码已删 r9）');
ok(rr.includes("if (!loaded) return 'unverified';"), 'B 读失败 fail-closed');
// C
ok(settings.includes("finish(now, next, clobbered ? 'save-conflict' : null)"), 'C 重试耗尽带 err');
ok(settings.includes('cb(normSettings(patch), String((e && e.message) || e))'), 'C catch 带 err');
ok(options.includes('function savedFlash(now, err)') && options.includes("err ? t('保存失败，请重试')"), 'C options savedFlash 接 err');
ok(popup.includes('function flashSaved(now, err)'), 'C popup flashSaved 接 err');
ok(wb.includes('const done = (now, err) => {') && wb.includes("showFlash(t('保存失败，请重试')"), 'C workbench savePanelSettings 接 err');
// D
ok(bench.includes('cb(!err, err ? String(err.message || err) : null)'), 'D benchmarks 回真实结果');
ok(!bench.includes('cb && cb(true)'), 'D 旧恒 true 已移除');
ok(spriteFront.includes("setStatus(ok ? t('已归档 ')"), 'D 归档提示等保存结果');
ok(spriteFront.includes("t(res.added ? '已存入草稿箱'"), 'D 草稿提示查 lastError');
// E
ok((earn.match(/readFailed\(\)/g) || []).length >= 9, 'E earnings-ui 读失败守卫齐全');
ok(content.includes('读失败禁止整包写回冲掉其他页签数据'), 'E content persist 守卫');
ok(content.includes('读失败禁止按空资料整包写回'), 'E content profile 守卫');
// F
ok(wb.includes("showFlash(t('清空失败，请重试')"), 'F clearPanelData 真实报结果');
// H
const Sprite = require(path.join(ROOT, 'src/ai-sprite-core.js'));
Sprite.setSkin('fox'); // H 断言为 fox 皮肤部件（默认已改 robot-v2）
ok(!Sprite.MASCOT_CLOUD_SVG.includes('xh-broom'), 'H 主精灵无扫把');
ok(Sprite.MASCOT_CLOUD_SVG.includes('cp-m-wand') && Sprite.MASCOT_CLOUD_SVG.includes('cp-m-star'), 'H 博士帽+魔法棒');
ok(!read('src/assets/ai-wizard.svg').includes('xh-broom'), 'H 资产图无扫把');
Sprite.setSkin(Sprite.DEFAULT_SKIN);
// 追加1 明细弹窗图标+黑气泡
ok(wb.includes("btn('all', t('全部'))") && wb.includes("expSegBtnHtml(pair[0], 'published', pair[1]"), '1 筛选/模式纯文本 segs (原版无图标)'); // 第十三批轨A：分段钮统一组装
ok(wb.includes('portal.addEventListener(\'mouseover\', onTipOver)'), '1 弹窗黑气泡绑定');
ok(wb.includes('z-index:2147483500'), '1 黑气泡层级对齐原版 tip 3500');
ok(!wb.includes('class="xexp-close" data-act="exp-close" aria-label'), '1 关闭去原生 title/文本✕');
// 追加2 公式图标
ok(wb.includes('function engineBadgeHtml()') && wb.includes('xwb-formula-bico') && wb.includes('xwb-topic-go') && wb.includes('xwb-formula-stat'), '2 引擎徽章/条目/选题/统计图标');
// 追加3 回复占比
ok(wb.includes('const replyRow =') && wb.includes('r.replyShare >= 0.15'), '3 回复占比行独立显隐');
const C = require(path.join(ROOT, 'src/workbench-core.js'));
const now = Date.now();
const dup = C.buildHitPosts([
  { id: '1', authorHandle: 'me', createdAt: now - 1000, kind: 'post', views: 100, text: 'a' },
  { id: '1', authorHandle: 'me', createdAt: now - 1000, kind: 'post', views: 100, text: 'a' },
  { id: '2', authorHandle: 'me', createdAt: now - 1000, kind: 'Reply', views: 100, text: 'b' },
  { id: '3', authorHandle: 'me', createdAt: now + 86400000, kind: 'reply', views: 900, text: 'future' },
], 'me', now, { days: 7, sortBy: 'views', kind: 'short' });
ok(Math.abs(dup.replyShare - 0.5) < 1e-9, '3 replyShare 去重+窗口上界+kind归一');
// 趋势解读
ok(wb.includes('xwb-ins-spell') && wb.includes('INSIGHT_SCOUT_DATA'), '趋势 加载精灵施法态');
ok(wb.includes("t('正在解读热点…')"), '趋势 加载动态省略号');
ok(wb.includes('trendTickTimer = onTick800('), '趋势 60秒自动巡检');
ok(wb.includes('(trendBusy || tooFew || hotSyncing ? \' disabled\' : \'\')'), '趋势 冷却中可点显倒计时');
ok(!wb.includes('waitRaw > 0 || hotSyncing ? \' disabled\''), '趋势 旧禁用已移除');
// 热帖按钮行
ok(wb.includes("ic('tabStudio')") && wb.includes("t('+ 对标')") && wb.includes("t('取消对标')"), '热帖按钮图标齐全');
ok(wbCss.includes('.xwb-pick .xwb-rowfoot .xwb-chip-xs{height:22px;padding:0 8px;font-size:11px'), '热帖按钮行统一尺寸');
// 浏览量补显
ok(content.includes('function viewsMark(art, id, hl)') && content.includes('viewsMark(art, tid, hl)'), '浏览量补显挂 scan');
ok(content.includes('hasNativeFeedViews') && content.includes('findFeedViewsMount'), '浏览量官方已显不重复');
ok(read('src/settings.js').includes('showViews: true'), '浏览量设置默认开');
// G 三语：全部 t() 键有译文 + 整段HTML-in-t 只许减少不许新增（基线 2026-12-15）
const core = require('./helpers/i18n.js').virtualSource();
const pure = core.slice(core.indexOf('/* PURE:BEGIN */'), core.indexOf('/* PURE:END */'));
const ctx = {}; vm.createContext(ctx); vm.runInContext(pure + ';this.EN=EN;this.JA=JA;', ctx);
const CJK = /[一-鿿]/;
const HTML_BASELINE = { 'article-import.js': 1, 'backup.js': 18, 'content.js': 44, 'options.js': 17, 'popup.js': 6, 'post-export.js': 10 };
for (const f of fs.readdirSync(path.join(ROOT, 'src')).filter((x) => x.endsWith('.js') && x !== 'i18n-core.js')) {
  const code = read('src/' + f); const keys = new Set();
  for (const m of code.matchAll(/\bt\(\s*('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")\s*\)/g)) {
    try { keys.add(vm.runInNewContext(m[1])); } catch (e) { /* 非常量 */ }
  }
  for (const k of keys) if (CJK.test(k) && k !== '已同步新增合计') ok(k in ctx.EN && k in ctx.JA, 'G 三语齐全 ' + f + ': ' + k.slice(0, 30));
  const htmlCount = [...keys].filter((k) => k.includes('<')).length;
  ok(htmlCount <= (HTML_BASELINE[f] || 0), 'G 整段HTML不新增 ' + f + ' 现' + htmlCount + ' 基线' + (HTML_BASELINE[f] || 0));
}
console.log('audit-align-round: ' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
