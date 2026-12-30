// 第十五轮 E 区：manifest/background/设置/i18n 深度排查
// （vs 商店版 0.1.26；媒体备份不恢复，服务端/Grok 生图/post-markdown 不做，品牌 X助手，不升版）
const fs = require('fs'); const path = require('path'); const assert = require('assert'); const vm = require('vm');
const R = path.join(__dirname, '..'); const rd = (p) => fs.readFileSync(path.join(R, p), 'utf8');
let pass = 0, fail = 0;
const check = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const loadSettings = () => {
  const ctx = { window: {}, console }; vm.createContext(ctx);
  vm.runInContext(rd('src/settings.js'), ctx);
  return ctx.window.XAM.settings;
};

check('manifest 不升版、权限口径不变、无媒体备份残留（原版 storage+alarms + unlimitedStorage）', () => {
  const man = JSON.parse(rd('manifest.json'));
  assert.strictEqual(man.version, require('./helpers/version').EXPECTED_VERSION);
  assert.deepStrictEqual(man.permissions.slice().sort(), ['storage', 'unlimitedStorage']);
  assert.ok(!man.optional_permissions, '无 nativeMessaging（原版 local-ai 专用，不移植）');
  assert.ok(!JSON.stringify(man).match(/twimg|media[-_]?backup|upstream\.org/i));
  for (const f of ['src/background.js', 'src/settings.js', 'src/options.html', 'src/popup.html']) {
    assert.ok(!/mediaBackup|媒体备份/.test(rd(f)), f + ' 无媒体备份');
  }
});

check('resolveTimezone 无浏览器语言按界面语言回退（原版 core/tz.js fallbackLang）', () => {
  const S = loadSettings();
  // vm 内无 navigator.language：en 界面落纽约、zh 落上海、显式时区原样
  assert.strictEqual(S.resolveTimezone('auto', 'en'), 'America/New_York');
  assert.strictEqual(S.resolveTimezone('auto', 'zh'), 'Asia/Shanghai');
  assert.strictEqual(S.resolveTimezone('Asia/Tokyo', 'en'), 'Asia/Tokyo');
  assert.strictEqual(S.resolveTimezone('Not/AZone', 'en'), 'America/New_York');
});

check('background AI 地址同口径校验、空地址不回退默认厂商（原版 callOpenAiCompat）', () => {
  const bg = rd('src/background.js');
  assert.ok(bg.includes('function aiBaseOk(raw)'), 'aiBaseOk 存在');
  assert.ok((bg.match(/const base = aiBaseOk\(/g) || []).length >= 2, 'callLLM/testLLM 共用');
  assert.ok(!/cfg\.base \|\| 'https:\/\/api\.deepseek\.com'/.test(bg), 'callLLM 不默认 DeepSeek');
  assert.ok(!/baseRaw \|\| 'https:\/\/api\.deepseek\.com'/.test(bg), 'testLLM 不默认 DeepSeek');
  // 纯函数切片实测
  const src = bg.slice(bg.indexOf('function aiBaseOk'), bg.indexOf('async function callLLMInner'));
  const ctx = { URL }; vm.createContext(ctx); vm.runInContext(src + ';this.f=aiBaseOk;', ctx);
  assert.strictEqual(ctx.f('https://api.deepseek.com/'), 'https://api.deepseek.com');
  assert.strictEqual(ctx.f('http://localhost:11434/v1'), 'http://localhost:11434/v1');
  assert.strictEqual(ctx.f('http://evil.example/v1'), '');
  assert.strictEqual(ctx.f('https://user:pass@example.com/v1'), '');
  assert.strictEqual(ctx.f('https://example.com/v1?x=1'), '');
  assert.strictEqual(ctx.f(''), '');
  assert.strictEqual(ctx.f(null), '');
});

check('options cf 规则上限 100 真生效（与 norm/popup 同口径）', () => {
  const oj = rd('src/options.js');
  assert.ok(oj.includes('if (cfRules.length >= 100) return;'), '上限守卫');
  assert.ok(!oj.includes('}].slice(0, 100))'), '误置 slice 已除');
});

check('options 备注 handle 校验与 500 封顶（与导入 impHandle 同口径）', () => {
  const oj = rd('src/options.js'), oh = rd('src/options.html');
  assert.ok(oj.includes("if (h && !/^[a-z0-9_]{1,15}$/.test(h))"), 'handle 白名单');
  assert.ok(oj.includes("$('noteText').value.trim().slice(0, 500)"), '备注封顶');
  assert.ok(oh.includes('id="noteText" maxlength="500"'));
});

check('artUrl/selfHandle 回填 norm 后值（空/带凭据被拒回默认不显示原值）', () => {
  const oj = rd('src/options.js');
  assert.ok(oj.includes('artUrlInput.value = (now && now.artUrl) || v'));
  assert.ok(oj.includes("selfInput.value = (now && now.selfHandle) || ''"));
});

check('AI 配置保存封顶与导入一致、控件 maxlength 对齐（原版 copilotPersona 2000）', () => {
  const oj = rd('src/options.js'), oh = rd('src/options.html'), ph = rd('src/popup.html');
  assert.ok(oj.includes("$('aiKey').value.trim().slice(0, 500)"));
  assert.ok(oj.includes("$('aiModel').value.trim().slice(0, 200)"));
  assert.ok(oh.includes('id="aiNotes" rows="8" maxlength="2000"'));
  assert.ok(oh.includes('id="aiKey" maxlength="500"'));
  assert.ok(oh.includes('id="aiModel" maxlength="200"'));
  assert.ok(oh.includes('id="cfRuleValue" maxlength="200"'), 'cf 值与 norm slice(0,200) 对齐');
  assert.ok(ph.includes('id="qCfValue" maxlength="200"'));
});

check('i18n EN/JA 键集一致、JA slab 标签闭合、新 AI 地址文案三语齐', () => {
  const s = require('./helpers/i18n.js').virtualSource();
  const pair = /"((?:[^"\\]|\\.)*)"\s*:\s*"((?:[^"\\]|\\.)*)"/g;
  const parse = (x) => { const d = {}; for (const m of x.matchAll(pair)) d[JSON.parse('"' + m[1] + '"')] = JSON.parse('"' + m[2] + '"'); return d; };
  const en = parse(s.slice(s.indexOf('var EN'), s.indexOf('var JA')));
  const ja = parse(s.slice(s.indexOf('var JA'), s.indexOf('function resolveLang')));
  assert.deepStrictEqual(Object.keys(en).filter((k) => !(k in ja)), []);
  assert.deepStrictEqual(Object.keys(ja).filter((k) => !(k in en)), []);
  for (const k of Object.keys(en).filter((x) => x.startsWith('<label class="slab">'))) {
    assert.ok(en[k].endsWith('</label>') && ja[k].endsWith('</label>'), 'EN/JA slab 均闭合: ' + k.slice(0, 60));
  }
  const k = 'AI 接口地址不合法（须为 https，本机调试可用 localhost）';
  assert.ok(en[k] && ja[k], '新文案 EN/JA 齐');
  for (const loc of ['zh_CN', 'en', 'ja']) {
    const d = JSON.parse(rd('_locales/' + loc + '/messages.json'));
    assert.deepStrictEqual(Object.keys(d).sort(), ['actionTitle', 'appDesc', 'appName', 'appShortName'], loc);
    assert.ok(d.appDesc.message.length <= 132, loc + ' appDesc ≤132');
  }
});

console.log('\n第十五轮 E 区：' + pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
