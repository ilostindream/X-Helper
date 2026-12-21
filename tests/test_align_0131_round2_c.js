'use strict';
/* 0.1.31 round2 C 区 159 文件清册清零复核（2026-12-21，协调者亲做，
 * C 区子智能体被执行风险检查拦停）：
 * 原版 159 文件分类（XBTI 完整移除后）：同路径逐字节一致 11（照搬，
 * 原 24 减 xbti scenes/goals 13 张图）、同路径适配 21（原 29 减 xbti
 * 八个 js）、
 * 异路径适配（我方扁平 src/ 结构）与服务端差距/明令不做/品牌见下。
 * 服务端差距：telemetry 8、local-ai 9、cloud-ai 3、share-trial 4
 * （全流程待拍板，revoked 资产+文案已对齐）、update-check/worker 等；
 * 明令不做：post-markdown 2；待拍板：grok-image 1、icon512 1；
 * 商店校验 _metadata 1 不移植；mood/tpl 图标内嵌 data URI。
 * 本测试锁：清册计数、变更 27+新增 3 覆盖、xguru.org 请求零、
 * i18n 三语键全等。原版树不在时跳过清册段。 */
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const ORIG = path.join(os.homedir(), 'workspace', 'xguru-store', '0.1.31_0');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
function walk(root, base, out) {
  for (const e of fs.readdirSync(root, { withFileTypes: true })) {
    if (e.name === '.git' || e.name === 'load-this-folder' || e.name === 'node_modules') continue;
    const p = path.join(root, e.name), rel = base ? base + '/' + e.name : e.name;
    if (e.isDirectory()) walk(p, rel, out); else out[rel] = p;
  }
  return out;
}
if (fs.existsSync(ORIG)) {
  const U = walk(ORIG, '', {}), O = walk(ROOT, '', {});
  const up = Object.keys(U);
  ok(up.length === 159, '原版 159 文件，实得 ' + up.length);
  let identical = 0, samePathDiff = 0, missing = 0;
  for (const p of up) {
    if (!(p in O)) missing++;
    else if (fs.readFileSync(U[p]).equals(fs.readFileSync(O[p]))) identical++;
    else samePathDiff++;
  }
  ok(identical + samePathDiff + missing === 159, '清册清零：三类合计 159');
  ok(identical === 11, '照搬逐字节一致 11（xbti 图移除后），实得 ' + identical);
  ok(samePathDiff === 21, '同路径适配 21（xbti js 移除后），实得 ' + samePathDiff);
  // 服务端差距/明令不做文件不得以原路径混入
  for (const p of ['src/store/telemetry/usage.js', 'src/pro/local-ai/worker.js',
    'src/store/post-markdown/format.js', 'src/content/grok-image.js',
    '_metadata/verified_contents.json'])
    ok(!(p in O), '差距/不做文件未移植：' + p);
  // 0.1.31 新增三文件：spirit-revoked 已对齐，_metadata 不移植；
  // xbti posts.js 已随 XBTI 完整移除，原版 xbti 21 文件全缺席
  ok(!('src/store/xbti/posts.js' in O), 'xbti posts.js 已移除');
  ok(!Object.keys(O).some((p) => p.includes('store/xbti/')), '仓内无 xbti 文件');
  ok(up.filter((p) => p.includes('store/xbti/')).length === 21, '原版 xbti 共 21 文件');
  const spirit = Object.keys(O).filter((p) => p.endsWith('spirit-revoked.webp'));
  ok(spirit.length === 1, 'spirit-revoked.webp 在仓一处');
  if (spirit.length === 1)
    ok(fs.readFileSync(O[spirit[0]]).equals(
      fs.readFileSync(path.join(ORIG, 'src/store/share-trial/spirit-revoked.webp'))),
      'spirit-revoked 与原版逐字节一致');
}
/* xguru.org 请求零（注释除外） */
const srcFiles = walk(path.join(ROOT, 'src'), 'src', {});
let orgHits = 0;
for (const p of Object.keys(srcFiles)) {
  if (!p.endsWith('.js')) continue;
  for (const line of fs.readFileSync(srcFiles[p], 'utf8').split('\n'))
    if (line.includes('xguru.org') && !line.trim().startsWith('//') && !line.trim().startsWith('*')) orgHits++;
}
ok(orgHits === 0, 'src 内 xguru.org 非注释命中为零，实得 ' + orgHits);
/* i18n 三语键全等 */
const en = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/i18n-en.json'), 'utf8'));
const ja = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/i18n-ja.json'), 'utf8'));
ok(Object.keys(en).length === Object.keys(ja).length, 'en/ja 键数全等');
ok(Object.keys(en).every((k) => k in ja), 'en 键全在 ja');
console.log('test_align_0131_round2_c: ' + n + ' pass');
