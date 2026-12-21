/* X助手 —— SW 国际化子集（0.1.30 round12 i18n 拆分，Stone 2026-12-20 拍板）
 * SW 不再 importScripts 全量词典（原 i18n-core.js 840KB），只带 SW 内
 * t()/tt() 字面量键的 30 键子集（background 22 + ai-brain-core 6 +
 * license-core 2；Grok 调用失败 background/ai-brain 共用只计一次）。EN/JA 值从
 * src/i18n-en.json / src/i18n-ja.json 程序化抽取、一字不改；全量词典
 * 由内容脚本/扩展页按语言懒加载（见 src/i18n-core.js），SW 经
 * xam:i18n-dict 消息代取 JSON 回传、不缓存词典对象。
 * 同步守卫：tests/test_align_0130_round12b.js 扫描全部 SW 文件
 * t()/tt() 字面量键 ⊆ 本子集、逐键与 JSON 词典比对——SW 新增 t() 键
 * 或改文案时须同步本文件，否则测试失败。resolveLang/translate/
 * applySetting 与 storage 初始化口径逐字照搬原 i18n-core.js。
 * SW 零调用 translateFragments/applyDom，故不带；L3 内联三语不查词典。
 * 语言设置：settings.lang = auto | zh | en | ja（默认 auto，跟随浏览器语言）。
 */
