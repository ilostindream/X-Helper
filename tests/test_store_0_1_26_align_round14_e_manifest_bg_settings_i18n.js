// 第十四轮 E 区：manifest/background/设置/i18n 深度排查
// （vs 商店版 0.1.26；媒体备份不恢复，服务端/Grok 生图/post-markdown 不做，品牌 X助手，不升版）
const fs = require('fs'); const path = require('path'); const assert = require('assert'); const vm = require('vm');
const R = path.join(__dirname, '..'); const rd = (p) => fs.readFileSync(path.join(R, p), 'utf8');
let pass = 0, fail = 0;
const check = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const loadSettings = () => {
  const ctx = { window: {}, console, URL }; vm.createContext(ctx); // settings artUrl 用 URL 实解析，vm 须注入浏览器同款全局
  vm.runInContext(rd('src/settings.js'), ctx);
  return ctx.window.XAM.settings;
};

check('manifest 不升版、权限口径不变、无媒体备份残留（原版 storage+alarms + unlimitedStorage）', () => {
  const man = JSON.parse(rd('manifest.json'));
  assert.strictEqual(man.version, '1.9.279');
  assert.deepStrictEqual(man.permissions.slice().sort(), ['alarms', 'storage', 'unlimitedStorage']);
  assert.ok(!man.optional_permissions, '无 nativeMessaging（原版 local-ai 专用，不移植）');
  assert.ok(!JSON.stringify(man).match(/twimg|media[-_]?backup|xguru\.org/i));
  // optional 域名覆盖原版 9 家 AI（商店版 manifest optional_host_permissions）+ 本地回环
  for (const o of ['https://api.openai.com/*', 'https://api.deepseek.com/*', 'https://openrouter.ai/*',
    'https://api.moonshot.ai/*', 'https://api.moonshot.cn/*', 'https://dashscope.aliyuncs.com/*',
    'https://api.siliconflow.cn/*', 'http://localhost/*', 'http://127.0.0.1/*']) {
    assert.ok(man.optional_host_permissions.includes(o), 'optional 含原版 ' + o);
  }
  for (const f of ['src/background.js', 'src/settings.js', 'src/options.html', 'src/popup.html']) {
    assert.ok(!/mediaBackup|媒体备份/.test(rd(f)), f + ' 无媒体备份');
  }
});

check('settings lang BCP47 前缀归一（zh-CN/en-US/ja-JP 不再洗成 auto）', () => {
  const S = loadSettings();
  assert.strictEqual(S.normSettings({ lang: 'zh-CN' }).lang, 'zh');
  assert.strictEqual(S.normSettings({ lang: 'en-US' }).lang, 'en');
  assert.strictEqual(S.normSettings({ lang: 'ja-JP' }).lang, 'ja');
  assert.strictEqual(S.normSettings({ lang: 'auto' }).lang, 'auto');
  assert.strictEqual(S.normSettings({ lang: 'fr' }).lang, 'auto');
  assert.strictEqual(S.normSettings(null).lang, 'auto'); // 原版 core/store.js lang:'auto'
});

check('settings artUrl 与 options 同口径：https/回环 http 收，明文与带凭据拒回默认', () => {
  const S = loadSettings();
  const DEF = S.normSettings(null).artUrl;
  assert.strictEqual(S.normSettings({ artUrl: 'https://example.com/a.md' }).artUrl, 'https://example.com/a.md');
  assert.strictEqual(S.normSettings({ artUrl: 'http://localhost:8080/a.md' }).artUrl, 'http://localhost:8080/a.md');
  assert.strictEqual(S.normSettings({ artUrl: 'http://127.0.0.1/a.md' }).artUrl, 'http://127.0.0.1/a.md');
  assert.strictEqual(S.normSettings({ artUrl: 'http://evil.example/a.md' }).artUrl, DEF);
  assert.strictEqual(S.normSettings({ artUrl: 'https://user:pass@example.com/a.md' }).artUrl, DEF);
  assert.strictEqual(S.normSettings({ artUrl: 'javascript:alert(1)' }).artUrl, DEF);
  assert.strictEqual(S.normSettings({ artUrl: 'https://exa mple.com/a.md' }).artUrl, DEF, '含空格主机名拒（URL 实解析）');
  assert.strictEqual(S.normSettings({ artUrl: 'https://' }).artUrl, DEF, '无主机名拒');
  assert.strictEqual(S.normSettings({ artUrl: 'https://example.com/' + 'a'.repeat(500) }).artUrl, DEF, '超 500 拒');
});

