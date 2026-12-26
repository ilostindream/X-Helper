'use strict';
/* 第十轮 C 路：Edge 兼容面 + Firefox 不支持声明回归。
 * 1) manifest 最低版本与实际 API 面对照：只用 storage/runtime/tabs/
 *    permissions/alarms（Edge MV3 全支持），无 sidePanel/offscreen/
 *    declarativeNetRequest/scripting 等单边 API；
 * 2) Popover API（Chromium 114+）在声明下限 112/113 上必须降级；
 * 3) 商店包 manifest 剥 key（Edge Add-ons / Chrome Web Store 拒带 key
 *    的上传包），仓库 manifest 的 key 保留钉本地 ID；
 * 4) Firefox/Safari 不支持在 README/STORE/设置页明说，manifest 无
 *    browser_specific_settings 残留，browser.* 只是注入参数的本地名。 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const R = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); console.log('  ✓ ' + name); pass++; } catch (e) { console.log('  ✗ ' + name + ' → ' + e.message); fail++; } }

const manifest = JSON.parse(R('manifest.json'));
function walkJs(dir, out) {
  for (const n of fs.readdirSync(path.join(ROOT, dir)).sort()) {
    const rel = dir + '/' + n;
    if (fs.statSync(path.join(ROOT, rel)).isDirectory()) walkJs(rel, out);
    else if (n.endsWith('.js')) out.push(rel);
  }
  return out;
}
const srcJs = walkJs('src', []);
const srcAll = srcJs.map((f) => R(f)).join('\n');

console.log('第十轮 C：Edge 兼容 + Firefox 不支持声明');

t('manifest 最低版本 Chrome/Edge 均为 112 且无 Firefox 残留字段', () => {
  assert.strictEqual(manifest.minimum_chrome_version, '112');
  assert.strictEqual(manifest.minimum_edge_version, '112');
  for (const k of ['browser_specific_settings', 'sidebar_action', 'browser_action', 'page_action', 'update_url']) {
    assert.ok(!(k in manifest), 'manifest 不应有 ' + k);
  }
  assert.strictEqual(manifest.background.service_worker, 'src/background.js');
});

t('实际 chrome.* API 面只有 Edge 全支持的五类，无单边 API', () => {
  const tops = [...new Set([...srcAll.matchAll(/\bchrome\.([a-zA-Z]+)/g)].map((m) => m[1]))].sort();
  assert.deepStrictEqual(tops, ['alarms', 'permissions', 'runtime', 'storage', 'tabs']);
  for (const api of ['sidePanel', 'offscreen', 'declarativeNetRequest', 'scripting', 'debugger', 'tabGroups']) {
    assert.ok(!new RegExp('chrome\\.' + api + '\\b').test(srcAll), '不应使用 chrome.' + api);
    assert.ok(!(manifest.permissions || []).includes(api), 'permissions 不应含 ' + api);
  }
  assert.deepStrictEqual([...manifest.permissions].sort(), ['alarms', 'storage', 'unlimitedStorage']);
});

t('browser.* 只是注入 chrome 的本地参数名，无全局 browser 命名空间混用', () => {
  const files = srcJs.filter((f) => /\bbrowser\.(runtime|storage|alarms|tabs)/.test(R(f)));
  assert.deepStrictEqual(files.sort(), ['src/pro/post-tracking/background.js', 'src/store/visibility/background.js', 'src/update-check-background.js']);
  assert.ok(R('src/update-check-background.js').includes('const browser = api || (typeof chrome'));
  assert.ok(R('src/pro/post-tracking/background.js').includes('request(msg,sender,chrome,'));
  assert.ok(!/window\.browser|globalThis\.browser/.test(srcAll));
});

t('Chrome 专有 Translator 在 Edge 降级：特性探测 + auto 回退 AI + 文案标 Edge 148+', () => {
  const tr = R('src/translate.js');
  assert.ok(tr.includes("typeof Translator !== 'undefined'"), 'Translator 须特性探测');
  assert.ok(tr.includes('try { return await translateBuiltin(text, target, onNote); } catch (e) {}'), 'auto 本地失败须回退 AI');
  assert.ok(R('src/options.html').includes('Chrome 138+ / Edge 148+'));
  assert.ok(R('STORE.md').includes('Chrome 138+ / Edge 148+'));
});

t('Popover（114+）在 112/113 降级 hidden，不再无守卫调用', () => {
  const np = R('src/store/notification-people/index.js');
  assert.ok(np.includes("typeof tip.showPopover === 'function'"), '须探测 showPopover');
  assert.ok(np.includes('else tip.hidden = true;'), '不可用时初始 hidden');
  assert.ok(np.includes('.account-tip[hidden] { display:none; }'), 'hidden 须有样式兜底');
  const matches = np.match(/tip\.matches\(':popover-open'\)/g) || [];
  assert.strictEqual(matches.length, 1, ':popover-open 只许出现在 tipOpen 守卫内');
  assert.ok(np.includes('function tipOpen() { return canPopover ?'));
});

t('商店包 manifest 剥 key 且新鲜度/校验通过，仓库 manifest 保留 key', () => {
  assert.ok(typeof manifest.key === 'string' && manifest.key.length > 100, '仓库 manifest key 保留钉本地 ID');
  const rs = require(path.join(ROOT, 'tools', 'release-sync.js'));
  const zip = path.join(os.tmpdir(), 'x-helper-round10c-store.zip');
  rs.buildZip(ROOT, zip);
  const packed = rs.readZipManifest(zip);
  assert.ok(packed, '包内 manifest 可解析');
  assert.ok(!('key' in packed), '包内 manifest 不得带 key（Edge/CWS 拒收）');
  assert.strictEqual(packed.version, manifest.version);
  assert.strictEqual(packed.minimum_edge_version, '112');
  const want = rs.storeManifest(ROOT);
  assert.deepStrictEqual(packed, want);
  assert.deepStrictEqual(rs.verifyZip(zip, manifest), []);
  assert.deepStrictEqual(rs.checkZipFreshness(ROOT, zip), []);
});

t('Firefox/Safari 不支持在 README/STORE/设置页明说且 i18n 齐全', () => {
  assert.ok(R('README.md').includes('Firefox、Safari 不支持'));
  assert.ok(R('STORE.md').includes('Firefox/Safari 不支持'));
  const opt = R('src/options.html');
  assert.ok(opt.includes('浏览器支持'));
  assert.ok(opt.includes('Firefox、Safari 不支持'));
  const en = JSON.parse(R('src/i18n-en.json'));
  const ja = JSON.parse(R('src/i18n-ja.json'));
  for (const k of ['浏览器支持', '仅支持 Chromium 内核浏览器（Chrome / Edge 112+）；Firefox、Safari 不支持，X 官方 App 内也无法使用。',
    '仅浏览器内置翻译（本地、免费、不耗 token）', '双通道：浏览器本地优先，失败回退 AI（推荐）']) {
    assert.ok(en[k], 'en 缺键：' + k);
    assert.ok(ja[k], 'ja 缺键：' + k);
  }
  assert.deepStrictEqual(Object.keys(en).sort(), Object.keys(ja).sort(), 'en/ja 键须齐平');
});

console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
if (fail) process.exitCode = 1;
