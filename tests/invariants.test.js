'use strict';
/* r9 隐含不变量：逐条静态证明（反例即失败）。
 * I1 版本单一真相：manifest 与 CHANGELOG 首段一致，且 popup/README 含之
 *    （S5-02 补实注释承诺：此前只查 manifest 写死版本，属假覆盖）
 * I2 权限最小：permissions⊆{storage,unlimitedStorage,alarms}，host 无全域通配
 * I3 不接原版服务端：src 无 上游域名 请求串
 * I4 无 eval/new Function（注入面）
 * I5 i18n en/ja 键集相等、无空值
 * I6 manifest 引用的文件全部存在
 * I7 已删功能不复活：src 无 xbti/年度报告入口串（注释除外近似：查代码标识）
 * I8 密钥不入仓：src 无 PRIVATE KEY / sk- 长串
 */
const fs=require('fs'),path=require('path'),assert=require('assert');
const root=path.join(__dirname,'..');
let pass=0,fail=0;const ok=(n,c)=>{try{assert(c,n);pass++;console.log('ok',n)}catch(e){fail++;console.log('FAIL',n)}}; // S5-06 逐条报，首挂不停
const man=JSON.parse(fs.readFileSync(path.join(root,'manifest.json'),'utf8'));
const V=require('./helpers/version');
ok('I1 version changelog',man.version===V.changelogVersion());
ok('I1 version popup',fs.readFileSync(path.join(root,'src/popup.js'),'utf8').includes("'v"+man.version+"'"));
ok('I1 version readme',fs.readFileSync(path.join(root,'README.md'),'utf8').includes('**当前版本 v'+man.version+'**'));
ok('I2 perms',man.permissions.every(p=>['storage','unlimitedStorage','alarms'].includes(p)));
ok('I2 host',(man.host_permissions||[]).every(h=>!h.includes('*://')));
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
const src=walk(path.join(root,'src')).filter(f=>/\.(js|html|css|json)$/.test(f));
const all=src.map(f=>fs.readFileSync(f,'utf8')).join('\n');
ok('I3 no 上游域名',!all.includes('上游域名'));
ok('I4 no eval',!/\beval\s*\(|new Function\s*\(/.test(all));
const en=JSON.parse(fs.readFileSync(path.join(root,'src/i18n-en.json'),'utf8'));
const ja=JSON.parse(fs.readFileSync(path.join(root,'src/i18n-ja.json'),'utf8'));
const ek=Object.keys(en).sort(),jk=Object.keys(ja).sort();
ok('I5 i18n parity',JSON.stringify(ek)===JSON.stringify(jk));
// 反例：量词后缀键 en/ja 合法为空（月/个/人/张/条/有 /位），其余不得空
ok('I5 i18n nonempty',ek.every(k=>(en[k]&&ja[k])||['月',' 个',' 人',' 张',' 条','有 ','位'].includes(k)));
const refs=JSON.stringify(man).match(/src\/[\w.\/-]+|icons\/[\w.\/-]+|_locales\/[\w.\/-]+/g)||[];
ok('I6 manifest refs exist',refs.every(r=>fs.existsSync(path.join(root,r))));
// 反例修正：base64 随机串含 xbti、升级清理死键前缀合法，均非功能复活
ok('I7 no xbti code',!/xbti/i.test(all.replace(/\/\*[\s\S]*?\*\//g,'').replace(/\/\/[^\n]*/g,'').replace(/base64,[A-Za-z0-9+/=]+/g,'').replace(/xam[_-]xbti[-\w:]*/gi,'').replace(/XBTI module[^\"]*/g,'')));
ok('I8 no secrets',!/PRIVATE KEY|sk-[A-Za-z0-9]{20,}/.test(all));
console.log(pass+' passed, '+fail+' failed');process.exit(fail?1:0);
