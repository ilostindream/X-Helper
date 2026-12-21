'use strict';
/* X助手 · 一键同步源码 → 浏览器加载目录（零依赖）
 *
 * 背景：浏览器实际加载的是本仓库下的 load-this-folder（真实文件副本），
 *       codex / 手工改的是仓库根源码。两者不是同一份，改完源码必须同步，
 *       浏览器点「重新加载」才能看到新版。
 *
 * 用法：
 *   node tools/sync-load-dir.js           # 同步 + 校验
 *   node tools/sync-load-dir.js --check   # 只校验是否一致，不改动（CI/自查用）
 *
 * 安全设计（吸取 12-13 junction/symlink 导致扩展停止注入的教训）：
 *   - 只复制真实文件，绝不创建符号链接 / junction；
 *   - 若加载目录本身是链接（realpath 指向别处）→ 拒绝操作并提示，避免误写源码根；
 *   - 删除 src/icons/_locales 前确认它们是真实目录而非链接；
 *   - 复制后逐文件 SHA-256 比对，不一致以非零码退出。
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const LOAD = path.join(ROOT, 'load-this-folder');
const CHECK_ONLY = process.argv.includes('--check');

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function isLink(p) {
  try { return fs.lstatSync(p).isSymbolicLink(); } catch (e) { return false; }
}

function real(p) {
  try { return fs.realpathSync(p); } catch (e) { return p; }
}

function listFiles(dir, rel) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const name of fs.readdirSync(dir).sort()) {
    const abs = path.join(dir, name);
    const r = rel ? rel + '/' + name : name;
    if (fs.statSync(abs).isDirectory()) out.push(...listFiles(abs, r));
    else out.push(r);
  }
  return out;
}

// 逐文件递归复制真实文件（禁用 cpSync：本环境会异常退出）
function copyTree(srcDir, dstDir) {
  fs.mkdirSync(dstDir, { recursive: true });
  for (const name of fs.readdirSync(srcDir).sort()) {
    const s = path.join(srcDir, name), d = path.join(dstDir, name);
    if (fs.statSync(s).isDirectory()) copyTree(s, d);
    else fs.copyFileSync(s, d);
  }
}

// 需要同步的相对路径：manifest.json + src/ + icons/ + _locales/ 全部文件
// （round8：此前漏 _locales，manifest default_locale 的 __MSG_*__ 在全新加载目录缺失会加载失败）
function manifestRefs() {
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  const set = new Set(['manifest.json']);
  if (m.background && m.background.service_worker) set.add(m.background.service_worker);
  if (m.options_page) set.add(m.options_page);
  if (m.action && m.action.default_popup) set.add(m.action.default_popup);
  Object.values(m.icons || {}).forEach((p) => set.add(p));
  if (m.action && m.action.default_icon) Object.values(m.action.default_icon).forEach((p) => set.add(p));
  if (m.default_locale) set.add('_locales/' + m.default_locale + '/messages.json');
  (m.web_accessible_resources || []).forEach((w) => (w.resources || []).forEach((p) => {
    if (!p.includes('*')) { set.add(p); return; }
    // 0.1.30 xbti scenes/*.webp：glob 展开逐文件进清单校验，漏同步新资源
    // 在此暴露（round8 _locales 教训）；展开为空说明源文件缺失，保留原
    // glob 入清单让下方存在性校验报错。
    const dir = path.dirname(p), base = path.basename(p);
    const re = new RegExp('^' + base.split('*').map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
    let matched = [];
    try { matched = fs.readdirSync(path.join(ROOT, dir)).filter((n) => re.test(n)); } catch (e) {}
    if (matched.length) matched.forEach((n) => set.add(dir + '/' + n));
    else set.add(p);
  }));
  (m.content_scripts || []).forEach((cs) => {
    (cs.js || []).forEach((p) => set.add(p));
    (cs.css || []).forEach((p) => set.add(p));
  });
  return { version: m.version, refs: [...set] };
}

function fail(msg) {
  console.error('✗ ' + msg);
  process.exit(1);
}

function main() {
  const { version, refs } = manifestRefs();
  console.log('源码版本：' + version);

  // 安全闸：加载目录不能是链接（若 realpath 指向源码根，说明是 junction，拒绝）
  if (isLink(LOAD) || real(LOAD) !== path.resolve(LOAD)) {
    fail('加载目录是链接/junction（realpath=' + real(LOAD) + '），拒绝操作。请先删除链接并恢复真实副本。');
  }
  for (const name of ['src', 'icons', '_locales']) {
    const p = path.join(LOAD, name);
    if (fs.existsSync(p) && (isLink(p) || real(p) !== path.resolve(p))) {
      fail('加载目录内的 ' + name + ' 是链接/junction，拒绝操作。');
    }
  }

  if (!CHECK_ONLY) {
    fs.mkdirSync(LOAD, { recursive: true });
    // 先复制到临时目录，全部成功后再替换，避免中途失败留下残缺加载目录。
    // 用逐文件 copyFileSync（本环境 fs.cpSync 会异常退出，禁用）。
    const TMP = path.join(ROOT, 'load-this-folder.syncing');
    try {
      if (fs.existsSync(TMP)) fs.rmSync(TMP, { recursive: true, force: true });
      fs.mkdirSync(TMP, { recursive: true });
      copyTree(path.join(ROOT, 'src'), path.join(TMP, 'src'));
      copyTree(path.join(ROOT, 'icons'), path.join(TMP, 'icons'));
      copyTree(path.join(ROOT, '_locales'), path.join(TMP, '_locales'));
      fs.copyFileSync(path.join(ROOT, 'manifest.json'), path.join(TMP, 'manifest.json'));
      // 校验临时副本无误后再替换正式加载目录
      for (const name of ['src', 'icons', '_locales']) {
        const dst = path.join(LOAD, name);
        if (fs.existsSync(dst)) fs.rmSync(dst, { recursive: true, force: true });
        fs.renameSync(path.join(TMP, name), path.join(LOAD, name));
      }
      fs.copyFileSync(path.join(TMP, 'manifest.json'), path.join(LOAD, 'manifest.json'));
      fs.rmSync(TMP, { recursive: true, force: true });
    } catch (e) {
      try { if (fs.existsSync(TMP)) fs.rmSync(TMP, { recursive: true, force: true }); } catch (_) {}
      fail('同步失败，加载目录可能保持原状：' + (e && e.message || e));
    }
    console.log('已同步真实文件到：' + LOAD);
  } else {
    console.log('校验模式：只检查，不改动');
  }

  // 逐文件 SHA 校验（源码 vs 加载目录）
  const srcFiles = ['manifest.json',
    ...listFiles(path.join(ROOT, 'src'), 'src').map((r) => r),
    ...listFiles(path.join(ROOT, 'icons'), 'icons').map((r) => r),
    ...listFiles(path.join(ROOT, '_locales'), '_locales').map((r) => r)];
  const bad = [];
  for (const rel of srcFiles) {
    const a = path.join(ROOT, rel), b = path.join(LOAD, rel);
    if (!fs.existsSync(b)) { bad.push(rel + '（加载目录缺失）'); continue; }
    if (sha256(a) !== sha256(b)) bad.push(rel + '（内容不同）');
  }
  // manifest 引用的文件必须在加载目录存在
  for (const ref of refs) {
    if (!fs.existsSync(path.join(LOAD, ref))) bad.push(ref + '（manifest 引用但加载目录缺失）');
  }
  if (bad.length) {
    console.error('✗ 校验失败 ' + bad.length + ' 项：');
    bad.slice(0, 20).forEach((b) => console.error('  - ' + b));
    process.exit(1);
  }
  console.log('✓ 校验通过：' + srcFiles.length + ' 个文件 SHA-256 全部一致，manifest 引用齐全');
  console.log('加载目录版本：' + JSON.parse(fs.readFileSync(path.join(LOAD, 'manifest.json'), 'utf8')).version);
  console.log('下一步：到 edge://extensions 给「X助手」点一次「重新加载」。');
}

main();
