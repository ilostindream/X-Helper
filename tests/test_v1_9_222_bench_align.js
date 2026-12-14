const fs=require('fs'),assert=require('assert');
const wb=fs.readFileSync('src/workbench.js','utf8'),css=fs.readFileSync('src/workbench.css','utf8');
for(const k of ['推荐博主','快速关注宝藏博主','一键加入本赛道','已关注','位分身','官方精选包','分享分身包','7天峰值','已存','同步中','bm-drawer','bm-add-preset','bm-write'])assert(wb.includes(k),k);
assert(wb.includes("bmSync.done + '/' + bmSync.total"));
assert(css.includes('.xwb-bmrow')&&css.includes('.xwb-bmpresetgrid'));
assert.ok(Number(JSON.parse(fs.readFileSync('manifest.json','utf8')).version.split('.').pop())>=224);
console.log('v1.9.222 bench align ok');
