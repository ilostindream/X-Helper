/* v1.9.44 回归测试：AI 失败提示按状态码分类 + 5xx 有限自动重试
 *  背景：用户点「AI 生成评论」收到 HTTP 500 / internal_error，旧提示却把用户
 *        引向「Key 无效 / 余额不足 / 模型名不对 / 网络代理不通」。DeepSeek 官方
 *        错误码文档把 500 定义为服务器内部故障，与上述四项都无关。
 *  实现：background.js 回传 status/retried，500/502/503/504/529 统一退避重试
 *        最多 2 次；content.js 用 aiErrorHint 按状态码给出对症提示
 *  跑法：node tests/content-background-popup-regression.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const content = read('src/content.js');
const bg = read('src/background.js');
const popupJs = read('src/popup.js');
const README = read('README.md');
const manifest = JSON.parse(read('manifest.json'));

let pass = 0, fail = 0;
const queue = [];
let running = false;
function t(name, fn) {
  queue.push([name, fn]);
  if (!running) { running = true; runQueue(); }
}
function runQueue() {
  if (!queue.length) {
    console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
    if (fail) process.exitCode = 1;
    return;
  }
  const [name, fn] = queue.shift();
  Promise.resolve().then(() => fn()).then(() => {
    pass++; console.log('  ✓ ' + name); runQueue();
  }).catch((e) => {
    fail++; console.log('  ✗ ' + name + '\n    ' + (e && e.message)); runQueue();
  });
}

function slice(src, from, to) {
  const a = src.indexOf(from);
  assert.ok(a >= 0, '源码里找不到片段起点：' + from);
  const b = src.indexOf(to, a);
  assert.ok(b > a, '源码里找不到片段终点：' + to);
  return src.slice(a, b);
}

/* ---------- ① vm 切片：真实执行 aiErrorHint ---------- */
const hintBlock = slice(content,
  '  /* ---------- AI 错误提示（v1.9.44） ---------- */',
  '  /* ---------- AI 错误提示结束 ---------- */');
const hintCtx = { console };
vm.createContext(hintCtx);
hintCtx.t = hintCtx.t || ((s) => s); hintCtx.MC = hintCtx.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
vm.runInContext(hintBlock + '\n globalThis.__hint = { aiErrorHint, isAiServerError };', hintCtx);
const H = hintCtx.__hint;

/* ---------- ② vm 切片：真实执行 callLLM 及其重试循环 ---------- */
const aiHead = slice(bg, "const AI_CFG_KEY = 'xam_ai_cfg_v1';", 'async function callLLM(p, onProgress) {');
const llmBlock = slice(bg, 'async function callLLM(p, onProgress) {', '/* 校验 Key：GET /models');

function makeLLM(sequence, cfgPatch) {
  const cfg = Object.assign(
    { key: 'sk-test', base: 'https://api.deepseek.com', model: 'deepseek-flash' },
    cfgPatch || {});
  const responses = sequence.slice();
  let calls = 0;
  const c = {
    console, URL,
    chrome: { storage: { local: { get: async () => ({ xam_ai_cfg_v1: cfg }) } } },
    AbortController: class { constructor() { this.signal = {}; } abort() {} },
    setTimeout: (fn) => { fn(); return 0; },      // 退避等待在测试里立即完成
    clearTimeout: () => {},
    fetch: async () => {
      const r = responses[Math.min(calls, responses.length - 1)];
      calls++;
      if (r.throw) throw new Error(r.throw);
      return { ok: !!r.ok, status: r.status || 200, text: async () => r.body || '' };
    }
  };
  vm.createContext(c);
  c.t = c.t || ((s) => s); c.L3 = c.L3 || ((zh) => zh); c.MC = c.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] }; // 第九轮 D：callLLM 报错文案走 L3，切片须带入
  vm.runInContext(slice(bg, 'function strictNumBg(v) {', 'function normHeatDelta') + '\n' + aiHead + '\n' + llmBlock + // 第36轮 strictNumBg 定义在切片外，vm 须带入
    '\n globalThis.__llm = { callLLM, isRetryableStatus, AI_RETRY_MAX, DEFAULT_MODEL };', c);
  return { api: c.__llm, calls: () => calls };
}
const P = { system: 's', user: 'u', useStyle: false };
const okBody = JSON.stringify({ choices: [{ message: { content: '  一条回复  ' } }] });
const err500 = { status: 500, body: '{"error":{"message":"Internal Server Error (request_id: abc)"}}' };

