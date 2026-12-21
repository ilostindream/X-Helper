'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert');
const R=path.join(__dirname,'..');
const rd=p=>fs.readFileSync(path.join(R,p),'utf8').replace(/\r\n/g,'\n');
let n=0; const ok=(c,m)=>{assert(c,m);n++;};
// settings defaults + norm
const set=rd('src/settings.js');
ok(/trWriteMode: 'literal'/.test(set),'default literal');
ok(/trWriteTarget: 'en'/.test(set),'default target en');
ok(/s\.trWriteMode = s\.trWriteMode === 'native'/.test(set),'norm mode');
ok(/\['en', 'ja', 'ko'\]\.indexOf\(s\.trWriteTarget\)/.test(set),'norm target');
// unified API in translate.js
const tr=rd('src/translate.js');
ok(/function translateText\(text, target, opts\)/.test(tr),'translateText opts');
ok(/opts\.mode === 'native'/.test(tr)&&/rewriteNativeAI/.test(tr),'native branch');
ok(/改写成母语者会发的推文/.test(tr)&&/不是直译|这是改写不是直译/.test(tr),'native prompt');
ok(/@用户名、#话题、链接、emoji/.test(tr),'prompt keeps tokens');
// content: single button, label by mode/target, shared target passed
const c=rd('src/content.js');
ok(/a2eMode\(\)/.test(c)&&/a2eTarget\(\)/.test(c),'mode/target helpers');
ok(/api\(src, a2eTarget\(\), \{ mode: a2eMode\(\) \}\)/.test(c),'shared target + mode passed');
ok((c.match(/xam-native-btn/g)||[]).length===0,'no second button');
ok(/t\('母语化'\)/.test(c)&&/中译日/.test(c)&&/中译韩/.test(c),'labels');
// options UI
const h=rd('src/options.html'),o=rd('src/options.js');
ok(/id="trWriteMode"/.test(h)&&/id="trWriteTarget"/.test(h),'settings selects');
ok(/bindSelect\('trWriteMode'/.test(o)&&/bindSelect\('trWriteTarget'/.test(o),'bound');
// i18n both dicts
const i=require('./helpers/i18n.js').virtualSource();
for(const k of ['"母语化"','"翻译模式"','"目标语言（直译 / 母语化共用）"'])
  ok(i.split(k).length-1>=2,'i18n '+k);
// version sync
const v=JSON.parse(rd('manifest.json')).version;
ok(rd('CHANGELOG.md').includes('## v'+v),'changelog version');
console.log('test_v1_9_149_native_rewrite: '+n+' pass');
