const fs=require('fs');const assert=require('assert');
const wb=fs.readFileSync('src/workbench.js','utf8');
for(const k of ['对标近期爆款','爆款特征解读','提炼风格卡']) assert(wb.includes(k),k);
assert(wb.includes('storedBench'),'merge guard');
assert(wb.includes('rawPosts: b.posts'),'persist keeps rawPosts');
assert(wb.includes('对标数据保存失败'),'save error surfaced');
console.log('v1.9.229 bench detail + store ok');
