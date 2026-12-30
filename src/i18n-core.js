/* X助手 —— 国际化模块（v1.9.127；0.1.30 round12 词典拆分，Stone 2026-12-20 拍板）
 * 词典键 = 中文原文；zh 为恒等回退（查不到即返回原文），en / ja 为查表翻译。
 * 词典已拆出本文件：src/i18n-en.json / src/i18n-ja.json 按当前语言懒加载
 * （zh 零加载；en/ja 只加载一份），不再三语全量常驻每个上下文。
 * SW 不加载本文件，改用 src/i18n-sw.js 的 30 键子集（同步守卫见
 * tests/background-i18n-sw-i18n-en-regression.test.js）。文案一字未改，只拆结构。
 * 加载通道：扩展页（options/popup）fetch 自家 JSON；content 脚本经
 * runtime 消息 xam:i18n-dict 向 SW 取（round13b：SW 回 JSON 原文、
 * 本地解析，不进 WAR、页面世界拿不到）。词典就绪前 cur 保持旧语言
 * （初值 zh），就绪后才
 * 翻转并扫尾：applyDom(body) + title + onReady 订阅者 + xam:i18n-ready
 * 事件，避免中英/中日混排与静态壳永久残留。
 * PURE 区只含纯函数（语言解析 + 查表），供 tests 用 vm 切片执行
 * （tests/helpers/i18n.js 把 JSON 词典拼回虚拟旧文件保断言）。
 * 语言设置：settings.lang = auto | zh | en | ja（默认 auto，跟随浏览器语言）。
 */
