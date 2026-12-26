'use strict';
/* 0.1.29 第十一轮锁定：渲染实证漂移修复 + 注入去重。
 * 巡检默认回退 12/10、海报 fmtCount .0/fmtDay 点分/range 窗口、
 * 会员权益 gap5、对标抽屉钮特异性、巡检时间范围四档、
 * manifest 同 world 重复注入清零。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

const manifest = JSON.parse(read('manifest.json'));
ok(manifest.version === '1.9.283', '未升版');

/* ---- 1) manifest 同 world 重复注入清零（round11 开销实证 2.30MB） ---- */
{
  const seen = new Map(); let dup = [];
  for (const cs of manifest.content_scripts) {
    const key = (cs.world || 'ISOLATED') + '|' + (cs.matches || []).join(',');
    for (const f of cs.js || []) {
      const k = key + '|' + f;
      if (seen.has(k)) dup.push(f); seen.set(k, 1);
    }
  }
  ok(dup.length === 0, '同 world+matches 无重复注入: ' + dup.join(','));
  const idle = manifest.content_scripts.filter((c) => c.run_at === 'document_idle');
  ok(idle.length === 3 && idle[0].js.join() === 'src/x-rank-parse.js,src/x-rank.js'
    && idle[1].js.join() === 'src/translate.js'
    && idle[2].js.join() === 'src/article-import.js,src/qr-core.js,src/store/share-highlights.js,src/share-poster.js', 'idle 组 x-rank/translate/文章导入+海报（round10 性能延后，依赖 cs1 同 world 先行）');
}

/* ---- 2) 巡检默认回退对齐 12/10（渲染实证高漂移） ---- */
{
  const rr = read('src/reply-review.js');
  ok(!/replyReviewWindowHours \|\| 24/.test(rr) && !/replyReviewBatchLimit \|\| 5/.test(rr)
    && !/Number\(settings\.replyReviewWindowHours\) \|\| 24/.test(rr), 'reply-review 无 24/5 旧回退');
  ok((rr.match(/replyReviewBatchLimit \|\| 10/g) || []).length >= 3, '批量上限回退 10');
  ok(rr.includes('先核对你已有的回复，再为未回复的评论起草。'), '巡检副标题对齐原版');
  const wb = read('src/workbench.js');
  ok(!wb.includes("[72, '72 小时']"), '巡检设置时间范围四档无 72');
  ok(read('src/settings.js').includes('strictNum(s.replyReviewWindowHours) === 72) s.replyReviewWindowHours = 48'),
    '旧 72 值迁移落 48');
  ok(read('src/reply-review-core.js').includes('WINDOW_OPTIONS = [12, 24, 48, 168]'), 'core 窗口选项四档');
}

/* ---- 3) 海报格式对齐 0.1.29 ---- */
{
  const sp = read('src/share-poster.js');
  ok(sp.includes("(t / 10).toFixed(1); };") && !sp.includes("replace(/\\.0$/, '')"),
    'fmtCount 保留一位小数含 .0（view.js truncScale1）');
  ok(sp.includes("? m[2] + '.' + m[3] : '';"), 'fmtDay 点分补零（view.js fmtDay；第十五轮 A 加非法日校验）');
  const wb = read('src/workbench.js');
  ok(wb.includes('range: ranged && ranged.length ? 30 : null'), 'sharePosterData 传 range 窗口');
  ok(wb.includes('cutoff30'), '爆款按 30 天窗口过滤');
}

/* ---- 4) 会员权益行距 + 对标抽屉钮 + Pro 徽章 ---- */
{
  const css = read('src/workbench.css');
  ok(/\.xwb-mem-perks\{display:flex;flex-direction:column;gap:5px\}/.test(css), '权益列表 gap5 对齐 .pro-perks');
  ok(read('src/workbench.js').includes('<div class="xwb-mem-perks">'), '权益行包进 perks 容器');
  ok(css.includes('.xwb-bmadd .xwb-bmdrawerbtn{'), '抽屉钮特异性压过 .xwb-bmadd button 实底');
  ok(read('src/workbench.js').includes("L3('开通 Pro', 'Get Pro', 'Proを開通')"), 'Pro 徽章「开通 Pro」带空格');
}

console.log('round11 ok', n, 'assertions');
