// gapfill15 回归：mutual-core 统一 / i18n 样板清理 / 弃用导出删除 / 图标对齐
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const ok = (cond, name) => { if (cond) { pass++; } else { fail++; console.log('FAIL', name); } };

// mutual-core 单一事实源
const core = require(path.join(ROOT, 'src/mutual-core.js'));
const fol = [{ id: '1', followedBy: false }, { id: '2', followedBy: true }], fan = [{ id: '2', following: true }, { id: '3', following: false }];
const cls = core.classify(fol, fan, {}, {});
ok(cls.mutual.length === 1 && cls.notback.length === 1 && cls.idont.length === 1, 'classify 三分类');
ok(cls.following.length === 2 && cls.followers.length === 2, 'classify 全集供 options 页签');
ok(Array.isArray(core.RESTRICTED) && core.RESTRICTED.includes('suspended'), 'RESTRICTED 导出');
const opts = read('src/options.js');
ok(opts.includes('MC.classify(') && opts.includes('MC.filterPeriod') && opts.includes('MC.RESTRICTED'), 'options 委托 mutual-core');
ok(read('src/mutual.js').includes('MutualCore'), 'mutual.js 委托 mutual-core');
const man = JSON.parse(read('manifest.json'));
const seg = man.content_scripts.find((c) => (c.js || []).includes('src/mutual.js'));
ok(seg && seg.js.indexOf('src/mutual-core.js') < seg.js.indexOf('src/mutual.js'), 'manifest mutual-core 先载');
const ohtml = read('src/options.html');
ok(ohtml.indexOf('mutual-core.js') >= 0 && ohtml.indexOf('mutual-core.js') < ohtml.indexOf('options.js'), 'options.html mutual-core 先载');

// i18n 兜底样板已清
const srcFiles = fs.readdirSync(path.join(ROOT, 'src')).filter((f) => f.endsWith('.js'));
const boiler = srcFiles.filter((f) => read('src/' + f).includes("if (typeof t !== 'function') t = function"));
ok(boiler.length === 0, 'i18n 样板残留: ' + boiler.join(','));

// 弃用导出已删
const wc = require(path.join(ROOT, 'src/workbench-core.js'));
['dayLabel', 'buildBenchmarks', 'hasUnsupportedClaim', 'blocksToMarkdown', 'analyticsRangePlan', 'classifyError', 'injectUrlWorth']
  .forEach((n) => ok(!(n in wc), '弃用导出已删 ' + n));

// 图标对齐：emoji/文本符号图标换自绘 SVG
const wb = read('src/workbench.js');
ok(wb.includes("sparkle:") && wb.includes("bellOff:") && wb.includes("trash:") && wb.includes("sliders:"), 'IC 图标集');
ok(!wb.includes('🔕') && !wb.includes('🗑') && !wb.includes('⟳') && !wb.includes('🌐</span>'), 'workbench 无 emoji 图标');
ok(!read('src/ai-sprite-front.js').includes('🔕'), '精灵面板无 🔕');
ok(!read('src/reply-review.js').includes('◖'), '审查底栏无组合字符图标');

console.log('gapfill15: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
