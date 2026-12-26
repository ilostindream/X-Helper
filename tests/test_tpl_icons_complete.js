const fs=require('fs');const assert=require('assert');
const core=fs.readFileSync('src/ai-sprite-core.js','utf8');
const front=fs.readFileSync('src/ai-sprite-front.js','utf8');
for(const id of ['sharp','surprise','concise','question','story']){
  assert(new RegExp(id+": 'data:image/png;base64,").test(core), 'TPL_ICONS missing '+id);
}
assert(front.includes('TPL_ICONS'), 'front uses TPL_ICONS');
console.log('tpl icons complete ok');
