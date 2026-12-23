'use strict';
/* X助手 · 发布同步校验 + 商店 ZIP 构建/验证（零依赖）
 *
 * 用法：node tools/release-sync.js [--out <zip路径>]
 * 做的事：
 *  1. 读 manifest.json 版本；
 *  2. 断言 CHANGELOG.md 首个条目就是该版本；
 *  3. 断言 STORE.md 里所有 x-helper*-v<版本>.zip 包名串的版本与 manifest 一致；
 *  4. 按仓库既定方式打包商店 ZIP（manifest.json 在根 + src/ + icons/）到临时路径
 *     （或 --out 指定路径）；包内 manifest 剥掉 key（Edge Add-ons /
 *     Chrome Web Store 上传带 key 会被拒，仓库 manifest 不动）；
 *  5. 验证 ZIP：manifest.json 在根且无 key、manifest 引用的全部文件都在包内、图标在包内。
 * 任一漂移 → 打印明确原因并以非零码退出。不升版、不改任何文件（除 --out 的 ZIP）。
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const crypto = require('crypto');

function checkChangelog(text, version) {
  const m = text.match(/^## v([\d.]+)/m);
  if (!m) return 'CHANGELOG.md 找不到任何 ## v<版本> 条目';
  if (m[1] !== version) return 'CHANGELOG.md 首个条目是 v' + m[1] + '，manifest 版本是 ' + version;
  return null;
}

function checkStore(text, version) {
  const names = text.match(/x-helper(?:-store)?-v[\d.]+\.zip/g) || [];
  if (!names.length) return 'STORE.md 找不到任何 x-helper*-v<版本>.zip 包名串';
  const bad = names.filter((n) => !n.endsWith('-v' + version + '.zip'));
  if (bad.length) return 'STORE.md 包名版本漂移：' + bad.join(', ') + '（manifest 版本是 ' + version + '）';
  if (!names.some((n) => n.startsWith('x-helper-store-'))) return 'STORE.md 缺商店包名 x-helper-store-v' + version + '.zip';
  return null;
}

function collectManifestRefs(manifest) {
  const refs = new Set();
  const add = (p) => { if (typeof p === 'string' && p) refs.add(p); };
  if (manifest.background && manifest.background.service_worker) add(manifest.background.service_worker);
  add(manifest.options_page);
  if (manifest.options_ui) add(manifest.options_ui.page);
  if (manifest.action) {
    add(manifest.action.default_popup);
    // 第九轮 D：工具栏图标此前不在引用清单，缺文件预检/打包都拦不住
    Object.values(manifest.action.default_icon || {}).forEach(add);
  }
  Object.values(manifest.icons || {}).forEach(add);
  (manifest.content_scripts || []).forEach((cs) => {
    (cs.js || []).forEach(add);
    (cs.css || []).forEach(add);
  });
  (manifest.web_accessible_resources || []).forEach((w) => (w.resources || []).forEach(add));
  if (manifest.side_panel) add(manifest.side_panel.default_path);
  add(manifest.devtools_page);
  if (manifest.sandbox) (manifest.sandbox.pages || []).forEach(add);
  Object.values(manifest.chrome_url_overrides || {}).forEach(add);
  if (manifest.default_locale) refs.add('_locales/' + manifest.default_locale + '/messages.json');
  return [...refs];
}

/** manifest 声明的全部图标（icons + action.default_icon）：{size, path} 逐个验。 */
function collectManifestIcons(manifest) {
  const out = [];
  const seen = new Set();
  const take = (map, where) => {
    for (const [size, p] of Object.entries(map || {})) {
      if (typeof p !== 'string' || !p) continue;
      const k = size + '|' + p;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ size: Number(size) || 0, path: p, where });
    }
  };
  take(manifest.icons, 'icons');
  if (manifest.action) take(manifest.action.default_icon, 'action.default_icon');
  return out;
}

// 商店包只装运行时文件：mobile-ai 是独立嵌套扩展、assets/tests/tools/docs/store-assets
// 都是仓库素材，混进商店包只会增大体积并可能触发审核对嵌套 manifest 的疑问。
// 审计 C 批起 insight-core / monetization-config 已由 manifest 加载（运行时引用），进商店包。
const PACKAGE_EXCLUDE = new Set([]);
const PACKAGE_FORBIDDEN = [
  /^mobile-ai\//, /^assets\//, /^tests\//, /^tools\//, /^docs\//, /^store-assets\//,
  /(^|\/)manifest\.json$/, /\.zip$/,
];
function isForbiddenPackagePath(name) {
  if (name === 'manifest.json') return false;
  if (PACKAGE_EXCLUDE.has(name)) return true;
  return PACKAGE_FORBIDDEN.some((re) => re.test(name));
}