(function () {
  'use strict';
  var G = (typeof window !== 'undefined' && window) || (typeof globalThis !== 'undefined' && globalThis) || this;
  if (!G.XAM) G.XAM = {};
  if (G.XAM.I18n) return; // 幂等：多个脚本组重复注入时只保留第一份

  /* PURE:BEGIN */
  var EN = {}; // round12：词典外移 i18n-en.json，registerDict 首注接管（round13b）
  var JA = {}; // round12：词典外移 i18n-ja.json，registerDict 首注接管（round13b）
  // auto 检测口径对齐 上游 view.resolveLang/detectPageLang（AGPL-3.0）：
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

  /* inject.js 在 MAIN 世界拼好的中文状态串，隔离世界显示前按片段重译（长片段优先） */
  var STATUS_FRAGMENTS = ["查最后发推时间的接口已失效（X 可能改版），本次只查到 ", "找不到查推文的接口编号（X 可能改版），本次只查到 ", "），「我未回关」「曾互关」暂时算不出来，不是 0", "接口编号失效，正在重新定位（最多 12 秒）…", "列表接口编号已失效，X 改版后需要重新获取。", "先读我自己最近的回复，算出「我回过谁」…", "未识别到当前账号，请刷新 X 页面后重试", "只补读粉丝列表（关注列表沿用上次结果）…", "你在时间线里刷到的，非该账号全站发帖数", "连续 8 个账号查询失败，已停止补查", "（接口编号已轮换，换用备用编号重试 ", " · 我未回关 — · 曾互关 —", "正在停止取关…（已执行的不会回滚）", "（当前筛选下没有符合条件的账号）", "接口返回成功但没识别到用户数据（", "找不到接口编号，改用备用通道…", "列表页停留几秒，再回来点检测。", "关注列表被截断，尝试滚动补齐…", "粉丝列表被截断，尝试滚动补齐…", "未识别到当前账号，请刷新页面", "HTTP 200 · 原始 ", "接口编号失效，改用备用通道…", "（编号不可用，改用备用通道）", "被 X 限流，稍后自动继续…", "（中途停止，只补了一部分）", "正在定位「含回复」的接口…", "快速读取受阻，请打开对应的", "被 X 限流，还需等待 ", "GraphQL 查不到（", " 个超过 1 年未更新", "未登录（缺少 ct0）", "话题榜页面结构已变化", "请先在 X 打开你的", "备用通道也不可用（", "），改用备用通道…", "一个账号也没查到（", "网络波动，重试中…", "），X 可能已改版", " 秒（可点停止）", "REST 原始 ", "），本次只查到 ", " 秒后自动继续…", "读取关注列表中…", "读取粉丝列表中…", "原文看起来已是", "HTTP 错误", "接口编号已失效", "被 X 限流，", "（部分检测）", "（可点停止）", "多次请求失败", " 页返回空，", " 秒后重试 ", "滚动补齐中…", "识别账号中…", "，无需翻译", "翻译失败：", " / 共 ", "无原始数据", "已在检测中", "检测中断：", "目标语言", "查询失败", "页后重试", "（关注）", "（粉丝）", "未知错误", "（第 ", " 页）","粉丝","关注"];
  function translateFragments(lang, s) {
    if (typeof s !== 'string' || (lang !== 'en' && lang !== 'ja')) return s;
    var out = s;
    for (var i = 0; i < STATUS_FRAGMENTS.length; i++) {
      var k = STATUS_FRAGMENTS[i];
      if (out.indexOf(k) >= 0) out = out.split(k).join(translate(lang, k));
    }
    return out;
  }

  /* PURE:END */

  var cur = 'zh';
  var wanted = 'zh'; // 最近一次 applySetting 的目标语言（防慢加载覆盖新选择）
  var loaded = { zh: true, en: false, ja: false };
  var loading = {}; // lang -> Promise（并发去重）
  var readyCbs = [];
  function t(s) { return translate(cur, s); }
  function setLang(l) { var n = typeof l === 'string' ? l.trim().toLowerCase() : ''; cur = /^en(?:[-_]|$)/.test(n) ? 'en' : /^ja(?:[-_]|$)/.test(n) ? 'ja' : 'zh'; wanted = cur; } // 第四十轮 E：同 resolveLang/settings.lang 认 BCP47 前缀与大小写，en-US/JA 不再落 zh、english 整词不冒充
  function getLang() { return cur; }
  function navLang() {
    try { return (typeof navigator !== 'undefined' && ((navigator.languages && navigator.languages[0]) || navigator.language)) || ''; } catch (e) { return ''; }
  }
  // X 页面语言：html lang 优先，其次 lang cookie（对齐 上游 detectPageLang）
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

  /* round12 词典注册；round13b 首注免拷贝：EN/JA 初值为空对象，
   * 首注直接接管解析出的词典对象（省 4537 键逐键拷贝，vm 实测
   * en 1.2ms/ja 2.4ms），I18n.EN/JA 改 getter 始终指向现行对象；
   * 重复注册仍逐键合并（后注覆盖同键，口径不变）。 */
  function registerDict(lang, dict) {
    if ((lang !== 'en' && lang !== 'ja') || !dict || typeof dict !== 'object') return false;
    if (!loaded[lang]) {
      if (lang === 'en') EN = dict; else JA = dict;
    } else {
      var target = lang === 'en' ? EN : JA;
      for (var k in dict) if (Object.prototype.hasOwnProperty.call(dict, k)) target[k] = dict[k];
    }
    loaded[lang] = true;
    return true;
  }
  function fetchDict(lang) {
    // 扩展页 fetch 自家资源（无需 WAR）；content 脚本经 SW 取（不进 WAR）
    var isExtPage = typeof location !== 'undefined' && /^(chrome|moz)-extension:$/.test(location.protocol || '');
    if (isExtPage && typeof fetch === 'function' && typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.getURL) {
      return fetch(chrome.runtime.getURL('src/i18n-' + lang + '.json')).then(function (r) {
        if (!r.ok) throw new Error('i18n dict http ' + r.status);
        return r.json();
      });
    }
    return new Promise(function (resolve, reject) {
      if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) { reject(new Error('i18n dict no channel')); return; }
      try {
        chrome.runtime.sendMessage({ type: 'xam:i18n-dict', lang: lang }, function (resp) {
          var err = chrome.runtime.lastError;
          if (err || !resp || resp.ok !== true || (!resp.dict && typeof resp.text !== 'string')) { reject(new Error('i18n dict ' + ((err && err.message) || (resp && resp.error) || 'empty'))); return; }
          // round13b：SW 回 JSON 原文、本地解析——省 SW 侧解析 +
          // 4537 键对象结构化克隆往返（vm 实测链路 CPU en 约
          // 8.2→4.4ms、ja 约 8.0→2.3ms）；resp.dict 旧形兼容保留
          if (resp.dict) { resolve(resp.dict); return; }
          try { resolve(JSON.parse(resp.text)); } catch (e) { reject(e); }
        });
      } catch (e) { reject(e); }
    });
  }
  function loadDict(lang) {
    if (lang !== 'en' && lang !== 'ja') return Promise.resolve(true);
    if (loaded[lang]) return Promise.resolve(true);
    if (loading[lang]) return loading[lang];
    var attempt = function (n) {
      return fetchDict(lang).then(function (dict) {
        if (!registerDict(lang, dict)) throw new Error('i18n dict bad shape');
        return true;
      }).catch(function (e) {
        if (n >= 2) throw e;
        return new Promise(function (r) { setTimeout(r, 600 * (n + 1)); }).then(function () { return attempt(n + 1); });
      });
    };
    loading[lang] = attempt(0).then(function (v) { delete loading[lang]; return v; }, function (e) { delete loading[lang]; throw e; });
    return loading[lang];
  }
  function onReady(cb) {
    if (typeof cb !== 'function') return;
    readyCbs.push(cb);
    if (loaded[cur]) { try { cb(cur); } catch (e) {} }
  }
  function notifyReady() {
    // 扫尾：静态 DOM 与 title 按新语言重译（已渲染的中文原文即词典键）
    try {
      if (typeof document !== 'undefined' && document.body) applyDom(document.body);
      if (typeof document !== 'undefined' && document.title) {
        var nt = t(document.title);
        if (nt !== document.title) document.title = nt;
      }
    } catch (e) {}
    for (var i = 0; i < readyCbs.length; i++) { try { readyCbs[i](cur); } catch (e) {} }
    try {
      if (typeof window !== 'undefined' && window.dispatchEvent && typeof CustomEvent === 'function') {
        window.dispatchEvent(new CustomEvent('xam:i18n-ready', { detail: { lang: cur } }));
      }
    } catch (e) {}
  }
  function applySetting(s) {
    var target = resolveLang(s && s.lang, navLang(), detectPageLang());
    wanted = target;
    if (target === 'zh' || loaded[target]) {
      if (cur !== target) { cur = target; notifyReady(); }
      return;
    }
    // 词典就绪前保持旧语言（初值 zh / 切换时旧 en/ja），就绪后原子翻转
    loadDict(target).then(function () {
      if (wanted !== target) return; // 已改选其他语言，丢弃慢加载结果
      cur = target;
      notifyReady();
    }).catch(function () { /* 加载失败保持旧语言，下次设置变更重试 */ });
  }

  /* 静态 HTML 翻译：把文本节点 / placeholder / title / aria-label 中与词典键
   * 完全一致（去首尾空白、内部空白折叠后）的内容替换为当前语言。 */
  function applyDom(root) {
    if (!root) return; // 第三十六轮 E：zh 不再整段跳过——translate('zh') 除 ZH_BRAND 品牌覆盖外恒等，静态 DOM 里的蓝V大神/蓝V小精灵此前在中文界面直出原版品牌（t() 路径第十六轮已覆盖，applyDom 路径漏）
    try {
      var doc = root.ownerDocument || (typeof document !== 'undefined' ? document : null);
      if (!doc || !doc.createTreeWalker) return;
      var walker = doc.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */, null);
      var nodes = [];
      var nd;
      while ((nd = walker.nextNode())) nodes.push(nd);
      for (var i = 0; i < nodes.length; i++) {
        // 第三十九轮 E：script/style/textarea 内的文本不是静态文案——
        // textarea 子文本是用户草稿默认值，恰与词典键同文时此前会被误译改写
        var pn = nodes[i].parentNode;
        if (pn && (pn.nodeName === 'SCRIPT' || pn.nodeName === 'STYLE' || pn.nodeName === 'TEXTAREA')) continue;
        var raw = nodes[i].nodeValue || '';
        // round13b 扫尾守卫：空白折叠只在确有连续空白/非空格空白时
        // 才改串（与无条件 replace 等价），省每节点一次正则替换分配
        var norm = raw.trim();
        if (/[^\S ]|  /.test(norm)) norm = norm.replace(/\s+/g, ' ');
        if (!norm) continue;
        var v = translate(cur, norm);
        if (v !== norm) {
          var lead = (raw.match(/^\s*/) || [''])[0];
          var trail = (raw.match(/\s*$/) || [''])[0];
          nodes[i].nodeValue = lead + v + trail;
        }
      }
      if (root.querySelectorAll) {
        // 第十八轮 E：补 data-notice-label（操作通知徽标）/alt，且 root 自身也查
        // （querySelectorAll 不含 root，动态片段根节点带 placeholder/title 时此前漏译）
        var els = Array.prototype.slice.call(root.querySelectorAll('[placeholder],[title],[aria-label],[alt],[data-xam-tip],[data-xam-tt],[data-xam-tt-note],[data-notice-label]'));
        if (root.getAttribute) els.unshift(root);
        for (var j = 0; j < els.length; j++) {
          var attrs = ['placeholder', 'title', 'aria-label', 'alt', 'data-xam-tip', 'data-xam-tt', 'data-xam-tt-note', 'data-notice-label'];
          for (var k = 0; k < attrs.length; k++) {
            var val = els[j].getAttribute && els[j].getAttribute(attrs[k]);
            if (val) {
              var tv = translate(cur, val.trim());
              // 第三十轮 E：属性值内部多空白时按文本节点同口径折叠再查
              // （含换行的 placeholder 键先走上方精确匹配，不受影响）
              // round13b：同文本节点守卫，无连续/非空格空白时折叠恒等跳过
              if (tv === val.trim() && /[^\S ]|  /.test(val.trim())) tv = translate(cur, val.trim().replace(/\s+/g, ' '));
              if (tv !== val.trim()) els[j].setAttribute(attrs[k], tv);
            }
          }
        }
      }
    } catch (e) { /* DOM 翻译失败不影响功能 */ }
  }

  G.XAM.t = t;
  G.XAM.I18n = {
    t: t, translate: translate, resolveLang: resolveLang,
    getLang: getLang, setLang: setLang, applyDom: applyDom, detectPageLang: detectPageLang,
    translateFragments: function (s) { return translateFragments(cur, s); },
    applySetting: applySetting,
    registerDict: registerDict, loadDict: loadDict, onReady: onReady,
    isDictLoaded: function (lang) { return !!loaded[lang || cur]; }
  };
  // round13b：EN/JA 首注接管后引用切换，getter 保证外部读到现行词典
  Object.defineProperties(G.XAM.I18n, {
    EN: { enumerable: true, get: function () { return EN; } },
    JA: { enumerable: true, get: function () { return JA; } }
  });

  /* 初始化：优先走 settings.js（内容脚本 / popup / 设置页）；
   * 没有 settings.js 的上下文直接读 storage（SW 已改用 i18n-sw.js）。 */
  try {
    if (G.XAM.settings && G.XAM.settings.getSettings) {
      G.XAM.settings.getSettings(applySetting);
      if (G.XAM.settings.onSettings) G.XAM.settings.onSettings(applySetting);
    } else if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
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
