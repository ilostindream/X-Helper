/* v1.9.56 回归测试：推文内联翻译（只保留一条主线）
 *  需求：实现「推文内联翻译」，去掉冗余（整页/选区/输入框/编辑器/iframe/i18n 弹窗），
 *        只做时间线推文正文下的「🌐 译」按需翻译 + 双语对照。
 *  决策：桌面版 X-helper · 双通道引擎（Chrome 内置 Translator 优先，回退已配置 AI）· 按需点击。
 *  覆盖：manifest 第 4 段 content script、settings 开关与规范化、translate.js 结构、
 *        双通道顺序、无新增权限、AI maxTokens、设置页 UI 与导航一致、版本同步。
 *  跑法：node tests/settings-translate-background-regression.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');

const manifest = JSON.parse(read('manifest.json'));
const settingsSrc = read('src/settings.js');
const tr = read('src/translate.js');
const trCss = read('src/translate.css');
const background = read('src/background.js');
const optionsHtml = read('src/options.html');
const optionsJs = read('src/options.js');
const README = read('README.md');
const CHANGELOG = read('CHANGELOG.md');
const STORE = read('LISTING.md');
const popupJs = read('src/popup.js');

let pass = 0, fail = 0;
const queue = [];
let running = false;
function t(name, fn) { queue.push([name, fn]); if (!running) { running = true; runQueue(); } }
function runQueue() {
  if (!queue.length) {
    console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
    if (fail) process.exitCode = 1;
    return;
  }
  const [name, fn] = queue.shift();
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + (e && e.message)); }
  setImmediate(runQueue);
}

/* ---------- ① manifest：第 4 段 content script ---------- */
t('manifest 独立段：translate + 深度解读 + 作者洞察 js/css，document_idle（S5-03 复活：段数/段位不写死）', () => {
  const cs = manifest.content_scripts.find((c) => (c.js || []).includes('src/translate.js'));
  assert.ok(cs, 'translate.js 未注入');
  assert.deepStrictEqual(Array.from(cs.js), ['src/translate.js', 'src/post-deep-read.js', 'src/creator-insight.js']);
  assert.deepStrictEqual(Array.from(cs.css), ['src/translate.css', 'src/post-deep-read.css', 'src/creator-insight.css']);
  assert.strictEqual(cs.run_at, 'document_idle');
  assert.strictEqual(cs.world, 'ISOLATED');
  // S5-03：S1-10 子域收窄后全段同为 apex 两域名（x.com + twitter.com）
  assert.deepStrictEqual(Array.from(cs.matches), ['https://x.com/*', 'https://twitter.com/*']);
});

t('翻译不新增任何权限 / 站点访问（AI 走已有 xam_ai 通道）', () => {
  // S5-03：权限精确集由 permissions.test.js 锁定；此处只守翻译不带入 downloads/翻译站点权限
  assert.ok(!manifest.permissions.includes('downloads'), '不应含 downloads');
  assert.ok(manifest.host_permissions.indexOf('https://translate.google.com/*') < 0, '不应引入谷歌翻译域名');
  assert.ok(manifest.host_permissions.indexOf('https://translate.googleapis.com/*') < 0);
  // translate.js 不发任何第三方请求，只发 xam_ai 消息
  assert.ok(tr.indexOf('fetch(') < 0, 'translate.js 不应自己 fetch');
  assert.ok(tr.indexOf("type: 'xam_ai'") >= 0, 'AI 回退必须走 xam_ai 消息');
  assert.ok(tr.indexOf('chrome.downloads') < 0);
});

/* ---------- ② settings：开关与规范化（vm 真跑 normSettings） ---------- */
t('settings DEFAULTS 含 trEnabled / trEngine / trTarget', () => {
  const sandbox = { window: {}, chrome: { storage: { local: { get() {}, set() {} }, onChanged: { addListener() {} } } } };
  vm.createContext(sandbox);
  vm.runInContext(settingsSrc, sandbox);
  const S = sandbox.window.XAM.settings;
  assert.ok(S, 'settings.js 未挂载 window.XAM.settings');
  const def = S.normSettings(null);
  assert.strictEqual(def.trEnabled, true, '默认应开启（只有点击才发请求，常驻入口合理）');
  assert.strictEqual(def.trEngine, 'auto', '默认双通道');
  assert.strictEqual(def.trTarget, 'zh-Hans', '默认简体中文');
});

