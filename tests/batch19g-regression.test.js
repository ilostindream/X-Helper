/* 第十九批轨G（Stone 追加）：① 咒语喵不要了——巫师帽映射表去掉该预留款，
   不接入不占位；② 收益柱状图 A 暖砂蓝主题配色 + 金额贴柱顶（barcol 底
   对齐、track 按实际高度包裹、柱高 JS 按 72px 基准换算 px）。 */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let pass = 0, fail = 0;
const ok = (n, fn) => { try { fn(); pass++; console.log('  ✓ ' + n); } catch (e) { fail++; console.log('  ✗ ' + n + ' — ' + e.message); } };
const css = read('src/workbench.css'), js = read('src/workbench.js');
const core = read('src/ai-sprite-core.js');
const C = require('../src/ai-sprite-core.js');
const GONE = 'spell' + '-cat'; // 咒语喵 id，拼写避开本文件自扫

ok('咒语喵预留已移除：映射表无该键，src/tests/docs 无残留', () => {
  assert.ok(!(GONE in C.BROOM_HAT_FIT), '映射表无预留键');
  assert.deepStrictEqual(Object.keys(C.BROOM_HAT_FIT).sort(),
    ['crown-ghost', 'custom', 'default', 'fox', 'lucky-cat', 'retro-tv',
     'robot-v2'], '映射表 7 键（轨H 精简五款+custom+default）');
  for (const f of ['src/ai-sprite-core.js', 'tests/batch19f-regression.test.js',
    'docs/decision-log.md']) {
    assert.ok(!read(f).includes(GONE), f + ' 无残留');
  }
  assert.ok(!core.includes('咒语喵'), 'core 无咒语喵注释');
});

ok('已发放暖砂：柱 #e2dad0、图例 paid 同色、金额 #3f3a34、日期 #8a8177', () => {
  assert.ok(css.includes('.xwb-bartrack i{width:100%;display:block;background:#e2dad0;border-radius:6px 6px 2px 2px}'));
  assert.ok(css.includes('.xwb-barlegend i.paid{background:#e2dad0}'));
  assert.ok(css.includes('.xwb-barcol:not(.is-est) .xwb-barval{color:#3f3a34}'));
  assert.ok(css.includes('.xwb-bardate{margin-top:4px;color:#8a8177;font-size:11px;font-weight:400'));
  assert.ok(!css.includes('background:#cfd9de'), '旧蓝灰柱色清零');
});

ok('is-accr 金额 #b45309 不被已发放金额色覆盖（同特异性后置）', () => {
  const paid = css.indexOf('.xwb-barcol:not(.is-est) .xwb-barval{color:#3f3a34}');
  const accr = css.indexOf('.xwb-barcol.is-accr .xwb-barval{color:#b45309');
  assert.ok(paid >= 0 && accr > paid, 'accr 规则在后');
  assert.ok(css.includes('.xwb-barcol.is-accr .xwb-bardate{color:var(--fg);font-weight:700}'),
    'accr 日期强调色保留');
  assert.ok(css.includes('.xwb-barcol.is-est .xwb-bardate{color:var(--fg);font-weight:700}'),
    'est 日期强调色保留');
});

ok('当期预估&已赚：#dbeafe 底 + #60a5fa 实线框、已赚 #3b82f6、金额 #2563eb', () => {
  assert.ok(css.includes('.xwb-bartrack .xwb-bar-full{position:relative;overflow:hidden;box-sizing:border-box;background:#dbeafe;border:1.5px solid #60a5fa;border-radius:7px 7px 3px 3px}'));
  assert.ok(css.includes('.xwb-bartrack .xwb-bar-earned{position:absolute;left:0;right:0;bottom:0;background:#3b82f6;border-radius:0 0 1px 1px}'));
  assert.ok(css.includes('.xwb-barcol.is-est .xwb-barval{color:#2563eb;font-size:13px}'));
  assert.ok(css.includes('.xwb-barlegend i.earned{background:#3b82f6}'));
  assert.ok(css.includes('.xwb-barlegend i.est{box-sizing:border-box;background:#dbeafe;border:1.5px solid #60a5fa}'));
  assert.ok(!/\.xwb-bar-full\{[^}]*dashed/.test(css), '预估框去 dashed');
  assert.ok(!/\.xwb-barlegend i\.est\{[^}]*dashed/.test(css), '图例预估去 dashed');
});

