// 第十轮 E 区：manifest/background/设置/i18n 遗漏扫（vs 商店版 0.1.26，媒体备份不恢复）
// + C 区建议：workbench 写 formula 带 v。
const fs = require('fs'); const path = require('path'); const assert = require('assert');
const R = path.join(__dirname, '..'); const rd = (p) => fs.readFileSync(path.join(R, p), 'utf8');
let pass = 0, fail = 0;
const check = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

// ---- manifest：引用文件全存在、权限口径、媒体备份不恢复 ----
check('manifest 引用文件全存在且 content_scripts 无重复注入', () => {
  const man = JSON.parse(rd('manifest.json')); const refs = [];
  for (const cs of man.content_scripts) { refs.push(...(cs.js || []), ...(cs.css || [])); assert.strictEqual(new Set(cs.js).size, cs.js.length); }
  for (const w of man.web_accessible_resources) refs.push(...w.resources);
  refs.push(...Object.values(man.icons), man.background.service_worker, man.options_page, man.action.default_popup);
  for (const r of refs) assert.ok((r.includes('*') ? fs.readdirSync(path.join(R, path.dirname(r))).length > 0 : fs.existsSync(path.join(R, r))), '缺文件 ' + r);
  assert.strictEqual(man.version, '1.9.281'); // 本轮不升版
  assert.ok(man.permissions.includes('alarms') && man.permissions.includes('storage')); // 原版 manifest permissions
  assert.ok(!JSON.stringify(man).includes('nativeMessaging')); // 原版 local-ai 专用，咱们无此通道不照搬
});
check('媒体备份不恢复（src/manifest 无 mediaBackup 实现）', () => {
  const man = rd('manifest.json'); assert.ok(!/media[-_]?backup/i.test(man));
  for (const f of fs.readdirSync(path.join(R, 'src')).filter((x) => x.endsWith('.js')))
    assert.ok(!/mediaBackup|bkMedia|backupMedia/.test(rd('src/' + f)), f);
});

// ---- background：sender 总门禁 + 更新闹钟数值（原版 update-check/background.js）----
check('background 全部 onMessage 入口先过 isExtSender', () => {
  const bg = rd('src/background.js');
  const listeners = bg.match(/chrome\.runtime\.onMessage\.addListener/g) || [];
  assert.ok(listeners.length >= 3);
  assert.ok(bg.includes("if (!msg || typeof msg !== 'object' || !isExtSender(sender)) return false;"));
  assert.ok(bg.includes('sender.id === chrome.runtime.id'));
});
check('更新检查闹钟 2~5 分钟首查 + 360 分钟周期（原版数值）', () => {
  const uc = rd('src/update-check-background.js');
  assert.ok(uc.includes('const delayInMinutes = 2 + Math.floor(Math.random() * 4);'));
  assert.ok(uc.includes('periodInMinutes: 360'));
});

// ---- 设置：UI 偏好排序白名单与按钮口径一致（本轮修复）----
check('normalizeUiPrefs bmSort velocity / hitSort eng 不被刷新重置，旧 rate 迁 eng', () => {
  const C = require(path.join(R, 'src/workbench-core.js'));
  assert.strictEqual(C.normalizeUiPrefs({ bmSort: 'velocity' }).bmSort, 'velocity');
  assert.strictEqual(C.normalizeUiPrefs({ hitSort: 'eng' }).hitSort, 'eng');
  assert.strictEqual(C.normalizeUiPrefs({ hitSort: 'rate' }).hitSort, 'eng');
  assert.strictEqual(C.normalizeUiPrefs({ bmSort: 'likes', hitSort: 'likes' }).bmSort, 'views');
  assert.strictEqual(C.normalizeUiPrefs({}).bmSort, 'views'); // 原版 DEFAULT_SETTINGS.bmSort
  assert.strictEqual(C.normalizeUiPrefs({}).hitDays, 7); // 原版 range 默认 7
  const wb = rd('src/workbench.js');
  assert.ok(wb.includes("[['views', t('曝光')], ['velocity', t('流速')]]"));
  assert.ok(wb.includes("const sorts = [['views', t('曝光')], ['eng', L3('互动率', 'Eng. rate'")); // 27轮D view.js:2277
});

// ---- C 区建议：formula 写回带 v=FORMULA_VERSION(2) ----
check('workbench genMyFormula 写 slices 带 v，core 版本判据闭环', () => {
  const wb = rd('src/workbench.js');
  assert.ok(wb.includes('myFormula.slices[key] = { v: BC.FORMULA_VERSION || 2,'));
  require(path.join(R, 'src/benchmarks-core.js')); const BC = globalThis.XAM.BenchmarksCore;
  assert.strictEqual(BC.FORMULA_VERSION, 2);
  const base = { topCount: 5, topSig: 'a', now: 1000000000000 };
  const entry = { v: 2, bullets: ['x'], topics: ['y'], at: base.now, topSig: 'a' };
  assert.strictEqual(BC.shouldRefreshFormula({ ...base, entry }).refresh, false);
  assert.strictEqual(BC.shouldRefreshFormula({ ...base, entry: { ...entry, v: 1 } }).reason, 'upgrade');
});

// ---- i18n：EN/JA 词典键集一致、_locales 三语四键齐 ----
check('i18n EN/JA 键集一致且 _locales 三语四键齐', () => {
  const s = require('./helpers/i18n.js').virtualSource();
  const en = s.slice(s.indexOf('var EN'), s.indexOf('var JA')); const ja = s.slice(s.indexOf('var JA'));
  const keys = (x) => new Set([...x.matchAll(/"((?:[^"\\]|\\.)*)"\s*:/g)].map((m) => m[1]));
  const EK = keys(en), JK = keys(ja);
  assert.ok(EK.size > 4000); assert.deepStrictEqual([...EK].filter((k) => !JK.has(k)), []);
  assert.deepStrictEqual([...JK].filter((k) => !EK.has(k)), []);
  for (const loc of ['en', 'ja', 'zh_CN']) {
    const m = JSON.parse(rd('_locales/' + loc + '/messages.json'));
    for (const k of ['appName', 'appShortName', 'appDesc', 'actionTitle']) assert.ok(m[k] && m[k].message, loc + ' ' + k);
  }
});

console.log('\n第十轮 E 区：' + pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
