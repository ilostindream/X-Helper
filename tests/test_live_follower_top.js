// Stone 2026-12-25：今日实时双卡+涨粉趋势移到工作台最上面，其余顺延
const fs=require('fs');const assert=require('assert');
const wb=fs.readFileSync('src/workbench.js','utf8');
let n=0;const ok=(c,m)=>{assert.ok(c,m);n++;};
// 完整态：live+follower 在收益大数字/本期曝光之前
const full=wb.indexOf("return renderLiveCards() +\n      renderFollowerCard() +\n      renderOnboardingGuide('full')");
ok(full>0,'full state live+follower first');
ok(full<wb.indexOf('class="xwb-money',full),'before money');
ok(full<wb.indexOf('class="xwb-expo"',full),'before expo');
// locked 两态同样置顶
ok(wb.includes("return renderLiveCards() + renderFollowerCard() +\n          '<div class=\"xwb-enrolled-bar\">"),'enrolled locked top');
ok(wb.includes("return renderLiveCards() + renderFollowerCard() +\n        renderOnboardingGuide('full')"),'locked top');
// 旧位置不再重复渲染
ok(!wb.includes("'</div>' +\n      renderLiveCards()"),'no duplicate at old spot');
console.log('live-follower-top',n,'passed');
