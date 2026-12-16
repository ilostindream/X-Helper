'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const wb = read('src/workbench.js');
const css = read('src/workbench.css');
const bk = read('src/backup.js');
const opt = read('src/options.js');
const i18n = read('src/i18n-core.js');

// 收益区：精灵气泡在右上（bubble 在精灵左侧、整行右对齐），柱高严格比例，贴纸倾斜蓝边
ok(!wb.includes('xwb-bars-sprite-row') && wb.includes('xwb-scribe-bubble') && wb.includes('heroState.thoughtOpen'), 'single sprite bubble top-right');
ok(css.includes('.xwb-scribe-bubble{position:absolute;right:calc(100% + 4px)'), 'bubble left of sprite');
ok(wb.includes('Math.max(24, amt / max * 100)') && wb.includes('p.pending ? 42 : amt / max * 100'), 'bar height proportion + accrual 24% floor/pending 42 (0.1.24)');
ok(css.includes('transform:rotate(15deg) skewX(-2deg)') && css.includes('height:42px'), 'paycal tilted blue border');
ok(css.includes('.xwb-paycal-bind{display:block;border-radius:4px 4px 0 0;padding:3px 6px 0'), 'paycal blue bind strip');
// 曲线图例只剩三项，无均值线/待更新图例，均值线不再绘制
ok(!wb.includes("lg-avg") && !wb.includes("lg-pending"), 'legend has no mean/pending entries');
ok(!wb.includes('pendingSlots + meanLine'), 'mean line not drawn');
// 洞察小条：横向小条非大卡
ok(css.includes('.xwb-vi{display:flex;gap:6px;overflow-x:auto'), 'insight strip horizontal');
ok(css.includes('.xwb-vi-card{flex:0 0 auto;max-width:92%'), 'insight small card');
// 部分加载不置空/不覆盖
ok(wb.includes('if (has(STUDIO_KEY)) { studioLib') && !wb.includes('has(STUDIO_KEY) || !studioLib'), 'partial load keeps studio');
ok(wb.includes('if (BC && has(BM_STATE_KEY))') && !wb.includes('has(BM_STATE_KEY) || !benchState'), 'partial load keeps benchmarks');
// aiCast 回调扇出
ok(wb.includes('aiInFlight.get(key).push(cb)') && wb.includes('cbs.forEach'), 'aiCast fanout callbacks');
// portal 自愈与路由关闭
ok(wb.includes('!expPortal.isConnected') && wb.includes('tipEl && tipEl.isConnected'), 'portal isConnected guards');
ok(wb.includes('if (root.hidden) { try { closeAnalysis();'), 'disabled route closes portals');
// 备份停止/暂停/串批/zip 定名
ok(bk.includes('!engine.stopped && !run.paused'), 'pause holds download pump');
ok(bk.includes('if (run.on || engine.busy)'), 'no restart while old batch busy');
ok(bk.includes('t.zipName') && !bk.includes("failedSet.has((S.bkByUser"), 'zip filename fixed at pack time');
ok(bk.includes('if (engine.stopped) r = { ok: false, stopped: true }'), 'stopped zip vol does not save/history');
ok(bk.includes('run.batchPool = pool') && bk.includes('run.batchPool || run.pool'), 'csv uses batch snapshot');
ok(bk.includes("toast(t('已停止') + '：' + run.doneN"), 'stopped batch reports partial, not complete');
// AI 保存校验三语
ok(opt.includes('normalizeAiBase($(\'aiBase\').value)') && opt.includes('!nb || !nb.base'), 'empty/invalid AI base refused on save');
ok((i18n.match(/AI 接口地址不能为空/g) || []).length >= 2, 'new string in en+ja dicts');
ok((i18n.match(/保存失败，请重试/g) || []).length >= 2, 'save-fail string in en+ja dicts');
ok(wb.includes('xwb-formula-badge') && wb.includes("mode === 'grok' ? 'Grok' : mode === 'pro' ? 'Pro' : 'AI'"), 'formula badge follows engine (grok/pro/custom)');
ok(wb.includes('(list || []).slice(0, 3)'), 'formula three bullets');
ok(wb.includes('xwb-topicrow') && wb.includes('xwb-formula-avg'), 'formula topics rows + bottom stats line');
console.log('gapfill43 ' + n + '/' + n + ' passed');
