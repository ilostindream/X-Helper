/* X助手 —— 注册许可核心（v1.9.129）
 *
 * 离线签名密钥，验签全程本地完成、验签本身零网络请求（层级口径见 src/monetization-config.js 与 README 功能目录生成段；第三十轮 E 改指仓内口径，docs/MONETIZATION.md 为未入仓内部文档，同第二十八轮）。
 * 第三十二轮 E 口径修正：用户主动用 Pro 云端功能时，background 会把许可密钥（或配对令牌）
 * 作 Authorization 发往 xhelper.pages.dev 做服务端鉴权（服务端未上线时请求失败降级），
 * 文档与设置页已同步披露，不再写「密钥只存本机、零上传」的绝对口径。
 * 密钥格式：XH1.<base64url(payload JSON)>.<base64url(Ed25519 签名)>
 *   payload = { v:1, plan:'pro', kind:'monthly'|'quarterly'|'annual'|'lifetime', iat, exp, id }
 *   iat/exp 毫秒时间戳；lifetime（已停售，仅作者自用钥）的 exp 为 null。签名对象是 ASCII 串 "XH1.<payload段>"。
 * 私钥只在 Muse 签发保管处（仓库外，2026-12-29 Stone 定注册密钥模块由 Muse 接手，
 * 换新密钥对，旧公钥签发的注册码失效），扩展只内置公钥。
 *
 * 验签用纯 JS BigInt 实现 Ed25519（WebCrypto 的 Ed25519 要 Chrome 137+，
 * 本扩展最低支持 112（manifest minimum_chrome_version），不能依赖）；SHA-512 走 crypto.subtle（安全上下文均有）。
 * 验签失败/无密钥/已过期一律降级为免费层，绝不影响免费功能。
 *
 * 门控口径（单一事实源 src/monetization-config.js 已由 manifest 在本文件之前加载，
 * window.XAM.Monetization 运行时可读 tierOf/额度；额度在此镜像为常量，
 * 由 tests/license.test.js 断言两处一致，防漂移）：
 *   关系梳理结果每类前 10 条、批量取关 10/天。
 */
