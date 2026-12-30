// Stone 2026-12-25：今日实时双卡移到工作台最上面；2026-12-29 涨粉趋势自有重写恢复，紧随今日实时下方（旧版原位）
const fs=require('fs');const assert=require('assert');
const wb=fs.readFileSync('src/workbench.js','utf8');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;};
// 完整态：live 在收益大数字/本期曝光之前
const full=wb.indexOf("return renderLiveCards() + renderFanTrendCard() +\n      renderOnboardingGuide('full')");
ok(full>0,'full state live first');
ok(full<wb.indexOf('class="xwb-money',full),'before money');
ok(full<wb.indexOf('class="xwb-expo"',full),'before expo');
// locked 两态同样置顶
ok(wb.includes("return renderLiveCards() + renderFanTrendCard() + meEnrolledBarHtml()"),'enrolled locked top'); // 第十三批轨A：已开通条抽函数
ok(wb.includes("return renderLiveCards() + renderFanTrendCard() +\n        renderOnboardingGuide('full')"),'locked top');
// 旧位置不再重复渲染
ok(!wb.includes("'</div>' +\n      renderLiveCards()"),'no duplicate at old spot');
console.log('live-follower-top',n,'passed');
