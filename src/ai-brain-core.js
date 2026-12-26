/* X助手 · AI 大脑与 Pro 客户端核心（审计 C 批，遗漏 #1/#20）
 * 移植自 XGuru src/core/ai-brain.js（AGPL-3.0，mileson/xguru，保留署名）并按
 * X-Helper 的三引擎口径适配：grok（免费 X Grok）/ pro（Pro 云端托管）/ custom（BYOK）。
 * 纯逻辑部分（额度解析、错误分流、同步状态机、定价/分身包归一化）无 DOM，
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
  };
  const PRO_SERVER_TODO = [
    'GET /api/pro/status（计划/到期/托管 AI 日额度/云同步时间）',
    'POST /api/pro/ai/draft（托管 AI 出稿 + daily_quota_exceeded / hosted_ai_not_configured 错误码）',
    'GET|PUT /api/pro/sync（对标库+风格卡+persona+偏好云同步与恢复）',
    'GET /api/pro/packs 与 GET /api/packs/preview（官方分身包目录联网更新）',
    '订阅支付与管理订阅页（xhelper.yoxp.com/pricing 与 /account/billing，含 7 天退款）',
  ];
  const HOSTED_DAILY_LIMIT = 100; // 原版口径：Pro 每日 100 次云端出稿（服务端回包为准，此为展示兜底）
  // 第二十九轮 C：畸形数值只认有限数字/非空数字串——Number(null/'')=0、
  // Number(true/[5])=1/5 此前把服务端/存量脏额度洗成「已用尽 0/0」假数据。
  const strictNum = (v) => (typeof v === 'number' && Number.isFinite(v)) ? v
    : (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : NaN);
  const strictStr = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');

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
  const REFUND_DAYS = 7; // 待网站四页退款口径定版后才可进 UI 宣称，当前仅内部常量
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
    // 商店版 core/ai-brain.js isProviderReady：openai-compatible 看
    // settings.aiBaseUrl 非空即就绪，不看 key；hasCustomKey 为咱们既有
    // 调用口径，两者任一成立即就绪。
    return !!c.hasCustomKey || !!(c.aiBaseUrl && String(c.aiBaseUrl).trim());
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
  // 商店版 core/parse.js:876-895 readProtoVarint：hi/lo 64 位拼装，
  // 高位 length 不截断成 0（超界长度在 walk 时 break，不误读）。
  function readProtoVarint(buf, pos) {
    let lo = 0, hi = 0, shift = 0, i = pos;
    while (i < buf.length && shift < 64) {
      const b = buf[i++];
      const low = b & 0x7f;
      if (shift < 28) lo |= low << shift;
      else if (shift === 28) { lo |= (low & 0x0f) << 28; hi |= low >>> 4; }
      else hi |= low << (shift - 32);
      if ((b & 0x80) === 0) return { val: (hi >>> 0) * 4294967296 + (lo >>> 0), next: i };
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
    return sec >= 1e11 ? Math.round(sec) : sec > 1e9 ? Math.round(sec * 1000) : null; // 第十五轮 A：已是毫秒不再 *1000 成公元 5 万年重置时间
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
    // 商店版 parse.js parseGrokCreditsConfig：无 usedPct 但有周期时间戳时按 0% 已用
    if (usedPctRaw == null && (periodStartMs || resetAtMs || fallbackStartMs || fallbackResetMs)) usedPctRaw = 0;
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
    const pct = quota && typeof quota === 'object' ? strictNum(quota.remainingPct) : NaN;
    if (!Number.isFinite(pct)) return { state: 'unknown', remainingPct: null, resetAtMs: null, low: false, empty: false };
    const rem = Math.max(0, Math.min(100, Math.round(pct)));
    const resetRaw = strictNum(quota.resetAtMs);
    const resetAtMs = resetRaw > 0 && resetRaw <= 8.64e15 ? resetRaw : null;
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
    const status = strictNum(o.status) || 0; // 第二十九轮 C：[429]/true 不冒充状态码
    const table = {
      missing_pro_token: ['未连接 Pro：请先在会员中心激活，或切回免费 X Grok / 自定义 API', 'Pro not connected — activate in Membership, or switch to free X Grok / Custom API', 'Pro 未接続：会員センターで有効化するか、無料 X Grok / カスタム API に切り替えてください', 'grok'],
      not_paired: ['尚未配对网站联动：Pro 云端需要先配对 xhelper.pages.dev，或切回免费 X Grok', 'Not paired with xhelper.pages.dev yet — pair first, or switch to free X Grok', 'xhelper.pages.dev と未ペアリングです。先にペアリングするか無料 X Grok へ', 'grok'],
      permission: ['尚未授权访问 xhelper.pages.dev：请在设置页点「配对/同步」并允许站点访问，或切回免费 X Grok', 'Access to xhelper.pages.dev not authorized — allow it in Settings, or switch to free X Grok', 'xhelper.pages.dev へのアクセス許可が必要です。設定で許可するか無料 X Grok へ', 'grok'],
      hosted_ai_not_configured: ['云端托管 AI 正在配置中（待服务端开通），可先切回免费的 X Grok 或自定义 API', 'Hosted Pro AI is being provisioned (server pending) — switch to free X Grok or Custom API meanwhile', 'クラウド AI は準備中（サーバー待ち）です。無料 X Grok / カスタム API へ切り替えてください', 'grok'],
      daily_quota_exceeded: ['Pro 云端请求太频繁或今日额度已用完：稍等片刻再试，或先切回免费 X Grok', 'Pro cloud rate limited or daily quota reached — wait a moment, or switch to free X Grok', 'Pro クラウドがレート制限中か本日の枠を使い切りました。少し待つか無料 X Grok へ切り替えてください', 'grok'],
      pro_required: ['该功能需要开通 Pro，未开通时可先用免费 X Grok 或自定义 API', 'This needs Pro — free X Grok or Custom API works meanwhile', 'Pro が必要です。無料 X Grok / カスタム API が使えます', 'grok'],
      endpoint_missing: ['Pro 服务端接口尚未上线（待服务端），已降级：可先切回免费 X Grok 或自定义 API', 'Pro server endpoint not live yet (server pending) — switch to free X Grok or Custom API', 'Pro サーバー未公開（待ち）です。無料 X Grok / カスタム API へ', 'grok'],
      network: ['Pro 云端网络不可达，可先切回免费 X Grok 或自定义 API', 'Pro cloud unreachable — switch to free X Grok or Custom API', 'Pro クラウドに接続できません。無料 X Grok / カスタム API へ', 'grok'],
      timeout: ['Pro 云端请求超时，可重试或切回免费 X Grok', 'Pro cloud timed out — retry or switch to free X Grok', 'Pro クラウドがタイムアウトしました。再試行か無料 X Grok へ', 'grok'],
      server_error: ['Pro 云端服务端临时故障（与额度、配对无关）：稍后再试，或先切回免费 X Grok', 'Pro cloud server error (not quota or pairing) — retry later, or switch to free X Grok', 'Pro クラウドのサーバー障害です（枠・ペアリングとは無関係）：後で再試行するか無料 X Grok へ', 'grok'],
    };
    let key = code;
    if (!table[key]) {
      if (status === 404 || status === 501) key = 'endpoint_missing';
      else if (status === 401 || status === 403) key = 'missing_pro_token';
      else if (status === 402) key = 'pro_required';
      else if (status === 429) key = 'daily_quota_exceeded';
      else if (status === 503) key = 'hosted_ai_not_configured';
      else if (status >= 500) key = 'server_error'; // 第十七轮 B：其余 5xx 不再误报「网络不可达」
      else key = 'network';
    }
    const row = table[key];
    return { code: key, zh: row[0], en: row[1], ja: row[2], degradeTo: row[3], serverPending: key === 'endpoint_missing' || key === 'hosted_ai_not_configured' };
  }
  function classifyGrokError(input) {
    const o = input || {};
    const msg = String(o.error || o.message || '');
    // 商店版 0.1.26 core/ai-brain.js:176-195 privateChatError：准备步骤
    // 专属文案优先于 reason 分类（account/private_toggle/private_state/fill/send/其他）。
    const step = o.preparationStep || o.step || '';
    if (step === 'account') {
      return { code: 'identity', kind: 'identity', needWarmup: false, degradeTo: 'custom',
        zh: '请打开 Grok，确认登录的是当前 X 账号后重试',
        en: 'Open Grok and check that you’re signed in to the same X account, then retry.',
        ja: 'Grok を開き、現在の X アカウントでログインしているか確認して再試行してください' };
    }
    if (step === 'private_toggle' || step === 'private_state') {
      return { code: 'private_toggle', kind: step, needWarmup: false, degradeTo: 'custom',
        zh: '未能开启私密对话。请打开 Grok，检查私密开关后重试',
        en: 'Couldn’t start a private chat. Open Grok and check the private chat setting, then retry.',
        ja: 'プライベートチャットを開始できませんでした。Grok で設定を確認して再試行してください' };
    }
    if (step === 'fill' || step === 'send') {
      return { code: 'grok_send', kind: step, needWarmup: false, degradeTo: 'custom',
        zh: '内容还没发出。请打开 Grok，确认可以输入和发送消息后重试',
        en: 'Nothing was sent. Open Grok and check that you can type and send a message, then retry.',
        ja: 'まだ送信されていません。Grok で入力・送信できるか確認して再試行してください' };
    }
    if (step) {
      return { code: 'grok_not_ready', kind: step, needWarmup: false, degradeTo: 'custom',
        zh: 'Grok 页面还没准备好。请打开 Grok，等输入框出现后重试',
        en: 'Open Grok and wait for the message box to appear, then retry.',
        ja: 'Grok の準備ができていません。入力欄が表示されるまで待って再試行してください' };
    }
    if (o.kind === 'identity' || o.code === 'identity') {
      return { code: 'identity', kind: 'identity', needWarmup: false, degradeTo: 'custom',
        zh: '请确认 X 当前登录的账号，再重试',
        en: 'Check your current X account and try again.',
        ja: 'X の現在のアカウントを確認して再試行してください' };
    }
    if (o.kind === 'grok_busy' || o.code === 'grok_busy') {
      return { code: 'grok_busy', kind: 'grok_busy', needWarmup: false, degradeTo: 'custom',
        zh: 'Grok 正在生成，请稍后再试',
        en: 'Grok is busy. Try again shortly.',
        ja: 'Grok が生成中です。しばらくしてから再試行してください' };
    }
    if (o.kind === 'state_changed' || o.code === 'state_changed') {
      return { code: 'state_changed', kind: 'state_changed', needWarmup: false, degradeTo: 'custom',
        zh: 'Grok 页面有变化，未取回本次草稿',
        en: 'The Grok page changed. This draft could not be retrieved.',
        ja: 'Grok ページが変わったため、今回の下書きを取得できませんでした' };
    }
    // 对齐 XGuru 0.1.24 ai-brain：kind timeout 专属文案，outcome 保留 timedOut
    if (o.kind === 'timeout' || o.code === 'timeout' || o.code === 'grok_timeout' || o.timedOut) {
      return { code: 'timeout', kind: 'timeout', timedOut: true, needWarmup: !!o.needWarmup, degradeTo: 'custom',
        zh: '连接 Grok 超时，请重试',
        en: 'Connecting to Grok timed out. Please retry.',
        ja: 'Grok への接続がタイムアウトしました。再試行してください' };
    }
    if (o.kind === 'rate_limit' || o.code === 'rate_limit' || o.code === 'grok_rate_limited' || /429|限流|额度/.test(msg)) {
      return { code: 'grok_rate_limited', kind: 'rate_limit', needWarmup: !!o.needWarmup, degradeTo: 'pro',
        // 商店版 0.1.26 core/ai-brain.js trackGrok done/privateChatError 文案
        zh: 'Grok 请求过于频繁或额度已用完，请稍后重试',
        en: 'Grok usage limit reached. Please try again later.',
        ja: 'Grok の利用上限に達しました。しばらくしてから再試行してください' };
    }
    // 商店版 core/ai-brain.js trackGrok/privateChatError 错误分类补齐。
    if (o.kind === 'network' || o.code === 'network' || o.code === 'grok_network') {
      return { code: 'grok_network', kind: 'network', needWarmup: !!o.needWarmup, degradeTo: 'custom',
        zh: '连接 Grok 失败，请检查网络后重试',
        en: 'Could not connect to Grok. Check your connection and retry.',
        ja: 'Grok への接続に失敗しました。ネットワークを確認して再試行してください' };
    }
    // 商店版 core/ai-brain.js trackGrok.done 顺序：network/timeout/
    // rate_limit 先于 needWarmup，unavailable 在其后；显式 kind 不被
    // needWarmup/404 文案抢分类，needWarmup 标记仍保留。
    if (o.needWarmup || o.code === 'need_warmup' || /签名|warmup|404/i.test(msg)) {
      return { code: 'need_warmup', needWarmup: true, degradeTo: 'custom',
        zh: '请先打开 Grok 发一条消息，再回来重试',
        en: 'Send a message in Grok first, then retry here.',
        ja: 'Grok で一度メッセージを送信してから再試行してください' };
    }
    if (o.kind === 'unavailable' || o.kind === 'bundle_not_ready' || o.kind === 'runtime_unavailable' ||
        o.code === 'unavailable' || o.code === 'bundle_not_ready' || o.code === 'grok_unavailable') {
      return { code: 'grok_unavailable', kind: o.kind || 'unavailable', needWarmup: !!o.needWarmup, degradeTo: 'custom',
        zh: 'Grok 暂不可用，请刷新 X 后重试',
        en: 'Grok is unavailable. Refresh X and retry.',
        ja: 'Grok は一時的に利用できません。X を更新して再試行してください' };
    }
    if (o.kind === 'invalid_response' || o.kind === 'service' ||
        o.code === 'invalid_response' || o.code === 'service') {
      return { code: 'grok_failed', kind: o.kind || o.code, needWarmup: false, degradeTo: 'custom',
        // 商店版 core/ai-brain.js trackGrok.done 默认文案（invalid_response/service 落此）
        zh: 'Grok 生成失败，请稍后重试',
        en: 'Grok could not finish. Please retry.',
        ja: 'Grok の生成に失敗しました。しばらくしてから再試行してください' };
    }
    // 第十七轮 B：私密对话等已人话化的 msg 保留；状态码/英文原文/内部码不直达用户
    // 第二十轮 B：MAIN 世界抛的中文人话 msg（如未检测到登录会话）此前原样
    // 落进 en/ja 裸露中文——含汉字无假名只给 zh，含假名只给 ja，其余语言
    // 回退通用文案；纯英文人话 msg 同理不落进 zh/ja。
    const rawCode = !msg || /HTTP\s*\d{3}|http_\d|Failed to fetch|NetworkError|AbortError|^[a-z][a-z0-9_]*$/i.test(msg);
    const hasKana = /[぀-ヿ]/.test(msg), hasHan = /[一-鿿]/.test(msg);
    const msgZh = !rawCode && hasHan && !hasKana ? msg : '';
    const msgJa = !rawCode && hasKana ? msg : '';
    const msgEn = !rawCode && !hasHan && !hasKana ? msg : '';
    return { code: 'grok_failed', kind: o.kind || '', needWarmup: false, degradeTo: 'custom',
      zh: msgZh || 'Grok 调用失败，请稍后重试或切换自定义 API',
      en: msgEn || 'Grok request failed — retry or switch to Custom API',
      ja: msgJa || 'Grok 呼び出し失敗。再試行かカスタム API へ' };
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
      updatedAt: new Date(Number.isFinite(now) && Math.abs(now) <= 8.64e15 ? now : Date.now()).toISOString(), // 超 Date 范围回退 now，防 toISOString 抛错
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
  // 第二十九轮 C：存量同步状态自愈——phase 白名单、lastSyncAt 只认可解析
  // 时间串/有限毫秒、note/code 只认短串；此前脏 lastSyncAt={} 即显示已同步。
  function normSyncState(state) {
    const raw = state && typeof state === 'object' && !Array.isArray(state) ? state : {};
    const at = raw.lastSyncAt;
    const atOk = (typeof at === 'string' && at.length <= 64 && Number.isFinite(Date.parse(at)))
      || (typeof at === 'number' && Number.isFinite(at) && at > 0 && at <= 8.64e15);
    return {
      phase: ['idle', 'syncing', 'ok', 'error', 'degraded'].includes(raw.phase) ? raw.phase : 'idle',
      lastSyncAt: atOk ? at : null,
      note: strictStr(raw.note, 200), code: strictStr(raw.code, 64),
    };
  }
  function syncReducer(state, event) {
    const s = normSyncState(state);
    const e = event && typeof event === 'object' ? event : {};
    if (e.type === 'start') return Object.assign({}, s, { phase: 'syncing', note: '', code: '' });
    if (e.type === 'ok') return normSyncState({ phase: 'ok', lastSyncAt: e.at || new Date().toISOString(), note: e.note, code: '' });
    if (e.type === 'degraded') return Object.assign({}, s, { phase: 'degraded', note: strictStr(e.note, 200), code: strictStr(e.code, 64) });
    if (e.type === 'error') return Object.assign({}, s, { phase: 'error', note: strictStr(e.note, 200), code: strictStr(e.code, 64) });
    if (e.type === 'reset') return { phase: 'idle', lastSyncAt: s.lastSyncAt, note: '', code: '' };
    return s;
  }
  function syncStripModel(state, ctx) {
    const s = normSyncState(state);
    const c = ctx || {};
    if (!c.isPro) return { show: false, phase: 'locked', text: '' };
    if (s.phase === 'syncing') return { show: true, phase: 'syncing', text: '☁ 正在自动云同步…', textEn: '☁ Syncing to cloud…', textJa: '☁ クラウド同期中…' };
    if (s.phase === 'degraded') return { show: true, phase: 'degraded', text: '☁ 云同步待服务端开通，本地数据不受影响', textEn: '☁ Cloud sync pending server launch — local data is safe', textJa: '☁ クラウド同期はサーバー開始待ち — ローカルデータは安全です' };
    if (s.phase === 'error') return { show: true, phase: 'error', text: '☁ 云同步失败，本地数据不受影响，点此重试', textEn: '☁ Cloud sync failed — local data is safe, tap to retry', textJa: '☁ クラウド同期に失敗 — ローカルデータは安全です' };
    if (s.lastSyncAt) return { show: true, phase: 'ok', text: '☁ 已自动云同步 · 对标库与风格卡', textEn: '☁ Cloud synced · benchmarks & style cards', textJa: '☁ クラウド同期済み · ベンチマークとスタイルカード' };
    return { show: true, phase: 'idle', text: '☁ 自动云同步已开启 · 改动后将自动备份', textEn: '☁ Auto cloud sync on · changes back up automatically', textJa: '☁ 自動クラウド同期オン · 変更は自動バックアップ' };
  }

  /* ---------- 托管 AI 额度 / 官方分身包归一化 ---------- */
  function normalizeDailyQuota(raw) {
    const q = raw && typeof raw === 'object' ? raw : null;
    if (!q) return null; // 服务端没给就不编造
    const cap = (n) => Number.isFinite(n) ? Math.min(1000000000, Math.max(0, Math.round(n))) : null;
    const limit = cap(strictNum(q.limit));
    const used = cap(strictNum(q.used));
    const remaining = cap(strictNum(q.remaining));
    if (limit == null && used == null && remaining == null) return null;
    const resetAt = q.resetAt != null ? q.resetAt : q.reset_at;
    return {
      limit: limit == null ? HOSTED_DAILY_LIMIT : limit,
      used, remaining,
      resetAt: typeof resetAt === 'string' ? resetAt.slice(0, 64)
        : (typeof resetAt === 'number' && Number.isFinite(resetAt) ? resetAt : null),
    };
  }
  function normalizePacks(raw) {
    const data = raw && typeof raw === 'object' ? raw : {};
    // 第二十九轮 C：字段只认字符串，对象型不洗成 '[object Object]' 进目录/风格卡
    const packs = (Array.isArray(data.packs) ? data.packs : []).slice(0, 50).map((p) => ({
      id: strictStr(p && p.id, 64),
      title: strictStr(p && (typeof p.title === 'string' ? p.title : p.name), 80),
      version: strictStr(p && p.version, 64) || strictStr(data.version, 64),
      creators: (Array.isArray(p && p.creators) ? p.creators : []).slice(0, 100).map((c) => ({
        handle: strictStr(c && c.handle, 32).replace(/^@+/, '').toLowerCase(),
        name: strictStr(c && c.name, 80),
        styleCardText: strictStr(c && (typeof c.styleCardText === 'string' ? c.styleCardText : (c.styleCard && c.styleCard.text)), 4000),
      })).filter((c) => /^[a-z0-9_]{1,15}$/.test(c.handle)),
    })).filter((p) => p.id && p.creators.length);
    return { version: strictStr(data.version, 64), packs };
  }
  /* 商店版 core/ai-brain.js:159-191 canStartPrivateChat/privateChatError：
   * Grok API 侧 bundle_not_ready/runtime_unavailable 且失败链为「若干
   * GrokResponse 404 + 末条 GrokBootstrap prepare status0 同因」时，才允许
   * 转私密对话通道；其余失败不转。privateChatError 按准备步骤/原因给文案，
   * L 为 (zh,en)=>string 本地化函数，传 'en'/'zh' 字符串亦可。 */
  function canStartPrivateChat(data) {
    const d = data || {};
    const failures = d.apiFailures;
    if (d.ok || !Array.isArray(failures)
      || !['bundle_not_ready', 'runtime_unavailable'].includes(d.kind)) return false;
    const last = failures[failures.length - 1];
    return !!last && last.op === 'GrokBootstrap' && last.stage === 'prepare' && last.status === 0
      && last.reason === d.kind
      && failures.slice(0, -1).every((f) => f && f.op === 'GrokResponse' && f.status === 404);
  }
  function privateChatError(reason, L, preparationStep) {
    const loc = typeof L === 'function' ? L
      : (zh, en, ja) => { const l = String(L || 'zh').toLowerCase(); return l.startsWith('en') ? en : l.startsWith('ja') ? (ja || en) : zh; };
    if (preparationStep === 'account') {
      return loc('请打开 Grok，确认登录的是当前 X 账号后重试', 'Open Grok and check that you’re signed in to the same X account, then retry.', 'Grok を開き、現在と同じ X アカウントでログインしているか確認して再試行してください。');
    }
    if (preparationStep === 'private_toggle' || preparationStep === 'private_state') {
      return loc('未能开启私密对话。请打开 Grok，检查私密开关后重试', 'Couldn’t start a private chat. Open Grok and check the private chat setting, then retry.', 'プライベートチャットを開始できませんでした。Grok を開き、プライベートチャットの設定を確認して再試行してください。');
    }
    if (preparationStep === 'fill' || preparationStep === 'send') {
      return loc('内容还没发出。请打开 Grok，确认可以输入和发送消息后重试', 'Nothing was sent. Open Grok and check that you can type and send a message, then retry.', 'まだ送信されていません。Grok を開き、入力と送信ができるか確認して再試行してください。');
    }
    if (preparationStep) {
      return loc('Grok 页面还没准备好。请打开 Grok，等输入框出现后重试', 'Open Grok and wait for the message box to appear, then retry.', 'Grok のページがまだ準備できていません。Grok を開き、入力欄が表示されてから再試行してください。');
    }
    switch (reason) {
      case 'rate_limit': return loc('Grok 请求过于频繁或额度已用完，请稍后重试', 'Grok usage limit reached. Please try again later.', 'Grok の利用上限に達しました。しばらくしてから再試行してください。');
      case 'identity': return loc('请确认 X 当前登录的账号，再重试', 'Check your current X account and try again.', '現在の X アカウントを確認して再試行してください。');
      case 'grok_busy': return loc('Grok 正在生成，请稍后再试', 'Grok is busy. Try again shortly.', 'Grok が生成中です。少し待ってから再試行してください。');
      case 'timeout': return loc('Grok 响应超时，请稍后重试', 'Grok timed out. Please retry.', 'Grok がタイムアウトしました。再試行してください。');
      case 'state_changed': return loc('Grok 页面有变化，未取回本次草稿', 'The Grok page changed. This draft could not be retrieved.', 'Grok のページが変化したため、今回の下書きを取得できませんでした。');
      default: return loc('无法完成 Grok 私密对话，请检查 X 登录状态或在小精灵设置中切换模型', 'Private Grok chat failed. Check your X sign-in or switch models in AI Spirit settings.', 'Grok のプライベートチャットを完了できませんでした。X のログイン状態を確認するか、AI 精霊の設定でモデルを切り替えてください。');
    }
  }

  /* ---------- 大脑调度（照原版 createBrain 形态） ---------- */
  const tt = (s) => { try { return root.XAM && typeof root.XAM.t === 'function' ? root.XAM.t(s) : s; } catch (e) { return s; } };
  function createBrain(transport) {
    const t = transport || {};
    async function generate(prompt, opts) {
      const o = opts || {};
      const engine = normalizeEngine(o.engine || resolveEngine(o.settings));
      const fn = engine === 'grok' ? t.callGrok : engine === 'pro' ? t.callPro : t.callCustom;
      if (typeof fn !== 'function') {
        return { ok: false, engine, provider: providerIdOf(engine), code: 'engine_unavailable',
          error: tt(engine === 'grok' ? '当前页面无法访问 X Grok' : engine === 'pro' ? '当前环境不支持 Pro 云端' : '当前环境不支持自定义 API') };
      }
      try {
        const res = await fn(String(prompt || ''), o);
        if (!res || typeof res !== 'object') return { ok: false, engine, provider: providerIdOf(engine), error: tt('AI 返回格式异常') };
        return Object.assign({ engine, provider: providerIdOf(engine) }, res);
      } catch (e) {
        // 商店版 core/ai-brain.js createBrain：异常无 message 时按引擎给
        // 兜底文案（Grok 调用失败 / API 调用失败），不统一成 AI 调用失败。
        const fallback = tt(engine === 'grok' ? 'Grok 调用失败' : engine === 'custom' ? 'API 调用失败' : 'AI 调用失败');
        return { ok: false, engine, provider: providerIdOf(engine), error: (e && e.message) || fallback };
      }
    }
    return { generate, resolveEngine, isEngineReady, listEngines: () => ENGINES.map((e) => Object.assign({}, e)) };
  }

  const api = {
    ENGINES, ENGINE_IDS, PRO_API_BASE, PRO_ENDPOINTS, PRO_SERVER_TODO,
    HOSTED_DAILY_LIMIT, PRICING_TIERS, PAYMENT_METHODS, REFUND_DAYS,
    PRICING_URL, BILLING_URL, SYNC_STATE_KEY,
    normalizeEngine, resolveEngine, providerIdOf, isEngineReady,
    parseGrokCreditsConfig, grokQuotaModel,
    classifyProError, classifyGrokError, errorText,
    buildSyncPayload, applySyncPayload, syncReducer, syncStripModel, normSyncState,
    normalizeDailyQuota, normalizePacks,
    canStartPrivateChat, privateChatError,
    createBrain,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  /* round13a 挂载修复（对照商店版 0.1.30 core/ai-brain.js 末尾无条件
   * else root.XP = Object.assign(root.XP || {}, { aiBrain: api })，
   * 无 window 判断）：此前纯逻辑版仅 typeof window === 'undefined' 时
   * 挂载、桥版要求 window + document，而 background.js 先做
   * globalThis.window = globalThis shim（license-core 以 window.XAM
   * 挂载），SW 内两条件皆不满足，AiBrain 永不挂载、BRAIN() 恒 null——
   * readEngineMode 恒 custom（Grok/Pro 云端路径不可达）、
   * handleProMessage 端点表恒空、proFetch 错误文案走英文码直出。
   * 现按 document 分流：无 document（SW / Node）挂纯逻辑 api；
   * window + document（content）走下方桥版。重复加载不覆盖已挂载
   * 版本（纯版保身份、桥版不重复 arm/listener）；纯版先挂时 content
   * 加载升级为桥版。行为变更：SW 内引擎选择、Pro 端点表与
   * classify/errorText 三语文案自此实际生效，文案一字未改；
   * createBrain 的 tt 键已在 i18n-sw 30 键子集内（round12 守卫）。 */
  root.XAM = root.XAM || {};
  if (typeof document === 'undefined' && !root.XAM.AiBrain) root.XAM.AiBrain = api;

  /* ---------- 浏览器桥：Grok 调用 / 周额度 / 签名 warmup ----------
   * 与 MAIN world 的 src/grok-client.js 用 postMessage 通信（同源校验 + 随机 id）。 */
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    if (!(root.XAM.AiBrain && typeof root.XAM.AiBrain.callGrok === 'function')) {
      const GROK_REQ = 'xam:grok-req', GROK_PROGRESS = 'xam:grok-progress', GROK_DONE = 'xam:grok-done';
      const QUOTA_REQ = 'xam:grok-quota-req', QUOTA_DONE = 'xam:grok-quota-done';
      const QUOTA_KEY = 'xam_grok_quota_v1';
      // Grok 命令通道口令（与 inject RV/HOT 同款 first-arm-wins）：无 nonce 时
      // 页面第三方脚本可借扩展签名烧 Grok 额度并读结果（原版同病，本轮补齐）。
      const GROK_NONCE = (() => {
        try { return crypto.randomUUID(); } catch (e) {}
        return 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
      })();
      const armGrok = () => { try { window.postMessage({ source: 'xam:grok-arm', nonce: GROK_NONCE }, location.origin); } catch (e) {} };
      armGrok();
      let seq = 0;
      const pending = new Map(), pendingQuota = new Map();
      window.addEventListener('message', (ev) => {
        if (ev.source !== window || !ev.data) return;
        if (ev.origin && ev.origin !== location.origin) return;
        const d = ev.data;
        // 验章：只认 grok-client 回显 GROK_NONCE 的 progress/done/quota（我方加固，原版无）
        if (d.nonce !== GROK_NONCE) return;
        if (d.source === GROK_PROGRESS) {
          const p = pending.get(d.id);
          if (p) {
            const text = String(d.text || '');
            // 商店版 ai-brain.js trackGrok.progress：text.length<=length 直接
            // return——重复/回退快照既不续命也不转发 onProgress。
            if (text.length > (p.progressLen || 0)) {
              p.progressLen = text.length;
              clearTimeout(p.timer);
              p.timer = setTimeout(p.onTimeout, p.timeoutMs);
              if (p.onProgress) { try { p.onProgress(text); } catch (e) {} }
            }
          }
        } else if (d.source === GROK_DONE) {
          const p = pending.get(d.id);
          if (!p) return;
          pending.delete(d.id);
          clearTimeout(p.timer);
          // 商店版 ai-brain.js trackGrok.done/settle：apiFailures 失败链随结果
          // 透传（canStartPrivateChat 判定与日志都要），桥此前丢弃、C 区只能旁路捕获。
          const apiFailures = Array.isArray(d.apiFailures) && d.apiFailures.length ? d.apiFailures : undefined;
          if (d.ok && String(d.text || '').trim()) p.resolve({ ok: true, engine: 'grok', text: String(d.text || ''), apiFailures });
          else if (d.ok) p.resolve({ ok: false, engine: 'grok', code: 'invalid_response', error: 'Grok 生成失败，请稍后重试', apiFailures }); // 商店版 ai-brain.js done：空成功转 invalid_response，落默认文案
          else {
            const cls = classifyGrokError(d);
            p.resolve({ ok: false, engine: 'grok', code: cls.code, kind: cls.kind || d.kind || '', timedOut: !!cls.timedOut, needWarmup: cls.needWarmup, degradeTo: cls.degradeTo, error: cls.code === 'grok_failed' ? (d.error || cls.zh) : cls.zh, apiFailures });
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
          // 原版默认参数 timeoutMs=90000 仅 undefined 时生效，显式 0 立即
          // 超时；此前 Number(o.timeoutMs)||90000 把 0 误当缺省改 90s。
          const timeoutMs = o.timeoutMs == null ? 90000
            : (Number.isFinite(Number(o.timeoutMs)) ? Math.max(0, Number(o.timeoutMs)) : 90000);
          const onTimeout = () => {
            const ent = pending.get(id);
            if (!ent) return;
            pending.delete(id);
            // 商店版 core/ai-brain.js trackGrok expire：有增量报生成中断、
            // 无增量报响应超时（此前先 delete 再 get，progressLen 分支恒死）
            resolve({ ok: false, engine: 'grok', code: 'timeout', kind: 'timeout', timedOut: true,
              error: ent.progressLen > 0 ? 'Grok 生成中断，请重试' : 'Grok 响应超时，请稍后重试' });
          };
          const timer = setTimeout(onTimeout, timeoutMs);
          pending.set(id, { resolve, timer, onTimeout, timeoutMs, progressLen: 0, onProgress: o.onProgress });
          armGrok(); window.postMessage({ source: GROK_REQ, id, nonce: GROK_NONCE, prompt: String(prompt || ''), temporaryChat: true }, location.origin);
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
          armGrok(); window.postMessage({ source: QUOTA_REQ, id, nonce: GROK_NONCE }, location.origin);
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
        armGrok(); try { window.postMessage({ source: 'xam:grok-warmup', nonce: GROK_NONCE }, location.origin); } catch (e) {}
      }
      root.XAM.AiBrain = Object.assign({}, api, {
        callGrok, refreshGrokQuota, readGrokQuota, warmupGrok, GROK_QUOTA_KEY: QUOTA_KEY, grokNonce: () => { armGrok(); return GROK_NONCE; },
      });
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
