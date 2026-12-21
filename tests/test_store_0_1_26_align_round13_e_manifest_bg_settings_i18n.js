// 第十三轮 E 区：manifest/background/设置/i18n 深度排查
// （vs 商店版 0.1.26；媒体备份不恢复，服务端/Grok 生图/post-markdown 不做，品牌 X助手，不升版）
const fs = require('fs'); const path = require('path'); const assert = require('assert'); const vm = require('vm');
const R = path.join(__dirname, '..'); const rd = (p) => fs.readFileSync(path.join(R, p), 'utf8');
let pass = 0, fail = 0;
const check = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

check('manifest 不升版、引用全存在、权限口径不变（原版 storage+alarms + unlimitedStorage）', () => {
  const man = JSON.parse(rd('manifest.json'));
  assert.strictEqual(man.version, '1.9.281');
  assert.deepStrictEqual(man.permissions.slice().sort(), ['alarms', 'storage', 'unlimitedStorage']);
  assert.ok(!man.optional_permissions, '无 nativeMessaging（原版 local-ai 专用，不移植）');
  assert.ok(!JSON.stringify(man).match(/twimg|media[-_]?backup|xguru\.org/i));
  const refs = [];
  for (const cs of man.content_scripts) refs.push(...(cs.js || []), ...(cs.css || []));
  for (const w of man.web_accessible_resources) refs.push(...w.resources);
  refs.push(...Object.values(man.icons), man.action.default_popup, man.options_page, man.background.service_worker);
  for (const r of new Set(refs)) assert.ok((r.includes('*') ? fs.readdirSync(path.join(R, path.dirname(r))).length > 0 : fs.existsSync(path.join(R, r))), '引用存在 ' + r);
  // _locales 三语四键与 manifest 占位符对齐，描述 ≤132（Chrome 上限，原版 extDescription 口径）
  for (const loc of ['zh_CN', 'en', 'ja']) {
    const d = JSON.parse(rd('_locales/' + loc + '/messages.json'));
    assert.deepStrictEqual(Object.keys(d).sort(), ['actionTitle', 'appDesc', 'appName', 'appShortName'], loc);
    assert.ok(d.appDesc.message.length <= 132, loc + ' appDesc ≤132');
    assert.ok(!/XGuru|蓝V大神/.test(JSON.stringify(d)), loc + ' 品牌 X助手');
  }
});