t('normSettings 把脏值纠正回白名单（引擎 / 目标语言）', () => {
  const sandbox = { window: {}, chrome: { storage: { local: { get() {}, set() {} }, onChanged: { addListener() {} } } } };
  vm.createContext(sandbox);
  vm.runInContext(settingsSrc, sandbox);
  const S = sandbox.window.XAM.settings;
  const bad = S.normSettings({ trEnabled: false, trEngine: 'google', trTarget: 'fr' });
  assert.strictEqual(bad.trEnabled, false, '显式关闭要保留');
  assert.strictEqual(bad.trEngine, 'auto', '非法引擎回退 auto');
  assert.strictEqual(bad.trTarget, 'zh-Hans', '非法目标语言回退简体');
  assert.strictEqual(S.normSettings({ trEngine: 'builtin' }).trEngine, 'builtin');
  assert.strictEqual(S.normSettings({ trEngine: 'ai' }).trEngine, 'ai');
  assert.strictEqual(S.normSettings({ trTarget: 'ja' }).trTarget, 'ja');
});

/* ---------- ③ translate.js 结构 ---------- */
t('translate.js 具备完整链路：守卫 / 依赖 / 函数齐全', () => {
  assert.ok(tr.indexOf("if (window.__xamTranslate) return;") >= 0, '缺重复注入守卫');
  assert.ok(tr.indexOf('window.XAM && window.XAM.settings') >= 0, '必须复用 settings 模块');
  ['tweetIdOf', 'tweetTextEl', 'textOf', 'looksTarget', 'detectLang',
    'translateBuiltin', 'translateAI', 'runEngine', 'renderWrap', 'ensureWrap', 'doTranslate', 'cachePut']
    .forEach((fn) => assert.ok(tr.indexOf('function ' + fn) >= 0, '缺函数 ' + fn));
});

t('双通道顺序正确：auto 只在语言包就绪时用本地，未就绪直接走 AI', () => {
  const iRun = tr.indexOf('function runEngine');
  assert.ok(iRun >= 0);
  const seg = tr.slice(iRun, iRun + 1400);
  const iBuiltin = seg.indexOf('translateBuiltin(text, target');
  const iAi = seg.indexOf('translateAI(text, target');
  assert.ok(iBuiltin >= 0 && iAi >= 0, 'runEngine 未同时调用两个引擎');
  assert.ok(iBuiltin < iAi, 'auto 分支必须先本地后 AI');
  assert.ok(seg.indexOf('builtinReady(') >= 0, 'auto 分支必须先探测语言包是否就绪（v1.9.57）');
  assert.ok(seg.indexOf('if (st.ok)') >= 0, '只有语言包就绪才走本地，避免死等下载');
  assert.ok(seg.indexOf("engine === 'builtin'") >= 0 && seg.indexOf("engine === 'ai'") >= 0, '缺单引擎分支');
});

t('缓存、虚拟列表复用与滚动让路都已处理', () => {
  assert.ok(/const CACHE_KEY = 'xam_tr_cache_v\d+'/.test(tr), '缺缓存键'); // S5-03 缓存键已升 v2，不写死版号
  assert.ok(tr.indexOf('CACHE_MAX = 600') >= 0, '缺 LRU 上限');
  assert.ok(tr.indexOf('chrome.storage.local.set') >= 0, '缺缓存落盘');
  assert.ok(tr.indexOf('data-tr-id') >= 0, '虚拟列表复用需按推文 ID 校验');
  // S5-03：S1-03 滚动判定统一查中央 XAM.isScrolling()，不再自挂 scroll 监听
  assert.ok(tr.indexOf('XAM.isScrolling') >= 0 && tr.indexOf('scrollingNow()') >= 0, '缺滚动让路');
  assert.ok(tr.indexOf("addEventListener('scroll'") < 0, '不应自挂 scroll 监听（S1-03）');
  assert.ok(tr.indexOf('setInterval') >= 0, '缺 SPA 补扫');
});

t('样式安全：译文用 textContent 写入，不注入 HTML', () => {
  assert.ok(tr.indexOf('txt.textContent = rec.dst') >= 0, '译文必须用 textContent（防注入）');
  assert.ok(tr.indexOf('innerHTML') >= 0, '仅译文块骨架可用 innerHTML');
  const iInner = tr.indexOf('innerHTML');
  const iText = tr.indexOf('txt.textContent = rec.dst');
  assert.ok(iInner < iText, '骨架先建、译文后写');
  assert.ok(trCss.indexOf('.xam-tr-body') >= 0 && trCss.indexOf('.xam-tr-btn') >= 0, '缺样式');
  assert.ok(trCss.indexOf('inherit') >= 0, '译文颜色应继承，浅/深色都可读');
});

