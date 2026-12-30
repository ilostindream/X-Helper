/* 收益被动捕获 MAIN 拦截层（干净室）：只读观察页面分析/收益响应转隔离世界。
 * v1.9.158 Jetfuel 二进制帧 arrayBuffer→base64；v1.9.163 历史不足时复用本页
 * accountOverviewDailyQuery 扩 90 天补齐（只改时间范围）。绝不改请求/抓凭据/写操作。 */
(function () {
  'use strict';
  if (window.__xamEarnTap) return;
  window.__xamEarnTap = true;
  const SRC = '__XAM_EARN__';
  // v1.9.202/199 对齐 上游 自动/立即同步：脱敏模板落盘（只 url/method/body，
  // 绝不存凭据），认证头只在 MAIN 内存；跨刷新恢复重放（只推进时间范围）。
  // 监听的 GraphQL op（小写名）→ 捕获 kind：概览/内容两类收益同步，
  // 文章列表两 op 供标题补全，详情两 op 响应含 article 时转交隔离
  // 世界补节选（只补本人库内文章）。
  const OPS = Object.assign(
    { accountoverviewdailyquery: 'overview', contentpagequery: 'content' },
    Object.fromEntries(['userarticlestweets', 'articleentitiesslice'].map((op) => [op, 'articles'])),
    Object.fromEntries(['tweetdetail', 'tweetresultbyrestid'].map((op) => [op, 'articleDetail'])),
  );
  const ARTICLE_BODY_RE = /"article(?:_results|Results)"/;
  const JFAPI_RE = /\/i\/jfapi\/creators\/original_content_rewards\b/;
  const OCR_API_RE = /\/i\/(api|jf|jfapi)\//;
  const OCR_PAGE_RE = /^\/i\/jf\/creators\/original_content_rewards/;

  function pathOf(url) {
    try { return new URL(url, location.origin).pathname; } catch (e) { return String(url || ''); }
  }
  function isXApiUrl(u) {
    return u.protocol === 'https:' && !u.username && !u.password && (!u.port || u.port === '443') &&
      ['x.com', 'api.x.com', 'twitter.com', 'api.twitter.com'].includes(u.hostname.replace(/\.$/, ''));
  }
  function classify(url) {
    try {
      const u = new URL(url, location.origin);
      if (!isXApiUrl(u)) return null;
      const m = /\/graphql\/[^/]+\/([A-Za-z0-9_]+)/.exec(u.pathname);
      if (m && OPS[m[1].toLowerCase()]) return OPS[m[1].toLowerCase()];
      if (JFAPI_RE.test(u.pathname)) return 'rewards';
      if (OCR_PAGE_RE.test(location.pathname) && OCR_API_RE.test(u.pathname) && /original_content_rewards/.test(u.pathname)) return 'rewards';
      return null;
    } catch (e) { return null; }
  }
  const isJetfuel = (url) => JFAPI_RE.test(pathOf(url));
  const DAY = 86400000;
  const CTRL = '__XAM_EARN_CTRL';
  let overviewTpl = null;   // 本页自己刚发出的请求对象（内存）
  let contentTpl = null;
  let articlesTpl = null;   // UserArticlesTweets / ArticleEntitiesSlice 模板（标题补全）
  let backfillDone = false;
  // 认证头只在内存持有，绝不落盘、绝不 postMessage 出 MAIN world。
  // 每次本页自己发 X 请求时刷新，跨刷新后靠页面自己的请求重新建立。
  let authSnap = null;
  /* 响应回显 nonce（我方加固）：earnings-ui arm 注册，capture/tpl/ack/syncDone
 * 盖章验真才落盘；arm 前入有界队列补发，3s 无 arm 无章放行（ui 拒收仅降级）。 */
  let syncNonce = '';
  let earnQueue = [];
  let earnArmTimer = null;
  let earnArmTimedOut = false;
  function earnPost(payload) {
    if (syncNonce) { try { window.postMessage(Object.assign({}, payload, { nonce: syncNonce }), location.origin); } catch (e) {} return; }
    if (earnArmTimedOut) { try { window.postMessage(payload, location.origin); } catch (e) {} return; }
    earnQueue.push(payload);
    if (earnQueue.length > 20) earnQueue.splice(0, earnQueue.length - 20); // 有界：capture 文本可达 MB 级，丢最旧
    if (!earnArmTimer) {
      earnArmTimer = setTimeout(() => {
        earnArmTimer = null;
        earnArmTimedOut = true;
        const q = earnQueue; earnQueue = [];
        for (const p of q) { try { window.postMessage(p, location.origin); } catch (e) {} }
      }, 3000);
    }
  }

  /* 兼容 v1.9.163 的 vm 切片测试（旧实现名）。*/
  /* v1.9.203 refreshVariablesObj（对齐分析页）：current_to/from 按毫秒不换算；
 * 推进到明天 UTC 0 点含今天全天、保留/扩跨度，同步 ISO 与 prev_/backfill_ 前缀参数。
 * 旧版只到今天 0 点排除小时级回填致总曝光定格。 */
  function refreshVariablesObj(op, vars, now, opts) {
    if (!vars || typeof vars !== 'object') return false;
    const ts = typeof now === 'number' && Number.isFinite(now) ? now : Date.now();
    const minSpanMs = opts && opts.minSpanDays > 0 ? opts.minSpanDays * DAY : 0;
    let changed = false;
    if (op === 'accountOverviewDailyQuery') {
      const nextMidnight = (Math.floor(ts / DAY) + 1) * DAY;
      const toKey = typeof vars.current_to === 'number' ? 'current_to' : typeof vars.currentTo === 'number' ? 'currentTo' : null;
      if (toKey) {
        const camel = toKey === 'currentTo';
        const fromKey = camel ? 'currentFrom' : 'current_from';
        const toIsoKey = camel ? 'currentToIso' : 'current_to_iso';
        const fromIsoKey = camel ? 'currentFromIso' : 'current_from_iso';
        const prevToKey = camel ? 'prevTo' : 'prev_to';
        const prevFromKey = camel ? 'prevFrom' : 'prev_from';
        const prevToIsoKey = camel ? 'prevToIso' : 'prev_to_iso';
        const prevFromIsoKey = camel ? 'prevFromIso' : 'prev_from_iso';
        const bfToKey = camel ? 'backfillTo' : 'backfill_to';
        const bfFromKey = camel ? 'backfillFrom' : 'backfill_from';
        const origSpan = typeof vars[fromKey] === 'number' && vars[toKey] > vars[fromKey]
          ? vars[toKey] - vars[fromKey] : 7 * DAY;
        const needAdvance = nextMidnight > vars[toKey];
        const needExpand = minSpanMs > origSpan;
        // 原版 parse.js refreshVariablesObj disablePrevious：365 回填关掉上一周期，
        // 扩窗时不更新 prev_* 窗口（下方 prev 分支以 disablePrev 为门）。
        const disablePrev = !!(opts && opts.disablePrevious);
        if (disablePrev) {
          if ('include_previous' in vars && vars.include_previous !== false) { vars.include_previous = false; changed = true; }
          if ('includePrevious' in vars && vars.includePrevious !== false) { vars.includePrevious = false; changed = true; }
        }
        if (needAdvance || needExpand) {
          const targetTo = needAdvance ? nextMidnight : vars[toKey];
          const span = Math.max(origSpan, minSpanMs);
          vars[toKey] = targetTo;
          vars[fromKey] = targetTo - span;
          if (toIsoKey in vars) vars[toIsoKey] = new Date(vars[toKey]).toISOString();
          if (fromIsoKey in vars) vars[fromIsoKey] = new Date(vars[fromKey]).toISOString();
          if (!disablePrev && typeof vars[prevToKey] === 'number' && typeof vars[prevFromKey] === 'number') {
            const origPrevSpan = vars[prevToKey] > vars[prevFromKey] ? vars[prevToKey] - vars[prevFromKey] : origSpan;
            const prevSpan = Math.max(origPrevSpan, span);
            vars[prevToKey] = vars[fromKey];
            vars[prevFromKey] = vars[prevToKey] - prevSpan;
            if (prevToIsoKey in vars) vars[prevToIsoKey] = new Date(vars[prevToKey]).toISOString();
            if (prevFromIsoKey in vars) vars[prevFromIsoKey] = new Date(vars[prevFromKey]).toISOString();
          }
          if (needAdvance && typeof vars[bfToKey] === 'number' && typeof vars[bfFromKey] === 'number') {
            const bfSpan = vars[bfToKey] > vars[bfFromKey] ? vars[bfToKey] - vars[bfFromKey] : 2 * DAY;
            vars[bfToKey] = targetTo;
            vars[bfFromKey] = targetTo - bfSpan;
          }
          changed = true;
        }
      }
    } else if (op === 'contentPageQuery') {
      const todayEnd = (Math.floor(ts / DAY) + 1) * DAY - 1;
      const toKey = typeof vars.to_time === 'string' ? 'to_time' : typeof vars.toTime === 'string' ? 'toTime' : null;
      if (toKey) {
        const fromKey = toKey === 'toTime' ? 'fromTime' : 'from_time';
        const origTo = Date.parse(vars[toKey]);
        const origFrom = typeof vars[fromKey] === 'string' ? Date.parse(vars[fromKey]) : NaN;
        const origSpan = Number.isFinite(origFrom) && origTo > origFrom ? origTo - origFrom : 90 * DAY;
        if (Number.isFinite(origTo) && (todayEnd > origTo || minSpanMs > origSpan)) {
          const span = Math.max(origSpan, minSpanMs); // 0.1.30 parse minSpanMs
          const targetTo = Math.max(todayEnd, origTo);
          const newFrom = Math.floor((targetTo - span) / DAY) * DAY;
          vars[toKey] = new Date(targetTo).toISOString();
          if (fromKey in vars) vars[fromKey] = new Date(newFrom).toISOString();
          changed = true;
        }
      }
    }
    return changed;
  }
  // 自写 refreshTemplateUrl：只改 variables，其他字段不动
  function refreshTemplateUrl(op, rawUrl, now, opts) {
    if (!rawUrl || (op !== 'accountOverviewDailyQuery' && op !== 'contentPageQuery')) return rawUrl;
    const isAbs = /^https?:\/\//i.test(rawUrl);
    let u;
    try { u = new URL(rawUrl, location.origin); } catch (e) { return rawUrl; }
    const rawVars = u.searchParams.get('variables');
    if (!rawVars) return rawUrl;
    let vars;
    try { vars = JSON.parse(rawVars); } catch (e) { return rawUrl; }
    if (!refreshVariablesObj(op, vars, now, opts)) return rawUrl;
    u.searchParams.set('variables', JSON.stringify(vars));
    return isAbs ? u.toString() : u.pathname + u.search + u.hash;
  }
  // 自写 refreshTemplate：URL 与 POST body 的 variables 同步刷新
  function refreshTemplate(op, tpl, now, opts) {
    if (!tpl || typeof tpl !== 'object') return tpl;
    const nextUrl = refreshTemplateUrl(op, tpl.url, now, opts);
    let nextBody = tpl.body;
    if ((op === 'accountOverviewDailyQuery' || op === 'contentPageQuery') && typeof tpl.body === 'string' && tpl.body) {
      try {
        const parsed = JSON.parse(tpl.body);
        if (parsed && typeof parsed === 'object' && parsed.variables && typeof parsed.variables === 'object') {
          if (refreshVariablesObj(op, parsed.variables, now, opts)) nextBody = JSON.stringify(parsed);
        }
      } catch (e) { /* 非 JSON body 保持原样 */ }
    }
    return Object.assign({}, tpl, { url: nextUrl, body: nextBody });
  }
  /* 适配到我们的 tpl 结构 { url, init:{method, headers, body} }：
   * 逻辑与参考 refreshTemplate 完全一致——URL 走 refreshTemplateUrl，
   * POST body 走 refreshVariablesObj，两者用同一 now/opts。返回 {url, init}。 */
  function refreshEarnTpl(tpl, op, now, opts) {
    if (!tpl || !tpl.url) return null;
    const url = refreshTemplateUrl(op, tpl.url, now, opts);
    const init = Object.assign({}, tpl.init || {});
    if ((op === 'accountOverviewDailyQuery' || op === 'contentPageQuery') && typeof init.body === 'string' && init.body) {
      try {
        const parsed = JSON.parse(init.body);
        if (parsed && typeof parsed === 'object' && parsed.variables && typeof parsed.variables === 'object') {
          if (refreshVariablesObj(op, parsed.variables, now, opts)) init.body = JSON.stringify(parsed);
        }
      } catch (e) { /* 非 JSON body 保持原样 */ }
    }
    return { url, init };
  }
  // 旧接口保留：v1.9.163 的 90 天补齐调用 expandUrl/expandBody（仅 overview）
  function expandUrl(rawUrl) { return refreshTemplateUrl('accountOverviewDailyQuery', rawUrl, Date.now(), { minSpanDays: 90 }); }
  function expandBody(body) {
    if (typeof body !== 'string' || !body) return body;
    const out = refreshEarnTpl({ url: 'https://x.com/', init: { body } }, 'accountOverviewDailyQuery', Date.now(), { minSpanDays: 90 });
    return out && out.init.body;
  }
  function ack(ok, reason) {
    earnPost({ source: SRC, type: 'backfill-ack', ok, reason });
  }
  // 第十七轮 B：收益重放/补齐/文章补全此前无 signal，慢网永挂且 UI 超时后
  // 重点击会与在途请求并行。统一 20s 真 abort（覆盖 body 读取）。
  function timedInit(init, ms) {
    const out = Object.assign({}, init || {});
    delete out.signal;
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => { try { ctl.abort(); } catch (e) {} }, ms || 20000) : null;
    if (ctl) out.signal = ctl.signal;
    return { init: out, clear: () => { if (timer) clearTimeout(timer); } };
  }
  function backfill() {
    if (backfillDone) { ack(false, 'already'); return; }
    // CTRL 通道已带 nonce 验章（见下方监听，earnings-ui arm 后才发）；
    // 无模板/无变量时不闩锁，免得模板未捕获时的早到消息把本页唯一一次
    // 补齐烧掉；真正重放前才闩锁（同 inject.js 各 nonce 通道口径）。
    if (!overviewTpl) { ack(false, 'no-template'); return; }
    const url = expandUrl(overviewTpl.url);
    if (!url) { ack(false, 'no-vars'); return; }
    backfillDone = true;
    const init = Object.assign({}, overviewTpl.init || {});
    delete init.signal;                        // 原 signal 可能已失效，不复用
    if (typeof init.body === 'string') init.body = expandBody(init.body);
    const timed = timedInit(init, 20000);
    try {
      origFetch(url, timed.init).then((res) => res.clone().text().then((t) => {
        timed.clear();
        if (!res || res.ok === false) { backfillDone = false; ack(false, 'http'); return; } // 失败解锁，下次可重试（第十七轮 B）
        emit('overview', t);                   // 与被动捕获完全同一条解析链路
        ack(true, 'ok');
      }).catch(() => { timed.clear(); backfillDone = false; ack(false, 'read'); }))
        .catch(() => { timed.clear(); backfillDone = false; ack(false, 'fetch'); });
    } catch (e) { timed.clear(); backfillDone = false; ack(false, 'throw'); }
  }

  function bytesToB64(bytes) {
    try {
      let out = '';
      const CH = 8192;
      for (let i = 0; i < bytes.length; i += CH) {
        out += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + CH, bytes.length)));
      }
      return btoa(out);
    } catch (e) { return null; }
  }
  // Analytics 只有勾选 Verified 后返回的才是认证曝光；把页面筛选状态随响应一起带过去。
  // 认不出时返回 null，展示层必须按“未确认”处理，不能默认当成认证曝光。
  function verifiedFilterOn() {
    try {
      const nodes = document.querySelectorAll('button,[role="button"],[role="tab"]');
      for (const n of nodes) {
        const txt = (n.innerText || n.textContent || '').trim();
        if (!/^Verified$/i.test(txt) && !/^蓝V$/.test(txt)) continue;
        const pressed = n.getAttribute('aria-pressed');
        if (pressed === 'true') return true;
        if (pressed === 'false') return false;
        const selected = n.getAttribute('aria-selected');
        if (selected === 'true') return true;
        if (selected === 'false') return false;
        if (n.classList.contains('is-selected') || n.classList.contains('selected')) return true;
      }
    } catch (e) {}
    return null;
  }
  function emit(kind, text, encoding) {
    try {
      earnPost({
        source: SRC, type: 'capture', kind,
        text: String(text).slice(0, 4000000), encoding: encoding || 'text',
        verifiedOnly: kind === 'overview' ? verifiedFilterOn() : undefined,
      });
    } catch (e) {}
  }

  // v1.9.202：只挑认证相关头，且只在内存快照，绝不落盘/传出。
  function pickAuthHeaders(src) {
    const out = {};
    if (!src) return out;
    const keys = ['authorization', 'x-csrf-token', 'x-twitter-auth-type',
      'x-twitter-active-user', 'x-twitter-client-language', 'content-type'];
    try {
      if (typeof src.forEach === 'function') {
        src.forEach((v, k) => { if (keys.indexOf(String(k).toLowerCase()) >= 0) out[k] = v; });
      } else if (Array.isArray(src)) {
        for (const pair of src) if (pair && keys.indexOf(String(pair[0]).toLowerCase()) >= 0) out[pair[0]] = pair[1];
      } else {
        for (const k of Object.keys(src)) if (keys.indexOf(k.toLowerCase()) >= 0) out[k] = src[k];
      }
    } catch (e) {}
    return out;
  }
  function rememberAuth(url, init) {
    try {
      const u = new URL(url, location.origin);
      if (!isXApiUrl(u)) return;
      const h = Object.assign({}, pickAuthHeaders(init && init.headers));
      if (Object.keys(h).length) authSnap = h;
    } catch (e) {}
  }
  // 脱敏模板落盘：只带 url / method / body，绝不带 headers（凭据）。
  function persistTpl(kind, tpl) {
    try {
      if (!tpl || !tpl.url) return;
      const clean = { url: String(tpl.url), capturedAt: Date.now(), init: { method: (tpl.init && tpl.init.method) || 'GET' } }; // S2-09 落盘 capturedAt
      if (tpl.init && typeof tpl.init.body === 'string') clean.init.body = tpl.init.body;
      earnPost({ source: SRC, type: 'tpl', kind, tpl: clean });
    } catch (e) {}
  }
  function emitBytes(kind, buf) {
    const b64 = bytesToB64(new Uint8Array(buf));
    if (b64) emit(kind, b64, 'base64');
  }

  // 被动 hook：只复制 X 自己发出的响应，不修改请求、不新增请求
  const origFetch = window.fetch;
  window.fetch = function (input, init) {
    const url = typeof input === 'string' ? input : (input && input.url) || '';
    const kind = classify(url);
    rememberAuth(url, init); // v1.9.202：认证头只进内存快照
    // 记住本页自己发的 overview / content 请求对象，供补齐与手动同步复用；只存引用，不读 headers 内容
    if (init && typeof init === 'object' && init.headers) {
      // 每次页面自己发查询都更新模板：只留首个会把旧范围/旧筛选的口径一直重放下去
      if (kind === 'overview') { overviewTpl = { url: url, init: init }; persistTpl('overview', overviewTpl); }
      if (kind === 'content') { contentTpl = { url: url, init: init }; persistTpl('content', contentTpl); }
      if (kind === 'articles') { articlesTpl = { url: url, init: init }; persistTpl('articles', articlesTpl); }
    }
    const p = origFetch.apply(this, arguments);
    if (kind === 'rewards' && isJetfuel(url)) {
      p.then((res) => res.clone().arrayBuffer().then((buf) => emitBytes(kind, buf)).catch(() => {})).catch(() => {});
    } else if (kind === 'articleDetail') {
      // 原版 ctx 转发只认成功响应；article 门在原版 main 侧，这里提前过滤
      // 避免每个详情页大响应都 postMessage（判定正则与原版一致）。
      p.then((res) => {
        if (!res || !res.ok) return;
        return res.clone().text().then((t) => { if (ARTICLE_BODY_RE.test(t)) emit(kind, t); }).catch(() => {});
      }).catch(() => {});
    } else if (kind) {
      p.then((res) => res.clone().text().then((t) => emit(kind, t)).catch(() => {})).catch(() => {});
    }
    return p;
  };
  const origOpen = XMLHttpRequest.prototype.open;
  const origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url) {
    this.__xamEarnKind = classify(url);
    this.__xamEarnJet = isJetfuel(url);
    this.__xamEarnUrl = url;
    this.__xamEarnMethod = method;
    rememberAuth(url, null);
    return origOpen.apply(this, arguments);
  };
  const origSetHeader = XMLHttpRequest.prototype.setRequestHeader;
  XMLHttpRequest.prototype.setRequestHeader = function (k, v) {
    try {
      this.__xamEarnH = this.__xamEarnH || {};
      this.__xamEarnH[k] = v;
      rememberAuth(this.__xamEarnUrl, { headers: this.__xamEarnH }); // 模板在 send 时一次性捕获，不逐头覆盖
    } catch (e) {}
    return origSetHeader.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function (body) {
    if (this.__xamEarnKind === 'overview' || this.__xamEarnKind === 'content' || this.__xamEarnKind === 'articles') {
      const tpl = { url: this.__xamEarnUrl, init: { method: this.__xamEarnMethod || 'GET', headers: this.__xamEarnH || {}, ...(typeof body === 'string' ? { body } : {}) } };
      if (this.__xamEarnKind === 'overview') overviewTpl = tpl;
      else if (this.__xamEarnKind === 'articles') articlesTpl = tpl;
      else contentTpl = tpl;
      persistTpl(this.__xamEarnKind, tpl);
    }
    if (this.__xamEarnKind) {
      const kind = this.__xamEarnKind;
      const jet = this.__xamEarnJet;
      this.addEventListener('load', (ev) => {
        if (ev && ev.isTrusted === false) return; // 合成 load 不 emit 空/重复收益响应（同 inject XHR 口径，真实 load 为 trusted）
        try {
          if (kind === 'articleDetail') {
            if (this.status < 200 || this.status >= 300) return;
            const t = this.responseType === 'json' ? JSON.stringify(this.response) : this.responseText;
            if (t && ARTICLE_BODY_RE.test(t)) emit(kind, t);
            return;
          }
          if (jet && this.responseType === 'arraybuffer' && this.response instanceof ArrayBuffer) {
            emitBytes(kind, this.response);
          } else if (jet && this.responseType === 'blob' && this.response && this.response.arrayBuffer) {
            this.response.arrayBuffer().then((buf) => emitBytes(kind, buf)).catch(() => {});
          } else if (jet && this.responseText) {
            const bytes = new Uint8Array(this.responseText.length);
            let valid = true;
            for (let i = 0; i < this.responseText.length; i++) {
              const c = this.responseText.charCodeAt(i);
              if (c > 255) { valid = false; break; }
              bytes[i] = c;
            }
            if (valid) emitBytes(kind, bytes.buffer);
          } else {
            emit(kind, this.responseText);
          }
        } catch (e) {}
      });
    }
    return origSend.apply(this, arguments);
  };

  // 隔离世界判定「历史曝光不足」后才发指令；同一页面最多重放一次
  window.addEventListener('message', (ev) => {
    if (ev.source !== window || (ev.origin && ev.origin !== location.origin)) return;
    const d = ev.data;
    if (!d || d.source !== CTRL || d.type !== 'backfill90') return;
    if (!syncNonce || d.nonce !== syncNonce) return; // 命令验章：页面脚本不能盲触发补齐重放
    try { backfill(); } catch (e) { ack(false, 'throw'); }
  });

  /* v1.9.199 立即同步：nonce 通道只重放本页 overview/content 只读查询（推进时间范围），结果走 emit 链。 */
  const SYNC_REQ = '__XAM_SYNC_REQ__';
  const SYNC_RES = '__XAM_SYNC_RES__';
  window.addEventListener('message', (ev) => {
    if (ev.source !== window) return;
    const d = ev.data;
    if (!d || d.source !== SYNC_REQ) return;
    if (d.type === 'arm') {
      if (!syncNonce && typeof d.nonce === 'string' && d.nonce) {
        syncNonce = d.nonce; // 首 arm 胜出
        if (earnArmTimer) { clearTimeout(earnArmTimer); earnArmTimer = null; }
        const q = earnQueue; earnQueue = [];
        for (const p of q) { try { window.postMessage(Object.assign({}, p, { nonce: syncNonce }), location.origin); } catch (e) {} }
      }
      return;
    }
    if (!syncNonce || d.nonce !== syncNonce) return;
    if (d.type === 'sync') runSync(d.reqId, d.expand90 === true, d.followerYear === true);
    else if (d.type === 'fetchArticles') fetchArticles(d.reqId, d.userId || null);
    // v1.9.202：从存储恢复脱敏模板（刷新页面后内存为空时用），headers 由 authSnap 补齐
    else if (d.type === 'restore') {
      const tpls = d.tpls || {};
      // 恢复的模板必须仍是对应只读查询且在 X 官方域名，否则不重放（防认证头外带）
      if (!overviewTpl && tpls.overview && tplFresh(tpls.overview) && classify(tpls.overview.url) === 'overview') overviewTpl = tpls.overview;
      if (!contentTpl && tpls.content && tplFresh(tpls.content) && classify(tpls.content.url) === 'content') contentTpl = tpls.content;
      if (!articlesTpl && tpls.articles && tplFresh(tpls.articles) && classify(tpls.articles.url) === 'articles') articlesTpl = tpls.articles;
    }
  });
  // 响应回显 syncNonce（我方加固，原版无）：earnings-ui 验章+reqId 才消费
  const syncPost = (data) => { try { window.postMessage(Object.assign({ source: SYNC_RES }, data, { nonce: syncNonce }), location.origin); } catch (e) {} };

  // op 名与参考 WATCH_OP_CANONICAL 一致，refreshTemplate 按 op 分派刷新 variables。
  const REPLAY_OP = { overview: 'accountOverviewDailyQuery', content: 'contentPageQuery' };
  const TPL_TTL_MS = 7 * 86400000; // S2-09
  const tplFail = {}; // kind -> 连续 404/400 次数
  function tplNoteFail(kind, status) {
    if (status !== 404 && status !== 400) return false;
    tplFail[kind] = (tplFail[kind] || 0) + 1;
    if (tplFail[kind] < 2) return false;
    tplFail[kind] = 0;
    if (kind === 'overview') overviewTpl = null;
    else if (kind === 'content') contentTpl = null;
    else if (kind === 'articles') articlesTpl = null;
    earnPost({ source: SRC, type: 'tpl-dead', kind }); // 隔离侧删存储模板，下次进分析页重捕获
    return true;
  }
  const tplFresh = (tpl) => {
    const ca = Number(tpl && tpl.capturedAt) || 0;
    return !ca || (ca <= Date.now() + 300000 && Date.now() - ca <= TPL_TTL_MS);
  };
  async function replayOne(tpl, kind, expand90, followerYear) {
    if (!tpl || classify(tpl.url) !== kind || !/^(GET|POST)$/i.test((tpl.init && tpl.init.method) || 'GET')) return { ok: false, status: 0 }; // 只重放只读查询方法
    const op = REPLAY_OP[kind];
    // 两类模板都推进时间窗；overview 仅历史不足 60 天时扩窗 90 天（expand90），
    // 已够时保留页面原跨度；content 只把 to_time 推进到今天结束。
    // 365 回填照原版 triggerFollowerYearBackfill：{minSpanDays:365, disablePrevious:true}
    const opts = kind === 'overview' && followerYear ? { minSpanDays: 365, disablePrevious: true }
      : kind === 'overview' && expand90 ? { minSpanDays: 90 } : undefined;
    const next = refreshEarnTpl(tpl, op, Date.now(), opts);
    if (!next || !next.url) return { ok: false, status: 0 };
    const url = next.url;
    const init = next.init;
    delete init.signal;
    // v1.9.202：跨刷新恢复的模板没有 headers，用内存认证快照补齐，否则 X 会 401
    if (!init.headers && authSnap) init.headers = Object.assign({}, authSnap);
    const timed = timedInit(init, 20000);
    try {
      const res = await origFetch(url, timed.init);
      if (!res || !res.ok) {
        const st = (res && res.status) || 0;
        tplNoteFail(kind, st); // S2-09 连续 404/400 删模板
        let rateResetSec = 0;
        try { rateResetSec = Number(res && res.headers && res.headers.get && (res.headers.get('x-rate-limit-reset') || res.headers.get('retry-after'))) || 0; } catch (e) {}
        return { ok: false, status: st, rateResetSec };
      }
      tplFail[kind] = 0;
      const text = await res.clone().text();
      if (text) emit(kind, text);
      return { ok: true, status: res.status || 200 };
    } catch (e) { return { ok: false, status: 0 }; } finally { timed.clear(); }
  }
  async function runSync(reqId, expand90, followerYear) {
    const ops = [];
    const r1 = await replayOne(overviewTpl, 'overview', expand90, followerYear);
    if (r1.ok) ops.push('overview');
    // S2-07：429 立停不打第二路；状态回传隔离侧落自动同步冷却
    if (r1.status === 429) { syncPost({ type: 'syncDone', reqId, ops, status: 429, rateResetSec: r1.rateResetSec || 0 }); return; }
    if (!followerYear) {
      const r2 = await replayOne(contentTpl, 'content', expand90);
      if (r2.ok) ops.push('content');
      if (r2.status === 429) { syncPost({ type: 'syncDone', reqId, ops, status: 429, rateResetSec: r2.rateResetSec || 0 }); return; }
    }
    syncPost({ type: 'syncDone', reqId, ops });
  }

  /* 文章标题补全：优先重放本页模板，无则 webpack/resource 找 queryId
 * 拼 GET(count:40)；认证只用内存 authSnap+ct0，不落盘不外传、
 * 不硬编码任何凭据，无 authSnap 报 no_sync_cred。 */
  function readCt0() {
    const m = /(?:^|;\s*)ct0=([^;]+)/.exec(document.cookie || '');
    return m ? decodeURIComponent(m[1]) : null;
  }
  function findWebpackOp(opName) {
    const chunk = window.webpackChunk_twitter_responsive_web;
    if (!Array.isArray(chunk)) return null;
    const needle = 'operationName:"' + opName + '"';
    for (const entry of chunk) {
      const mods = entry && entry[1];
      if (!mods || typeof mods !== 'object') continue;
      for (const id of Object.keys(mods)) {
        const fn = mods[id];
        if (typeof fn !== 'function' || !String(fn).includes(needle)) continue;
        const m = {};
        try { fn(m); if (m.exports && m.exports.queryId) return m.exports; } catch (e) { /* 忽略 */ }
      }
    }
    return null;
  }
  function findResourceOp(opName) {
    if (typeof performance === 'undefined' || typeof performance.getEntriesByType !== 'function') return null;
    try {
      const entries = performance.getEntriesByType('resource') || [];
      for (let i = entries.length - 1; i >= 0; i--) {
        const raw = entries[i] && entries[i].name;
        if (!raw) continue;
        let u;
        try { u = new URL(raw, location.origin); } catch (e) { continue; }
        if (!isXApiUrl(u)) continue;
        const gm = /\/graphql\/([^/]+)\/([A-Za-z0-9_]+)/.exec(u.pathname);
        if (!gm || gm[2].toLowerCase() !== String(opName).toLowerCase()) continue;
        const features = {}; const fieldToggles = {};
        try { Object.assign(features, JSON.parse(u.searchParams.get('features') || '{}')); } catch (e) {}
        try { Object.assign(fieldToggles, JSON.parse(u.searchParams.get('fieldToggles') || '{}')); } catch (e) {}
        return {
          queryId: gm[1], origin: u.origin,
          prefix: u.pathname.startsWith('/i/api/') ? '/i/api/graphql' : '/graphql',
          metadata: { featureSwitches: Object.keys(features), fieldToggles: Object.keys(fieldToggles) },
        };
      }
    } catch (e) { /* 忽略 */ }
    return null;
  }
  // 对齐原版 net-tap.js:888 window.__xhFindGraphqlOp：供 grok-client 发现 queryId 轮换
  window.__xamFindGqlOp = (op) => findResourceOp(op) || findWebpackOp(op);
  // UserArticlesTweets 查询 URL：variables 固定 count:40，features/
  // fieldToggles 按发现到的 op 元数据开关表展开（开/关与页面一致）。
  function buildArticlesUrl(opMeta, userId) {
    const expand = (names, value) => Object.fromEntries((names || []).map((k) => [k, value]));
    const meta = opMeta.metadata || {};
    const q = new URLSearchParams({
      variables: JSON.stringify({ userId: String(userId), count: 40, includePromotedContent: false, withVoice: true }),
      features: JSON.stringify(expand(meta.featureSwitches, true)),
      fieldToggles: JSON.stringify(expand(meta.fieldToggles, false)),
    });
    const prefix = (opMeta.origin || '') + (opMeta.prefix || '/i/api/graphql');
    return prefix + '/' + opMeta.queryId + '/UserArticlesTweets?' + q;
  }
  async function fetchArticles(reqId, userId) {
    const reply = (payload) => syncPost(Object.assign({ type: 'articlesDone', reqId }, payload));
    const auth = authSnap && (authSnap.authorization || authSnap.Authorization);
    if (!auth) { reply({ ok: false, reason: 'no_sync_cred', status: 0 }); return; }
    const ct0 = readCt0();
    const headers = Object.assign({}, authSnap, {
      authorization: auth,
      'x-twitter-active-user': 'yes',
      'x-twitter-auth-type': 'OAuth2Session',
    });
    if (ct0) headers['x-csrf-token'] = ct0;
    if (articlesTpl && classify(articlesTpl.url) === 'articles') {
      if (!ct0) { reply({ ok: false, reason: 'no_ct0', status: 0 }); return; }
      try {
        const method = ((articlesTpl.init && articlesTpl.init.method) || 'GET').toUpperCase();
        const opts = { method, headers, credentials: 'include' };
        if (articlesTpl.init && typeof articlesTpl.init.body === 'string' && method !== 'GET' && method !== 'HEAD') {
          opts.body = articlesTpl.init.body;
        }
        const timed = timedInit(opts, 20000);
        try {
          const res = await origFetch(articlesTpl.url, timed.init);
          if (res && res.ok) {
            tplFail.articles = 0;
            const text = await res.clone().text();
            if (text) emit('articles', text);
            reply({ ok: true, status: res.status, len: text ? text.length : 0 });
            return;
          }
          if (res && res.status === 429) { reply({ ok: false, reason: 'rate_limited', status: 429 }); return; } // 第十七轮 B：限流不再换通道再撞
          if (res) tplNoteFail('articles', res.status); // S2-09
        } finally { timed.clear(); }
      } catch (e) { /* 回退 webpack 找 op */ }
    }
    if (!userId) { reply({ ok: false, reason: 'no_user_id', status: 0 }); return; }
    const opMeta = findWebpackOp('UserArticlesTweets') || findResourceOp('UserArticlesTweets');
    if (!opMeta || !opMeta.queryId) {
      const hasWebpack = Array.isArray(window.webpackChunk_twitter_responsive_web);
      reply({ ok: false, reason: hasWebpack ? 'no_webpack_op' : 'x_web_no_op', status: 0,
        chunks: hasWebpack ? window.webpackChunk_twitter_responsive_web.length : -1 });
      return;
    }
    if (!ct0) { reply({ ok: false, reason: 'no_ct0', status: 0, queryId: opMeta.queryId }); return; }
    try {
      const url = buildArticlesUrl(opMeta, userId);
      const timed = timedInit({ credentials: 'include', headers }, 20000);
      let res, text;
      try {
        res = await origFetch(url, timed.init);
        if (!res || !res.ok) { reply({ ok: false, reason: res && res.status === 429 ? 'rate_limited' : 'http_error', status: res ? res.status : 0, queryId: opMeta.queryId }); return; }
        text = await res.clone().text();
      } finally { timed.clear(); }
      if (text) emit('articles', text);
      reply({ ok: true, status: res.status, queryId: opMeta.queryId, len: text ? text.length : 0 });
    } catch (e) {
      reply({ ok: false, reason: 'network_error', status: 0, errName: e && e.name ? String(e.name) : 'Error' });
    }
  }
})();
