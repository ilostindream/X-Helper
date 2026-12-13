const fs=require('fs');const assert=require('assert');
const inj=fs.readFileSync('src/inject.js','utf8'),wb=fs.readFileSync('src/workbench.js','utf8');
assert(inj.includes('grok_translated_post_with_availability')&&inj.includes('grokTranslatedPostWithAvailability'));
assert(wb.includes('HOT_CACHE_KEY')&&wb.includes('loadHotCache')&&wb.includes('limit: 40'));
assert(wb.includes('translatedText')&&wb.includes('scheduleHotCache'));
assert(JSON.parse(fs.readFileSync('manifest.json','utf8')).version==='1.9.220');
console.log('v1.9.220 hot radar ok');
