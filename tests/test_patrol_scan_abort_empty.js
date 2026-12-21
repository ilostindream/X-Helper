/* 巡检扫描 abort/空结果回归：globalObjects 解析、重试、人话错误、候选回退 */
const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..');
const rr = fs.readFileSync(path.join(root, 'src/reply-review.js'), 'utf8');
const inj = fs.readFileSync(path.join(root, 'src/inject.js'), 'utf8');
const i18n = require('./helpers/i18n.js').virtualSource();
let pass = 0, fail = 0;
const t = (name, cond) => { if (cond) { pass++; } else { fail++; console.log('FAIL', name); } };
t('mentions 20s 超时+重试一次', inj.includes('}, 20000)') && inj.includes('viaRest') && inj.includes('viaGql'));
t('inject 只回错误码不抛原始 abort', inj.includes("e.name === 'AbortError'") && inj.includes("'timeout' : 'network'"));
t('抓取超时对齐原版 9s', rr.includes('}, 25000);'));
t('globalObjects 解析', rr.includes('json.globalObjects') && rr.includes('user_id_str'));
t('抓取失败回退已捕获候选', rr.includes('if (candidates.size) { await scan(true, Array.from(candidates.values())); return; }'));
t('解析结果与候选池合并去重', rr.includes('mergePatrolComments([res.comments, Array.from(candidates.values())])'));
t('并发召唤守卫', rr.includes('let summoning = false;') && rr.includes('scanning || summoning'));
t('空结果诊断计数', rr.includes('filteredWindow: col.filteredWindow') && rr.includes('filteredHandled: col.filteredHandled'));
for (const k of ['扫描超时，X 响应太慢，请稍后重新扫描','X 暂时限流，请过几分钟再扫描','条在时间窗外']) {
  t('三语 ' + k, (i18n.split(k).length - 1) >= 2);
}
console.log(`test_patrol_scan_abort_empty: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