(function () {
  'use strict';

  var PUBLIC_KEY = 'oVNf_VDrUDKB5En8WjxsvOjHfdPiTRZJ5YLGSUaBTeY'; // Ed25519 原始公钥 base64url（2026-12-29 Muse 接手换钥）
  var STORAGE_KEY = 'xam_license_v1';
  var QUOTAS = {
    ledgerResultsPerCategory: 10,
    bulkUnfollowPerDay: 10
  };
  // 纯 Pro 功能 id（与 monetization-config.js tier:'pro' 对齐，测试断言）
  var PRO_FEATURES = ['lens-advanced', 'speed-filter', 'content-block',
    'archive-csv-export', 'article-import', 'bridge-sync', 'earnings-rpm', 'earnings-top'];

  function tt(s) {
    try {
      var g = (typeof window !== 'undefined' && window) || (typeof globalThis !== 'undefined' && globalThis);
      var f = g && g.XAM && g.XAM.t;
      return f ? f(s) : s;
    } catch (e) { return s; }
  }
  // 锁标引导文案一处实现、各门控点复用：说明是什么、去哪解锁，不静默失效。
  function lockText(featureName) {
    return tt('🔒 「') + featureName + tt('」是 Pro 功能。在设置页「注册许可」里输入密钥即可解锁（月付 ¥18/$3.9 · 季付 ¥45/$9.9 · 年付 ¥128/$29）。');
  }

  /* ---------- base64url / 字节工具 ---------- */
  function b64urlDecode(str) {
    var s = String(str).replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin;
    if (typeof atob === 'function') bin = atob(s);
    else bin = Buffer.from(s, 'base64').toString('binary');
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i) & 0xff;
    return out;
  }
  function utf8Decode(bytes) {
    if (typeof TextDecoder !== 'undefined') return new TextDecoder().decode(bytes);
    return Buffer.from(bytes).toString('utf8');
  }
  function asciiBytes(str) {
    var out = new Uint8Array(str.length);
    for (var i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 0x7f;
    return out;
  }

  /* ---------- Ed25519 验签（纯 JS，扩展坐标） ---------- */
  var P = (1n << 255n) - 19n;
  var L = (1n << 252n) + 27742317777372353535851937790883648493n;
  function mod(a) { var r = a % P; return r < 0n ? r + P : r; }
  function powmod(a, e) {
    var r = 1n, b = mod(a);
    while (e > 0n) { if (e & 1n) r = mod(r * b); b = mod(b * b); e >>= 1n; }
    return r;
  }
  function inv(a) { return powmod(a, P - 2n); }
  var D = mod(-121665n * inv(121666n));
  var D2 = mod(2n * D);
  var SQRT_M1 = powmod(2n, (P - 1n) / 4n);

  function xRecover(y) {
    var yy = mod(y * y);
    var xx = mod((yy - 1n) * inv(mod(D * yy + 1n)));
    var x = powmod(xx, (P + 3n) / 8n);
    if (mod(x * x - xx) !== 0n) x = mod(x * SQRT_M1);
    if (mod(x * x - xx) !== 0n) return null;
    return x;
  }
  var BY = mod(4n * inv(5n));
  var BX = xRecover(BY);
  if (BX & 1n) BX = P - BX; // 基点 x 为偶数
  var BASE = [BX, BY, 1n, mod(BX * BY)];
  var IDENTITY = [0n, 1n, 1n, 0n];

  function pointAdd(p1, p2) {
    var a = mod((p1[1] - p1[0]) * (p2[1] - p2[0]));
    var b = mod((p1[1] + p1[0]) * (p2[1] + p2[0]));
    var c = mod(D2 * p1[3] * p2[3]);
    var d = mod(2n * p1[2] * p2[2]);
    var e = mod(b - a), f = mod(d - c), g = mod(d + c), h = mod(b + a);
    return [mod(e * f), mod(g * h), mod(f * g), mod(e * h)];
  }
  function pointDouble(p1) {
    var a = mod(p1[0] * p1[0]);
    var b = mod(p1[1] * p1[1]);
    var c = mod(2n * p1[2] * p1[2]);
    var d = mod(-a);
    var e = mod(mod((p1[0] + p1[1]) * (p1[0] + p1[1])) - a - b);
    var g = mod(d + b), f = mod(g - c), h = mod(d - b);
    return [mod(e * f), mod(g * h), mod(f * g), mod(e * h)];
  }
  function scalarMult(s, point) {
    var r = IDENTITY, q = point;
    while (s > 0n) {
      if (s & 1n) r = pointAdd(r, q);
      q = pointDouble(q);
      s >>= 1n;
    }
    return r;
  }
  function leToBigInt(bytes) {
    var r = 0n;
    for (var i = bytes.length - 1; i >= 0; i--) r = (r << 8n) | BigInt(bytes[i]);
    return r;
  }
  function decompress(bytes) {
    if (!bytes || bytes.length !== 32) return null;
    var sign = (bytes[31] & 0x80) ? 1n : 0n;
    var yBytes = Uint8Array.from(bytes);
    yBytes[31] &= 0x7f;
    var y = leToBigInt(yBytes);
    if (y >= P) return null;
    var x = xRecover(y);
    if (x === null) return null;
    if ((x & 1n) !== sign) x = P - x;
    return [x, y, 1n, mod(x * y)];
  }
  function pointEqual(p1, p2) {
    return mod(p1[0] * p2[2] - p2[0] * p1[2]) === 0n &&
           mod(p1[1] * p2[2] - p2[1] * p1[2]) === 0n;
  }
  function sha512(bytes) {
    var subtle = (typeof crypto !== 'undefined' && crypto.subtle) || null;
    if (!subtle) return Promise.reject(new Error('no-subtle'));
    return subtle.digest('SHA-512', bytes).then(function (buf) { return new Uint8Array(buf); });
  }
  // 返回 Promise<boolean>；任何异常都按验签失败处理（降级免费，不抛给调用方）
  function ed25519Verify(pubBytes, msgBytes, sigBytes) {
    try {
      if (!pubBytes || pubBytes.length !== 32 || !sigBytes || sigBytes.length !== 64) {
        return Promise.resolve(false);
      }
      var rBytes = sigBytes.slice(0, 32);
      var s = leToBigInt(sigBytes.slice(32, 64));
      if (s >= L) return Promise.resolve(false);
      var aPoint = decompress(pubBytes);
      var rPoint = decompress(rBytes);
      if (!aPoint || !rPoint) return Promise.resolve(false);
      var joined = new Uint8Array(64 + msgBytes.length);
      joined.set(rBytes, 0);
      joined.set(pubBytes, 32);
      joined.set(msgBytes, 64);
      return sha512(joined).then(function (h) {
        var k = leToBigInt(h) % L;
        var left = scalarMult(s, BASE);
        var right = pointAdd(rPoint, scalarMult(k, aPoint));
        return pointEqual(left, right);
      }).catch(function () { return false; });
    } catch (e) {
      return Promise.resolve(false);
    }
  }

  /* ---------- 密钥解析与校验 ---------- */
  function parseLicenseKey(key) {
    var s = typeof key === 'string' ? key.replace(/\s+/g, '') : ''; if (!s || s.length > 4096) return null; // 第三十二轮 E：粘贴带换行/空格的密钥先去空白（base64url 本身无空白），不再误报格式错误
    var parts = s.split('.');
    if (parts.length !== 3 || parts[0] !== 'XH1' || !parts[1] || !parts[2]) return null;
    var payload;
    try { payload = JSON.parse(utf8Decode(b64urlDecode(parts[1]))); }
    catch (e) { return null; }
    if (!payload || payload.v !== 1 || payload.plan !== 'pro') return null;
    if (['monthly','quarterly','annual','lifetime'].indexOf(payload.kind) < 0) return null;
    if (typeof payload.iat !== 'number' || !isFinite(payload.iat)) return null;
    if (payload.id != null && (typeof payload.id !== 'string' || payload.id.length > 64)) return null;
    // 第十七轮 E：exp 须有限且晚于 iat（此前 NaN exp 验签后永不过期口径）
    if (payload.kind !== 'lifetime' && (typeof payload.exp !== 'number' || !isFinite(payload.exp) || payload.exp <= payload.iat)) return null;
    if (payload.kind === 'lifetime' && payload.exp !== null) return null;
    return { payload: payload, head: parts[0] + '.' + parts[1], sigPart: parts[2] };
  }

  // opts: { now, publicKey } —— 测试可注入公钥/时间；生产用内置公钥与当前时间。
  // 返回 { ok, reason: 'ok'|'format'|'signature'|'expired', payload }
  function verifyLicenseKey(key, opts) {
    opts = opts || {};
    var now = (typeof opts.now === 'number' && isFinite(opts.now)) ? opts.now : Date.now(); // 第三十二轮 E：NaN now 此前让过期判定恒假、过期钥验成 ok
    var parsed = parseLicenseKey(key);
    if (!parsed) return Promise.resolve({ ok: false, reason: 'format', payload: null });
    var pub, sig;
    try {
      pub = b64urlDecode(opts.publicKey || PUBLIC_KEY);
      sig = b64urlDecode(parsed.sigPart);
    } catch (e) {
      return Promise.resolve({ ok: false, reason: 'format', payload: null });
    }
    return ed25519Verify(pub, asciiBytes(parsed.head), sig).then(function (valid) {
      if (!valid) return { ok: false, reason: 'signature', payload: null };
      var pl = parsed.payload;
      var DAYMS = 86400000;
      var maxSpan = { monthly: 62, quarterly: 186, annual: 731 }[pl.kind];
      if (pl.iat > now + DAYMS) return { ok: false, reason: 'format', payload: null };
      if (maxSpan && pl.exp - pl.iat > maxSpan * DAYMS) return { ok: false, reason: 'format', payload: null };
      if (pl.exp !== null && pl.exp <= now) return { ok: false, reason: 'expired', payload: pl };
      return { ok: true, reason: 'ok', payload: pl };
    });
  }

  /* ---------- 额度判定（纯函数，门控点共用） ---------- */
  function ledgerLimit(pro) { return pro === true ? Infinity : QUOTAS.ledgerResultsPerCategory; } // 第三十七轮 E：门禁只认 true，'false' 字符串不再解锁无限额度（同默认关只认 true 口径）
  function unfollowRemaining(pro, usedToday) {
    if (pro === true) return Infinity; // 第三十七轮 E：同 ledgerLimit
    var used = (typeof usedToday === 'number' || (typeof usedToday === 'string' && usedToday.trim() !== '')) ? Number(usedToday) : NaN; // 第三十二轮 E：布尔/数组不冒充已用额度（true 此前洗成 1、[10] 洗成满额）
    return Math.max(0, QUOTAS.bulkUnfollowPerDay - (isFinite(used) ? Math.floor(Math.max(0, used)) : 0)); // 第三十轮 E：额度取整——脏存储小数 used 此前给出 0.5 个剩余额度，options slice(0,0.5) 静默取关 0 个
  }
  function isProFeature(id) { return PRO_FEATURES.indexOf(id) >= 0; }

  /* ---------- 运行时状态（浏览器上下文） ----------
   * 密钥单独存 chrome.storage.local 的 xam_license_v1，不进 settings，
   * 避免「数据管理」导出 JSON 时把注册许可一并导出分享出去。
   * 启动时异步验签并缓存结果；isPro() 同步读缓存，未验完前为 false（免费层），
   * 验完通过 'xam-license-change' 事件通知各模块重绘。 */
  var state = { status: 'none', kind: null, exp: null, id: null };
  var listeners = [];
  var readyPromise = null;
  var generation = 0; // refresh/save/clear 代次守卫，旧异步结果不复活状态
  var expiryTimer = null; // round9 到期时刻主动刷新定时器（单例，防重复）

  /* round9：Pro 到期时刻定时重验+通知重绘，页面开着跨过到期点时会员状态
   * 主动降级呈现（此前只有 isPro() 同步判定降级、已渲染的会员页/徽章
   * 不重绘，要等下一次交互）。延迟 = exp-now+小缓冲，封顶 2^31-1 防
   * setTimeout 溢出（年付 exp 远超 24.8 天上限）；到点若仍未到期
   * （分段封顶）重新排程，真正到期走 refresh() 重验，过期呈现与
   * round6 一致（expired 状态+既有文案）。exp 非有限（终身）不排程。 */
  var EXPIRY_BUFFER_MS = 250;
  var EXPIRY_MAX_DELAY_MS = 2147483647;
  function expiryDelayMs(exp, now) {
    if (typeof exp !== 'number' || !isFinite(exp)) return null;
    var at = (typeof now === 'number' && isFinite(now)) ? now : Date.now();
    var delay = exp - at + EXPIRY_BUFFER_MS;
    if (delay <= 0) return 0;
    return Math.min(delay, EXPIRY_MAX_DELAY_MS);
  }
  function clearExpiryTimer() {
    if (expiryTimer !== null) { try { clearTimeout(expiryTimer); } catch (e) {} expiryTimer = null; }
  }
  function scheduleExpiryTimer() {
    clearExpiryTimer(); // 防重复定时器：状态每次变更先清旧的再排新的
    if (state.status !== 'pro') return;
    var delay = expiryDelayMs(state.exp, Date.now());
    if (delay === null || typeof setTimeout !== 'function') return;
    expiryTimer = setTimeout(function () {
      expiryTimer = null;
      if (state.status === 'pro' && typeof state.exp === 'number' && state.exp > Date.now()) {
        scheduleExpiryTimer(); // 封顶分段未真正到期：续排下一段
        return;
      }
      refresh(); // 到期重验 → expired 状态 → notify 各模块重绘
    }, delay);
  }

  function notify() {
    listeners.slice().forEach(function (fn) { try { fn(state); } catch (e) {} });
    try {
      if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
        window.dispatchEvent(new CustomEvent('xam-license-change', { detail: state }));
      }
    } catch (e) {}
  }
  function applyResult(res, hasKey) {
    if (!hasKey) state = { status: 'none', kind: null, exp: null, id: null };
    else if (res && res.ok) {
      state = { status: 'pro', kind: res.payload.kind, exp: res.payload.exp, id: res.payload.id || null }; // 第三十二轮 E：无 id 钥状态 id 归一 null，不留 undefined
    } else if (res && res.reason === 'expired') {
      state = { status: 'expired', kind: res.payload.kind, exp: res.payload.exp, id: res.payload.id || null };
    } else {
      state = { status: 'invalid', kind: null, exp: null, id: null };
    }
    scheduleExpiryTimer();
    notify();
    return state;
  }
  function storageLocal() {
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) return chrome.storage.local;
    } catch (e) {}
    return null;
  }
  function refresh() {
    var gen = ++generation;
    var store = storageLocal();
    if (!store) { readyPromise = Promise.resolve(state); return readyPromise; }
    readyPromise = new Promise(function (resolve) {
      try {
        store.get([STORAGE_KEY], function (res) {
          var err = null;
          try { err = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.lastError; } catch (e) {}
          if (err) { resolve(state); return; } // 读失败保留现状态，不伪装无注册许可
          var rec = res && res[STORAGE_KEY];
          var key = rec && typeof rec.key === 'string' ? rec.key : '';
          if (!key) { resolve(gen === generation ? applyResult(null, false) : state); return; }
          verifyLicenseKey(key).then(function (r) { resolve(gen === generation ? applyResult(r, true) : state); });
        });
      } catch (e) { resolve(state); }
    });
    return readyPromise;
  }
  function save(key) {
    var gen = ++generation;
    var store = storageLocal();
    var clean = (typeof key === 'string' ? key : '').replace(/\s+/g, ''); // 第三十二轮 E：与 parseLicenseKey 同去空白，落盘为规范串
    return verifyLicenseKey(clean).then(function (r) {
      // 验签失败不覆盖当前状态：旧有效钥仍在 storage，状态须与存储一致，错误只走返回值。
      if (!r.ok) { if (gen === generation) refresh(); return r; }
      return new Promise(function (resolve) {
        if (!store) { if (gen === generation) applyResult(r, true); resolve(r); return; }
        var obj = {};
        obj[STORAGE_KEY] = { key: clean, savedAt: Date.now() };
        if (gen !== generation) { resolve(r); return; } // 旧代次不写盘，防覆盖清除/新保存
        try {
          store.set(obj, function () {
            var err = null;
            try { err = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.lastError; } catch (e) {}
            if (err) { resolve(Object.assign({}, r, { ok: false, persisted: false, reason: 'storage', error: String(err.message || err) })); return; }
            if (gen === generation) applyResult(r, true);
            resolve(Object.assign({}, r, { persisted: true }));
          });
        } catch (e) { resolve(Object.assign({}, r, { ok: false, persisted: false, reason: 'storage', error: String((e && e.message) || e) })); }
      });
    });
  }
  function clear() {
    var gen = ++generation;
    var store = storageLocal();
    return new Promise(function (resolve) {
      if (!store) { resolve(gen === generation ? applyResult(null, false) : state); return; }
      try {
        store.remove([STORAGE_KEY], function () {
          var err = null;
          try { err = typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.lastError; } catch (e) {}
          if (err) { resolve(Object.assign({}, state, { persisted: false, error: String(err.message || err) })); return; }
          resolve(gen === generation ? applyResult(null, false) : state);
        });
      } catch (e) { resolve(Object.assign({}, state, { persisted: false, error: String((e && e.message) || e) })); }
    });
  }
  function isPro() {
    if (state.status !== 'pro') return false;
    if (state.exp !== null && state.exp <= Date.now()) return false; // 页面开着跨过到期点也降级
    return true;
  }

  var api = {
    PUBLIC_KEY: PUBLIC_KEY,
    STORAGE_KEY: STORAGE_KEY,
    QUOTAS: QUOTAS,
    PRO_FEATURES: PRO_FEATURES,
    lockText: lockText,
    parseLicenseKey: parseLicenseKey,
    verifyLicenseKey: verifyLicenseKey,
    ledgerLimit: ledgerLimit,
    unfollowRemaining: unfollowRemaining,
    expiryDelayMs: expiryDelayMs, // round9 到期排程纯函数（测试锁定封顶/缓冲）
    isProFeature: isProFeature,
    isPro: isPro,
    state: function () { return state; },
    ready: function () { return readyPromise || refresh(); },
    refresh: refresh,
    save: save,
    clear: clear,
    onChange: function (fn) { if (typeof fn === 'function') listeners.push(fn); }
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') {
    window.XAM = window.XAM || {};
    if (!window.XAM.License) {
      window.XAM.License = api;
      refresh();
      try { window.addEventListener('pagehide', clearExpiryTimer); } catch (e) {} // round9 页面关闭清理到期定时器
      try {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
          chrome.storage.onChanged.addListener(function (changes, area) {
            if (area === 'local' && changes[STORAGE_KEY]) refresh();
          });
        }
      } catch (e) {}
    }
  }
})();
