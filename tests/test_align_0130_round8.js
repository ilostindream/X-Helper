'use strict';
/* 0.1.30 第八轮锁定：上架前审计——权限面/CSP/WAR/远程代码/上架材料诚实性。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const mf = JSON.parse(read('manifest.json'));

ok(mf.version === '1.9.283', '未升版');
ok(JSON.stringify(mf.permissions) === JSON.stringify(['storage', 'unlimitedStorage', 'alarms']), 'permissions 精确三项');
ok(!mf.optional_permissions, '无 optional_permissions（nativeMessaging 已移除）');
ok(!(mf.optional_host_permissions || []).includes('https://xhelper.pages.dev/*')
  && mf.host_permissions.includes('https://xhelper.pages.dev/*'), 'xhelper 域 host/optional 去重');
ok(!mf.content_security_policy, '无 CSP 放宽字段，走 MV3 默认');
const war = mf.web_accessible_resources.flatMap((g) => g.resources);
ok(war.length === 7 && war.every((r) => !/\.(js|html|json)$/.test(r)), 'WAR 7 条全静态资源无代码（xbti/loading-dance 移除后；第十八轮 B 删 6 条无引用；r23d 空态精灵图 +2）');
ok(mf.content_scripts.every((c) => c.all_frames === false), 'content_scripts 全 all_frames:false');

/* 远程代码：src 无 eval/Function/动态外部 script（xct-signer 动态 import 为披露项，单独锁校验） */
function walk(d) { return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]); }
const srcFiles = walk(path.join(ROOT, 'src')).filter((f) => /\.(js|html)$/.test(f));
for (const f of srcFiles) {
  const s = fs.readFileSync(f, 'utf8');
  ok(!/(^|[^\w.])eval\s*\(/.test(s), path.relative(ROOT, f) + ' 无 eval(');
  ok(!/new Function\s*\(/.test(s), path.relative(ROOT, f) + ' 无 new Function');
  ok(!/createElement\(['"]script['"]\)/.test(s), path.relative(ROOT, f) + ' 无动态 script 元素');
}
const signer = read('src/xct-signer.js');
ok(signer.includes('abs.twimg.com') && signer.includes('startup-dynamic'), 'xct-signer 动态 import 限 X 自家模块（已披露）');
ok(read('src/background.js').includes("importScripts('text-core.js'"), 'importScripts 仅本地文件');

/* 上架材料诚实性 */
const store = read('STORE.md');
ok(!store.includes('材料已备好'), 'STORE 状态行不再假称材料已备好');
ok(store.includes('材料对应 v1.9.283 定版'), 'STORE 标注材料对应定版');
ok(store.includes('自动向 grok.com 查询'), '详细描述披露 grok.com 额度查询');
ok(store.includes('XGURU-STUDY.md'), 'STORE 提示 Pages 发布前移出 XGURU-STUDY');
const just = fs.existsSync(path.join(ROOT, 'store-assets/PERMISSION-JUSTIFICATIONS.md')) ? read('store-assets/PERMISSION-JUSTIFICATIONS.md') : (console.log('skip store-assets/PERMISSION-JUSTIFICATIONS.md 缺失'), '');
ok(just.includes('Single purpose') && just.includes('unlimitedStorage') && just.includes('xct-signer'), '权限说明草稿含单一用途/逐条理由/远程代码披露');
for (const loc of ['zh_CN', 'en', 'ja']) {
  const d = JSON.parse(read('_locales/' + loc + '/messages.json')).appDesc.message;
  ok(d.length <= 132, loc + ' appDesc ≤132');
}
ok(read('_locales/zh_CN/messages.json').includes('部分联网默认开启可关闭'), 'zh desc 披露默认联网');
ok(read('_locales/en/messages.json').includes('some sync on by default'), 'en desc 披露默认联网');

console.log('round8 store audit: ' + n + ' passed, 0 failed');
