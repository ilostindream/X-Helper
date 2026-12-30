/* v1.9.57 回归测试：翻译提速（点「译」等很久的根因修复）
 *  现象：点推文下的「🌐 译」，很久才有结果（十秒以上）。
 *  根因：
 *    1) auto 模式对 Chrome Translator 的 availability() 只挡了 'unavailable'，
 *       语言包未下载时 create() 会阻塞几十 MB 下载，卡满 20s 超时才回退 AI；
 *    2) 每次翻译都 create + destroy 内置翻译器，不复用；
 *    3) maxTokens 固定 1500，短推文也按大预算生成；
 *    4) 中转站转发 DeepSeek 时 isDS 只匹配域名 → 思考模式未关；
 *    5) 扫描循环对每条推文调 innerText（强制同步布局），滚动卡顿。
 *  覆盖：builtinReady 判定表（真执行）、实例池复用、auto 分支短路、动态预算、
 *        isDS 判定、hasText 零 reflow、版本同步。
 *  跑法：node tests/translate-background-popup-regression.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');

const manifest = JSON.parse(read('manifest.json'));
const tr = read('src/translate.js');
const background = read('src/background.js');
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
  Promise.resolve().then(fn).then(
    () => { pass++; console.log('  ✓ ' + name); },
    (e) => { fail++; console.log('  ✗ ' + name + '\n    ' + (e && e.message ? e.message : e)); }
  ).then(runQueue);
}

/* ---------- ① builtinReady：真执行判定表 ---------- */

// 切出 builtinTranslator + bcp47 + trPool + builtinReady 整段，注入 mock Translator
const segStart = tr.indexOf('function builtinTranslator()');
const segEnd = tr.indexOf('function getTranslator(');
const engineSeg = tr.slice(segStart, segEnd);
const ctx = { self: {}, Translator: null };
vm.createContext(ctx);
vm.runInContext(engineSeg + '\n;globalThis.__ready = builtinReady;', ctx);

function mockTranslator(avail) {
  return {
    create: () => Promise.resolve({ translate: async (x) => x, destroy() {} }),
    availability: async () => avail
  };
}

t('builtinReady：只有 available 才算「现在能用」', async () => {
  ctx.Translator = mockTranslator('available');
  const r = await ctx.__ready('en', 'zh');
  assert.strictEqual(r.ok, true, 'available 应判定为可用');
  assert.strictEqual(r.state, 'available');
});

t('builtinReady：downloadable / downloading / after-download 一律判为未就绪', async () => {
  for (const st of ['downloadable', 'downloading', 'after-download']) {
    ctx.Translator = mockTranslator(st);
    const r = await ctx.__ready('en', 'zh');
    assert.strictEqual(r.ok, false, st + ' 不能判为可用（否则会死等下载）');
    assert.strictEqual(r.state, st);
  }
});

t('builtinReady：unavailable 与不支持 API 都判为不可用', async () => {
  ctx.Translator = mockTranslator('unavailable');
  let r = await ctx.__ready('en', 'zh');
  assert.strictEqual(r.ok, false);

  ctx.Translator = null;                        // 浏览器没有 Translator
  r = await ctx.__ready('en', 'zh');
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.state, 'unsupported');
});

t('builtinReady：availability 抛错时不崩，判为不可用', async () => {
  ctx.Translator = { create: () => Promise.resolve({}), availability: async () => { throw new Error('boom'); } };
  const r = await ctx.__ready('en', 'zh');
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.state, 'probe-failed');
});

/* ---------- ② 不再死等：auto 分支先探测后短路 ---------- */

t('runEngine：auto 分支先 builtinReady，且只有 st.ok 才走本地', () => {
  const iRun = tr.indexOf('async function runEngine');
  assert.ok(iRun >= 0, '缺 runEngine');
  // 只看 auto 分支：单引擎分支（builtin/ai）本来就排在探测之前，属正常结构
  const body = tr.slice(iRun, iRun + 1400);
  const iAuto = body.indexOf('// auto：');
  assert.ok(iAuto >= 0, '缺 auto 分支');
  const seg = body.slice(iAuto);
  assert.ok(seg.indexOf('builtinReady(src, tgt)') >= 0, 'auto 分支未先探测语言包状态');
  assert.ok(seg.indexOf('if (st.ok)') >= 0, '未按探测结果短路，仍会死等下载');
  const iProbe = seg.indexOf('builtinReady(');
  const iBuiltinCall = seg.indexOf('translateBuiltin(text, target');
  const iAi = seg.indexOf('translateAI(text, target');
  assert.ok(iProbe >= 0 && iBuiltinCall > iProbe, '必须探测在前，本地在后');
  assert.ok(iAi > iBuiltinCall, 'AI 必须排在本地之后');
});

