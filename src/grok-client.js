/* X助手 · 免费 X Grok 客户端（移植自 XGuru src/page/grok-client.js，AGPL-3.0，保留署名）
 * 运行在页面主环境（MAIN world）：
 * 复用当前 X 登录态调用内置 Grok 接口（临时对话模式，不留聊天记录），
 * 以流式 NDJSON 返回候选草稿给插件隔离环境。
 */
(() => {
  'use strict';
  if (window.__xamGrokClient) return;
  window.__xamGrokClient = true;

  // 0.1.29 grok-client.js installNativeWsTap：私密对话页签内包装 WebSocket
  // 直读答案流（hash/消息名 xam 前缀防与原版同装串话）。
  const GROK_WS_DONE = 'xam:grok-ws-done';
  // 响应回显 nonce（我方安全加固，原版无此机制）：ai-brain/workbench/content
  // 验章后才消费 done/progress/quota/ws-done，页面脚本盲伪造不能冒充 Grok
  // 结果毒化草稿/额度。由底部监听 arm 注册（first-arm-wins）。
  let grokNonce = '';
  const WS_QUOTA_RE = /(?:rate.?limit|quota|limit.?exceeded|too.?many.?requests|credits)/i;

  function installNativeWsTap() {
    if (typeof window.WebSocket !== 'function') return;
    if (location.origin !== 'https://x.com' || location.pathname !== '/i/grok' ||
        !/^#xam-text-[a-f0-9-]{36}$/.test(location.hash || '')) {
      return;
    }
    const OrigWS = window.WebSocket;
    const userTextBySession = new Map();
    const responses = new Map();
    const rememberUserText = (sessionId, text) => {
      if (!sessionId || !text) return;
      if (userTextBySession.size >= 8) userTextBySession.delete(userTextBySession.keys().next().value);
      userTextBySession.set(sessionId, text);
    };
    const ensureResponse = (id, sessionId) => {
      if (!id) return null;
      let rec = responses.get(id);
      if (!rec) {
        if (responses.size >= 16) responses.delete(responses.keys().next().value);
        rec = { sessionId: sessionId || '', chunks: [], deltaFallback: [], doneText: '', itemText: '' };
        responses.set(id, rec);
      } else if (sessionId && !rec.sessionId) {
        rec.sessionId = sessionId;
      }
      return rec;
    };
    const joinTextParts = (content) => (Array.isArray(content) ? content : [])
      .map((p) => (typeof p?.text === 'string' ? p.text : ''))
      .filter(Boolean)
      .join('');
    const handleWsPayload = (raw) => {
      if (typeof raw !== 'string') return;
      let msg;
      try {
        msg = JSON.parse(raw);
      } catch {
        return;
      }
      const ev = msg && msg.event;
      if (!ev || typeof ev.type !== 'string') return;
      const sessionId = typeof msg.session_id === 'string' ? msg.session_id : '';
      if (ev.type === 'conversation.item.added') {
        if (ev.item?.role === 'user' && Array.isArray(ev.item.content)) {
          const text = joinTextParts(ev.item.content);
          rememberUserText(sessionId, text);
        }
        return;
      }
      if (ev.type === 'response.created') {
        ensureResponse(ev.response?.id, sessionId);
        return;
      }
      if (ev.type === 'response.chunk') {
        const rec = ensureResponse(ev.response_id || ev.item_id, sessionId);
        if (!rec) return;
        const ch = ev.chunk?.text;
        if (ch && ch.channel === 'CHANNEL_ASSISTANT_RESPONSE' && typeof ch.text === 'string') {
          rec.chunks.push(ch.text);
        }
        return;
      }
      if (ev.type === 'response.output_text.delta') {
        const rec = ensureResponse(ev.response_id || ev.item_id, sessionId);
        if (rec && typeof ev.delta === 'string') rec.deltaFallback.push(ev.delta);
        return;
      }
      if (ev.type === 'response.output_text.done') {
        const rec = ensureResponse(ev.response_id || ev.item_id, sessionId);
        if (rec && typeof ev.text === 'string' && ev.text) rec.doneText = ev.text;
        return;
      }
      if (ev.type === 'response.output_item.done') {
        if (ev.item?.role === 'assistant' && Array.isArray(ev.item.content)) {
          const rec = ensureResponse(ev.response_id || ev.item.id, sessionId);
          const itemText = joinTextParts(ev.item.content);
          if (rec && itemText) rec.itemText = itemText;
        }
        return;
      }
      if (ev.type === 'response.done') {
        const responseId = ev.response?.id || '';
        const rec = responseId ? responses.get(responseId) : null;
        if (responseId) responses.delete(responseId);
        const status = String(ev.response?.status || '');
        const resolvedSession = sessionId || rec?.sessionId || '';
        const userText = (resolvedSession && userTextBySession.get(resolvedSession)) || '';
        const text = (
          rec?.chunks.join('') ||
          rec?.deltaFallback.join('') ||
          rec?.doneText ||
          rec?.itemText ||
          ''
        ).trim();
        if (status === 'completed' && text) {
          window.postMessage({
            source: GROK_WS_DONE,
            nonce: grokNonce,
            ok: true,
            sessionId: resolvedSession,
            responseId,
            text,
            userText,
          }, location.origin);
          return;
        }
        if (status === 'failed' || status === 'incomplete' || status === 'cancelled') {
          let detail = '';
          try {
            detail = JSON.stringify([ev.response?.status_details, ev.response?.error]);
          } catch {}
          window.postMessage({
            source: GROK_WS_DONE,
            nonce: grokNonce,
            ok: false,
            status,
            quota: WS_QUOTA_RE.test(detail),
            sessionId: resolvedSession,
            responseId,
            userText,
          }, location.origin);
        }
        return;
      }
      if (ev.type === 'error') {
        let detail = '';
        try {
          detail = JSON.stringify(ev.error);
        } catch {}
        if (WS_QUOTA_RE.test(detail)) {
          window.postMessage({
            source: GROK_WS_DONE,
            nonce: grokNonce,
            ok: false,
            quota: true,
            sessionId,
            userText: '',
          }, location.origin);
        }
      }
    };

    function WrappedWebSocket(url, protocols) {
      const ws = arguments.length >= 2 ? new OrigWS(url, protocols) : new OrigWS(url);
      try {
        if (/^wss:\/\/(?:[a-z0-9-]+\.)?grok\.(?:com|x\.com)\//i.test(String(url || ''))) {
          ws.addEventListener('message', (ev) => {
            try { handleWsPayload(ev?.data); } catch {}
          });
        }
      } catch {}
      return ws;
    }
    WrappedWebSocket.prototype = OrigWS.prototype;
    for (const key of ['CONNECTING', 'OPEN', 'CLOSING', 'CLOSED']) {
      if (key in OrigWS) WrappedWebSocket[key] = OrigWS[key];
    }
    window.WebSocket = WrappedWebSocket;
  }

  installNativeWsTap();


  // 捕获层（照原版 net-tap 的 Grok 相关部分）：只记页面自己请求里的
  // x-client-transaction-id / authorization / grokAccountJwtQuery 的 queryId，
  // 不读响应体、不改请求；签名 warmup 失败时靠捕获的 txid 兜底。
  let lastAuth = '';
  window.__xamGetAuth = () => lastAuth;
  function readHeaderValue(raw, targetName) {
    if (!raw) return null;
    const lk = targetName.toLowerCase();
    try {
      if (typeof Headers !== 'undefined' && raw instanceof Headers) return raw.get(targetName);
      if (Array.isArray(raw)) {
        for (const pair of raw) if (Array.isArray(pair) && pair.length >= 2 && String(pair[0]).toLowerCase() === lk) return String(pair[1]);
        return null;
      }
      if (typeof raw === 'object') {
        for (const k of Object.keys(raw)) if (k.toLowerCase() === lk && raw[k]) return String(raw[k]);
      }
    } catch (e) {}
    return null;
  }
  function captureFrom(url, rawHeaders) {
    try {
      const auth = readHeaderValue(rawHeaders, 'authorization');
      if (auth) lastAuth = auth;
      const s = String(url || '');
      if (/\/grokAccountJwtQuery(\?|$)/.test(s)) {
        const qm = /\/graphql\/([^/]+)\//.exec(s);
        if (qm && qm[1]) window.__xamGrokJwtQueryId = qm[1];
      }
      if (/grok\.x\.com\/2\/grok\/add_response\.json/.test(s) || /\/2\/grok\/add_response\.json/.test(s)) {
        const tx = readHeaderValue(rawHeaders, 'x-client-transaction-id');
        if (typeof tx === 'string' && tx.length > 16) window.__xamCapturedGrokTxId = tx;
      }
    } catch (e) {}
  }
  try {
    const prevFetch = window.fetch;
    window.__xamOrigFetch = prevFetch;
    window.fetch = function (input, init) {
      try {
        const isReq = typeof Request !== 'undefined' && input instanceof Request;
        const url = typeof input === 'string' ? input : input && input.url;
        if (isReq) captureFrom(url, input.headers);
        if (init && init.headers) captureFrom(url, init.headers);
      } catch (e) {}
      return prevFetch.apply(this, arguments);
    };
    const origOpen = XMLHttpRequest.prototype.open;
    const origSetHeader = XMLHttpRequest.prototype.setRequestHeader;
    XMLHttpRequest.prototype.open = function (method, url) {
      try { this.__xamGrokUrl = String(url || ''); } catch (e) {}
      return origOpen.apply(this, arguments);
    };
    XMLHttpRequest.prototype.setRequestHeader = function (name, value) {
      try {
        const lk = String(name || '').toLowerCase();
        if (lk === 'authorization' && value) lastAuth = String(value);
        if (lk === 'x-client-transaction-id' && /add_response\.json/.test(this.__xamGrokUrl || '') && String(value || '').length > 16) {
          window.__xamCapturedGrokTxId = String(value);
        }
        if (/grokAccountJwtQuery/.test(this.__xamGrokUrl || '')) {
          const qm = /\/graphql\/([^/]+)\//.exec(this.__xamGrokUrl);
          if (qm && qm[1]) window.__xamGrokJwtQueryId = qm[1];
        }
      } catch (e) {}
      return origSetHeader.apply(this, arguments);
    };
  } catch (e) {}

  const ENDPOINT = 'https://grok.x.com/2/grok/add_response.json';
  const ENDPOINT_PATH = '/2/grok/add_response.json';
  const CREDITS_CONFIG_URL = 'https://grok.com/grok_api_v2.GrokBuildBilling/GetGrokCreditsConfig';
  const DEFAULT_JWT_QUERY_ID = 'DIW0leeI6-dvMzdOMJki4w';
  const DEFAULT_BEARER = 'Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';
  const GROK_REQ = 'xam:grok-req';
  const GROK_PROGRESS = 'xam:grok-progress';
  const GROK_DONE = 'xam:grok-done';
  const GROK_QUOTA_REQ = 'xam:grok-quota-req';
  const GROK_QUOTA_DONE = 'xam:grok-quota-done';
  let cachedJwt = null;

  function readCookie(name) {
    const escaped = String(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m = (document.cookie || '').match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]+)`));
    return m ? decodeURIComponent(m[1]) : '';
  }

  function makeConversationId() {
    try {
      const epoch = 1288834974657n;
      const ms = BigInt(Date.now()) - epoch;
      const rand = BigInt(Math.floor(Math.random() * 4194304));
      return String((ms << 22n) + rand);
    } catch (e) {
      return `${Date.now()}${String(Math.floor(Math.random() * 1000000)).padStart(6, '0')}`;
    }
  }

  function buildBody(prompt, temporaryChat, searchX) {
    return JSON.stringify({
      responses: [{ message: String(prompt || ''), sender: 1, promptSource: '', fileAttachments: [] }],
      systemPromptName: '',
      grokModelOptionId: 'grok-3-latest',
      modelMode: 'MODEL_MODE_FAST',
      conversationId: makeConversationId(),
      returnSearchResults: searchX === true,
      returnCitations: searchX === true,
      promptMetadata: { promptSource: 'NATURAL', action: 'INPUT' },
      imageGenerationCount: 0,
      requestFeatures: { eagerTweets: false, serverHistory: false },
      enableSideBySide: true,
      toolOverrides: {},
      modelConfigOverride: {},
      isTemporaryChat: temporaryChat !== false,
    });
  }

  function extractFinalText(raw) {
    const chunks = [];
    const lines = String(raw || '').split(/\r?\n/);
    for (const line of lines) {
      const t = line.trim();
      if (!t || !(t.startsWith('{') || t.startsWith('['))) continue;
      try {
        const obj = JSON.parse(t);
        const r = obj.result || obj;
        if (r && r.sender === 'ASSISTANT' && r.messageTag === 'final' && typeof r.message === 'string') {
          chunks.push(r.message);
        }
      } catch (e) { /* 忽略非 JSON 行 */ }
    }
    return chunks.join('');
  }

  async function buildHeaders(useCaptured) {
    const ct0 = readCookie('ct0');
    if (!ct0) throw new Error('未检测到 X 登录会话，请刷新 X 后重试。');

    let txId = null;
    if (useCaptured) {
      txId = window.__xamCapturedGrokTxId || null;
      if (!txId) throw new Error('no_captured_txid');
    } else if (window.__xamXct && typeof window.__xamXct.generateTxId === 'function') {
      txId = await window.__xamXct.generateTxId('POST', ENDPOINT_PATH);
    } else {
      throw Object.assign(new Error('Grok 签名模块未就绪，请刷新 X 页面后重试。'), { kind: 'runtime_unavailable' });
    }

    const auth = (typeof window.__xamGetAuth === 'function' && window.__xamGetAuth()) || DEFAULT_BEARER;
    return {
      authorization: auth,
      'content-type': 'text/plain;charset=UTF-8',
      accept: '*/*',
      'x-csrf-token': ct0,
      'x-twitter-active-user': 'yes',
      'x-twitter-auth-type': 'OAuth2Session',
      'x-twitter-client-language': (navigator.language || 'en').toLowerCase(),
      'x-xai-request-id': crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      'x-client-transaction-id': txId,
    };
  }

  // 商店版 0.1.26 page/grok-client.js:100-142 grokTrace 原样移植：每次
  // 草稿/额度请求独占失败链（含重试后恢复的尝试），供 core
  // canStartPrivateChat 判定「若干 GrokResponse 404 + 末条 GrokBootstrap
  // prepare status0 同因」才转私密对话；此前咱们不产 apiFailures，该判定
  // 恒假、私密通道永不触发。
  function grokTrace() {
    const apiFailures = [];
    let last;
    let count = 0;
    async function request(op, method, run) {
      const started = Date.now();
      last = { op, method, attempt: ++count, status: 0 };
      try {
        const response = await run();
        last.status = response.status;
        if (!response.ok) {
          last.stage = 'http';
          apiFailures.push(last);
        }
        return response;
      } catch (error) {
        const preparing = (!error || error.kind !== 'network') && op === 'GrokResponse';
        const timeout = (error && error.kind === 'timeout') || (error && error.name === 'AbortError')
          || (error && error.message === 'xct: home xhr timeout');
        const status = Number((/^xct: home fetch (\d{3})$/.exec(error && error.message) || [])[1]) || 0;
        if (preparing) Object.assign(last, { op: 'GrokBootstrap', method: 'GET', status });
        last.stage = timeout ? 'timeout' : status ? 'http' : preparing ? 'prepare' : 'network';
        if (!status) {
          last.reason = error && (error.kind === 'bundle_not_ready' || error.kind === 'runtime_unavailable') ? error.kind
            : timeout ? 'timeout' : preparing ? 'unavailable' : 'network';
        }
        apiFailures.push(last);
        throw error;
      } finally {
        last.elapsedMs = Date.now() - started;
      }
    }
    function finish(ok) {
      if (!ok && last && !apiFailures.includes(last)) {
        const stream = last.op === 'GrokResponse';
        apiFailures.push(Object.assign({}, last, {
          stage: stream ? 'stream' : 'decode',
          reason: stream ? 'network' : 'invalid_response',
        }));
      }
      return apiFailures.length ? { apiFailures } : {};
    }
    return { request, finish };
  }

  function networkFailure() {
    throw Object.assign(new Error('network'), { kind: 'network' });
  }

  async function sendGrok(body, useCaptured) {
    const headers = await buildHeaders(useCaptured);
    const rawFetch = window.__xamOrigFetch || window.fetch;
    return rawFetch.call(window, ENDPOINT, {
      method: 'POST',
      headers,
      body,
      credentials: 'include',
    }).catch(networkFailure);
  }

  async function readStream(res, onProgress) {
    if (!res.body || !res.body.getReader) {
      return extractFinalText(await res.text().catch(networkFailure));
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let pending = '';
    let finalText = '';
    let lastEmitLen = 0;
    let lastEmitAt = 0;

    while (true) {
      const { done, value } = await reader.read().catch(networkFailure);
      if (done) break;
      pending += decoder.decode(value, { stream: true });
      const nl = pending.lastIndexOf('\n');
      if (nl < 0) continue;
      const ready = pending.slice(0, nl);
      pending = pending.slice(nl + 1);
      const delta = extractFinalText(ready);
      if (!delta) continue;
      finalText += delta;
      const now = Date.now();
      if (typeof onProgress === 'function' && (!lastEmitLen || finalText.length - lastEmitLen >= 16 || now - lastEmitAt >= 250)) {
        lastEmitAt = now;
        lastEmitLen = finalText.length;
        onProgress(finalText);
      }
    }
    if (pending.trim()) {
      const tail = extractFinalText(pending);
      if (tail) finalText += tail;
    }
    return finalText;
  }

  async function runGrok(id, prompt, temporaryChat, searchX, trace) {
    const body = buildBody(prompt, temporaryChat, searchX);
    // 商店版 page/grok-client.js:176-177 每次投递经 trace.request 记账
    const send = (mode) => trace.request('GrokResponse', 'POST', () => sendGrok(body, mode));
    // 对齐原版 page/grok-client runGrok：失败的 fetch 可能已到达 Grok，
    // 只有明确 404 才允许换通道重投（咱们旧版网络失败也重投，会重复扣额度）。
    let res = null;
    if (window.__xamCapturedGrokTxId) {
      res = await send(true);
      if (res.status === 404) {
        try { if (res.body && res.body.cancel) await res.body.cancel(); } catch (e) {}
        window.__xamCapturedGrokTxId = null;
        res = null;
      }
    }
    if (!res) {
      res = await send(false);
      if (res.status === 404) {
        try { if (res.body && res.body.cancel) await res.body.cancel(); } catch (e) {}
        if (window.__xamXct && window.__xamXct.reset) window.__xamXct.reset();
        res = await send(false);
      }
    }
    if (!res.ok) {
      const status = res.status;
      try { if (res.body && res.body.cancel) res.body.cancel(); } catch (e) {}
      if (status === 404) {
        const err = new Error('Grok 签名暂未通过，可打开一次 x.com/i/grok 发一句话，或切到自定义 API。');
        err.needWarmup = true;
        throw err;
      }
      if (status === 429) {
        throw Object.assign(new Error('当前账号 Grok 额度已触发限流，请稍后再试或切换自定义 API。'), { kind: 'rate_limit' });
      }
      throw Object.assign(new Error(`Grok 请求失败（${status}），请稍后重试。`), { kind: 'service' });
    }

    const text = await readStream(res, (partial) => {
      window.postMessage({ source: GROK_PROGRESS, id, nonce: grokNonce, text: partial }, location.origin);
    });
    return text;
  }

  function bytesToBase64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i += 8192) {
      bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
    }
    return btoa(bin);
  }

  function decodeJwtPayload(token) {
    try {
      const part = String(token || '').split('.')[1];
      if (!part) return null;
      const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(atob(b64));
    } catch (e) {
      return null;
    }
  }

  async function fetchGrokJwt(trace) {
    const now = Date.now();
    if (cachedJwt && cachedJwt.token && cachedJwt.expMs - now > 60000) {
      return cachedJwt;
    }
    const ct0 = readCookie('ct0');
    if (!ct0) throw new Error('未检测到 X 登录会话');
    const foundOp = typeof window.__xamFindGqlOp === 'function' ? window.__xamFindGqlOp('grokAccountJwtQuery') : null;
    const queryId = window.__xamGrokJwtQueryId || (foundOp && foundOp.queryId) || DEFAULT_JWT_QUERY_ID;
    const auth = (typeof window.__xamGetAuth === 'function' && window.__xamGetAuth()) || DEFAULT_BEARER;
    const rawFetch = window.__xamOrigFetch || window.fetch;
    const url = `${location.origin}/i/api/graphql/${encodeURIComponent(queryId)}/grokAccountJwtQuery?variables=%7B%7D`;
    // 商店版 page/grok-client.js:272 GrokAccount 经 trace 记账
    const resp = await trace.request('GrokAccount', 'GET', () => rawFetch.call(window, url, {
      method: 'GET',
      credentials: 'include',
      headers: {
        authorization: auth,
        'x-csrf-token': ct0,
        'x-twitter-active-user': 'yes',
        'x-twitter-auth-type': 'OAuth2Session',
      },
    }));
    if (!resp.ok) throw new Error(`jwt_http_${resp.status}`);
    const json = await resp.json();
    const token = json && json.data && json.data.grok_account_jwt && json.data.grok_account_jwt.token;
    if (!token) throw new Error('jwt_missing');
    const payload = decodeJwtPayload(token);
    const expMs = payload && typeof payload.exp === 'number' && Number.isFinite(payload.exp) && payload.exp > 0 ? payload.exp * 1000 : now + 45 * 60000; // 第三十七轮 E：exp 只认有限数字（JWT 规范即数字），true 洗成 1970 致每请求重取、[exp] 数组不冒充
    const tier = payload && typeof payload.x_subscription === 'string' ? payload.x_subscription : '';
    cachedJwt = { token, expMs, tier };
    return cachedJwt;
  }

  async function fetchGrokQuota(trace) {
    let jwt = await fetchGrokJwt(trace);
    const rawFetch = window.__xamOrigFetch || window.fetch;
    const body = new Uint8Array([0x00, 0x00, 0x00, 0x00, 0x02, 0x08, 0x01]);
    // 商店版 page/grok-client.js:306 GrokCredits 经 trace 记账
    const sendReq = (tok) => trace.request('GrokCredits', 'POST', () => rawFetch.call(window, CREDITS_CONFIG_URL, {
      method: 'POST',
      headers: {
        authorization: 'Bearer ' + tok,
        'content-type': 'application/grpc-web+proto',
        'x-grpc-web': '1',
        'x-user-agent': 'connect-es/2.2.0',
        'x-xai-token-auth': 'x-user',
      },
      body,
    }));
    let resp = await sendReq(jwt.token);
    if (resp.status === 401) {
      cachedJwt = null;
      jwt = await fetchGrokJwt(trace);
      resp = await sendReq(jwt.token);
    }
    if (!resp.ok) throw new Error(`quota_http_${resp.status}`);
    const buf = new Uint8Array(await resp.arrayBuffer());
    return { dataB64: bytesToBase64(buf), tier: jwt.tier || '' };
  }

  window.addEventListener('message', async (ev) => {
    if (ev.source !== window || !ev.data) return;
    if (ev.data.source === 'xam:grok-arm') {
      if (!grokNonce && typeof ev.data.nonce === 'string' && ev.data.nonce) grokNonce = ev.data.nonce; // 首 arm 胜出
      return;
    }
    if (!grokNonce || ev.data.nonce !== grokNonce) return;
    if (ev.data.source === 'xam:grok-warmup') {
      try { if (window.__xamXct && window.__xamXct.warmup) window.__xamXct.warmup(); } catch (e) {}
      return;
    }
    if (ev.data.source === GROK_QUOTA_REQ) {
      const { id } = ev.data;
      const trace = grokTrace(); // 商店版 page/grok-client.js:330-338
      try {
        const res = await fetchGrokQuota(trace);
        window.postMessage(Object.assign(
          { source: GROK_QUOTA_DONE, id, nonce: grokNonce, ok: true, dataB64: res.dataB64, tier: res.tier },
          trace.finish(true)), location.origin);
      } catch (e) {
        window.postMessage(Object.assign(
          { source: GROK_QUOTA_DONE, id, nonce: grokNonce, ok: false, error: (e && e.message) || 'quota_failed' },
          trace.finish(false)), location.origin);
      }
      return;
    }
    if (ev.data.source !== GROK_REQ) return;
    const { id, prompt, temporaryChat, searchX } = ev.data;
    const trace = grokTrace(); // 商店版 page/grok-client.js:341-356
    try {
      const text = await runGrok(id, prompt, temporaryChat, searchX, trace);
      window.postMessage(Object.assign(
        { source: GROK_DONE, id, nonce: grokNonce, ok: true, text }, trace.finish(true)), location.origin);
    } catch (e) {
      window.postMessage(Object.assign({
        source: GROK_DONE,
        id,
        nonce: grokNonce,
        ok: false,
        error: (e && e.message) || 'Grok 生成失败',
        // 对齐 XGuru 0.1.24 grok-client：超时带 kind:'timeout'（含 xct 预捕获超时）
        kind: (e && e.kind) || ((e && (e.name === 'AbortError' || e.message === 'xct: home xhr timeout')) ? 'timeout' : 'unavailable'),
        needWarmup: !!(e && e.needWarmup),
      }, trace.finish(false)), location.origin);
    }
  });
})();
