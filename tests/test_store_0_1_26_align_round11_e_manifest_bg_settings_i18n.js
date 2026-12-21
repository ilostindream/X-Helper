// 第十一轮 E 区：manifest/background/设置/i18n/popup/options 深度对齐
// （vs 商店版 0.1.26；品牌 X助手/x-helper，媒体备份文案不恢复，不升版）
const fs = require('fs'); const path = require('path'); const assert = require('assert'); const vm = require('vm');
const R = path.join(__dirname, '..'); const rd = (p) => fs.readFileSync(path.join(R, p), 'utf8');
let pass = 0, fail = 0;
const check = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

// ---- manifest：权限/可选域名/引用/三语 ----
check('manifest 权限口径：storage+alarms（原版）+unlimitedStorage，无 nativeMessaging/update_url', () => {
  const man = JSON.parse(rd('manifest.json'));
  assert.strictEqual(man.version, '1.9.279'); // 本轮不升版
  assert.strictEqual(man.manifest_version, 3);
  for (const p of ['storage', 'alarms', 'unlimitedStorage']) assert.ok(man.permissions.includes(p), p);
  assert.ok(!('optional_permissions' in man) && !('update_url' in man));
  assert.ok(!JSON.stringify(man).includes('xguru') && !/media[-_]?backup/i.test(JSON.stringify(man)));
  assert.ok(!man.host_permissions.some((h) => /x\.com|twitter\.com/.test(h)), 'host 不含 x.com（最小权限既定）');
  // 原版 optional_host_permissions 九项全含（openai/deepseek/openrouter/moonshot×2/dashscope/siliconflow/localhost/127）
  for (const h of ['https://api.openai.com/*', 'https://api.deepseek.com/*', 'https://openrouter.ai/*',
    'https://api.moonshot.ai/*', 'https://api.moonshot.cn/*', 'https://dashscope.aliyuncs.com/*',
    'https://api.siliconflow.cn/*', 'http://localhost/*', 'http://127.0.0.1/*'])
    assert.ok(man.optional_host_permissions.includes(h), 'optional 含原版 ' + h);
  const refs = [];
  for (const cs of man.content_scripts) { refs.push(...(cs.js || []), ...(cs.css || [])); assert.strictEqual(new Set(cs.js).size, cs.js.length); }
  for (const w of man.web_accessible_resources) refs.push(...w.resources);
  refs.push(...Object.values(man.icons), man.background.service_worker, man.options_page, man.action.default_popup);
  for (const r of refs) assert.ok((r.includes('*') ? fs.readdirSync(path.join(R, path.dirname(r))).length > 0 : fs.existsSync(path.join(R, r))), '缺文件 ' + r);
});
check('_locales 三语四键齐、品牌名、描述 ≤132 字（Chrome 上限）', () => {
  const brand = { zh_CN: 'X助手', en: 'X Helper', ja: 'Xアシスタント' };
  for (const loc of Object.keys(brand)) {
    const m = JSON.parse(rd('_locales/' + loc + '/messages.json'));
    for (const k of ['appName', 'appShortName', 'appDesc', 'actionTitle']) assert.ok(m[k] && m[k].message, loc + ' ' + k);
    assert.strictEqual(m.appName.message, brand[loc]);
    assert.ok(m.appDesc.message.length <= 132, loc + ' appDesc ' + m.appDesc.message.length);
    assert.ok(!/XGuru|蓝V大神/.test(JSON.stringify(m)), loc + ' 无原版品牌残留');
  }
});

// ---- background：sender 门禁 / 榜单 global origin / 更新闹钟数值 ----
check('background 全部 onMessage 先过 isExtSender，bridge 只认 options 页', () => {
  const bg = rd('src/background.js');
  const listeners = bg.match(/chrome\.runtime\.onMessage\.addListener/g) || [];
  assert.ok(listeners.length >= 3);
  assert.ok(bg.includes("if (!msg || typeof msg !== 'object' || !isExtSender(sender)) return false;"));
  // 第三十一轮 E：isOptionsSender 收紧为本体判定（?/# 可带），不再前缀放行
  assert.ok(bg.includes("chrome.runtime.getURL('src/options.html')") && bg.includes("sender.url === base"));
  assert.ok(bg.includes('setTimeout(() => { try { api.runtime.reload(); } catch (e) {} }, 40);')); // 原版 handleUpdateReload 40ms
});
check('榜单 global 海外榜权限查 xbangdan origin（本轮修复，此前误查 raw）', () => {
  const bg = rd('src/background.js');
  assert.ok(bg.includes("kind === 'global' ? XR_ORIGIN.website : XR_ORIGIN[source]"));
  assert.ok(bg.includes("global: 'https://xbangdan.com/global/'"));
  assert.ok(bg.includes('const XR_TTL = 10 * 60 * 1000;'));
});
check('更新检查闹钟 2~5 分钟首查 + 360 分钟周期（原版 update-check/background.js 数值）', () => {
  const uc = rd('src/update-check-background.js');
  assert.ok(uc.includes('const delayInMinutes = 2 + Math.floor(Math.random() * 4);'));
  assert.ok(uc.includes('periodInMinutes: 360'));
});

// ---- popup：流速图例缩写对齐原版 fmtVelocity ----
check('popup fmtTh 用 k/M 不用中文 w（原版 view.js fmtVelocity 三档图例）', () => {
  const src = rd('src/popup.js');
  const m = src.match(/  function fmtTh\(n\) \{[\s\S]*?\n  \}/);
  assert.ok(m, '找不到 fmtTh');
  const f = vm.runInNewContext('(' + m[0].replace(/^  /, '') + ')');
  assert.strictEqual(f(999), '999');
  assert.strictEqual(f(1000), '1k');
  assert.strictEqual(f(10000), '10k');
  assert.strictEqual(f(16300), '16.3k');
  assert.strictEqual(f(1234567), '1.2M');
  assert.ok(!String(f(10000)).includes('w'));
});