function listPackageFiles(root) {
  const files = ['manifest.json'];
  const walk = (dir, rel) => {
    const abs = path.join(root, dir);
    if (!fs.existsSync(abs)) return;
    for (const name of fs.readdirSync(abs).sort()) {
      const sub = dir ? dir + '/' + name : name;
      const child = path.join(root, sub);
      if (fs.statSync(child).isDirectory()) walk(sub, rel);
      else if (!isForbiddenPackagePath(sub)) files.push(sub);
    }
  };
  for (const dir of ['src', 'icons', '_locales']) walk(dir, true);
  return files;
}

/** 商店包 manifest：第十轮 C——仓库 manifest 的 key 只为本地解压安装
 * 钉住扩展 ID；Edge Add-ons 与 Chrome Web Store 上传包带 key 会被拒
 *（商店自行分配 ID）。商店 ZIP 内的 manifest 必须剥掉 key，其余
 * 字段原样；仓库 manifest 本身不动，本地 ID 不漂移。 */
function storeManifest(root) {
  const m = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  delete m.key;
  return m;
}
function storeManifestText(root) {
  return JSON.stringify(storeManifest(root), null, 2) + '\n';
}

function buildZip(root, outPath) {
  const files = listPackageFiles(root);
  if (fs.existsSync(outPath)) fs.unlinkSync(outPath);
  const manifestText = storeManifestText(root);
  const rest = files.filter((f) => f !== 'manifest.json');
  // manifest.json 在根（剥 key 版），其后 src/ 与 icons/ 全部文件。
  // 优先 Python 标准库 writestr 注入剥 key 的 manifest；无 Python 时
  // 用 zip CLI：先把剥 key 版 manifest 从临时目录打入，再追加其余文件。
  const py = [
    'import sys, zipfile, os',
    'out, root = sys.argv[1], sys.argv[2]',
    'files = sys.argv[3:]',
    'data = sys.stdin.read()',
    'with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:',
    '    z.writestr("manifest.json", data)',
    '    for f in files: z.write(os.path.join(root, f), f)'
  ].join('\n');
  for (const bin of ['python3', 'python']) {
    try {
      execFileSync(bin, ['-c', py, outPath, root, ...rest], { input: manifestText, stdio: ['pipe', 'ignore', 'ignore'] });
      return files;
    } catch (e) { if (fs.existsSync(outPath)) fs.unlinkSync(outPath); }
  }
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'x-helper-store-manifest-'));
  try {
    fs.writeFileSync(path.join(stage, 'manifest.json'), manifestText);
    execFileSync('zip', ['-q', outPath, 'manifest.json'], { cwd: stage, stdio: 'ignore' });
    execFileSync('zip', ['-q', outPath, ...rest], { cwd: root, stdio: 'ignore' });
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
  return files;
}

