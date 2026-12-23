'use strict';
/* 收费层级配置回归：src/monetization-config.js 是 MONETIZATION.md §1 层级表的可执行单一事实源。
 * 只测配置本身（计数 / 指定功能层级 / 额度数值 / 与文档表格一致），不测任何门控行为（尚未实现）。 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const R = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); console.log('  ✓ ' + name); pass++; } catch (e) { console.log('  ✗ ' + name + ' → ' + e.message); fail++; } }

const cfg = require(path.join(ROOT, 'src', 'monetization-config.js'));
/* docs/MONETIZATION.md 是内部文档，不进仓库；缺失时跳过文档一致性断言 */
const docPath = path.join(ROOT, 'docs', 'MONETIZATION.md');
const doc = fs.existsSync(docPath) ? R('docs/MONETIZATION.md') : null;
if (!doc) console.log('  skip docs/MONETIZATION.md 不存在（内部文档未入仓），跳过文档一致性断言');

console.log('收费层级配置（monetization-config）');

t('共 33 项功能（海报、媒体备份已移除，深度解读/粉丝洞察登记），id 唯一，层级取值合法', () => {
  assert.strictEqual(cfg.FEATURES.length, 33);
  assert.strictEqual(new Set(cfg.FEATURES.map((f) => f.id)).size, 33);
  cfg.FEATURES.forEach((f) => assert.ok(cfg.TIERS.includes(f.tier), f.id + ' 层级非法：' + f.tier));
});

t('层级计数：免费 21 / 免费（有限）4 / 纯 Pro 8', () => {
  assert.strictEqual(cfg.countByTier('free'), 21);
  assert.strictEqual(cfg.countByTier('limited'), 4);
  assert.strictEqual(cfg.countByTier('pro'), 8);
});

t('纯 Pro 八项与用户指定一致', () => {
  const pro = cfg.FEATURES.filter((f) => f.tier === 'pro').map((f) => f.id).sort();
  assert.deepStrictEqual(pro, ['archive-csv-export', 'article-import', 'bridge-sync', 'content-block', 'lens-advanced', 'speed-filter', 'earnings-rpm', 'earnings-top'].sort());
});

t('免费（有限）四项及其额度', () => {
  const byId = Object.fromEntries(cfg.FEATURES.map((f) => [f.id, f]));
  assert.strictEqual(byId['poster'], undefined, '海报功能已移除');
  assert.strictEqual(byId['media-batch'], undefined, '媒体批量备份已移除');
  assert.strictEqual(byId['single-media-backup'], undefined, '单推媒体备份已移除');
  assert.strictEqual(byId['mutual-ledger'].limit.resultsPerCategory, 10);
  assert.strictEqual(byId['bulk-unfollow'].limit.maxPerDay, 10);
  assert.strictEqual(byId['shadowban-selfcheck'].tier, 'limited');
  assert.strictEqual(byId['post-deep-read'].tier, 'limited');
  assert.ok(/长图导出与解读历史属 Pro/.test(byId['post-deep-read'].limitNote), '深度解读须注明长图/历史属 Pro');
  assert.ok(/同步/.test(byId['shadowban-selfcheck'].limitNote), '限流自查须注明同步属 Pro');
  cfg.FEATURES.filter((f) => f.tier === 'limited').forEach((f) => assert.ok(f.limitNote, f.id + ' 缺额度说明'));
});

t('AI 三项全免费（BYOK 零成本口径）', () => {
  ['ai-reply', 'ai-rewrite', 'ai-inspiration'].forEach((id) => assert.strictEqual(cfg.tierOf(id), 'free'));
});

if (doc) t('每个功能名都出现在 MONETIZATION.md 层级表中', () => {
  cfg.FEATURES.forEach((f) => {
    const base = f.name.replace(/ · .*$/, '');
    assert.ok(doc.includes(base), '文档缺功能：' + f.name);
  });
});

if (doc) t('MONETIZATION.md 已注明可执行事实源为本配置', () => {
  assert.ok(doc.includes('src/monetization-config.js'), '文档未指向 monetization-config.js');
});

console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
if (fail) process.exitCode = 1;