(function () {
  'use strict';
  var G = (typeof window !== 'undefined' && window) || (typeof globalThis !== 'undefined' && globalThis) || this;
  if (!G.XAM) G.XAM = {};
  if (G.XAM.I18n) return; // 幂等：多个脚本组重复注入时只保留第一份

  var EN = {
    "尚未授权访问 ": "Not yet authorized to access ",
    "：请到扩展设置页点一次「保存」（网站联动点「配对/同步」）并允许站点访问": ": go to the extension settings and click “Save” once (or “Pair/Sync” for website linking) and allow site access",
    "AI 接口地址不合法（须为 https，本机调试可用 localhost）": "Invalid AI API address (https required; localhost allowed for local debugging)",
    "未设置 API Key": "No API key set",
    "AI 接口返回错误": "AI API returned an error",
    "请求超过 180 秒未完成（超时）——可缩短输入后重试": "Request did not finish within 180s (timeout) — shorten the input and retry",
    "请求 30 秒无响应（超时）——多为网络或代理不通": "No response to the request in 30 seconds (timeout) — usually a network or proxy problem",
    "响应里没有内容（可能是模型名不存在或余额不足）": "No content in the response (the model name may not exist, or the balance may be insufficient)",
    "校验超时（15 秒无响应）：接口地址可能不对，或对方服务没有响应": "Validation timed out (no response in 15s): the API URL may be wrong, or the service isn't responding",
    "网络不可达（请先在设置页点「保存」并允许该域名的站点访问）": "Network unreachable (click “Save” in settings first and allow site access for that domain)",
    "Key 无效或已被删除": "The key is invalid or has been deleted",
    "Key 没有权限": "The key has no permission",
    "接口地址不对（一般填 https://api.deepseek.com）": "The API URL looks wrong (usually https://api.deepseek.com)",
    "校验失败": "Validation failed",
    "缺少站点访问权限，请在设置页重新开启 X 榜单": "Missing site-access permission — re-enable X Charts on the Settings page",
    "海外榜页面结构已变化": "The global chart page structure has changed",
    "话题榜页面结构已变化": "The trending page structure has changed",
    "榜单 JSON 为空": "The chart JSON is empty",
    "AI 汇总榜结构已变化": "The AI-curated chart's structure has changed",
    "热贴榜结构已变化": "The hot-post chart structure has changed",
    "Grok 生成失败": "Grok generation failed",
    "Grok 调用失败": "Grok request failed",
    "当前页面无法访问 X Grok": "X Grok client unavailable",
    "当前环境不支持 Pro 云端": "Pro cloud unavailable in this environment",
    "当前环境不支持自定义 API": "Custom API storage unavailable",
    "AI 返回格式异常": "Invalid AI response",
    "API 调用失败": "API error",
    "AI 调用失败": "AI call failed",
    "🔒 「": "🔒 “",
    "」是 Pro 功能。在设置页「注册许可」里输入密钥即可解锁（月付 ¥18/$3.9 · 季付 ¥45/$9.9 · 年付 ¥128/$29）。": "” is a Pro feature. Enter your registration key under Settings → Registration License to unlock (¥18/$3.9 monthly · ¥45/$9.9 quarterly · ¥128/$29 yearly)."
  };
  var JA = {
    "尚未授权访问 ": "まだアクセス許可がありません：",
    "：请到扩展设置页点一次「保存」（网站联动点「配对/同步」）并允许站点访问": "拡張機能の設定で「保存」を 1 回クリックし（ウェブサイト連携は「ペアリング／同期」）、サイトアクセスを許可してください",
    "AI 接口地址不合法（须为 https，本机调试可用 localhost）": "AI API のアドレスが不正です（https 必須。ローカルデバッグでは localhost 可）",
    "未设置 API Key": "API キーが未設定です",
    "AI 接口返回错误": "AI API がエラーを返しました",
    "请求超过 180 秒未完成（超时）——可缩短输入后重试": "180秒以内に完了しませんでした（タイムアウト）。入力を短くして再試行してください",
    "请求 30 秒无响应（超时）——多为网络或代理不通": "リクエストに 30 秒応答がありません（タイムアウト）—— 多くはネットワークまたはプロキシの問題です",
    "响应里没有内容（可能是模型名不存在或余额不足）": "応答に内容がありません（モデル名が存在しないか、残高不足の可能性があります）",
    "校验超时（15 秒无响应）：接口地址可能不对，或对方服务没有响应": "検証がタイムアウトしました（15 秒応答なし）：API のアドレスが違うか、相手のサービスが応答していません",
    "网络不可达（请先在设置页点「保存」并允许该域名的站点访问）": "ネットワークに到達できません（先に設定で「保存」をクリックし、そのドメインへのサイトアクセスを許可してください）",
    "Key 无效或已被删除": "キーが無効か、削除されています",
    "Key 没有权限": "キーに権限がありません",
    "接口地址不对（一般填 https://api.deepseek.com）": "API のアドレスが正しくありません（通常は https://api.deepseek.com）",
    "校验失败": "検証に失敗しました",
    "缺少站点访问权限，请在设置页重新开启 X 榜单": "サイトアクセス権限が不足しています。設定ページで X ランキングを再度有効にしてください",
    "海外榜页面结构已变化": "海外ランキングのページ構造が変わりました",
    "话题榜页面结构已变化": "話題ランキングのページ構造が変わりました",
    "榜单 JSON 为空": "ランキングの JSON が空です",
    "AI 汇总榜结构已变化": "AI まとめランキングの構造が変わりました",
    "热贴榜结构已变化": "人気ポストランキングの構造が変わりました",
    "Grok 生成失败": "Grok 生成に失敗しました",
    "Grok 调用失败": "Grok 呼び出しに失敗しました",
    "当前页面无法访问 X Grok": "現在のページでは X Grok にアクセスできません",
    "当前环境不支持 Pro 云端": "現在の環境では Pro クラウドを利用できません",
    "当前环境不支持自定义 API": "現在の環境ではカスタム API を利用できません",
    "AI 返回格式异常": "AI の応答形式が不正です",
    "API 调用失败": "API の呼び出しに失敗しました",
    "AI 调用失败": "AI の呼び出しに失敗しました",
    "🔒 「": "🔒「",
    "」是 Pro 功能。在设置页「注册许可」里输入密钥即可解锁（月付 ¥18/$3.9 · 季付 ¥45/$9.9 · 年付 ¥128/$29）。": "」は Pro 機能です。設定の「登録ライセンス」でキーを入力すると解放されます（月額 ¥18/$3.9・3ヶ月 ¥45/$9.9・年額 ¥128/$29）。"
  };
  // auto 检测口径对齐 XGuru view.resolveLang/detectPageLang（AGPL-3.0）：
  // 优先 X 页面语言（html lang / lang cookie），其次浏览器语言；
  // 非 zh/ja 一律 en（原版只有 zh/en，咱们多一档 ja 保留）。
  function resolveLang(setting, navLang, pageLang) {
    if (setting === 'zh' || setting === 'en' || setting === 'ja') return setting;
    // 第三十轮 E：与 settings.lang 归一同口径认 BCP47 前缀——SW 直读
    // 原始 storage（未经 normSettings），存量/导入的 zh-CN/en-US/ja-JP
    // 此前落 auto 按页面语言走，用户显式语言被静默丢弃
    // 第三十三轮 E：只认字符串 + BCP47 分隔符边界（同 settings.lang），
    // ['en'] 数组与 english 整词不冒充显式/页面语言
    var sn = typeof setting === 'string' ? setting.trim().toLowerCase() : '';
    if (/^zh(?:[-_]|$)/.test(sn)) return 'zh';
    if (/^en(?:[-_]|$)/.test(sn)) return 'en';
    if (/^ja(?:[-_]|$)/.test(sn)) return 'ja';
    var pick = function (raw) {
      var n = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
      if (!n) return '';
      if (/^zh(?:[-_]|$)/.test(n)) return 'zh';
      if (/^ja(?:[-_]|$)/.test(n)) return 'ja';
      return 'en';
    }
    return pick(pageLang) || pick(navLang) || 'zh';
  }
  // 第十六轮 E：中文界面品牌替换——原版品牌词作键的文案在 zh 下此前
  // 恒等直出（庆祝弹窗标题显示原版品牌），EN/JA 已译为 X Helper/
  // Xアシスタント 与认证达人口径，zh 同步覆盖为 X助手/认证达人
  var ZH_BRAND = { '蓝V大神': 'X助手', '恭喜成为蓝V大神': '恭喜成为认证达人', '蓝V小精灵草稿建议': 'X助手草稿建议', '用蓝V小精灵帮我评价': '用X助手帮我评价' }; // 第二十二轮 E：补蓝V小精灵两条（EN/JA 已译 X Helper，zh 此前直出原版品牌词）
  function translate(lang, s) {
    if (typeof s !== 'string') return s;
    if (lang !== 'en' && lang !== 'ja') return ZH_BRAND[s] || s;
    var d = lang === 'en' ? EN : JA;
    var v = d[s];
    return v === undefined ? s : v;
  }
  var cur = 'zh';
  function t(s) { return translate(cur, s); }
  function setLang(l) { var n = typeof l === 'string' ? l.trim().toLowerCase() : ''; cur = /^en(?:[-_]|$)/.test(n) ? 'en' : /^ja(?:[-_]|$)/.test(n) ? 'ja' : 'zh'; } // 第四十轮 E：同 resolveLang/settings.lang 认 BCP47 前缀与大小写，en-US/JA 不再落 zh、english 整词不冒充
  function getLang() { return cur; }
  function navLang() {
    try { return (typeof navigator !== 'undefined' && ((navigator.languages && navigator.languages[0]) || navigator.language)) || ''; } catch (e) { return ''; }
  }
  // X 页面语言：html lang 优先，其次 lang cookie（对齐 XGuru detectPageLang）
  function detectPageLang() {
    try {
      // round5：options/popup 页 html lang=zh-CN 不是 X 页面语言，扩展页只认浏览器语言
      if (typeof location !== 'undefined' && !/(^|\.)(x\.com|twitter\.com)$/.test(location.hostname || '')) return '';
      if (typeof document !== 'undefined') {
        var docLang = document.documentElement && document.documentElement.lang;
        if (docLang) return String(docLang).trim();
        var ck = typeof document.cookie === 'string' ? document.cookie : '';
        var m = ck.match(/(?:^|;\s*)lang=([^;]+)/);
        if (m && m[1]) return String(m[1]).trim();
      }
    } catch (e) {}
    return '';
  }
  function applySetting(s) { setLang(resolveLang(s && s.lang, navLang(), detectPageLang())); }
  G.XAM.t = t;
  G.XAM.I18n = {
    t: t, translate: translate, resolveLang: resolveLang,
    getLang: getLang, setLang: setLang,
    applySetting: applySetting, EN: EN, JA: JA
  };

  /* 初始化：SW 无 settings.js，直接读 storage（原 i18n-core.js 口径）。 */
  try {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get('xam_settings_v1', function (r) {
        applySetting(r && r.xam_settings_v1 ? r.xam_settings_v1 : null);
      });
      if (chrome.storage.onChanged) {
        chrome.storage.onChanged.addListener(function (ch, area) {
          if (area === 'local' && ch.xam_settings_v1) applySetting(ch.xam_settings_v1.newValue || null);
        });
      }
    }
  } catch (e) { /* 语言初始化失败时保持 zh 恒等 */ }
})();
