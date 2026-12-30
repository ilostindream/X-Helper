const fs=require('fs');const js=fs.readFileSync('src/ai-sprite-front.js','utf8');const css=fs.readFileSync('src/ai-sprite-front.css','utf8');
let f=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)f++};
ok(/followTimer = setTimeout/.test(js)&&/180/.test(js),'settle debounce');
ok(/transition = 'left/.test(js),'smooth glide over');
ok(!/followRaf = requestAnimationFrame\(\(\) => \{ followRaf = 0; placeBesideWorkbench/.test(js),'no per-frame follow');
ok(/\.xf-card::-webkit-scrollbar\{width:5px\}/.test(css),'scrollbar 5px thin webkit');
ok(/\.xf-card:hover::-webkit-scrollbar-thumb\{background:rgba\(83,100,113,\.26\)\}/.test(css),'scrollbar hover show');
process.exit(f?1:0);
