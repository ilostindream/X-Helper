'use strict';
/* 第九轮 D：发布演练（预检/打包真拦错）+ 真实用户路径断点 + 错误文案人话化。
 * 构造物只在内存/临时目录，不落仓库。 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
const R = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); console.log('  ✓ ' + name); pass++; } catch (e) { console.log('  ✗ ' + name + ' → ' + e.message); fail++; } }

const pf = require(path.join(ROOT, 'tools', 'preflight.js'));
const rs = require(path.join(ROOT, 'tools', 'release-sync.js'));
const manifest = JSON.parse(R('manifest.json'));

console.log('第九轮 D 发布演练与用户路径');

t('预检：当前树 manifest 引用全存在、图标像素逐个与声明一致', () => {
  const r = pf.checkManifest(ROOT, manifest);
  assert.deepStrictEqual(r.problems, []);
  assert.ok(r.notes.some((n) => n.includes('icon128.png 128×128')));
});

t('预检真拦错：构造缺失引用被报出', () => {
  const fake = JSON.parse(JSON.stringify(manifest));
  fake.content_scripts[0].js.push('src/不存在-演练.js');
  const r = pf.checkManifest(ROOT, fake);
  assert.ok(r.problems.some((p) => p.includes('不存在-演练.js')), JSON.stringify(r.problems));
});

t('预检真拦错：图标声明尺寸与实际像素不符被报出', () => {
  const fake = JSON.parse(JSON.stringify(manifest));
  fake.icons['48'] = 'icons/icon16.png';
  const r = pf.checkManifest(ROOT, fake);
  assert.ok(r.problems.some((p) => p.includes('声明 48×48') && p.includes('实际 16×16')), JSON.stringify(r.problems));
});

t('引用清单含 action.default_icon（此前漏）', () => {
  const refs = rs.collectManifestRefs(manifest);
  assert.ok(refs.includes('icons/icon16.png') && refs.includes('icons/icon32.png'));
  const icons = rs.collectManifestIcons(manifest);
  assert.deepStrictEqual(icons.map((i) => i.size).sort((a, b) => a - b), [16, 32, 48, 128]);
});

t('打包真拦错：ZIP 只有 icon16 时逐个报缺其余图标（非任一在包即过）', () => {
  const zipPath = path.join(os.tmpdir(), 'x-helper-round9d-fake.zip');
  try { fs.unlinkSync(zipPath); } catch (e) {}
  execFileSync('zip', ['-q', zipPath, 'manifest.json', 'icons/icon16.png'], { cwd: ROOT });
  const errs = rs.verifyZip(zipPath, manifest).filter((e) => e.includes('图标'));
  assert.strictEqual(errs.length, 3, errs.join('; '));
  assert.ok(errs.some((e) => e.includes('icon32')) && errs.some((e) => e.includes('icon128')));
});

t('预检默认拦截型退出码、--report 恒 0（脚本口径锁定）', () => {
  const src = R('tools/preflight.js');
  assert.ok(src.includes("process.argv.includes('--report')"));
  assert.ok(src.includes('if (!reportOnly) process.exitCode = 1'));
});

t('BYOK：无 Key/地址错带下一步且前缀保留（未配置分型正则不破）', () => {
  const bg = R('src/background.js');
  assert.ok(bg.includes("L3('未设置 API Key：到扩展设置页"));
  assert.ok(bg.includes("L3('AI 接口地址不合法（须为 https，本机调试可用 localhost）："));
  assert.ok(bg.includes("'No API key set:") && bg.includes("'API キーが未設定です："));
});

t('BYOK：HTTP 状态人话化 + 断网不裸抛 Failed to fetch', () => {
  const bg = R('src/background.js');
  assert.ok(bg.includes('function aiHttpHint(status)'));
  assert.ok(bg.includes('aiHttpHint(r.status)'));
  assert.ok(bg.includes('连不上 AI 接口（网络或代理不通）'));
  assert.ok(!bg.includes("new Error('HTTP ' + r.status + (raw"), '裸 HTTP 原文已除');
});

t('content 未配置判定认三语', () => {
  assert.ok(R('src/content.js').includes('No API key set|Invalid AI API address'));
});

t('注册码：格式错与签名错分开提示（options+工作台）', () => {
  for (const f of ['src/options.js', 'src/workbench.js']) {
    const s = R(f);
    assert.ok(s.includes("reason === 'format'"), f);
    assert.ok(s.includes('不像一枚'), f);
    assert.ok(s.includes('校验没通过'), f);
  }
});

t('导入：空 Markdown/只有标题/空链接/HTTP 人话/文件误报已修', () => {
  const s = R('src/article-import.js');
  assert.ok(s.includes('这份 Markdown 是空的'));
  assert.ok(s.includes('只有标题、没有正文'));
  assert.ok(s.includes('还没填文章链接'));
  assert.ok(s.includes('function fetchErrText') && !s.includes('链接打不开（HTTP '), '第十七轮 B 链接错误人话不裸码');
  assert.ok(!s.includes("log(t('文件过大'))"), '文件误报已除');
});

t('新装首启：install 标记 + 设置页下一步横幅可关', () => {
  assert.ok(R('src/background.js').includes('xam_first_run_v1'));
  assert.ok(R('src/options.html').includes('firstRunBanner'));
  const op = R('src/options.js');
  assert.ok(op.includes('initFirstRunBanner') && op.includes('打开 X'));
});

t('文案终检：裸码/未知错误/裸异常不再直达用户', () => {
  assert.ok(!R('src/options.js').includes("'meta-save-failed'"));
  assert.ok(!R('src/mutual.js').includes("t('未知错误')"));
  assert.ok(!R('src/content.js').includes("renderToast(t('操作失败：')"));
  assert.ok(R('src/translate.js').includes('请手动选中译文复制'));
});

console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
if (fail) process.exitCode = 1;
