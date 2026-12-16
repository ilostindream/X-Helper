'use strict';
/* 小精灵写作面板裁切修复：对照商店版 .cp-bubble（328/14）与 .cp-content overflow-x:hidden。 */
const fs = require('fs'), path = require('path');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) pass++; else { fail++; console.log('FAIL: ' + n); } };
const css = read('src/ai-sprite-front.css'), js = read('src/ai-sprite-front.js');
ok(/\.xf-panel\{[^}]*width:328px[^}]*max-width:calc\(100vw - 24px\)[^}]*box-sizing:border-box/.test(css), '面板宽 328 与原版一致');
ok(/\.xf-card\{overflow-x:hidden;overscroll-behavior:contain\}/.test(css), 'card 横向溢出隐藏（原版 cp-content）');
ok(css.includes('.xf-card>*{max-width:100%;min-width:0}'), '子元素不撑宽');
ok(css.includes('overflow-wrap:anywhere'), '长文本换行');
ok(/\.xf-foot,\.xf-foot-sub\{flex-wrap:wrap\}/.test(css), '底栏按钮可换行不裁切');
ok(js.includes("panel.style.width = width + 'px'"), '定位宽度与 CSS 同步');
ok(js.includes('clampLeft') && js.includes('window.innerWidth - width - 12'), 'left 双向钳制贴边不裁');
console.log(pass + ' pass, ' + fail + ' fail');
if (fail) process.exit(1);
