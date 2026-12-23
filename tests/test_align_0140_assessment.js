/* XGuru 0.1.40 对齐评估锁定（2026-12-23，第十一轮 A 路）
 * 官方包 ~/workspace/xguru-store/0.1.40_0 与 0.1.38_0 全量 diff：
 * 变更仅 manifest 版本号+content_scripts 换文件、src/content/main.js 的
 * local-ai 挂钩（executeBatchReplySend control 参数、巡检 active/verify、
 * openReview/sendReview/cancelScan 暴露）、src/pro/local-ai/* 整簇
 * （新增 replies.js/handoff.js、删 approval.js，其余 7 文件改动，走
 * xguru.org/api/pro/local-ai 服务端+nativeMessaging 本地 CLI 交接）、
 * src/store/post-markdown/actions.js 新增 markdown/page 导出 kind
 * （供 local-ai pageData 取数）、icons 五尺寸品牌图标重绘。
 * 按 Stone 既定口径：local-ai 服务端不接、post-markdown 不做、品牌
 * 资产不跟，故 0.1.40 无可移植项；本测试锁定该结论防后续轮次误带回。
 * 权限：原版 0.1.40 permissions/host_permissions/optional_permissions
 * 与 0.1.38 完全一致，无扩大。 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function ok(cond, msg) { if (cond) pass++; else { fail++; console.log('FAIL: ' + msg); } }

ok(!fs.existsSync(path.join(ROOT, 'src/pro/local-ai')), '无 local-ai 模块目录（服务端桥不移植）');
ok(!fs.existsSync(path.join(ROOT, 'src/store/post-markdown')), '无 post-markdown 模块目录（既定不做）');

const man = fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8');
ok(!man.includes('xguru.org'), 'manifest 无 xguru.org');
ok(!man.includes('nativeMessaging'), 'manifest 无 nativeMessaging（local-ai 专用）');
ok(!man.includes('local-ai'), 'manifest 无 local-ai 注入条目');

function walk(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(js|json|html)$/.test(e.name)) out.push(p);
  }
  return out;
}
const files = walk(path.join(ROOT, 'src'), []);
ok(files.length > 50, 'src 文件清册非空（' + files.length + '）');
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8');
  const rel = path.relative(ROOT, f);
  // xguru.org 只许出现在注释出处里，不许出现在请求面
  for (const line of s.split('\n')) {
    if (line.includes('xguru.org')) {
      ok(/^\s*(\/\/|\/\*|\*)/.test(line), 'xguru.org 只在注释: ' + rel);
    }
  }
  ok(!/\bsendReview\b|\bopenReview\b|\bcancelScan\b/.test(s), '无 local-ai 巡检挂钩: ' + rel);
}

console.log(pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
