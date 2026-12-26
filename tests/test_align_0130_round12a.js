/* 0.1.30 round12a：i18n 词典拆分锁定（Stone 2026-12-20 拍板拆分）
 * 词典外移 src/i18n-en.json / i18n-ja.json 按语言懒加载，core 只留运行时；
 * SW 子集见 test_align_0130_round12b.js。文案一字未改，只拆结构。 */
'use strict';
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');
let pass = 0, fail = 0;
function ok(cond, name) { if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); } }

const core = fs.readFileSync('src/i18n-core.js', 'utf8');
const EN = JSON.parse(fs.readFileSync('src/i18n-en.json', 'utf8'));
const JA = JSON.parse(fs.readFileSync('src/i18n-ja.json', 'utf8'));

// 1. 词典完整性：三语键全等（zh 键集 = en = ja），条数不缩水
ok(Object.keys(EN).length === 4111 && Object.keys(JA).length === 4111, 'en/ja 各 4111 键（起势热帖对齐 +3、跳过损坏键 +1、r23d 作者主页洞察 +45、r27a 行业参考单价 +3；2026-12-26 瘦身删孤儿词条 -678）');
ok(Object.keys(EN).every((k) => k in JA) && Object.keys(JA).every((k) => k in EN), 'en/ja 键集全等（顺序本就不同）');
ok(Object.keys(EN).every((k) => typeof EN[k] === 'string' && typeof JA[k] === 'string'), '译文全为字符串');

// 2. core 瘦身：无词典字面量，体积 <32KB（拆前 840,067）
ok(Buffer.byteLength(core) < 32 * 1024, 'core <32KB: ' + Buffer.byteLength(core));
ok(!core.includes('"选择写作分身": "Choose a writing voice"'), 'core 无 EN 词典字面量');
ok(core.includes('xam:i18n-dict') && core.includes('registerDict') && core.includes('onReady'), 'core 含懒加载通道');

// 3. manifest/WAR 不扩面：词典 JSON 不进 WAR、content 主组仍只注册 core
const manifest = JSON.parse(fs.readFileSync('manifest.json', 'utf8'));
const war = JSON.stringify(manifest.web_accessible_resources);
ok(!war.includes('i18n-en') && !war.includes('i18n-ja'), 'WAR 不含词典 JSON');
const main = manifest.content_scripts.find((g) => (g.js || []).includes('src/content.js'));
ok(main.js.includes('src/i18n-core.js') && !main.js.some((f) => f.includes('i18n-en') || f.includes('i18n-ja')), 'content 主组只注册 core');

// 4. ready 扫尾钩子接线
for (const [f, needle] of [
  ['src/content.js', 'I18n.onReady'], ['src/workbench.js', 'I18n.onReady'],
  ['src/x-rank.js', 'I18n.onReady'], ['src/translate.js', 'I18n.onReady'],
  ['src/options.js', 'I18n.onReady'], ['src/popup.js', 'I18n.onReady'],
  ['src/background.js', 'xam:i18n-dict']
]) ok(fs.readFileSync(f, 'utf8').includes(needle), f + ' 含 ' + needle);

// vm 沙箱：模拟 content 上下文（https 页面 + runtime 消息取词典）
function makeCtx(opts) {
  const sent = [];
  const ctx = {
    console, setTimeout: (fn) => { fn(); return 0; }, Promise, CustomEvent: function () {},
    navigator: { languages: [opts.nav || 'zh-CN'], language: opts.nav || 'zh-CN' },
    location: { protocol: opts.protocol || 'https:', hostname: opts.hostname || 'x.com' },
    chrome: {
      runtime: {
        lastError: null,
        getURL: (p) => 'chrome-extension://test/' + p,
        sendMessage: (msg, cb) => { sent.push(msg); opts.onMessage(msg, cb); }
      },
      storage: {
        local: { get: (k, cb) => cb(opts.storage || {}) },
        onChanged: { addListener: (fn) => { ctx._onChanged = fn; } }
      }
    }
  };
  if (opts.fetch) ctx.fetch = opts.fetch;
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(core, ctx);
  return { ctx, sent, I: ctx.XAM.I18n };
}
const tick = () => new Promise((r) => setImmediate(r));