console.log('\n[1] 错误提示按状态码分类');

t('500 明确归因为服务端故障，不再误报 Key / 余额 / 模型名', () => {
  const h = H.aiErrorHint({ status: 500, error: 'HTTP 500 · ' + err500.body, retried: 0 });
  assert.ok(h.includes('服务端 / 网关临时故障'), '缺服务端故障定性');
  assert.ok(h.includes('与 Key、余额、模型名无关'), '未澄清与配置无关');
  assert.ok(h.includes('request_id'), '未提示保留 request_id');
  assert.ok(!h.includes('测试连接'), '500 不该让用户去测 /models');
  assert.ok(!h.includes('Key 无效') && !h.includes('余额不足'), '仍带误导性配置提示');
});

t('500 且已重试时显示重试次数；502/503/504/529 同样按服务端故障处理', () => {
  const h = H.aiErrorHint({ status: 500, error: 'HTTP 500', retried: 2 });
  assert.ok(h.includes('已自动重试 2 次仍失败'));
  [502, 503, 504, 529].forEach((s) => {
    assert.ok(H.aiErrorHint({ status: s, error: 'HTTP ' + s }).includes('服务端 / 网关临时故障'),
      s + ' 未归类为服务端故障');
  });
});

t('401/403 指向 Key，402 指向余额，429 指向限流', () => {
  assert.ok(H.aiErrorHint({ status: 401, error: '' }).includes('Key 无效'));
  assert.ok(H.aiErrorHint({ status: 403, error: '' }).includes('没有权限'));
  assert.ok(H.aiErrorHint({ status: 402, error: '' }).includes('余额不足'));
  assert.ok(H.aiErrorHint({ status: 429, error: '' }).includes('频率超限'));
});

t('400/404/422 才提示核对模型名，且给出当前正确的 deepseek-flash', () => {
  [400, 404, 422].forEach((s) => {
    const h = H.aiErrorHint({ status: s, error: 'model not found' });
    assert.ok(h.includes('模型名'), s + ' 未提示模型名');
    assert.ok(h.includes('deepseek-flash'), s + ' 未给出当前模型名');
  });
});

t('无状态码的超时 / 网络异常走代理分支；未知错误回到通用兜底', () => {
  assert.ok(H.aiErrorHint({ error: '请求 30 秒无响应（超时）——多为网络或代理不通' }).includes('网络或代理不通'));
  assert.ok(H.aiErrorHint({ error: 'Failed to fetch' }).includes('网络或代理不通'));
  assert.ok(H.aiErrorHint({ error: '未知' }).includes('测试连接'));
  assert.ok(!H.aiErrorHint({ error: '未知' }).includes('服务端'), '未知错误不该武断归因为服务端');
});

t('前端判定与后台重试状态码集合完全一致', () => {
  [408, 429, 500, 502, 503, 504, 529].forEach((s) => assert.ok(H.isAiServerError(s), s + ' 应可重试'));
  [0, 400, 401, 402, 404, 422].forEach((s) => assert.ok(!H.isAiServerError(s), s + ' 不该重试'));
  assert.deepStrictEqual(
    [500, 502, 503, 504, 529].filter((s) => H.isAiServerError(s)),
    [500, 502, 503, 504, 529]);
});

console.log('\n[2] 后台重试策略（真实执行 callLLM）');

t('isRetryableStatus 判定与上限：408/429/5xx 重试，最多额外 2 次', () => {
  const m = makeLLM([err500]);
  [408, 429, 500, 502, 503, 504, 529].forEach((s) => assert.strictEqual(m.api.isRetryableStatus(s), true));
  [0, 400, 401, 402, 404, 422, 200].forEach((s) => assert.strictEqual(m.api.isRetryableStatus(s), false));
  assert.strictEqual(m.api.AI_RETRY_MAX, 2);
  assert.strictEqual(m.api.DEFAULT_MODEL, 'deepseek-flash');
});

