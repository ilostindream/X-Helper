'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert');
const wb=fs.readFileSync(path.join(__dirname,'..','src','workbench.js'),'utf8');
const css=fs.readFileSync(path.join(__dirname,'..','src','workbench.css'),'utf8');
let pass=0,fail=0;const t=(n,f)=>{try{f();pass++;}catch(e){fail++;console.log('FAIL',n,e.message);}};
t('page size 30',()=>assert(wb.includes('const EXP_PAGE = 30'))); // 原版源码 PAGE_SIZE=30，纠正旧误读
t('pager multi only',()=>assert(wb.includes('totalPages > 1 ?')));
t('7d single mode compute',()=>{assert(wb.includes('只算当前模式'));assert(!wb.includes('const pub = EX.publishedBreakdown'));});
t('time slice scan',()=>assert(wb.includes('sliceStart')));
t('rank circle css',()=>assert(css.includes('border-radius:50%')));
t('version',()=>assert(require('../manifest.json').version>='1.9.227'));
console.log(pass+' passed, '+fail+' failed');process.exit(fail?1:0);
