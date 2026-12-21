const assert=require('assert');const fs=require('fs');const path=require('path');
const root=path.join(__dirname,'..');
const js=fs.readFileSync(path.join(root,'src','reply-review.js'),'utf8');
const css=fs.readFileSync(path.join(root,'src','reply-review.css'),'utf8');
const svg=fs.readFileSync(path.join(root,'src','assets','ai-wizard.svg'),'utf8');
// 根因：外部 SVG 作 img 必须带 xmlns，否则浏览器破图
assert.ok(svg.includes('xmlns="http://www.w3.org/2000/svg"'),'ai-wizard.svg 缺 xmlns');
// 审查弹窗四处精灵（扫描舞台/探头/标题/召唤空态）走内联施法 SVG，不再直接 img 外部文件
assert.ok(js.includes('function spriteHtml()'));
assert.ok(js.includes('core.MASCOT_CLOUD_SVG'));
assert.strictEqual((js.match(/spriteHtml\(\)/g)||[]).length,11); // round12 intro/空态 header mascot +2
assert.ok(!js.includes('xam-rv-scan-magic"><img'));
assert.ok(css.includes('.xam-rv-scan-magic svg'));
assert.ok(css.includes('.xam-rv-peek-sprite svg'));
console.log('review sprite inline ok');