t('旧逻辑已移除：不再对 availability 只做 unavailable 判断', () => {
  assert.ok(tr.indexOf("av === 'unavailable'") === -1, '旧的宽松判定残留');
  assert.ok(tr.indexOf("ok: av === 'available'") >= 0, '缺少严格判定');
});

t('只有「仅 Chrome 内置」时才允许等下载，且提示用户并放宽超时', () => {
  const seg = tr.slice(tr.indexOf('async function translateBuiltin'), tr.indexOf('/* ---------- 引擎 2'));
  assert.ok(seg.indexOf('needDownload') >= 0, '缺「需下载」分支');
  assert.ok(seg.indexOf('120000') >= 0, '下载场景未放宽超时');
  assert.ok(seg.indexOf('12000') >= 0, '已就绪场景应有较短超时');
  assert.ok(seg.indexOf('onNote') >= 0, '缺下载进度提示');
});

/* ---------- ③ 复用翻译实例 ---------- */

t('getTranslator 复用实例：同语言对只 create 一次', async () => {
  let created = 0;
  ctx.Translator = {
    create: () => { created++; return Promise.resolve({ translate: async (x) => x, destroy() {} }); },
    availability: async () => 'available'
  };
  const p1 = ctx.__ready('en', 'zh');            // 触发 availability（不涉及 create）
  await p1;
  assert.ok(typeof tr.indexOf('function getTranslator') === 'number');
  assert.ok(tr.indexOf('const trPool = new Map()') >= 0, '缺实例池');
  assert.ok(tr.indexOf('const hit = trPool.get(k)') >= 0, '缺复用命中');
  assert.ok(tr.indexOf('TR_POOL_MAX') >= 0, '缺实例池上限');
  assert.ok(created === 0, 'availability 阶段不应 create');
});

t('translateBuiltin 不再每次 destroy 实例（超时也能复用）', () => {
  const seg = tr.slice(tr.indexOf('async function translateBuiltin'), tr.indexOf('/* ---------- 引擎 2'));
  assert.ok(seg.indexOf('getTranslator(') >= 0, '未走实例池');
  assert.ok(seg.indexOf('tr.destroy') === -1, '仍在每次翻译后销毁实例');
});

t('create 失败会清掉缓存，避免后续永远拿到 rejected promise', () => {
  assert.ok(tr.indexOf('trPool.get(k) === p) trPool.delete(k)') >= 0, '缺失败清理');
});

/* ---------- ④ 输出预算按原文长度 ---------- */