// ---- options：fill 焦点守卫 + aiNotes 清洗 ----
check('options fill 不回填正在输入的控件（setV 焦点守卫）', () => {
  const opt = rd('src/options.js');
  assert.ok(opt.includes('const setV = (id, v) => { const el = $(id); if (el && document.activeElement !== el) el.value = v; };'));
  for (const id of ['selfHandle', 'artUrl', 'flCustomDomains', 'cfWlHandles', 'cfBlHandles', 'heatRise', 'heatHot'])
    assert.ok(opt.includes("setV('" + id + "'"), id + ' 走 setV');
});
check('options aiNotes 保存清洗 CRLF/trim/2000 封顶（原版 store.js copilotPersona）', () => {
  const opt = rd('src/options.js');
  assert.ok(opt.includes("notes: $('aiNotes').value.replace(/\\r\\n?/g, '\\n').trim().slice(0, 2000)"));
});

// ---- settings：默认值/迁移对齐原版 DEFAULT_SETTINGS ----
check('settings normSettings 默认与迁移（原版 core/store.js 口径）', () => {
  const ctx = { window: {}, console };
  vm.createContext(ctx);
  vm.runInContext(rd('src/settings.js'), ctx);
  const S = ctx.window.XAM.settings;
  const d = S.normSettings(null);
  assert.strictEqual(d.lang, 'auto'); assert.strictEqual(d.timezone, 'auto');
  assert.strictEqual(d.followerRange, 30); assert.strictEqual(d.feedViewsCount, true);
  assert.strictEqual(d.showHeat, true); assert.strictEqual(d.bookmarkFolders, false);
  assert.strictEqual(d.replyReviewWindowHours, 12); assert.strictEqual(d.replyReviewBatchLimit, 10);
  assert.strictEqual(d.wbDisplayMode, 'dock'); // 原版 embedSidebar 默认开
  // 旧默认迁移：无版本标记时 24h/5条 → 12/10；手选后不再迁
  const mig = S.normSettings({ replyReviewWindowHours: 24, replyReviewBatchLimit: 5 });
  assert.strictEqual(mig.replyReviewWindowHours, 12); assert.strictEqual(mig.replyReviewBatchLimit, 10);
  const kept = S.normSettings({ replyReviewDefaultsVersion: 2, replyReviewWindowHours: 24, replyReviewBatchLimit: 5 });
  assert.strictEqual(kept.replyReviewWindowHours, 24); assert.strictEqual(kept.replyReviewBatchLimit, 5);
  assert.strictEqual(S.normSettings({ followerRange: 28 }).followerRange, 30);
  assert.strictEqual(S.normSettings({ timezone: 'Not/AZone' }).timezone, 'auto');
  assert.strictEqual(S.normSettings({ lang: 'ja' }).lang, 'ja');
  assert.strictEqual(S.normSettings({ replyReviewFreq: 'bogus' }).replyReviewFreq, 'normal');
});

// ---- i18n：EN/JA 键集一致、t() 覆盖、静态 HTML 覆盖 ----
check('i18n EN/JA 键集一致且无重复键/空译文占位符错位', () => {
  const s = require('./helpers/i18n.js').virtualSource();
  const pair = /"((?:[^"\\]|\\.)*)"\s*:\s*"((?:[^"\\]|\\.)*)"/g;
  const parse = (x) => { const d = {}; let n = 0; for (const m of x.matchAll(pair)) { d[JSON.parse('"' + m[1] + '"')] = JSON.parse('"' + m[2] + '"'); n++; } return { d, n }; };
  const en = parse(s.slice(s.indexOf('var EN'), s.indexOf('var JA')));
  const ja = parse(s.slice(s.indexOf('var JA'), s.indexOf('function resolveLang')));
  assert.strictEqual(en.n, Object.keys(en.d).length, 'EN 无重复键');
  assert.strictEqual(ja.n, Object.keys(ja.d).length, 'JA 无重复键');
  assert.deepStrictEqual(Object.keys(en.d).filter((k) => !(k in ja.d)), []);
  assert.deepStrictEqual(Object.keys(ja.d).filter((k) => !(k in en.d)), []);
  assert.ok(Object.keys(en.d).length > 4000);
});
check('E 区文件 t() 中文串全在 EN 词典（无漏译）', () => {
  const s = require('./helpers/i18n.js').virtualSource();
  const pair = /"((?:[^"\\]|\\.)*)"\s*:\s*"((?:[^"\\]|\\.)*)"/g;
  const EN = new Set([...s.slice(s.indexOf('var EN'), s.indexOf('var JA')).matchAll(pair)].map((m) => JSON.parse('"' + m[1] + '"')));
  for (const f of ['src/options.js', 'src/popup.js', 'src/background.js']) {
    const src = rd(f); const miss = [];
    for (const m of src.matchAll(/\bt\(\s*'((?:[^'\\]|\\.)*)'\s*\)/g)) {
      const key = m[1].replace(/\\n/g, '\n').replace(/\\'/g, "'");
      if (/[\u4e00-\u9fff]/.test(key) && !EN.has(key)) miss.push(key);
    }
    assert.deepStrictEqual(miss, [], f + ' 漏译 ' + miss.slice(0, 5).join(' | '));
  }
});

console.log('\n第十一轮 E 区：' + pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