/* ---------- ④ 后台：长推文 maxTokens ---------- */
t('后台 AI 支持 payload.maxTokens，长推文不被 400 token 截断', () => {
  // S5-03：现行实现带数值清洗+4096 封顶，守「payload.maxTokens 生效且缺省 400」语义
  assert.ok(/max_tokens: Math\.min\(4096, Math\.max\(64, Math\.round\(strictNumBg\(p\.maxTokens\)\) \|\| 400\)\)/.test(background), 'maxTokens 未按 payload 生效');
});

/* ---------- ⑤ 设置页 UI 与导航 ---------- */
t('设置页新增「翻译」组：开关 / 引擎 / 目标语言', () => {
  assert.ok(optionsHtml.indexOf('id="g-tr"') >= 0, '缺 g-tr 组');
  assert.ok(optionsHtml.indexOf('id="trEnabled"') >= 0);
  assert.ok(optionsHtml.indexOf('id="trEngine"') >= 0);
  assert.ok(optionsHtml.indexOf('id="trTarget"') >= 0);
  assert.ok(optionsHtml.indexOf('href="#g-tr"') >= 0, '侧栏缺入口');
  ['zh-Hans', 'zh-Hant', 'en', 'ja', 'ko'].forEach((v) => assert.ok(optionsHtml.indexOf('value="' + v + '"') >= 0, '缺目标语言 ' + v));
});

t('侧栏导航项与 GROUP_NAMES 一一对应（顺序不能错位）', () => {
  const navHrefs = [];
  const re = /<a href="#(g-[a-z]+)"[^>]*>/g;
  let m;
  while ((m = re.exec(optionsHtml))) navHrefs.push(m[1]);
  const gm = /GROUP_NAMES = \[([^\]]+)\]/.exec(optionsJs);
  assert.ok(gm, '缺 GROUP_NAMES');
  const names = gm[1].split(',').map((x) => x.trim().replace(/^'|'$/g, '')).filter(Boolean);
  assert.strictEqual(navHrefs.length, names.length, '导航项数与分组名数不一致');
  assert.ok(navHrefs.indexOf('g-tr') >= 0, '导航缺 g-tr');
  assert.strictEqual(names.indexOf('推文翻译'), navHrefs.indexOf('g-tr'), '「翻译」标题错位');
});

t('设置页读写绑定到位（load + bindToggle/bindSelect）', () => {
  assert.ok(optionsJs.indexOf("$('trEnabled').checked = s.trEnabled !== false") >= 0, '缺回填');
  assert.ok(optionsJs.indexOf("bindToggle('trEnabled', 'trEnabled')") >= 0, '缺开关绑定');
  assert.ok(optionsJs.indexOf("bindSelect('trEngine', 'trEngine')") >= 0, '缺引擎绑定');
  assert.ok(optionsJs.indexOf("bindSelect('trTarget', 'trTarget')") >= 0, '缺目标语言绑定');
});

/* ---------- ⑥ 版本与文档同步 ---------- */
t('版本同步：manifest / CHANGELOG / 弹窗 / README / STORE 全部一致（相对定位）', () => {
  const V = manifest.version;
  assert.ok(/^\d+\.\d+\.\d+$/.test(V), '版本号格式不对');
  const heads = CHANGELOG.match(/^## v\d+\.\d+\.\d+/gm) || [];
  assert.strictEqual(heads[0], '## v' + V);
  assert.ok(CHANGELOG.indexOf('推文内联翻译') >= 0, 'CHANGELOG 缺功能说明');
  assert.ok(popupJs.indexOf("'v" + V + "'") >= 0, '弹窗更新说明缺少当前版本');
  assert.ok(popupJs.indexOf("'v" + V + "'") >= 0, '弹窗更新说明缺少当前版本');
  assert.ok(README.indexOf('**当前版本 v' + V + '**') >= 0);
  assert.ok(README.indexOf('推文内联翻译（v1.9.56）') >= 0, 'README 缺功能条目');
  assert.ok(STORE.indexOf('x-helper-v' + V + '.zip') >= 0);
  assert.ok(STORE.indexOf('x-helper-v' + V + '.zip') >= 0);
});