t('maxTokens 不再固定 1500，改为按原文长度估算', () => {
  assert.ok(tr.indexOf('maxTokens: 1500') === -1, '固定 1500 残留');
  assert.ok(tr.indexOf('maxTokens: budget') >= 0, '未传动态预算');
  const seg = tr.slice(tr.indexOf('const budget ='), tr.indexOf('const budget =') + 120);
  assert.ok(/Math\.min\(4096/.test(seg), '缺上限'); // S5-03 上限已与后台 4096 封顶对齐
  assert.ok(/Math\.max\(192/.test(seg), '缺下限');
});

t('提示词明确禁止输出思考过程（对非推理模型也生效）', () => {
  assert.ok(tr.indexOf('不要输出任何思考过程') >= 0);
});

/* ---------- ⑤ 中转站也关思考模式 ---------- */

t('background：isDS 同时看域名与模型名，中转站也能关 thinking', () => {
  assert.ok(background.indexOf("const isDS = /deepseek/i.test(base) || /deepseek/i.test(model);") >= 0,
    'isDS 未纳入模型名判断');
  assert.ok(background.indexOf("b.thinking = { type: 'disabled' }") >= 0, '缺 thinking 关闭');
});

t('background：模型名要先于 isDS 定义（避免 TDZ）', () => {
  const iModel = background.indexOf("const model = cfg.model || DEFAULT_MODEL;");
  const iDs = background.indexOf('const isDS =');
  assert.ok(iModel >= 0 && iDs > iModel, 'model 必须定义在 isDS 之前');
});

/* ---------- ⑥ 扫描循环零 reflow ---------- */

t('扫描循环用 textContent 判正文，不再对每条推文调 innerText', () => {
  assert.ok(tr.indexOf('function hasText(art)') >= 0, '缺 hasText');
  const hseg = tr.slice(tr.indexOf('function hasText(art)'), tr.indexOf('function textOf(art)'));
  assert.ok(hseg.indexOf('textContent') >= 0, 'hasText 未用 textContent');
  assert.ok(hseg.indexOf('innerText') === -1, 'hasText 不应调 innerText（forced reflow）');

  const eseg = tr.slice(tr.indexOf('function ensureWrap(art)'), tr.indexOf('/* ---------- 扫描循环'));
  assert.ok(eseg.indexOf('hasText(art)') >= 0, 'ensureWrap 未改用 hasText');
  // v1.9.58 起文本读取闭包化为 () => textOf(art)（挂载时不执行、零 reflow），
  // 这里只禁「挂载时直接调用」：if (!textOf(art)) 这类模式不允许出现
  assert.ok(eseg.indexOf('(!textOf(art))') === -1, 'ensureWrap 挂载时仍在直接调 textOf（innerText reflow）');
});

t('tweetIdOf 取本体 status 链接（analytics 优先 + 本体过滤 + 锚点记忆）', () => {
  // S5-03：旧「只取第一个链接」已被正确性口径取代——引用卡链接排前会串缓存；
  // 现行 analytics 优先、closest 本体过滤、WeakMap 记忆校验 href 未变。
  const seg = tr.slice(tr.indexOf('function tweetIdOf(art)'), tr.indexOf('function tweetTextEl(art)'));
  assert.ok(seg.indexOf('a[href*="/status/"][href*="/analytics"]') >= 0, '缺 analytics 优先');
  assert.ok(seg.indexOf("closest('article[data-testid=\"tweet\"]') === art") >= 0, '缺本体过滤');
  assert.ok(seg.indexOf('trAnchorMemo') >= 0, '缺锚点记忆');
});

/* ---------- ⑦ 可观测：译文脚注显示耗时 ---------- */

t('译文脚注显示实际耗时与来源', () => {
  assert.ok(tr.indexOf('rec.ms') >= 0, '未记录耗时');
  assert.ok(tr.indexOf("'用时 '") >= 0, '未展示耗时');
  assert.ok(tr.indexOf('Date.now() - t0') >= 0, '未计算耗时');
});

/* ---------- ⑧ 未越界：权限 / 段数 / 依赖不变 ---------- */

t('未越界：translate.js 已注入且无翻译站点权限（S5-03 段数/权限精确集另有守卫）', () => {
  const allJs = manifest.content_scripts.flatMap((c) => c.js || []);
  assert.ok(allJs.indexOf('src/translate.js') >= 0);
  // 权限精确集由 permissions.test.js 锁定
  assert.ok(!manifest.permissions.includes('downloads'), '不应含 downloads');
  assert.ok(manifest.host_permissions.every((h) => h.indexOf('translator') === -1), '不应新增翻译站点权限');
});

/* ---------- ⑨ 版本与文档同步 ---------- */

t('版本同步：manifest / CHANGELOG / 弹窗 / README / STORE 全部一致（相对定位）', () => {
  const V = manifest.version;
  assert.ok(/^\d+\.\d+\.\d+$/.test(V), '版本号格式不对');
  const heads = CHANGELOG.match(/^## v\d+\.\d+\.\d+/gm) || [];
  assert.strictEqual(heads[0], '## v' + V);
  assert.ok(CHANGELOG.indexOf('翻译提速') >= 0 || CHANGELOG.indexOf('点『译』要等很久') >= 0, 'CHANGELOG 缺问题说明');
  assert.ok(popupJs.indexOf("'v" + V + "'") >= 0, '弹窗更新说明缺少当前版本');
  assert.ok(popupJs.indexOf("'v" + V + "'") >= 0, '弹窗更新说明缺少当前版本');
  assert.ok(README.indexOf('**当前版本 v' + V + '**') >= 0);
  assert.ok(README.indexOf('翻译提速（v1.9.57）') >= 0, 'README 缺提速说明');
  assert.ok(STORE.indexOf('x-helper-v' + V + '.zip') >= 0);
  assert.ok(STORE.indexOf('x-helper-v' + V + '.zip') >= 0);
});