/** 读商店包内 manifest.json 并解析；读不到返回 null。 */
function readZipManifest(zipPath) {
  const py = 'import sys,zipfile;sys.stdout.write(zipfile.ZipFile(sys.argv[1]).read("manifest.json").decode("utf-8"))';
  for (const bin of ['python3', 'python']) {
    try {
      const out = execFileSync(bin, ['-c', py, zipPath], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      return JSON.parse(out);
    } catch (e) { /* 换下一个解释器 */ }
  }
  try {
    const out = execFileSync('unzip', ['-p', zipPath, 'manifest.json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return JSON.parse(out);
  } catch (e) { return null; }
}

function readZipNames(zipPath) {
  try {
    const out = execFileSync('unzip', ['-Z1', zipPath], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return out.split('\n').map((s) => s.trim()).filter(Boolean);
  } catch (e) {
    const py = 'import sys, zipfile; print("\\n".join(zipfile.ZipFile(sys.argv[1]).namelist()))';
    const out = execFileSync('python', ['-c', py, zipPath], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return out.split('\n').map((s) => s.trim()).filter(Boolean);
  }
}

function verifyZip(zipPath, manifest) {
  const errors = [];
  const names = readZipNames(zipPath);
  if (!names.includes('manifest.json')) errors.push('ZIP 根目录缺 manifest.json');
  for (const ref of collectManifestRefs(manifest)) {
    // WAR 资源可含通配（通配资源）：任一匹配文件在包内即算齐
    const hit = ref.includes('*')
      ? names.some((nm) => {
          const [pre, post] = ref.split('*');
          return nm.startsWith(pre) && nm.endsWith(post || '');
        })
      : names.includes(ref);
    if (!hit) errors.push('ZIP 缺 manifest 引用的文件：' + ref);
  }
  for (const name of names) {
    if (isForbiddenPackagePath(name)) errors.push('ZIP 混入不应打包的文件：' + name);
  }
  // 第九轮 D：图标逐个验在包（此前任一在包即过，缺 32/48 也放行到商店才爆）
  const icons = collectManifestIcons(manifest);
  if (!icons.length) errors.push('manifest 未声明任何图标');
  for (const ic of icons) {
    if (!names.includes(ic.path)) errors.push('ZIP 缺图标文件（' + ic.where + ' ' + ic.size + '）：' + ic.path);
  }
  // 第十轮 C：商店包 manifest 带 key 会被 Edge Add-ons / Chrome Web
  // Store 上传校验拒绝，必须剥掉且版本与仓库一致。
  const packed = names.includes('manifest.json') ? readZipManifest(zipPath) : null;
  if (names.includes('manifest.json') && !packed) errors.push('ZIP 内 manifest.json 无法解析');
  if (packed && 'key' in packed) errors.push('ZIP 内 manifest.json 仍带 key（商店上传会被拒，须用 buildZip 打包剥掉）');
  if (packed && packed.version !== manifest.version) errors.push('ZIP 内 manifest 版本 ' + packed.version + ' 与仓库 ' + manifest.version + ' 不一致');
  return errors;
}

function readZipHashes(zipPath) {
  const py = 'import sys,zipfile,hashlib,json;z=zipfile.ZipFile(sys.argv[1]);print(json.dumps({n:hashlib.sha256(z.read(n)).hexdigest() for n in z.namelist() if not n.endswith("/")} ))';
  const out = execFileSync('python3', ['-c', py, zipPath], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  return JSON.parse(out);
}
/** 商店包新鲜度：包内每个文件须与当前源码逐字节一致，防同名旧包冒充新源码提交。
 * manifest.json 例外（第十轮 C）：包内是剥 key 版，与仓库 manifest
 * 逐字段比对（除 key 外全等）而非逐字节。 */
function checkZipFreshness(root, zipPath) {
  const errors = [];
  if (!fs.existsSync(zipPath)) return ['商店包不存在：' + zipPath];
  let hashes;
  try { hashes = readZipHashes(zipPath); } catch (e) { return ['商店包无法读取：' + zipPath]; }
  const files = listPackageFiles(root);
  for (const f of files) {
    if (!hashes[f]) { errors.push('商店包缺文件（已过期）：' + f); continue; }
    if (f === 'manifest.json') {
      const packed = readZipManifest(zipPath);
      if (!packed) { errors.push('商店包内 manifest.json 无法解析'); continue; }
      if ('key' in packed) errors.push('商店包内 manifest.json 仍带 key（商店上传会被拒，须重新打包）');
      const want = storeManifest(root);
      const canon = (v) => Array.isArray(v) ? v.map(canon)
        : (v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
      if (JSON.stringify(canon(packed)) !== JSON.stringify(canon(want))) errors.push('商店包内容已过期：manifest.json（除 key 外字段与仓库不一致）');
      continue;
    }
    const h = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, f))).digest('hex');
    if (h !== hashes[f]) errors.push('商店包内容已过期：' + f);
  }
  for (const name of Object.keys(hashes)) {
    if (!files.includes(name)) errors.push('商店包混入非打包文件：' + name);
  }
  return errors;
}

function verify(root, outPath) {
  const errors = [];
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  const version = manifest.version;
  const e1 = checkChangelog(fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8'), version);
  if (e1) errors.push(e1);
  const e2 = checkStore(fs.readFileSync(path.join(root, 'STORE.md'), 'utf8'), version);
  if (e2) errors.push(e2);
  let zipPath = outPath || null;
  if (!errors.length) {
    zipPath = zipPath || path.join(os.tmpdir(), 'x-helper-store-v' + version + '-verify.zip');
    buildZip(root, zipPath);
    errors.push(...verifyZip(zipPath, manifest));
  }
  return { ok: errors.length === 0, errors, version, zipPath };
}

if (require.main === module) {
  const argv = process.argv.slice(2);
  const outIdx = argv.indexOf('--out');
  const outPath = outIdx >= 0 ? path.resolve(argv[outIdx + 1]) : null;
  const root = path.join(__dirname, '..');
  const chkIdx = argv.indexOf('--check');
  if (chkIdx >= 0) {
    const zipPath = path.resolve(argv[chkIdx + 1]);
    const errs = checkZipFreshness(root, zipPath);
    if (errs.length) {
      console.error('release-sync 新鲜度失败：' + zipPath);
      errs.forEach((e) => console.error('  ✗ ' + e));
      process.exit(1);
    }
    console.log('release-sync 新鲜度通过：' + zipPath + ' 与当前源码一致');
    process.exit(0);
  }
  const r = verify(root, outPath);
  if (!r.ok) {
    console.error('release-sync 失败（版本 ' + r.version + '）：');
    r.errors.forEach((e) => console.error('  ✗ ' + e));
    process.exit(1);
  }
  console.log('release-sync 通过：版本 ' + r.version + '，CHANGELOG/STORE 同步，ZIP 已构建并验证 → ' + r.zipPath);
}

module.exports = { checkChangelog, checkStore, collectManifestRefs, collectManifestIcons, listPackageFiles, buildZip, verifyZip, verify, isForbiddenPackagePath, checkZipFreshness, storeManifest, readZipManifest };