check('background 消息面：全部 onMessage 先过 isExtSender，闹钟仅版本检查（原版 360 分钟周期）', () => {
  const bg = rd('src/background.js');
  const listeners = bg.match(/chrome\.runtime\.onMessage\.addListener\(\(msg, sender/g) || [];
  assert.ok(listeners.length >= 2);
  assert.ok((bg.match(/isExtSender\(sender\)/g) || []).length >= 2, '主监听入口门禁');
  const uc = rd('src/update-check-background.js');
  assert.ok(uc.includes('periodInMinutes: 360'), '原版 update-check/background.js 周期');
  assert.ok(!/telemetry|usage-study|share-trial/.test(bg), '原版遥测/share-trial 服务端不移植');
});

check('内容过滤 UI 不加 bio/low（第九轮定案复核：bio DOM 通道回落正文误导、low 任何强度不生效）', () => {
  for (const [f, fieldId, sevId] of [['src/options.html', 'cfRuleField', 'cfRuleSeverity'], ['src/popup.html', 'qCfField', 'qCfSev']]) {
    const h = rd(f);
    const sel = (id) => (h.match(new RegExp('<select id="' + id + '"[^>]*>([\\s\\S]*?)</select>')) || [])[1] || '';
    assert.ok(sel(fieldId) && !sel(fieldId).includes('value="bio"'), f + ' cf 字段无 bio 死选项');
    assert.ok(sel(sevId) && !sel(sevId).includes('value="low"'), f + ' cf 严重度无 low 死选项');
  }
});

check('options rankLimit 全档 3..20（norm clamp 与 popup 数字框同口径，popup 设任意值 options 不空白）', () => {
  const h = rd('src/options.html');
  const m = h.match(/<select id="rankLimit">([\s\S]*?)<\/select>/);
  assert.ok(m, 'rankLimit select 存在');
  const vals = [...m[1].matchAll(/<option value="(\d+)"[^>]*>/g)].map((x) => Number(x[1])); // 第十八轮 E：容忍默认档 selected
  assert.deepStrictEqual(vals, Array.from({ length: 18 }, (_, i) => i + 3));
  assert.ok(rd('src/popup.html').includes('id="qRankLimit" min="3" max="20"'));
  const ctx = { window: {}, console }; vm.createContext(ctx);
  vm.runInContext(rd('src/settings.js'), ctx);
  const S = ctx.window.XAM.settings;
  assert.strictEqual(S.normSettings({ rankLimit: 7 }).rankLimit, 7);
  assert.strictEqual(S.normSettings({ rankLimit: 2 }).rankLimit, 3);
  assert.strictEqual(S.normSettings({ rankLimit: 99 }).rankLimit, 20);
});

check('i18n EN/JA 键集一致、N 条全档词条齐、E 区 t() 无漏译', () => {
  const s = require('./helpers/i18n.js').virtualSource();
  const pair = /"((?:[^"\\]|\\.)*)"\s*:\s*"((?:[^"\\]|\\.)*)"/g;
  const parse = (x) => { const d = {}; for (const m of x.matchAll(pair)) d[JSON.parse('"' + m[1] + '"')] = JSON.parse('"' + m[2] + '"'); return d; };
  const en = parse(s.slice(s.indexOf('var EN'), s.indexOf('var JA')));
  const ja = parse(s.slice(s.indexOf('var JA'), s.indexOf('function resolveLang')));
  assert.deepStrictEqual(Object.keys(en).filter((k) => !(k in ja)), []);
  assert.deepStrictEqual(Object.keys(ja).filter((k) => !(k in en)), []);
  for (let n = 3; n <= 20; n++) {
    assert.strictEqual(en[n + ' 条'], String(n), 'EN ' + n + ' 条');
    assert.strictEqual(ja[n + ' 条'], n + '件', 'JA ' + n + ' 条');
  }
  assert.ok('简介' in en && '低' in en && '简介' in ja && '低' in ja, '规则列表译名三语齐');
  for (const f of ['src/options.js', 'src/popup.js', 'src/background.js']) {
    const miss = [];
    for (const m of rd(f).matchAll(/\bt\(\s*'((?:[^'\\]|\\.)*)'\s*\)/g)) {
      const key = m[1].replace(/\\n/g, '\n').replace(/\\'/g, "'");
      if (/[一-鿿]/.test(key) && !(key in en)) miss.push(key);
    }
    assert.deepStrictEqual(miss, [], f + ' 漏译 ' + miss.slice(0, 5).join(' | '));
  }
});

check('设置默认值对齐原版 core/store.js 关键项（autoSync/间隔/lang/timezone/巡查默认）', () => {
  const ctx = { window: {}, console }; vm.createContext(ctx);
  vm.runInContext(rd('src/settings.js'), ctx);
  const d = ctx.window.XAM.settings.normSettings(null);
  assert.strictEqual(d.autoSync, true);            // 原版 autoSync:true（settingsFromStorage 强制）
  assert.strictEqual(d.earnSyncIntervalMin, 3);    // 原版 syncIntervalMin:3
  assert.strictEqual(d.lang, 'auto');              // 原版 lang:'auto'
  assert.strictEqual(d.timezone, 'auto');          // 原版 timezone:'auto'
  assert.strictEqual(d.followerRange, 30);         // 原版 followerRange:30
  assert.strictEqual(d.replyReviewWindowHours, 12); // 原版 reply-guard DEFAULT_WINDOW_HOURS
  assert.strictEqual(d.replyReviewBatchLimit, 10);  // 原版 reply-guard DEFAULT_BATCH_LIMIT
  assert.strictEqual(d.aiSpritePeekCooldownMin, 45); // 原版 copilot PEEK_PROFILES.normal 45min
  assert.strictEqual(d.aiSpritePeekDailyMax, 5);    // 原版 copilot PEEK_PROFILES.normal maxPerDay 5
});

console.log('\n第十三轮 E 区：' + pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