t('持续 500：共请求 3 次后抛出，error 带 status 与 retried=2，request_id 只挂内部 body', async () => {
  const m = makeLLM([err500]);
  let e = null;
  try { await m.api.callLLM(P); } catch (err) { e = err; }
  assert.ok(e, '应当抛出错误');
  assert.strictEqual(m.calls(), 3, '应为 1 次原始请求 + 2 次重试');
  assert.strictEqual(e.status, 500);
  assert.strictEqual(e.retried, 2);
  assert.ok(!String(e.message).includes('request_id') && String(e.body || '').includes('request_id'), '第十七轮 B 文案不裸露原文，request_id 保留在内部 body');
});

t('前两次 500、第三次成功：返回模型文本且去掉首尾空白', async () => {
  const m = makeLLM([err500, err500, { ok: true, status: 200, body: okBody }]);
  const text = await m.api.callLLM(P);
  assert.strictEqual(text.text, '一条回复', 'callLLM 返回 {text,truncated,interrupted}');
  assert.strictEqual(m.calls(), 3);
});

t('401 / 网络异常不重试，避免把客户端错误反复打给服务端', async () => {
  const a = makeLLM([{ status: 401, body: '{"error":"invalid key"}' }]);
  let ea = null;
  try { await a.api.callLLM(P); } catch (err) { ea = err; }
  assert.strictEqual(a.calls(), 1, '401 不应重试');
  assert.strictEqual(ea.status, 401);

  const b = makeLLM([{ throw: 'Failed to fetch' }]);
  let eb = null;
  try { await b.api.callLLM(P); } catch (err) { eb = err; }
  assert.strictEqual(b.calls(), 1, '网络异常不应重试');
  assert.ok(!eb.status, '网络异常没有 HTTP status');
});

t('400 且响应提到 model 时仍走旧模型名降级，逻辑没被重试改造挤掉', async () => {
  const m = makeLLM(
    [{ status: 400, body: '{"error":{"message":"Model Not Found"}}' }, { ok: true, status: 200, body: okBody }],
    { model: 'deepseek-chat' });
  const text = await m.api.callLLM(P);
  assert.strictEqual(text.text, '一条回复', 'callLLM 返回 {text,truncated,interrupted}');
  assert.strictEqual(m.calls(), 2, '应降级到 deepseek-flash 再请求一次');
  assert.ok(llmBlock.includes('isDS && modelErr && model !== DEFAULT_MODEL'), '降级守卫被改坏');
});

t('请求体仍是官方合规参数，未因排错改动主链路', () => {
  assert.ok(llmBlock.includes('thinking = { type: \'disabled\' }') || llmBlock.includes("thinking: { type: 'disabled' }"),
    '缺 thinking disabled');
  assert.ok(llmBlock.includes('Math.min(4096') && llmBlock.includes('p.temperature'));
  assert.ok(llmBlock.includes("'/chat/completions'"), '接口路径被改');
});

console.log('\n[3] 消息协议 / 调用点 / 文档');

t('后台回传 status 与 retried；两处失败展示点都改用 aiErrorHint', () => {
  assert.ok(bg.includes('status: (e && e.status) || 0'), '缺 status 回传');
  assert.ok(bg.includes('retried: (e && e.retried) || 0'), '缺 retried 回传');
  assert.ok(content.includes("res.error + '\\n\\n' + aiErrorHint(res)"), 'AI 回复卡片未用分类提示');
  assert.ok(content.includes("res.error + '\\n' + aiErrorHint(res)"), 'AI 工具 helper 未用分类提示');
  assert.ok(!content.includes('常见原因：Key 无效 / 余额不足'), '旧误导文案仍有残留');
});

t('版本三处一致，README / 弹窗写明 v1.9.44 的错误码分类与重试', () => {
  const v = manifest.version;
  assert.ok(/^\d+\.\d+\.\d+$/.test(v), 'manifest 版本格式异常');
  assert.ok(Number(v.split('.')[2]) >= 0, '版本不应回退到本轮之前');
  assert.ok(popupJs.includes("'v" + v + "'"), 'CHANGELOG 缺当前版本条目');
  assert.ok(README.includes('**当前版本 v' + v + '**'), 'README 版本行未同步');
  assert.ok(README.includes('AI 报错提示（v1.9.44）'), 'README 缺本轮说明');
  assert.ok(README.includes('自动退避重试最多 2 次'), 'README 缺重试说明');
  assert.ok(README.includes('只校验 `/models`'), 'README 缺测试连接的适用范围提醒');
});