(async () => {
  // 5. zh 用户零加载：不发取词典消息，恒等回退
  {
    const { sent, I } = makeCtx({ storage: { xam_settings_v1: { lang: 'zh' } }, onMessage: () => {} });
    await tick();
    ok(sent.length === 0 && I.getLang() === 'zh' && I.t('知道了') === '知道了', 'zh 零加载恒等');
  }
  // 6. en 用户：就绪前 zh、就绪后翻转 + onReady + 译文
  {
    let respond;
    const { sent, I } = makeCtx({
      storage: { xam_settings_v1: { lang: 'en' } },
      onMessage: (msg, cb) => { respond = () => cb({ ok: true, dict: EN }); }
    });
    let readyLang = null; I.onReady((l) => { readyLang = l; });
    ok(sent.length === 1 && sent[0].type === 'xam:i18n-dict' && sent[0].lang === 'en', 'en 发取词典消息');
    ok(I.getLang() === 'zh' && I.t('知道了') === '知道了', '就绪前保持 zh');
    respond(); await tick(); await tick();
    ok(I.getLang() === 'en' && I.t('知道了') === 'Got it' && readyLang === 'en', '就绪后翻转 en + onReady');
    ok(I.isDictLoaded('en') && !I.isDictLoaded('ja'), '只加载 en 一份');
    // 切 ja：就绪前保持 en（不回落中文混排），就绪后 ja
    const { ctx } = { ctx: null };
    I.applySetting({ lang: 'ja' });
    ok(I.getLang() === 'en', '切 ja 就绪前保持 en');
  }
  // 7. 慢加载丢弃：en 未回先改选 ja，en 回包不翻转
  {
    const cbs = {};
    const { I } = makeCtx({
      storage: { xam_settings_v1: { lang: 'en' } },
      onMessage: (msg, cb) => { cbs[msg.lang] = cb; }
    });
    I.applySetting({ lang: 'ja' });
    cbs.en({ ok: true, dict: EN }); await tick(); await tick();
    ok(I.getLang() === 'zh', '慢 en 回包被丢弃（wanted=ja）');
    cbs.ja({ ok: true, dict: JA }); await tick(); await tick();
    ok(I.getLang() === 'ja' && I.t('知道了') === JA['知道了'], 'ja 就绪翻转');
  }
  // 8. 加载失败重试：前两次失败、第三次成功
  {
    let n = 0;
    const { I } = makeCtx({
      storage: { xam_settings_v1: { lang: 'en' } },
      onMessage: (msg, cb) => { n++; if (n < 3) cb({ ok: false, error: 'x' }); else cb({ ok: true, dict: EN }); }
    });
    await tick(); await tick(); await tick(); await tick();
    ok(n === 3 && I.getLang() === 'en', '失败重试两次后成功 n=' + n);
  }
  // 9. 扩展页 fetch 通道（options/popup）：不走消息
  {
    let fetched = '';
    const { sent, I } = makeCtx({
      protocol: 'chrome-extension:', hostname: 'test',
      storage: { xam_settings_v1: { lang: 'ja' } },
      onMessage: () => {},
      fetch: (url) => { fetched = url; return Promise.resolve({ ok: true, json: () => Promise.resolve(JA) }); }
    });
    await tick(); await tick();
    ok(sent.length === 0 && fetched.endsWith('src/i18n-ja.json') && I.getLang() === 'ja', '扩展页 fetch ja JSON');
  }
  // 10. 全新安装（无 settings，auto 跟随浏览器 en）+ 旧版升级（存量 ja-JP）
  {
    const a = makeCtx({ nav: 'en-US', storage: {}, onMessage: (m, cb) => cb({ ok: true, dict: EN }) });
    await tick(); await tick();
    ok(a.I.getLang() === 'en', '全新安装 auto=en 加载 en');
    const b = makeCtx({ storage: { xam_settings_v1: { lang: 'ja-JP' } }, onMessage: (m, cb) => cb({ ok: true, dict: JA }) });
    await tick(); await tick();
    ok(b.I.getLang() === 'ja', '旧版存量 ja-JP 识别 ja');
  }
  // 11. 缺键回退与品牌覆盖不回归
  {
    const { I } = makeCtx({ storage: { xam_settings_v1: { lang: 'zh' } }, onMessage: () => {} });
    ok(I.t('蓝V大神') === 'X助手', 'zh 品牌覆盖');
    I.registerDict('en', EN); I.setLang('en');
    ok(I.t('不存在的键xyz') === '不存在的键xyz', 'en 缺键回退原文');
    ok(I.translateFragments('粉丝') === EN['粉丝'], 'translateFragments 查表');
  }

  console.log(`round12a i18n split: ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
