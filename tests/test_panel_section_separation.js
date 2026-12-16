// 面板板块白色分隔回归：曲线图例 div 必须闭合，否则今日实时/涨粉卡被吞进曝光卡连成一片
const fs = require('fs'); const assert = require('assert');
const js = fs.readFileSync('src/workbench.js', 'utf8');
const css = fs.readFileSync('src/workbench.css', 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('FAIL', name, e.message); } };
t('chartHtml 图例 div 闭合', () => {
  assert.ok(js.includes("C.weekAgoRows(series, (e.dailyRows && e.dailyRows.length ? e.dailyRows : allSeries))) + '</div></div></div>';"));
});
t('三板块独立 soft+10px 白隔原值', () => {
  assert.ok(css.includes('.xwb-expo{margin-top:10px;padding:10px 12px;border-radius:12px;background:var(--soft)}'));
  assert.ok(css.includes('.xwb-live-grid{margin-top:10px;padding:8px 10px;border-radius:10px;background:var(--soft)}'));
  assert.ok(css.includes('.xwb-root .fol-card{margin-top:10px;padding:15px 11px 9px;border-radius:12px;background:var(--soft);border:1px solid var(--line)}'));
  assert.ok(css.includes('.xwb-body{flex:1;overflow-y:auto;padding:2px 14px 10px;position:relative;background:var(--bg)}'));
});
t('曝光卡闭合后才渲染今日实时与涨粉卡', () => {
  const seg = js.slice(js.indexOf('const chartHtml'), js.indexOf('renderCelebrate() +', js.indexOf('const chartHtml')));
  assert.ok(seg.includes('renderLiveCards() +\n      renderFollowerCard()'));
});
console.log(`panel-section-separation: ${pass} pass, ${fail} fail`);
if (fail) process.exit(1);