check('heat 阈值钳制闭环：hot>rise 且双双 ≤1e8（rise 顶格反压）', () => {
  const S = loadSettings();
  const a = S.normSettings({ heatRise: 100000000, heatHot: 100000000 });
  assert.ok(a.heatHot > a.heatRise && a.heatHot <= 100000000, JSON.stringify(a));
  const b = S.normSettings({ heatRise: 999999999, heatHot: 1 });
  assert.ok(b.heatHot > b.heatRise && b.heatHot <= 100000000);
  const c = S.normSettings({ heatRise: 5000, heatHot: 4000 });
  assert.deepStrictEqual([c.heatRise, c.heatHot], [5000, 50000]);
  // popup 同式钳制（源码口径一致）
  assert.ok(rd('src/popup.js').includes('hot = Math.min(100000000, rise * 10); if (hot <= rise) rise = Math.floor(hot / 10)'));
});

check('数值控件 max 与 norm clamp 一致（heat 1e8 / rf 1e6，options+popup）', () => {
  const oh = rd('src/options.html'), ph = rd('src/popup.html');
  for (const id of ['heatRise', 'heatHot']) assert.ok(oh.includes('id="' + id + '" min="1" max="100000000"'), id);
  for (const id of ['rfShortRate', 'rfShortAbs', 'rfLongRate', 'rfLongAbs']) assert.ok(oh.includes('id="' + id + '" min="0" max="1000000"'), id);
  for (const id of ['qHeatRise', 'qHeatHot']) assert.ok(ph.includes('id="' + id + '" min="1" max="100000000"'), id);
  for (const id of ['qRfRate', 'qRfAbs']) assert.ok(ph.includes('id="' + id + '" min="0" max="1000000"'), id);
});

check('空数值不落盘：options bindNum 回填、popup rf 空值回默认（与 rfRead 同口径）', () => {
  const oj = rd('src/options.js'), pj = rd('src/popup.js');
  assert.ok(oj.includes("if (!raw || !isFinite(Number(raw)))"), 'bindNum 空值守卫');
  assert.ok(oj.includes('SET.getSettings((s) => { e.target.value = s[key]; })'), 'bindNum 回填当前值');
  assert.ok(pj.includes("const rate = rfNum($('#qRfRate').value, 1000)"), 'popup rf 空值回 1000');
  assert.ok(pj.includes("const abs = rfNum($('#qRfAbs').value, 10000)"), 'popup rf 空值回 10000');
});

check('artUrl 回车与保存按钮同口径申请域名权限，blur 不重复保存', () => {
  const oj = rd('src/options.js');
  assert.ok(oj.includes('artBlurSuppress = true; saveArtUrl(true); artUrlInput.blur()'), '回车申请权限');
  assert.ok(oj.includes('if (artBlurSuppress) { artBlurSuppress = false; return; } saveArtUrl(false)'), 'blur 防重复');
});

check('background 消息面与 i18n 键集复核（原版 sender 校验推广口径不变）', () => {
  const bg = rd('src/background.js');
  assert.ok((bg.match(/isExtSender\(sender\)/g) || []).length >= 2);
  assert.ok(!/telemetry|usage-study|share-trial/.test(bg), '原版遥测/share-trial 服务端不移植');
  const s = require('./helpers/i18n.js').virtualSource();
  const pair = /"((?:[^"\\]|\\.)*)"\s*:\s*"((?:[^"\\]|\\.)*)"/g;
  const parse = (x) => { const d = {}; for (const m of x.matchAll(pair)) d[JSON.parse('"' + m[1] + '"')] = JSON.parse('"' + m[2] + '"'); return d; };
  const en = parse(s.slice(s.indexOf('var EN'), s.indexOf('var JA')));
  const ja = parse(s.slice(s.indexOf('var JA'), s.indexOf('function resolveLang')));
  assert.deepStrictEqual(Object.keys(en).filter((k) => !(k in ja)), []);
  assert.deepStrictEqual(Object.keys(ja).filter((k) => !(k in en)), []);
  for (const loc of ['zh_CN', 'en', 'ja']) {
    const d = JSON.parse(rd('_locales/' + loc + '/messages.json'));
    assert.deepStrictEqual(Object.keys(d).sort(), ['actionTitle', 'appDesc', 'appName', 'appShortName'], loc);
    assert.ok(d.appDesc.message.length <= 132, loc + ' appDesc ≤132');
  }
});

console.log('\n第十四轮 E 区：' + pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
