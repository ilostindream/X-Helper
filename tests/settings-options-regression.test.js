'use strict';
/* 第三十八轮 E 区收尾锁（E 子代理被执行风险检查拦停，协调者亲自核）：
 * 巡检默认 12h/10 与商店版 reply-guard.js:16-17 一致，settings/options/D 区回退三处同口径；
 * 文档 Grok 生图口径为待 Stone 拍板未移植；_locales 三语键数齐平。 */
const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('ok -', m); } else { fail++; console.log('FAIL -', m); } };
ok(/replyReviewWindowHours: 12/.test(read('src/settings.js')), 'settings 巡检窗默认 12');
ok(/replyReviewBatchLimit: 10/.test(read('src/settings.js')), 'settings 巡检批默认 10');
ok(/id="rvWindow"><option value="12" selected>/.test(read('src/options.html')), 'options 巡检窗默认选中 12');
ok(/id="rvBatch">.*<option value="10" selected>/.test(read('src/options.html')), 'options 巡检批默认选中 10');
ok(read('README.md').includes('Grok 生图待 Stone 拍板、未移植'), 'README 生图待拍板口径');
ok(read('LISTING.md').includes('Grok 生图待 Stone 拍板、未移植'), 'STORE 生图待拍板口径');
const counts = ['zh_CN', 'en', 'ja'].map(l => Object.keys(JSON.parse(read(`_locales/${l}/messages.json`))).length);
ok(counts[0] === counts[1] && counts[1] === counts[2], '_locales 三语键数齐平 ' + counts.join('/'));
console.log(`结果：${pass} 通过，${fail} 失败`);
process.exit(fail ? 1 : 0);
