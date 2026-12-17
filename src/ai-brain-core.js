/* X助手 · AI 大脑与 Pro 客户端核心（审计 C 批，遗漏 #1/#20）
 * 移植自 XGuru src/core/ai-brain.js（AGPL-3.0，mileson/xguru，保留署名）并按
 * X-Helper 的三引擎口径适配：grok（免费 X Grok）/ pro（Pro 云端托管）/ custom（BYOK）。
 * 纯逻辑部分（额度解析、错误分流、同步状态机、定价/试用/分身包归一化）无 DOM，
 * Node 可测；浏览器桥（Grok postMessage、额度刷新、warmup）在文件尾部按环境守卫。
 * Pro 服务端在 xhelper.pages.dev（不在本仓库）：接口缺失/未配对/无权限时一律
 * 返回明确降级码与文案，绝不造假额度/假同步成功。待服务端清单见 PRO_SERVER_TODO。 */
(function (root) {
  'use strict';

  const ENGINES = [
    { id: 'grok', providerId: 'x-grok', zh: 'X Grok', en: 'X Grok', kind: 'free' },
    { id: 'pro', providerId: 'xguru-pro', zh: 'Pro 云端', en: 'Pro Cloud', kind: 'hosted' },
    { id: 'custom', providerId: 'openai-compatible', zh: '自定义 API', en: 'Custom API', kind: 'byok' },
  ];
  const ENGINE_IDS = ENGINES.map((e) => e.id);

  // Pro 客户端接口契约（服务端待实现，见 PRO_SERVER_TODO）。
  // 鉴权：优先网站联动配对令牌（bridge token，只在 background 进 Authorization 头），
  // 其次本地激活码（XH1.…，服务端验签后认 Pro）。两者都没有 → missing_pro_token 降级。
  const PRO_API_BASE = 'https://xhelper.pages.dev';
  const PRO_ENDPOINTS = {
    status: '/api/pro/status',          // GET  -> {ok, plan, exp, dailyQuota:{limit,used,remaining,resetAt}, syncUpdatedAt}
    generate: '/api/pro/ai/draft',      // POST {prompt,system,user,maxTokens} -> {ok,text,dailyQuota}
    sync: '/api/pro/sync',              // GET 拉 / PUT 推 {benchmarks,styleCards,persona,preferences,updatedAt}
    packs: '/api/pro/packs',            // GET  -> {ok,version,packs:[{id,title,creators:[{handle,name,styleCard}]}]}
    packsPreview: '/api/packs/preview', // GET 公开预览（未开通也可看目录）
    trial: '/api/pro/trial/share',      // POST {postUrl,handle} 提交分享帖审核；GET 查状态 -> {ok,status:'pending|approved|rejected',days,exp}
  };
  const PRO_SERVER_TODO = [
    'GET /api/pro/status（计划/到期/托管 AI 日额度/云同步时间）',
    'POST /api/pro/ai/draft（托管 AI 出稿 + daily_quota_exceeded / hosted_ai_not_configured 错误码）',
    'GET|PUT /api/pro/sync（对标库+风格卡+persona+偏好云同步与恢复）',
    'GET /api/pro/packs 与 GET /api/packs/preview（官方分身包目录联网更新）',
    'POST|GET /api/pro/trial/share（分享帖审核领 3 天试用：提交/状态/发码）',
    '订阅支付与管理订阅页（xhelper.yoxp.com/pricing 与 /account/billing，含 7 天退款）',
  ];
  const HOSTED_DAILY_LIMIT = 100; // 原版口径：Pro 每日 100 次云端出稿（服务端回包为准，此为展示兜底）
  const TRIAL_DAYS = 3;

  // 订阅三档（与现行定价页一致：月 ¥18/$3.9、季 ¥45/$9.9、年 ¥128/$29）
  const PRICING_TIERS = [
    { id: 'monthly', zh: '月付', en: 'Monthly', ja: '月額', priceZh: '¥18', priceEn: '$3.9', perZh: '/月', perEn: '/mo', noteZh: '灵活尝鲜', noteEn: 'Flexible' },
    { id: 'quarterly', zh: '季付', en: 'Quarterly', ja: '3ヶ月', priceZh: '¥45', priceEn: '$9.9', perZh: '/季', perEn: '/qtr', noteZh: '约 ¥15/月', noteEn: '≈ $3.3/mo' },
    { id: 'annual', zh: '年付', en: 'Yearly', ja: '年額', priceZh: '¥128', priceEn: '$29', perZh: '/年', perEn: '/yr', noteZh: '约 ¥10.7/月', noteEn: '≈ $2.4/mo', featured: true },
  ];
  const PAYMENT_METHODS = [
    { id: 'alipay', zh: '支付宝', en: 'Alipay' },
    { id: 'wechat', zh: '微信支付', en: 'WeChat Pay' },
    { id: 'card', zh: '银行卡', en: 'Card' },
    { id: 'visa', zh: 'Visa', en: 'Visa' },
    { id: 'mastercard', zh: 'Mastercard', en: 'Mastercard' },
    { id: 'apple-pay', zh: 'Apple Pay', en: 'Apple Pay' },
    { id: 'google-pay', zh: 'Google Pay', en: 'Google Pay' },
  ];
  const REFUND_DAYS = 7;
  const PRICING_URL = 'https://xhelper.yoxp.com/pricing';
  const BILLING_URL = 'https://xhelper.yoxp.com/account/billing';

  function normalizeEngine(v) {
    const s = String(v == null ? '' : v).trim().toLowerCase();
    if (s === 'grok' || s === 'x-grok') return 'grok';
    if (s === 'pro' || s === 'xguru-pro' || s === 'hosted') return 'pro';
    if (s === 'custom' || s === 'openai-compatible' || s === 'byok') return 'custom';
    return 'custom'; // 存量默认 BYOK，不擅自切引擎
  }
  function resolveEngine(settings) {
    const s = settings || {};
    return normalizeEngine(s.aiEngineMode != null ? s.aiEngineMode : s.aiProvider);
  }
  function providerIdOf(engine) {
    const hit = ENGINES.find((e) => e.id === normalizeEngine(engine));
    return hit ? hit.providerId : 'openai-compatible';
  }
  function isEngineReady(engine, ctx) {
    const c = ctx || {};
    const id = normalizeEngine(engine);
    if (id === 'grok') return true; // 免费，靠当前 X 登录态
    if (id === 'pro') return !!(c.proActive || c.paired || c.hasLicense);
    return !!c.hasCustomKey;
  }

  /* ---------- Grok 周额度：gRPC-Web credits config 解析 ----------
   * 移植自 XGuru src/core/parse.js parseGrokCreditsConfig（AGPL-3.0）。 */
  function decodeBase64Bytes(b64) {
    if (typeof b64 !== 'string' || !b64) return null;
    try {
      if (typeof atob === 'function') {
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i) & 0xff;
        return bytes;
      }
      if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(b64, 'base64'));
    } catch (e) { return null; }
    return null;
  }
  function toUint8Array(input) {
    if (!input) return null;
    if (input instanceof Uint8Array) return input;
    if (typeof ArrayBuffer !== 'undefined') {
      if (input instanceof ArrayBuffer) return new Uint8Array(input);
      if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    }
    return null;
  }
  function readProtoVarint(buf, pos) {
    let val = 0, shift = 0, i = pos;
    while (i < buf.length && shift <= 63) {
      const b = buf[i++];
      if (shift < 53) val += (b & 0x7f) * Math.pow(2, shift);
      if ((b & 0x80) === 0) return { val, next: i };
      shift += 7;
    }
    return null;
  }
  function readProtoFloat32LE(buf, pos) {
    if (pos + 4 > buf.length) return null;
    const dv = new DataView(buf.buffer, buf.byteOffset + pos, 4);
    return dv.getFloat32(0, true);
  }
  function walkProtoFields(buf, fn) {
    let i = 0;
    const len = buf.length;
    while (i < len) {
      const tag = readProtoVarint(buf, i);
      if (!tag) break;
      i = tag.next;
      const field = Math.floor(tag.val / 8);
      const wire = tag.val % 8;
      if (wire === 0) {
        const v = readProtoVarint(buf, i);
        if (!v) break;
        i = v.next;
        fn(field, wire, v.val);
      } else if (wire === 2) {
        const l = readProtoVarint(buf, i);
        if (!l) break;
        const start = l.next;
        const end = start + l.val;
        if (end > len) break;
        fn(field, wire, buf.subarray(start, end));
        i = end;
      } else if (wire === 1) {
        if (i + 8 > len) break;
        i += 8;
      } else if (wire === 5) {
        const f = readProtoFloat32LE(buf, i);
        if (f == null) break;
        i += 4;
        fn(field, wire, f);
      } else break;
    }
  }
  function decodeProtoTimestampMs(sub) {
    let sec = 0;
    walkProtoFields(sub, (field, wire, val) => {
      if (field === 1 && wire === 0 && Number.isFinite(val)) sec = val;
    });
    return sec > 1e9 ? Math.round(sec * 1000) : null;
  }
  function parseGrokCreditsConfig(input) {
    const fail = { ok: false };
    const buf = typeof input === 'string' ? decodeBase64Bytes(input) : toUint8Array(input);
    if (!buf || buf.length < 5 || buf[0] !== 0x00) return fail;
    const frameLen = ((buf[1] << 24) | (buf[2] << 16) | (buf[3] << 8) | buf[4]) >>> 0;
    if (!frameLen || 5 + frameLen > buf.length) return fail;
    const payload = buf.subarray(5, 5 + frameLen);
    let cfgBuf = null;
    walkProtoFields(payload, (field, wire, val) => {
      if (field === 1 && wire === 2 && !cfgBuf) cfgBuf = val;
    });
    if (!cfgBuf || !cfgBuf.length) return fail;
    let usedPctRaw = null, periodStartMs = null, resetAtMs = null;
    let fallbackStartMs = null, fallbackResetMs = null;
    walkProtoFields(cfgBuf, (field, wire, val) => {
      if (field === 1 && wire === 5 && Number.isFinite(val)) usedPctRaw = val;
      else if (field === 4 && wire === 2) { const ms = decodeProtoTimestampMs(val); if (ms) periodStartMs = ms; }
      else if (field === 5 && wire === 2) { const ms = decodeProtoTimestampMs(val); if (ms) resetAtMs = ms; }
      else if (field === 8 && wire === 2) {
        walkProtoFields(val, (sf, sw, sv) => {
          if (sf === 2 && sw === 2) { const ms = decodeProtoTimestampMs(sv); if (ms) fallbackStartMs = ms; }
          else if (sf === 3 && sw === 2) { const ms = decodeProtoTimestampMs(sv); if (ms) fallbackResetMs = ms; }
        });
      }
    });
    if (usedPctRaw == null || !Number.isFinite(usedPctRaw) || usedPctRaw < 0 || usedPctRaw > 100) return fail;
    const usedPct = Math.max(0, Math.min(100, Math.round(usedPctRaw)));
    return {
      ok: true, usedPct, remainingPct: Math.max(0, Math.min(100, 100 - usedPct)),
      periodStartMs: periodStartMs || fallbackStartMs || null,
      resetAtMs: resetAtMs || fallbackResetMs || null,
    };
  }
  // 额度盒展示模型：无数据不编造百分比，只给「未读取」态
  function grokQuotaModel(quota, now) {
    const q = quota && Number.isFinite(Number(quota.remainingPct)) ? quota : null;
    if (!q) return { state: 'unknown', remainingPct: null, resetAtMs: null, low: false, empty: false };
    const rem = Math.max(0, Math.min(100, Math.round(Number(q.remainingPct))));
    const resetAtMs = Number(q.resetAtMs) > 0 ? Number(q.resetAtMs) : null;
    const stale = !!(resetAtMs && Number.isFinite(now) && resetAtMs <= now);
    return {
      state: stale ? 'stale' : rem === 0 ? 'empty' : rem <= 15 ? 'low' : rem <= 30 ? 'warn' : 'ok',
      remainingPct: rem, resetAtMs, low: rem <= 15 && !stale, empty: rem === 0 && !stale, stale,
    };
  }

  /* ---------- 错误分流：Pro / Grok / 通用 ----------
   * 返回 {code, zh, en, ja, degradeTo}；degradeTo 是建议切换的引擎（不自动切换、不偷扣 BYOK）。 */
  function classifyProError(input) {
    const o = input || {};
    const code = String(o.code || o.error || '').trim();
    const status = Number(o.status) || 0;
    const table = {
      missing_pro_token: ['未连接 Pro：请先在会员中心激活，或切回免费 X Grok / 自定义 API', 'Pro not connected — activate in Membership, or switch to free X Grok / Custom API', 'Pro 未接続：会員センターで有効化するか、無料 X Grok / カスタム API に切り替えてください', 'grok'],
      not_paired: ['尚未配对网站联动：Pro 云端需要先配对 xhelper.pages.dev，或切回免费 X Grok', 'Not paired with xhelper.pages.dev yet — pair first, or switch to free X Grok', 'xhelper.pages.dev と未ペアリングです。先にペアリングするか無料 X Grok へ', 'grok'],
      permission: ['尚未授权访问 xhelper.pages.dev：请在设置页点「配对/同步」并允许站点访问，或切回免费 X Grok', 'Access to xhelper.pages.dev not authorized — allow it in Settings, or switch to free X Grok', 'xhelper.pages.dev へのアクセス許可が必要です。設定で許可するか無料 X Grok へ', 'grok'],
      hosted_ai_not_configured: ['云端托管 AI 正在配置中（待服务端开通），可先切回免费的 X Grok 或自定义 API', 'Hosted Pro AI is being provisioned (server pending) — switch to free X Grok or Custom API meanwhile', 'クラウド AI は準備中（サーバー待ち）です。無料 X Grok / カスタム API へ切り替えてください', 'grok'],
      daily_quota_exceeded: ['今日 Pro 云端额度已用完，可先切回免费 X Grok 或明日重置后再用', 'Daily Pro AI quota reached — switch to free X Grok or try tomorrow', '本日の Pro クラウド枠を使い切りました。無料 X Grok へ切り替えるか明日お試しください', 'grok'],
      pro_required: ['该功能需要开通 Pro，未开通时可先用免费 X Grok 或自定义 API', 'This needs Pro — free X Grok or Custom API works meanwhile', 'Pro が必要です。無料 X Grok / カスタム API が使えます', 'grok'],
      endpoint_missing: ['Pro 服务端接口尚未上线（待服务端），已降级：可先切回免费 X Grok 或自定义 API', 'Pro server endpoint not live yet (server pending) — switch to free X Grok or Custom API', 'Pro サーバー未公開（待ち）です。無料 X Grok / カスタム API へ', 'grok'],
      network: ['Pro 云端网络不可达，可先切回免费 X Grok 或自定义 API', 'Pro cloud unreachable — switch to free X Grok or Custom API', 'Pro クラウドに接続できません。無料 X Grok / カスタム API へ', 'grok'],
      timeout: ['Pro 云端请求超时，可重试或切回免费 X Grok', 'Pro cloud timed out — retry or switch to free X Grok', 'Pro クラウドがタイムアウトしました。再試行か無料 X Grok へ', 'grok'],
    };
    let key = code;
    if (!table[key]) {
      if (status === 404 || status === 501) key = 'endpoint_missing';
      else if (status === 401 || status === 403) key = 'missing_pro_token';
      else if (status === 402) key = 'pro_required';
      else if (status === 429) key = 'daily_quota_exceeded';
      else if (status === 503) key = 'hosted_ai_not_configured';
      else key = 'network';
    }
    const row = table[key];
    return { code: key, zh: row[0], en: row[1], ja: row[2], degradeTo: row[3], serverPending: key === 'endpoint_missing' || key === 'hosted_ai_not_configured' };
  }
  function classifyGrokError(input) {
    const o = input || {};
    const msg = String(o.error || o.message || '');
    // 对齐 XGuru 0.1.24 ai-brain：kind timeout 专属文案，outcome 保留 timedOut
    if (o.kind === 'timeout' || o.code === 'timeout' || o.code === 'grok_timeout' || o.timedOut) {
      return { code: 'timeout', kind: 'timeout', timedOut: true, needWarmup: false, degradeTo: 'custom',
        zh: '连接 Grok 超时，请重试',
        en: 'Connecting to Grok timed out. Please retry.',
        ja: 'Grok への接続がタイムアウトしました。再試行してください' };
    }
    if (o.needWarmup || o.code === 'need_warmup' || /签名|warmup|404/i.test(msg)) {
      return { code: 'need_warmup', needWarmup: true, degradeTo: 'custom',
        zh: 'Grok 签名暂未通过，可打开一次 x.com/i/grok 发一句话，或切到自定义 API',
        en: 'Grok signature not ready — open x.com/i/grok once and send a message, or switch to Custom API',
        ja: 'Grok 署名が未通過です。x.com/i/grok を一度開くかカスタム API へ' };
    }
    if (o.kind === 'rate_limit' || o.code === 'rate_limit' || o.code === 'grok_rate_limited' || /429|限流|额度/.test(msg)) {
      return { code: 'grok_rate_limited', kind: 'rate_limit', needWarmup: false, degradeTo: 'pro',
        // 免费降级文案（XGuru 0.1.24）：等待额度重置，不再催切 Pro
        zh: 'Grok 额度不足，可等待额度重置。',
        en: 'Grok limit reached. Wait for quota reset.',
        ja: 'Grok の枠が不足しています。枠のリセットをお待ちください。' };
    }
    // 商店版 core/ai-brain.js trackGrok/privateChatError 错误分类补齐。
    if (o.kind === 'network' || o.code === 'network' || o.code === 'grok_network') {
      return { code: 'grok_network', kind: 'network', needWarmup: false, degradeTo: 'custom',
        zh: '连接 Grok 失败，请检查网络后重试',
        en: 'Failed to connect to Grok. Check your network and retry.',
        ja: 'Grok への接続に失敗しました。ネットワークを確認して再試行してください' };
    }
    if (o.kind === 'unavailable' || o.kind === 'bundle_not_ready' || o.kind === 'runtime_unavailable' ||
        o.code === 'unavailable' || o.code === 'bundle_not_ready' || o.code === 'grok_unavailable') {
      return { code: 'grok_unavailable', kind: o.kind || 'unavailable', needWarmup: false, degradeTo: 'custom',
        zh: 'Grok 暂不可用，请刷新 X 后重试',
        en: 'Grok is temporarily unavailable. Refresh X and retry.',
        ja: 'Grok は一時的に利用できません。X を更新して再試行してください' };
    }
    if (o.kind === 'invalid_response' || o.kind === 'service' ||
        o.code === 'invalid_response' || o.code === 'service') {
      return { code: 'grok_failed', kind: o.kind || o.code, needWarmup: false, degradeTo: 'custom',
        zh: 'Grok 生成失败，请稍后重试',
        en: 'Grok generation failed. Please retry later.',
        ja: 'Grok の生成に失敗しました。しばらくしてから再試行してください' };
    }
    return { code: 'grok_failed', kind: o.kind || '', needWarmup: false, degradeTo: 'custom',
      zh: msg || 'Grok 调用失败，请稍后重试或切换自定义 API',
      en: msg || 'Grok request failed — retry or switch to Custom API',
      ja: msg || 'Grok 呼び出し失敗。再試行かカスタム API へ' };
  }
  function errorText(cls, lang) {
    if (!cls) return '';
    return lang === 'en' ? cls.en : lang === 'ja' ? cls.ja : cls.zh;
  }

  /* ---------- 云同步：载荷构建 / 应用 / 状态机 ---------- */
  const SYNC_STATE_KEY = 'xam_pro_sync_v1';
  function buildSyncPayload(local, now) {
    const l = local || {};
    const benchmarks = (Array.isArray(l.benchmarks) ? l.benchmarks : []).slice(0, 200).map((b) => ({
      handle: String((b && b.handle) || '').replace(/^@+/, '').toLowerCase(),
      name: String((b && b.name) || '').slice(0, 80),
      track: String((b && b.track) || ''),
      styleCard: b && b.styleCard && b.styleCard.text
        ? { text: String(b.styleCard.text).slice(0, 4000), model: String(b.styleCard.model || ''), updatedAt: Number(b.styleCard.updatedAt) || 0 }
        : null,
    })).filter((b) => /^[a-z0-9_]{1,15}$/.test(b.handle));
    return {
      v: 1,
      updatedAt: new Date(Number.isFinite(now) ? now : Date.now()).toISOString(),
      benchmarks,
      styleCards: benchmarks.filter((b) => b.styleCard).map((b) => ({ handle: b.handle, text: b.styleCard.text })),
      persona: String(l.persona || '').slice(0, 2000),
      preferences: {
        aiEngineMode: normalizeEngine(l.preferences && l.preferences.aiEngineMode),
        lang: String((l.preferences && l.preferences.lang) || 'auto'),
        timezone: String((l.preferences && l.preferences.timezone) || 'auto'),
      },
    };
  }
  // 云端恢复合并：云端为准补本地缺失，本地已有风格卡不被空值冲掉；返回合并结果与计数
  function applySyncPayload(local, remote) {
    const l = local || {};
    const r = remote && typeof remote === 'object' ? remote : {};
    const byHandle = new Map();
    for (const b of (Array.isArray(l.benchmarks) ? l.benchmarks : [])) {
      const h = String((b && b.handle) || '').replace(/^@+/, '').toLowerCase();
      if (h) byHandle.set(h, Object.assign({}, b, { handle: h }));
    }
    let added = 0, cards = 0;
    for (const rb of (Array.isArray(r.benchmarks) ? r.benchmarks : [])) {
      const h = String((rb && rb.handle) || '').replace(/^@+/, '').toLowerCase();
      if (!/^[a-z0-9_]{1,15}$/.test(h)) continue;
      const cur = byHandle.get(h);
      if (!cur) { byHandle.set(h, { handle: h, name: rb.name || h, track: rb.track || '' }); added++; }
      const cardText = rb.styleCard && rb.styleCard.text ? String(rb.styleCard.text) : '';
      if (cardText) {
        const target = byHandle.get(h);
        if (!target.styleCard || !target.styleCard.text) {
          target.styleCard = { text: cardText.slice(0, 4000), model: (rb.styleCard && rb.styleCard.model) || 'sync', updatedAt: Number(rb.styleCard && rb.styleCard.updatedAt) || 0 };
          cards++;
        }
      }
    }
    return {
      benchmarks: [...byHandle.values()],
      persona: String(r.persona || '').slice(0, 2000) || String(l.persona || ''),
      preferences: r.preferences && typeof r.preferences === 'object' ? r.preferences : (l.preferences || {}),
      added, cards, updatedAt: r.updatedAt || null,
    };
  }
  // 同步状态机：idle -> syncing -> ok|error|degraded；degraded=服务端缺失/未配对等明确降级
  function syncReducer(state, event) {
    const s = Object.assign({ phase: 'idle', lastSyncAt: null, note: '', code: '' }, state || {});
    const e = event || {};
    if (e.type === 'start') return Object.assign({}, s, { phase: 'syncing', note: '', code: '' });
    if (e.type === 'ok') return Object.assign({}, s, { phase: 'ok', lastSyncAt: e.at || new Date().toISOString(), note: e.note || '', code: '' });
    if (e.type === 'degraded') return Object.assign({}, s, { phase: 'degraded', note: e.note || '', code: e.code || '' });
    if (e.type === 'error') return Object.assign({}, s, { phase: 'error', note: e.note || '', code: e.code || '' });
    if (e.type === 'reset') return { phase: 'idle', lastSyncAt: s.lastSyncAt, note: '', code: '' };
    return s;
  }
  function syncStripModel(state, ctx) {
    const s = state || {};
    const c = ctx || {};
    if (!c.isPro) return { show: false, phase: 'locked', text: '' };
    if (s.phase === 'syncing') return { show: true, phase: 'syncing', text: '☁ 正在自动云同步…', textEn: '☁ Syncing to cloud…', textJa: '☁ クラウド同期中…' };
    if (s.phase === 'degraded') return { show: true, phase: 'degraded', text: '☁ 云同步待服务端开通，本地数据不受影响', textEn: '☁ Cloud sync pending server launch — local data is safe', textJa: '☁ クラウド同期はサーバー開始待ち — ローカルデータは安全です' };
    if (s.phase === 'error') return { show: true, phase: 'error', text: '☁ 云同步失败，本地数据不受影响，点此重试', textEn: '☁ Cloud sync failed — local data is safe, tap to retry', textJa: '☁ クラウド同期に失敗 — ローカルデータは安全です' };
    if (s.lastSyncAt) return { show: true, phase: 'ok', text: '☁ 已自动云同步 · 对标库与风格卡', textEn: '☁ Cloud synced · benchmarks & style cards', textJa: '☁ クラウド同期済み · ベンチマークとスタイルカード' };
    return { show: true, phase: 'idle', text: '☁ 自动云同步已开启 · 改动后将自动备份', textEn: '☁ Auto cloud sync on · changes back up automatically', textJa: '☁ 自動クラウド同期オン · 変更は自動バックアップ' };
  }

  /* ---------- 托管 AI 额度 / 官方分身包 / 分享试用 归一化 ---------- */
  function normalizeDailyQuota(raw) {
    const q = raw && typeof raw === 'object' ? raw : null;
    if (!q) return null; // 服务端没给就不编造
    const limit = Number(q.limit);
    const used = Number(q.used);
    const remaining = Number(q.remaining);
    if (![limit, used, remaining].some((n) => Number.isFinite(n))) return null;
    return {
      limit: Number.isFinite(limit) ? Math.max(0, Math.round(limit)) : HOSTED_DAILY_LIMIT,
      used: Number.isFinite(used) ? Math.max(0, Math.round(used)) : null,
      remaining: Number.isFinite(remaining) ? Math.max(0, Math.round(remaining)) : null,
      resetAt: q.resetAt || q.reset_at || null,
    };
  }
  function normalizePacks(raw) {
    const data = raw && typeof raw === 'object' ? raw : {};
    const packs = (Array.isArray(data.packs) ? data.packs : []).slice(0, 50).map((p) => ({
      id: String((p && p.id) || '').slice(0, 64),
      title: String((p && (p.title || p.name)) || '').slice(0, 80),
      version: String((p && p.version) || data.version || ''),
      creators: (Array.isArray(p && p.creators) ? p.creators : []).slice(0, 100).map((c) => ({
        handle: String((c && c.handle) || '').replace(/^@+/, '').toLowerCase(),
        name: String((c && c.name) || '').slice(0, 80),
        styleCardText: String((c && (c.styleCardText || (c.styleCard && c.styleCard.text))) || '').slice(0, 4000),
      })).filter((c) => /^[a-z0-9_]{1,15}$/.test(c.handle)),
    })).filter((p) => p.id && p.creators.length);
    return { version: String(data.version || ''), packs };
  }
  function normalizeTrial(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const status = ['none', 'pending', 'approved', 'rejected'].includes(r.status) ? r.status : 'none';
    return {
      status,
      days: Number(r.days) > 0 ? Math.round(Number(r.days)) : TRIAL_DAYS,
      exp: Number(r.exp) > 0 ? Number(r.exp) : null,
      postUrl: String(r.postUrl || ''),
      note: String(r.note || ''),
    };
  }
  function isSharePostUrl(url) {
    try {
      const u = new URL(String(url || ''));
      return (u.hostname === 'x.com' || u.hostname === 'twitter.com' || u.hostname.endsWith('.x.com'))
        && /^\/[A-Za-z0-9_]{1,15}\/status\/\d+/.test(u.pathname);
    } catch (e) { return false; }
  }

  /* ---------- 大脑调度（照原版 createBrain 形态） ---------- */
  function createBrain(transport) {
    const t = transport || {};
    async function generate(prompt, opts) {
      const o = opts || {};
      const engine = normalizeEngine(o.engine || resolveEngine(o.settings));
      const fn = engine === 'grok' ? t.callGrok : engine === 'pro' ? t.callPro : t.callCustom;
      if (typeof fn !== 'function') {
        return { ok: false, engine, provider: providerIdOf(engine), code: 'engine_unavailable',
          error: engine === 'grok' ? '当前页面无法访问 X Grok' : engine === 'pro' ? '当前环境不支持 Pro 云端' : '当前环境不支持自定义 API' };
      }
      try {
        const res = await fn(String(prompt || ''), o);
        if (!res || typeof res !== 'object') return { ok: false, engine, provider: providerIdOf(engine), error: 'AI 返回格式异常' };
        return Object.assign({ engine, provider: providerIdOf(engine) }, res);
      } catch (e) {
        return { ok: false, engine, provider: providerIdOf(engine), error: (e && e.message) || 'AI 调用失败' };
      }
    }
    return { generate, resolveEngine, isEngineReady, listEngines: () => ENGINES.map((e) => Object.assign({}, e)) };
  }

  const api = {
    ENGINES, ENGINE_IDS, PRO_API_BASE, PRO_ENDPOINTS, PRO_SERVER_TODO,
    HOSTED_DAILY_LIMIT, TRIAL_DAYS, PRICING_TIERS, PAYMENT_METHODS, REFUND_DAYS,
    PRICING_URL, BILLING_URL, SYNC_STATE_KEY,
    normalizeEngine, resolveEngine, providerIdOf, isEngineReady,
    parseGrokCreditsConfig, grokQuotaModel,
    classifyProError, classifyGrokError, errorText,
    buildSyncPayload, applySyncPayload, syncReducer, syncStripModel,
    normalizeDailyQuota, normalizePacks, normalizeTrial, isSharePostUrl,
    createBrain,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window === 'undefined') { root.XAM = root.XAM || {}; root.XAM.AiBrain = api; } // Service Worker

  /* ---------- 浏览器桥：Grok 调用 / 周额度 / 签名 warmup ----------
   * 与 MAIN world 的 src/grok-client.js 用 postMessage 通信（同源校验 + 随机 id）。 */
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    root.XAM = root.XAM || {};
    if (!root.XAM.AiBrain) {
      const GROK_REQ = 'xam:grok-req', GROK_PROGRESS = 'xam:grok-progress', GROK_DONE = 'xam:grok-done';
      const QUOTA_REQ = 'xam:grok-quota-req', QUOTA_DONE = 'xam:grok-quota-done';
      const QUOTA_KEY = 'xam_grok_quota_v1';
      let seq = 0;
      const pending = new Map(), pendingQuota = new Map();
      window.addEventListener('message', (ev) => {
        if (ev.source !== window || !ev.data) return;
        if (ev.origin && ev.origin !== location.origin) return;
        const d = ev.data;
        if (d.source === GROK_PROGRESS) {
          const p = pending.get(d.id);
          if (p) {
            const text = String(d.text || '');
            // 商店版 ai-brain trackGrok：有真实增量才续命，重复快照不延时。
            if (text.length > (p.progressLen || 0)) {
              p.progressLen = text.length;
              clearTimeout(p.timer);
              p.timer = setTimeout(p.onTimeout, p.timeoutMs);
            }
            if (p.onProgress) { try { p.onProgress(text); } catch (e) {} }
          }
        } else if (d.source === GROK_DONE) {
          const p = pending.get(d.id);
          if (!p) return;
          pending.delete(d.id);
          clearTimeout(p.timer);
          if (d.ok) p.resolve({ ok: true, engine: 'grok', text: String(d.text || '') });
          else {
            const cls = classifyGrokError(d);
            p.resolve({ ok: false, engine: 'grok', code: cls.code, kind: cls.kind || d.kind || '', timedOut: !!cls.timedOut, needWarmup: cls.needWarmup, degradeTo: cls.degradeTo, error: cls.code === 'grok_failed' ? (d.error || cls.zh) : cls.zh });
          }
        } else if (d.source === QUOTA_DONE) {
          const p = pendingQuota.get(d.id);
          if (!p) return;
          pendingQuota.delete(d.id);
          clearTimeout(p.timer);
          if (d.ok && d.dataB64) {
            const parsed = parseGrokCreditsConfig(d.dataB64);
            if (parsed.ok) {
              const entry = Object.assign({}, parsed, { tier: String(d.tier || ''), fetchedAt: Date.now(), handle: p.handle || '' });
              try { chrome.storage.local.set({ [QUOTA_KEY]: entry }); } catch (e) {}
              p.resolve(entry);
              return;
            }
          }
          p.resolve(null);
        }
      });
      function callGrok(prompt, opts) {
        const o = opts || {};
        return new Promise((resolve) => {
          const id = ++seq;
          // 商店版 ai-brain trackGrok 默认 90s；progress 增量时重置（见上）。
          const timeoutMs = Number(o.timeoutMs) || 90000;
          const onTimeout = () => {
            if (!pending.has(id)) return;
            pending.delete(id);
            resolve({ ok: false, engine: 'grok', code: 'timeout', kind: 'timeout', timedOut: true,
              error: '连接 Grok 超时，请重试' });
          };
          const timer = setTimeout(onTimeout, timeoutMs);
          pending.set(id, { resolve, timer, onTimeout, timeoutMs, progressLen: 0, onProgress: o.onProgress });
          window.postMessage({ source: GROK_REQ, id, prompt: String(prompt || ''), temporaryChat: true }, location.origin);
        });
      }
      let lastQuotaFetchAt = 0;
      function refreshGrokQuota(force, handle) {
        const now = Date.now();
        if (!force && now - lastQuotaFetchAt < 60000) return Promise.resolve(null);
        if (force && now - lastQuotaFetchAt < 5000) return Promise.resolve(null);
        lastQuotaFetchAt = now;
        return new Promise((resolve) => {
          const id = ++seq;
          const timer = setTimeout(() => { pendingQuota.delete(id); resolve(null); }, 20000);
          pendingQuota.set(id, { resolve, timer, handle: String(handle || '').toLowerCase() });
          window.postMessage({ source: QUOTA_REQ, id }, location.origin);
        });
      }
      function readGrokQuota() {
        return new Promise((resolve) => {
          try {
            chrome.storage.local.get([QUOTA_KEY], (r) => resolve((r && r[QUOTA_KEY]) || null));
          } catch (e) { resolve(null); }
        });
      }
      function warmupGrok() {
        try { window.postMessage({ source: 'xam:grok-warmup' }, location.origin); } catch (e) {}
      }
      root.XAM.AiBrain = Object.assign({}, api, {
        callGrok, refreshGrokQuota, readGrokQuota, warmupGrok, GROK_QUOTA_KEY: QUOTA_KEY,
      });
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
