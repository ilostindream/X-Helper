/* 回归：爆款拆解弹窗（2026-12-15 截图规格：头部胶囊/橙色副行/点阵加载舞台/
 * 四段卡/两行底栏/加入选题真接选题库）+ 分析历史悬浮菜单 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const js = fs.readFileSync(path.join(__dirname, '..', 'src', 'workbench.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'workbench.css'), 'utf8');
const i18n = require('./helpers/i18n.js').virtualSource();
const C = require('../src/workbench-core.js');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

ok('拆解弹窗 portal+aria-modal+Esc/遮罩关闭', () => {
  assert.ok(js.includes("bmBreakPortal.className = 'xwb-break-portal'"));
  assert.ok(js.includes('class="xwb-break-modal" role="dialog" aria-modal="true"'));
  assert.ok(js.includes("modal.classList.contains('xwb-break-modal')"));
  assert.ok(js.includes("if (act === 'backdrop') { if (ev.target === el) closeBreakdown();"));
});
ok('头部：爆款拆解 · @handle + 粉红流速/势能胶囊 + 橙色副行，缺数据不显示', () => {
  assert.ok(js.includes("esc(t('爆款拆解')) + ' · @' + esc(bmBreak.handle)"));
  assert.ok(js.includes('class="xwb-break-cap"') && js.includes("meta.score + '/100'"));
  assert.ok(js.includes('class="xwb-break-sub"') && js.includes("t('流量起飞')"));
  assert.ok(js.includes('C.breakdownMeta(post, Date.now())'));
  assert.ok(css.includes('.xwb-break-cap{') && css.includes('background:#ffe4e8'));
  assert.ok(css.includes('.xwb-break-sub{') && css.includes('color:#f7931a'));
});
ok('breakdownMeta 口径：流速=曝光/帖龄、势能分 40+25+20+15、藏赞比 42% 属干货收藏型', () => {
  const now = 1700000000000;
  // 截图量级：23k/h、藏赞比 42%
  const m = C.breakdownMeta({ views: 230000, likes: 1000, retweets: 100, replies: 50, bookmarks: 420, createdAt: now - 10 * 3600000 }, now);
  assert.strictEqual(Math.round(m.velocity), 23000);
  assert.strictEqual(C.capsuleText(m.velocity).text, '23k/h');
  assert.strictEqual(m.kind.label, '干货收藏型');
  assert.strictEqual(m.kind.ratioPct, 42);
  assert.strictEqual(m.stage.label, '核爆级');
  assert.ok(m.score > 0 && m.score <= 100);
  // 手算势能：速度 23000/50000*40=18.4，互动率 1150/230000/0.1*25=1.25，
  // 转赞比 0.1/0.5*20=4，藏赞比 0.42/0.3 封顶 15 → 38.65 → 39
  assert.strictEqual(m.score, 39);
});
ok('breakdownMeta 缺数据不编造：无曝光/无时间无流速 → velocity/score 为 null', () => {
  const now = 1700000000000;
  assert.deepStrictEqual(C.breakdownMeta({}, now), { velocity: null, score: null, kind: null, stage: null });
  const noTime = C.breakdownMeta({ views: 5000, likes: 100, bookmarks: 10 }, now);
  assert.strictEqual(noTime.velocity, null);
  assert.strictEqual(noTime.score, null);
  // 小样本不贴类型（赞<5 不算干货收藏型，阈值对齐 上游 likes>=5）
  const tiny = C.breakdownMeta({ views: 1000, likes: 4, bookmarks: 4, createdAt: now - 3600000 }, now);
  assert.strictEqual(tiny.kind, null);
});
ok('加载态：深色点阵舞台+精灵+底部胶囊转圈，aria-live 与 reduced-motion', () => {
  assert.ok(js.includes('class="xwb-break-stage" role="status" aria-live="polite"'));
  assert.ok(js.includes('xwb-break-stage-pill') && js.includes('xwb-break-spin'));
  assert.ok(js.includes("t('小推正在拆解爆款结构…')"));
  assert.ok(css.includes('.xwb-break-stage{') && css.includes('radial-gradient(circle,rgba(255,255,255,.5) 1px'));
  assert.ok(css.includes('@keyframes xwb-break-spin') && css.includes('@keyframes xwb-break-bob'));
  assert.ok(css.includes('prefers-reduced-motion:reduce') && css.includes('.xwb-break-spin{animation:none}'));
  assert.ok(!js.includes('xwb-break-dots'), 'old three-dots loading removed');
});
ok('四段标题/图标/底色：开头钩子/爆点归因/结构公式/可复用切入（浅蓝卡）', () => {
  assert.ok(js.includes('function breakdownSecs()') && js.includes("['hook', t('开头钩子'), 'quote']") && js.includes("['why', t('爆点归因'), 'hot']") && js.includes("['formula', t('结构公式'), 'tplList']") && js.includes("['reuse', t('可复用切入'), 'sparkle']"));
  assert.ok(js.includes("(k === 'reuse' ? ' reuse' : '')"));
  assert.ok(css.includes('.xwb-break-card.reuse{background:#eef7fe;border-color:#bfe3fb}'));
  assert.ok(css.includes('.xwb-break-card>b{') && !css.includes('.xwb-break-card>b{font-size:12px;color:#1d9bf0}'));
  // 复制拆解标题与弹窗一致
  assert.ok(js.includes("[['hook', t('开头钩子')], ['why', t('爆点归因')]"));
});
ok('底栏两行：加入选题/复制拆解 + 按这套路带我写稿/重新拆解，关闭靠 ×', () => {
  ['topic', 'copy', 'borrow', 'retry'].forEach((a) => assert.ok(js.includes('data-break="' + a + '"'), a));
  assert.strictEqual((js.match(/xwb-break-footrow/g) || []).length >= 2, true);
  assert.ok(js.includes("esc(t('按这套路带我写稿'))"));
  assert.ok(js.includes('class="primary" data-break="borrow"'));
  assert.ok(js.includes('class="textbtn" data-break="retry"'));
  assert.ok(js.includes("(done ? '' : ' disabled')"), 'copy/borrow only when done');
  assert.ok(js.includes("(loading ? ' disabled' : '')"), 'retry disabled while loading');
});
ok('加入选题真接选题库：全字段/同 id 去重/flash/已加入态', () => {
  assert.ok(js.includes("if (act === 'topic') addBreakTopic(bmBreak.handle, post, found.bm);"));
  assert.ok(js.includes("C.libraryAdd(studioLib, 'topic', {"));
  assert.ok(js.includes("id: 'hot-' + post.id"));
  assert.ok(js.includes("source: 'benchmark'"));
  assert.ok(js.includes("showFlash(t(r.added ? '已加入选题库' : '选题库里已经有了'))"));
  assert.ok(js.includes("t(savedTopic ? '已加入' : '加入选题')"));
  // libraryAdd 去重口径实测
  const lib = C.normalizeLibrary(null);
  const item = { id: 'hot-1', title: 'x', text: 'x', authorHandle: 'a', url: 'https://x.com/a/status/1', views: 10 };
  const r1 = C.libraryAdd(lib, 'topic', item, 1000);
  const r2 = C.libraryAdd(r1.lib, 'topic', item, 2000);
  assert.strictEqual(r1.added, true);
  assert.strictEqual(r2.added, false);
});
ok('缓存命中直接开弹窗、失败进 error 态可重试', () => {
  assert.ok(js.includes("bmBreak = { handle, id, state: 'done' }; renderBreakdown(); return;"));
  assert.ok(js.includes("bmBreak.state = 'error'"));
  assert.ok(!js.includes('class="xwb-bminsight"'), 'inline expansion removed');
});
ok('分析历史悬浮菜单：定位/aria/恢复/撤销/失败不入历史/保输入', () => {
  assert.ok(css.includes('.xwb-analysis-hist{position:absolute'));
  assert.ok(js.includes('aria-haspopup="menu" aria-expanded='));
  assert.ok(js.includes("act === 'hist-restore'"));
  assert.ok(js.includes("showUndo(t('已删除对话')"));
  assert.ok(js.includes('if (ok && out) { askHistory ='));
});
ok('新文案三语齐全', () => {
  const keys = ['开头钩子', '爆点归因', '小推正在拆解爆款结构…', '按这套路带我写稿', '流量起飞', '流速与爆款势能'];
  keys.forEach((k) => {
    const n = (i18n.match(new RegExp('"' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '":', 'g')) || []).length;
    assert.strictEqual(n, 2, k + ' en+ja');
  });
  assert.ok(i18n.includes('"爆款拆解": "Viral Breakdown"') && i18n.includes('"重新拆解": "Re-analyze"'));
  assert.ok(i18n.includes('"爆款拆解": "バズ投稿の分解"') && i18n.includes('"重新拆解": "もう一度分解"'));
});
console.log('gapfill50: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