ok('is-locked 实线保留、is-pending 不被新色误伤', () => {
  assert.ok(css.includes('.xwb-barcol.is-est.is-locked .xwb-bar-full{border-style:solid}'));
  assert.ok(css.includes('.xwb-barcol.is-est.is-pending .xwb-bar-full{background:var(--soft);border-color:#b9cad3}'),
    'pending 浅色 soft 底+灰蓝边保留');
  assert.ok(css.includes('.xwb-barcol.is-est.is-pending .xwb-bar-full{border-color:#4b525a}'),
    'pending 深色边保留');
});

ok('金额贴柱顶布局：barcol 底对齐、track 包裹实际高度、金额 margin-bottom 4px', () => {
  assert.ok(css.includes('.xwb-barcol{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;height:100%}'));
  const track = css.match(/^\.xwb-bartrack\{[^}]*\}/m)[0];
  assert.ok(track.includes('flex:none') && !track.includes('flex:1'), 'track 取消 flex:1');
  assert.ok(!/height:/.test(track), 'track 无定高，按柱实际高度包裹');
  assert.ok(css.includes('.xwb-barval{font-size:12px;font-weight:700;color:var(--fg);margin-bottom:4px;'));
});

ok('柱高 JS 按 72px 基准换算 px（比例与原 % 一致），已赚标签阈值同基准', () => {
  assert.ok(js.includes('const barPx = Math.round(pct * 72) / 100;'));
  assert.ok(js.includes('class="xwb-bar-full" style="height:\' + barPx + \'px"'), '预估柱 px');
  assert.ok(js.includes('class="xwb-acc-bar" style="height:\' + barPx + \'px"'), '累计柱 px');
  assert.ok(js.includes("'<i style=\"height:' + barPx + 'px\"></i>'"), '已发放柱 px');
  assert.ok(!js.includes("style=\"height:' + pct + '%\""), '无 % 柱高残留');
  assert.ok(js.includes('const fillPx = (pct / 100) * 72 * (soFarPct / 100);'), 'fillPx 基准 72');
});

ok('暗色高对比不被浅色覆盖：paid #3e4144、金额浅字、图例与深色柱同口径', () => {
  assert.ok(css.includes('html[data-xam-theme="dark"] .xwb-bartrack i{background:#3e4144}'));
  assert.ok(css.includes('html[data-xam-theme="dark"] .xwb-barlegend i.paid{background:#3e4144}'));
  assert.ok(css.includes('html[data-xam-theme="dark"] .xwb-barcol:not(.is-est):not(.is-accr) .xwb-barval{color:#e7e9ea}'),
    '已发放金额深色重申（排除 accr 琥珀）');
  assert.ok(css.includes('html[data-xam-theme="dark"] .xwb-bartrack .xwb-bar-earned{background:var(--xh-blue)}'));
  assert.ok(css.includes('html[data-xam-theme="dark"] .xwb-barlegend i.earned{background:var(--xh-blue)}'));
  assert.ok(css.includes('html[data-xam-theme="dark"] .xwb-barlegend i.est{background:rgba(29,155,240,.18);border-color:var(--xh-blue)}'));
  assert.ok(css.includes('.xwb-bartrack .xwb-bar-full{background:rgba(29,155,240,.18);border-color:var(--xh-blue)}'),
    '深色预估框半透明蓝保留');
  assert.ok(css.includes('.xwb-barcol.is-est .xwb-barval{color:#5cb8f5}'), '深色预估金额浅蓝保留');
  assert.ok(css.includes('.xwb-barcol.is-accr .xwb-barval{color:#fbbf24}'), '深色累计金额琥珀保留');
});

console.log('结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
