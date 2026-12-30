'use strict';
/* 第八层第五段 S5-07：体积预算计算唯一口径（此前 r9_perf_soft_scan 与
 * round19b_perf 各一份）。预算数字只登记 tests/budget.json 一处，
 * 只降不升；断言文案用 fmtMB 拼实际预算值，不再写死 MB 数。 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const budget = require('../budget.json');

function injectBytes(manifest) {
  const size = (p) => fs.statSync(path.join(ROOT, p)).size;
  const cs = manifest.content_scripts || [];
  const filesOf = (c) => [...(c.js || []), ...(c.css || [])];
  const byRun = (run) => cs.filter((c) => c.run_at === run).flatMap(filesOf);
  const sum = (list) => list.reduce((s, p) => s + size(p), 0);
  const all = cs.flatMap(filesOf);
  const unique = [...new Set(all)];
  return {
    start: sum(byRun('document_start')),
    end: sum(byRun('document_end')),
    idle: sum(byRun('document_idle')),
    totalAll: sum(all),
    totalUnique: sum(unique),
    uniqueFiles: unique,
  };
}
const fmtMB = (bytes) => (bytes / 1e6).toFixed(2) + 'MB';

module.exports = { budget, injectBytes, fmtMB };
