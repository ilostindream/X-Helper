const fs=require('fs');const js=fs.readFileSync('src/ai-sprite-front.js','utf8');const css=fs.readFileSync('src/ai-sprite-front.css','utf8');
let f=0;const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)f++};
ok(/followTimer = setTimeout/.test(js)&&/180/.test(js),'settle debounce');
ok(/transition = 'left/.test(js),'smooth glide over');
ok(!/followRaf = requestAnimationFrame\(\(\) => \{ followRaf = 0; placeBesideWorkbench/.test(js),'no per-frame follow');
ok(/\.xf-card::-webkit-scrollbar\{display:none/.test(css),'scrollbar hidden webkit');
ok(/\.xf-card\{[^}]*scrollbar-width:none/.test(css),'scrollbar hidden ff');
process.exit(f?1:0);
