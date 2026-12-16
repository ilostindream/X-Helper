/* X助手 · 免费 X Grok 客户端（移植自 XGuru src/page/grok-client.js，AGPL-3.0，保留署名）
 * 运行在页面主环境（MAIN world）：
 * 复用当前 X 登录态调用内置 Grok 接口（临时对话模式，不留聊天记录），
 * 以流式 NDJSON 返回候选草稿给插件隔离环境。
 */
(() => {
  'use strict';
  if (window.__xamGrokClient) return;
  window.__xamGrokClient = true;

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

  function buildBody(prompt, temporaryChat) {
    return JSON.stringify({
      responses: [{ message: String(prompt || ''), sender: 1, promptSource: '', fileAttachments: [] }],
      systemPromptName: '',
      grokModelOptionId: 'grok-3-latest',
      modelMode: 'MODEL_MODE_FAST',
      conversationId: makeConversationId(),
      returnSearchResults: false,
      returnCitations: false,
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
      throw new Error('Grok 签名模块未就绪，请刷新 X 页面后重试。');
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

  async function sendGrok(body, useCaptured) {
    const headers = await buildHeaders(useCaptured);
    const rawFetch = window.__xamOrigFetch || window.fetch;
    return rawFetch.call(window, ENDPOINT, {
      method: 'POST',
      headers,
      body,
      credentials: 'include',
    });
  }

  async function readStream(res, onProgress) {
    if (!res.body || !res.body.getReader) {
      return extractFinalText(await res.text());
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let pending = '';
    let finalText = '';
    let lastEmitLen = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      pending += decoder.decode(value, { stream: true });
      const nl = pending.lastIndexOf('\n');
      if (nl < 0) continue;
      const ready = pending.slice(0, nl);
      pending = pending.slice(nl + 1);
      const delta = extractFinalText(ready);
      if (!delta) continue;
      finalText += delta;
      if (typeof onProgress === 'function' && finalText.length - lastEmitLen >= 16) {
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

  async function runGrok(id, prompt, temporaryChat) {
    const body = buildBody(prompt, temporaryChat);
    let res = null;
    let lastErr = null;
    let usedCaptured = false;

    if (window.__xamCapturedGrokTxId) {
      try {
        res = await sendGrok(body, true);
        usedCaptured = true;
        if (res.status === 404) {
          try { if (res.body && res.body.cancel) res.body.cancel(); } catch (e) {}
          window.__xamCapturedGrokTxId = null;
          res = null;
          usedCaptured = false;
        }
      } catch (e) {
        lastErr = e;
        res = null;
      }
    }

    if (!res) {
      try {
        res = await sendGrok(body, false);
        if (res.status === 404) {
          try { if (res.body && res.body.cancel) res.body.cancel(); } catch (e) {}
          if (window.__xamXct && window.__xamXct.reset) window.__xamXct.reset();
          res = await sendGrok(body, false);
        }
      } catch (e) {
        lastErr = e;
        res = null;
      }
    }

    if ((!res || res.status === 404) && !usedCaptured && window.__xamCapturedGrokTxId) {
      try {
        if (res && res.body && res.body.cancel) res.body.cancel();
        res = await sendGrok(body, true);
      } catch (e) {
        lastErr = e;
      }
    }

    if (!res) {
      throw lastErr || new Error('Grok 请求未能发送，请刷新 X 后重试。');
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
        throw new Error('当前账号 Grok 额度已触发限流，请稍后再试或切换自定义 API。');
      }
      throw new Error(`Grok 请求失败（${status}），请稍后重试。`);
    }

    const text = await readStream(res, (partial) => {
      window.postMessage({ source: GROK_PROGRESS, id, text: partial }, location.origin);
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

  async function fetchGrokJwt() {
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
    const resp = await rawFetch.call(window, url, {
      method: 'GET',
      credentials: 'include',
      headers: {
        authorization: auth,
        'x-csrf-token': ct0,
        'x-twitter-active-user': 'yes',
        'x-twitter-auth-type': 'OAuth2Session',
      },
    });
    if (!resp.ok) throw new Error(`jwt_http_${resp.status}`);
    const json = await resp.json();
    const token = json && json.data && json.data.grok_account_jwt && json.data.grok_account_jwt.token;
    if (!token) throw new Error('jwt_missing');
    const payload = decodeJwtPayload(token);
    const expMs = payload && Number(payload.exp) > 0 ? Number(payload.exp) * 1000 : now + 45 * 60000;
    const tier = payload && typeof payload.x_subscription === 'string' ? payload.x_subscription : '';
    cachedJwt = { token, expMs, tier };
    return cachedJwt;
  }

  async function fetchGrokQuota() {
    let jwt = await fetchGrokJwt();
    const rawFetch = window.__xamOrigFetch || window.fetch;
    const body = new Uint8Array([0x00, 0x00, 0x00, 0x00, 0x02, 0x08, 0x01]);
    const sendReq = (tok) => rawFetch.call(window, CREDITS_CONFIG_URL, {
      method: 'POST',
      headers: {
        authorization: 'Bearer ' + tok,
        'content-type': 'application/grpc-web+proto',
        'x-grpc-web': '1',
        'x-user-agent': 'connect-es/2.2.0',
        'x-xai-token-auth': 'x-user',
      },
      body,
    });
    let resp = await sendReq(jwt.token);
    if (resp.status === 401) {
      cachedJwt = null;
      jwt = await fetchGrokJwt();
      resp = await sendReq(jwt.token);
    }
    if (!resp.ok) throw new Error(`quota_http_${resp.status}`);
    const buf = new Uint8Array(await resp.arrayBuffer());
    return { dataB64: bytesToBase64(buf), tier: jwt.tier || '' };
  }

  window.addEventListener('message', async (ev) => {
    if (ev.source !== window || !ev.data) return;
    if (ev.data.source === 'xam:grok-warmup') {
      try { if (window.__xamXct && window.__xamXct.warmup) window.__xamXct.warmup(); } catch (e) {}
      return;
    }
    if (ev.data.source === GROK_QUOTA_REQ) {
      const { id } = ev.data;
      try {
        const res = await fetchGrokQuota();
        window.postMessage({ source: GROK_QUOTA_DONE, id, ok: true, dataB64: res.dataB64, tier: res.tier }, location.origin);
      } catch (e) {
        window.postMessage({ source: GROK_QUOTA_DONE, id, ok: false, error: (e && e.message) || 'quota_failed' }, location.origin);
      }
      return;
    }
    if (ev.data.source !== GROK_REQ) return;
    const { id, prompt, temporaryChat } = ev.data;
    try {
      const text = await runGrok(id, prompt, temporaryChat);
      window.postMessage({ source: GROK_DONE, id, ok: true, text }, location.origin);
    } catch (e) {
      window.postMessage({
        source: GROK_DONE,
        id,
        ok: false,
        error: (e && e.message) || 'Grok 生成失败',
        // 对齐 XGuru 0.1.24 grok-client：超时带 kind:'timeout'（含 xct 预捕获超时）
        kind: (e && e.kind) || ((e && (e.name === 'AbortError' || e.message === 'xct: home xhr timeout')) ? 'timeout' : 'unavailable'),
        needWarmup: !!(e && e.needWarmup),
      }, location.origin);
    }
  });
})();
