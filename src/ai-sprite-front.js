/* X助手 —— X 前台 AI 写作面板（v1.9.173）
 * 入口形态对齐原版（U1）：无右下角 dock，探头精灵贴工作台左侧浮现，
 * 点击后探头气泡面板在工作台左侧展开（原版 styles.js .cp-bubble：
 * right:calc(100% + 14px);top:94px）。工作台未显示时无常驻入口，
 * 靠推文旁「帮我写稿/帮我评价」、发帖框内入口、工作台内按钮与热帖探头打开，
 * 与原版一致。只在用户点击生成时调用其自填 AI 接口，不自动发送。 */
(function () {
  'use strict';
  const G = window;
  G.XAM = G.XAM || {};
  const C = G.XAM.aiSpriteCore;
  if (!C || G.__xamAiSpriteFront) return;
  G.__xamAiSpriteFront = true;

  const STATE_KEY = 'xam_ai_sprite_state_v1';
  const SETTINGS_KEY = 'xam_settings_v1';
  // v1.9.182：写作面板改为参考版式。四张主卡片是常用风格，其余风格保留在人格抽屉里。
  const STYLE_IDS = ['follow', 'sharp', 'concise', 'question', 'story', 'default', 'humor'];
  const STYLE_CARD_IDS = ['follow', 'sharp', 'concise', 'question', 'story'];
  // 回复场景专属风格（对齐参考 REPLY_TEMPLATES，自写规则）
  const REPLY_STYLE_IDS = ['witty', 'warm', 'engage', 'value']; // 原版 reply 模式无 voice_native 卡，分身是独立维度
  const STYLE_LABELS = {
    follow: '跟随分身', sharp: '反常识', concise: '干货清单', question: '引用短评', story: '实操对比',
    default: '我的风格', humor: '轻松幽默', witty: '幽默接梗', warm: '真诚致谢', engage: '走心互动', value: '干货补刀'
  };
  // 模式卡规则（自写）：选中后注入写稿 system，不只是换个标签名。
  // 模板规则对齐原版 copilot POST/REPLY_TEMPLATES（缺陷#47：warm 带「欢迎继续提意见」
  // 尾巴、engage 明确抛问题，与咱们旧去 AI 味版本相反，按原版改回）；en 照原版 ruleEn，
  // ja 按英文版结构自写（原版只有 zh/en）。
  const STYLE_RULES = {
    follow: '严格按上方分身样本与风格卡的开场、段落节奏、信息密度和收尾习惯写，不套固定模板，不照搬原句。',
    sharp: '开头先点破一个常见误区或表面结论，中间给一两句实操观察或对比，结尾落一句克制、有记忆点的判断。',
    concise: '第一行先给结论或收益，接着用 3 条短编号列具体做法或避坑点，每条不超过一句话。',
    question: '按引用原帖来写：不复述原帖，用 2–3 句口语短评补自己的经历、判断或延伸结论，控制在 90–140 字。',
    story: '第一人称对比：先写旧做法卡在哪，再写换思路/工具后的具体变化，不夸大数字，保持真实克制。',
    witty: '顺着对方的情绪或关键词接一个轻快的梗，15-50 字，像熟人闲聊，不说教。',
    warm: '真诚感谢对方的认可或补充，先回应对方提到的具体点，再用一句自然的话收尾（如欢迎继续提意见/交流），语气真诚不客服腔。',
    engage: '先简短接住对方的话，再明确抛出一个低门槛、容易接话的具体问题，邀请对方继续聊下去。',
    value: '针对对方内容直接补一个立刻能用的小细节、踩坑或隐藏用法，开门见山，不写空泛总结。'
  };
  const STYLE_RULES_EN = {
    follow: 'Follow the persona samples and style card closely: opening, paragraph rhythm, density and closing. No fixed template, never copy sentences verbatim.',
    sharp: 'Open by puncturing a common misconception, add one or two practitioner observations, close with a restrained memorable judgment.',
    concise: 'Lead with the conclusion or payoff, then 3 short numbered concrete steps or pitfalls, one sentence each.',
    question: 'Write as a quote post: do not restate the original; add your own experience, judgment or extension in 2-3 conversational sentences.',
    story: 'First-person contrast: where the old approach got stuck, then what concretely changed. No inflated numbers.',
    witty: 'Pick up their emotion or keyword with a light joke, 10-30 words, like chatting with a friend.',
    warm: 'Thank them sincerely for the recognition or addition, respond to their specific point, and close warmly (e.g. welcome more thoughts). Genuine, not customer-support tone.',
    engage: 'Acknowledge briefly, then explicitly ask one low-barrier, specific question that invites them to keep talking.',
    value: 'Add one immediately usable detail, pitfall or hidden trick. Direct, no empty summary.'
  };
  const STYLE_RULES_JA = {
    follow: '分身サンプルとスタイルカードの冒頭・段落リズム・密度・締めを厳密に踏襲する。固定テンプレに当てはめず、原文を写さない。',
    sharp: '冒頭でよくある誤解を突き、実践的な観察を1-2文添え、抑制の効いた記憶に残る判断で締める。',
    concise: '結論や利益を先に置き、具体策や落とし穴を短い番号で3つ、各1文。',
    question: '引用投稿として書く。元投稿を繰り返さず、自分の経験・判断・発展を会話調で2-3文。',
    story: '一人称の対比：旧来のやり方の詰まりと、変えた後の具体的な変化。数字を盛らない。',
    witty: '相手の感情やキーワードに軽いボケで返す。20-80文字、友人同士の雑談のように。',
    warm: '認めてくれたことや補足に誠実に感謝し、相手の具体的な点に答えて、温かい一言で締める（意見歓迎など）。サポート口調にしない。',
    engage: '短く受け止めたうえで、答えやすい具体的な質問を明確に投げ、会話の続きを誘う。',
    value: 'すぐ使える小ネタ・落とし穴・隠し技を直接補う。空虚なまとめは書かない。'
  };
  function styleRule(id, lang) {
    const set = lang === 'en' ? STYLE_RULES_EN : lang === 'ja' ? STYLE_RULES_JA : STYLE_RULES;
    return set[id] || STYLE_RULES[id] || '';
  }
  function uiLang() {
    try {
      const l = G.XAM && G.XAM.I18n && G.XAM.I18n.getLang && G.XAM.I18n.getLang();
      return l === 'en' || l === 'ja' ? l : 'zh';
    } catch (e) { return 'zh'; }
  }
  const STYLE_TIPS = {
    follow: '保留该分身近期的行文结构与节奏，不强套固定模板',
    sharp: '先破除常见误区，再给一句可落地的反直觉判断',
    concise: '结论先行 + 清晰编号要点，适合高收藏',
    question: '用 2–3 句话快速接住原帖亮点并补上一手视角',
    story: '旧做法 vs 新做法的真实切面对比，真实有代入感', // 商店版 copilot.js story descZh
    witty: '顺着对方的梗或吐槽轻快接一句，拉近距离又有记忆点',
    warm: '接到夸奖或反馈时，用真实不客套的口吻回应并顺带补充一句',
    engage: '接住话题再轻量抛回一个好接的问题，把评论区聊活',
    value: '顺手补一个实操细节、坑点或延伸技巧，让路人看了也点赞'
  };
  const PERSONA_PRESETS = {
    Dam: '简洁犀利，先给结论，再给三个理由',
    Roland: '轻松幽默，多用生活类比，结尾抛个问题'
  };
  const TASK_ICONS = {
    write: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
    polish: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3l1.8 6.2L20 11l-6.2 1.8L12 19l-1.8-6.2L4 11l6.2-1.8z"/></svg>',
    rewrite: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4"/></svg>',
    translate: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M4 12h16M12 3.5c2.4 2.3 3.6 5.2 3.6 8.5s-1.2 6.2-3.6 8.5c-2.4-2.3-3.6-5.2-3.6-8.5S9.6 5.8 12 3.5z"/></svg>',
    summarize: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 6h14M5 12h9M5 18h12"/></svg>',
    reply: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h16v9H9l-5 4z"/></svg>',
    topics: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.5S4 15.5 4 9.8A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 2.8c0 5.7-8 10.7-8 10.7z"/></svg>'
  };
  const BELL_OFF_SVG = '<svg class="cp-bell-ic" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g class="cp-bell-body"><path d="M8.7 3A6 6 0 0 1 18 8a21.3 21.3 0 0 0 .6 5"/><path d="M17 17H4a1 1 0 0 1-.8-1.6A5.4 5.4 0 0 0 6 11V8c0-.7.1-1.4.4-2"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></g><path class="cp-bell-slash" d="M3 3l18 18"/></svg>'; // v1.9.256 原版铃铛（XGuru，AGPL-3.0）
  const t = (s) => (typeof G.XAM.t === 'function' ? G.XAM.t(s) : s);
  const L3 = (zh, en, ja) => { try { const l = G.XAM.I18n && G.XAM.I18n.getLang(); return l === 'en' ? en : l === 'ja' ? ja : zh; } catch (e) { return zh; } };
  let settings = {};
  let state = {};
  let root = null;
  let activeTask = 'write';
  let activeStyle = 'default';
  let drafts = [];
  let draftIndex = 0;
  let quoteIndex = 0;
  let quoteTimer = 0;
  let hideTimer = 0;
  let busy = false;
  let personaOpen = false;
  let muteOpen = false;
  let paramsChanged = false;
  let workbenchSource = null;
  let prefillUntrusted = false; // 预填内容来自热点/对标/原帖等外部来源，生成时按不可信数据定界
  let draftCache = {}; let generatedKey = '';
  let draftAngles = []; let draftReason = '';
  let runSeq = 0; // 请求序号：旧请求晚回不得覆盖新结果（缺陷#28）
  let selfHandle = '';
  let sourceCtx = null; // 结构化来源：{source, task, quoteUrl, replyTargetEl, inlineComposerEl}
  let cardEditOpen = false;
  let breakdownCtx = null;
  let benchFetching = false;
  let benchList = []; let benchVoice = { mode: 'self', handle: '' }; let benchState = null;   // 从工作台 ✦ 打开时记住来源按钮，关闭时骑扫把飞回去
  // 写作面板全量对齐商店版 0.1.22（view.js renderCopilotBubble）：标题状态机、
  // 临时参考、自建分身、提炼中/发布中按钮态。
  let headlineMode = 'pre'; // pre | loading | done | error
  let loadingPhase = ''; // '' | fetch | draft
  let styleBusy = false;
  let publishing = false;
  let tempRef = null; // {handle, prev} 仅本次参考，不入对标库
  let tempVoicePack = null;
  let editorLook = 'cloud-blue';
  let srcExpanded = false; // 商店版 ui.copilot.srcExpanded：来源卡展开/收起

  function $(id) { return document.getElementById(id); }
  // 账号隔离（缺陷#11）：persona/draftCache/免打扰/任务风格按 handle 分账，
  // flat 字段保留当前账号镜像兼容旧读法；旧全局数据首次归到当前账号。
  let stateByAccount = {};
  function saveState(cb) {
    try {
      const acct = selfHandle || '_';
      stateByAccount[acct] = state;
      const payload = Object.assign({}, state, { byAccount: stateByAccount, _account: acct });
      chrome.storage.local.set({ [STATE_KEY]: payload }, () => {
        const err = chrome.runtime && chrome.runtime.lastError;
        if (cb) cb(!err, err ? String(err.message || err) : null);
      });
    } catch (e) { if (cb) cb(false, String((e && e.message) || e)); }
  }

  function loadState(cb) {
    try {
      chrome.storage.local.get([STATE_KEY, 'xam_data_v1', 'xam_ai_cfg_v1'], (r) => {
        // 读失败保留内存态，禁止按空状态重置后整包覆盖存量
        if (!(chrome.runtime && chrome.runtime.lastError)) {
          const saved = (r && r[STATE_KEY]) || {};
          const data = (r && r.xam_data_v1) || {};
          selfHandle = String(data.self || '').replace(/^@+/, '').toLowerCase();
          stateByAccount = (saved.byAccount && typeof saved.byAccount === 'object') ? saved.byAccount : {};
          const acct = selfHandle || '_';
          if (stateByAccount[acct]) state = stateByAccount[acct];
          else {
            const legacy = Object.assign({}, saved);
            delete legacy.byAccount; delete legacy._account;
            state = legacy;
            stateByAccount[acct] = state;
          }
          // persona 统一来源（缺陷#24）：写作偏好为权威；设置页说话风格
          // (aiCfg.notes) 只作首次种子，用户显式清空后不再回填。
          const notes = r && r.xam_ai_cfg_v1 && r.xam_ai_cfg_v1.notes;
          if (state.persona == null && !state.personaCleared && notes) {
            state.persona = C.normalizePersona(notes);
          }
          if (state.draftCache && typeof state.draftCache === 'object') draftCache = state.draftCache;
          if (state.activeTask) activeTask = C.normalizeTask(state.activeTask);
          const savedStyle = activeTask === 'reply' ? state.activeStyleReply : state.activeStylePost;
          if (savedStyle) activeStyle = savedStyle;
        }
        cb();
      });
    } catch (e) { cb(); }
  }
  function persistDraftCache() {
    const keys = Object.keys(draftCache);
    while (keys.length > 24) delete draftCache[keys.shift()];
    state.draftCache = draftCache;
    saveState();
  }

  function saveSettings(patch, cb) {
    try {
      if (G.XAM.settings && typeof G.XAM.settings.saveSettings === 'function') {
        G.XAM.settings.saveSettings(patch, cb);
        return;
      }
      chrome.storage.local.get(SETTINGS_KEY, (r) => {
        const getErr = chrome.runtime && chrome.runtime.lastError;
        if (getErr) { if (cb) cb(null, String(getErr.message || getErr)); return; } // 读失败禁止整包写回
        const next = Object.assign({}, (r && r[SETTINGS_KEY]) || {}, patch);
        chrome.storage.local.set({ [SETTINGS_KEY]: next }, () => {
          const setErr = chrome.runtime && chrome.runtime.lastError;
          if (cb) cb(setErr ? null : next, setErr ? String(setErr.message || setErr) : null);
        });
      });
    } catch (e) { if (cb) cb(null, String((e && e.message) || e)); }
  }

  function applySettings(s) {
    settings = s || {};
    updateVisibility();
    scheduleQuote();
    refreshPersonaBadge();
  }

  function updateVisibility() {
    if (!root) return;
    root.hidden = settings.aiSpriteFront === false;
    if (root.hidden) closePanel();
    syncEntry();
  }

  /* U1 探头入口：贴工作台卡左侧探头（精灵本体半露），语录气泡在其左侧浮现。
   * 工作台未显示（路由白名单外/未挂载）时入口与语录都不出现——原版无 dock，
   * 靠推文旁入口/工作台内按钮/热帖探头打开面板。面板打开时入口隐藏，
   * 面板内精灵位即探头本体。 */
  function workbenchRect() {
    const wb = document.getElementById('xam-workbench-root');
    if (!wb || wb.hidden) return null;
    const card = wb.querySelector('.xwb-card:not([hidden])') || wb.querySelector('.xwb-minicard:not([hidden])') || wb;
    const r = card.getBoundingClientRect();
    return r.width >= 40 && r.height >= 40 ? r : null;
  }
  let entryTimer = 0;
  function syncEntry() {
    if (!root || root.hidden) return;
    const peek = $('xfPeek'), quote = $('xfQuote'), panel = $('xfPanel');
    const wr = workbenchRect();
    const panelOpen = !!(panel && !panel.hidden);
    if (peek) {
      // 原版无面板外常驻入口精灵（copilot 靠发帖框/推文旁按钮打开，精灵只在
      // 气泡内 top:-44 探头）。257 的左侧常驻探头与原版不一致，永不常驻显示；
      // 元素保留作飞入动画的兜底锚点（hidden 时 openWriting 自动改走工作台精灵）。
      peek.hidden = true;
    }
    if (quote && !quote.hidden) {
      if (!wr || panelOpen) quote.hidden = true;
      else {
        quote.style.left = Math.max(8, Math.round(wr.left - 176 - 8)) + 'px';
        quote.style.top = Math.round(Math.max(8, Math.min(window.innerHeight - 80, wr.top + 94))) + 'px';
      }
    }
  }
  function startEntryWatch() {
    if (entryTimer) return;
    entryTimer = setInterval(syncEntry, 700);
    window.addEventListener('resize', syncEntry);
    window.addEventListener('scroll', syncEntry, true);
  }

  function styleButtons() {
    // 对齐原版：跟随分身卡显示分身头像，其余四卡是彩色精灵脸 + 名称，悬停出说明。
    const V = C.VELOCITY_MASCOT_SVGS || {};
    const faces = { sharp: V.viral, concise: C.MASCOT_MINI_SVG, question: V.sprout, story: V.surging, witty: V.viral, warm: V.sprout, engage: C.MASCOT_MINI_SVG, value: V.surging };
    const b = benchList.find((x) => benchVoice.mode === 'benchmark' && String(x.handle).toLowerCase() === String(benchVoice.handle).toLowerCase());
    const ids = (activeTask === 'reply' ? REPLY_STYLE_IDS : STYLE_CARD_IDS)
      .filter((id) => id !== 'follow' || hasVoice()); // follow 卡仅有分身时出现（缺陷#38，含临时参考/自建）
    return ids.map((id) => {
      let ic;
      if (id === 'follow') {
        // 商店版 view.js:5365 跟随分身卡：32px 圆头像+蓝描边环+右下蓝圆白✦角标；
        // 自建分身用精灵肖像，临时参考用拉到的头像
        const cv = curCustom();
        const tmpAva = tempRef && tempVoicePack && tempVoicePack._tmpBench && tempVoicePack._tmpBench.avatar;
        const avaUrl = (b && b.avatar) || tmpAva || '';
        ic = /^https?:\/\//i.test(avaUrl)
          ? '<span class="xf-style-ic xf-style-ava"><img src="' + escapeHtml(avaUrl) + '" alt="" referrerpolicy="no-referrer"><i>✦</i></span>'
          : cv
            ? '<span class="xf-style-ic xf-style-ava fb">' + voicePortrait(cv.look, 26) + '<i>✦</i></span>'
            : '<span class="xf-style-ic xf-style-ava fb">' + escapeHtml(String(curVoice().name || '?').slice(0, 1).toUpperCase()) + '<i>✦</i></span>';
      } else {
        const tpl = C.TPL_ICONS && C.TPL_ICONS[id];
        ic = tpl
          ? '<span class="xf-style-ic xf-style-face" aria-hidden="true"><img class="xf-tpl-ic" src="' + tpl + '" alt=""></span>'
          : '<span class="xf-style-ic xf-style-face" aria-hidden="true">' + (faces[id] || '') + '</span>';
      }
      return '<button type="button" class="xf-style xf-style-card xf-st-' + id + (id === activeStyle ? ' on' : '') +
        '" data-xf-style="' + id + '" aria-pressed="' + (id === activeStyle) + '" title="' + escapeHtml(t(STYLE_TIPS[id] || STYLE_LABELS[id])) + '">' +
        ic + '<span class="xf-style-lb">' + t(STYLE_LABELS[id]) + '</span></button>';
    }).join('');
  }


  /* ---- 分身模型（商店版 view.js renderVoicePicker 对齐）----
   * mine 我的风格 / benchmark 对标博主分身 / custom 自建分身（名称+精灵形象，
   * 无样本、靠写作偏好）/ temp 仅本次参考（不入对标库）。写作偏好按分身存
   * state.personaByVoice，mine 沿用 state.persona 兼容存量。 */
  function customVoices() {
    if (!Array.isArray(state.customVoices)) state.customVoices = [];
    return state.customVoices;
  }
  function curBench() {
    return benchList.find((x) => benchVoice.mode === 'benchmark' && String(x.handle).toLowerCase() === String(benchVoice.handle).toLowerCase()) || null;
  }
  function curCustom() {
    return benchVoice.mode === 'custom' ? (customVoices().find((v) => v.id === benchVoice.id) || null) : null;
  }
  function curVoice() {
    const b = curBench(), c = curCustom();
    if (tempRef) return { kind: 'temp', name: (b && (b.name || b.handle)) || tempRef.handle, handle: tempRef.handle, bench: b };
    if (b) return { kind: 'bench', name: b.name || b.handle, handle: b.handle, bench: b };
    if (c) return { kind: 'custom', name: c.name, handle: '', custom: c };
    return { kind: 'mine', name: t('我的风格'), handle: '' };
  }
  function hasVoice() { const k = curVoice().kind; return k === 'bench' || k === 'custom' || k === 'temp'; }
  function personaKey() {
    const v = curVoice();
    return v.kind === 'mine' ? '' : (v.kind === 'custom' ? 'cv:' + v.custom.id : '@' + String(v.handle).toLowerCase());
  }
  function currentPersona() {
    const k = personaKey();
    if (!k) return C.normalizePersona(state.persona);
    const map = state.personaByVoice || {};
    return C.normalizePersona(map[k] || '');
  }
  function setCurrentPersona(val) {
    const k = personaKey();
    if (!k) { state.persona = val; state.personaCleared = !val; return; }
    if (!state.personaByVoice || typeof state.personaByVoice !== 'object') state.personaByVoice = {};
    if (val) state.personaByVoice[k] = val; else delete state.personaByVoice[k];
  }
  function isQuoteMode() {
    return activeTask !== 'reply' && !!(sourceCtx && sourceCtx.quoteUrl);
  }
  function voicePortrait(look, size) {
    const WC = G.XAM && G.XAM.WorkbenchCore;
    if (WC && WC.voiceLookSvg) return WC.voiceLookSvg(look || 'cloud-blue', size || 24);
    return '<span class="xf-avatar mine"><i aria-hidden="true">⌁</i></span>';
  }
  function syncPersonaDrawer() {
    const ta = $('xfPersona');
    if (ta && document.activeElement !== ta) ta.value = currentPersona();
    const hint = $('xfPersonaHint');
    if (hint) hint.textContent = L3('只修改「{n}」的写作偏好。', 'Only edits {n}\'s writing preference.', '「{n}」の執筆設定だけを変更します。').replace('{n}', curVoice().name);
    refreshPersonaCount();
    refreshPersonaBadge();
    const act = document.querySelector('#xfPersonaToggle .xf-persona-act');
    if (act) act.textContent = t(personaOpen ? '收起 ▴' : (currentPersona() ? '编辑 ▾' : '配置 ▾'));
  }
  function syncStylesRow() {
    const box = $('xfStyles');
    if (!box) return;
    box.innerHTML = styleButtons();
    // 商店版 styles.js:2969 有分身横滚 5 卡（每卡 66px），无分身/回复 4 列 grid
    box.classList.toggle('xf-styles-voice', hasVoice() && activeTask !== 'reply');
  }
  function syncCastCard() {
    const card = $('xfCastCard');
    if (!card) return;
    const v = curVoice();
    const ava = $('xfCastAva'), name = $('xfCastName');
    if (name) name.textContent = v.kind === 'mine' ? '' : v.name;
    if (ava) {
      if (v.bench && /^https?:\/\//i.test(v.bench.avatar || '')) ava.innerHTML = '<img src="' + escapeHtml(v.bench.avatar) + '" alt="" referrerpolicy="no-referrer">';
      else if (v.custom) ava.innerHTML = voicePortrait(v.custom.look, 28);
      else ava.innerHTML = '<span class="xf-cc-ava-fb">' + escapeHtml(String(v.name || '?').slice(0, 1).toUpperCase()) + '</span>';
    }
    card.hidden = v.kind === 'mine';
  }
  function syncIdeaBoxes() {
    const dir = $('xfDirection'), dirLbl = $('xfDirectionLabel');
    const quote = isQuoteMode(), reply = activeTask === 'reply';
    if (dirLbl) dirLbl.textContent = t(reply ? '回复思路方向' : quote ? '引用贴思路方向' : '创作思路方向');
    if (dir) {
      dir.rows = (busy || drafts.length) ? 2 : 3; // 商店版 view.js:5504 生成前 3 行其后 2 行
      dir.placeholder = t(reply
        ? '想幽默接梗、补充细节还是引导互动？写一句话或留空直接生成 3 条…'
        : quote ? '写一句你对这条原帖的看法、补充或切入角度；留空则按默认直接生成 3 条引用贴…'
        : (sourceCtx && sourceCtx.source)
          ? '写一句你想表达的观点、经历或切入角度；留空则按默认直接生成 3 个版本…'
          : '补充切入角度、亲身经历或重点观点；留空则按默认直接生成 3 个版本...');
    }
    const inp = $('xfInput');
    if (inp && activeTask === 'write') { inp.rows = 1; inp.maxLength = 120; }
    else if (inp) { inp.rows = 2; inp.maxLength = 8000; }
  }
  const X_LOGO_SVG = '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.9 2H22l-6.8 7.8L23.3 22h-6.3l-4.9-6.4L6.5 22H3.4l7.3-8.3L2.7 2h6.4l4.4 5.9L18.9 2zm-1.1 18h1.7L7.1 3.9H5.3L17.8 20z"/></svg>';
  function syncFoot() {
    const pre = $('xfFootPre'), stack = $('xfFootStack');
    const post = busy || drafts.length > 0;
    const muteWrap = document.querySelector('.xf-mute-wrap');
    const muteSlot = $('xfMuteSlot');
    if (muteWrap && pre && muteSlot) {
      if (post && muteWrap.parentNode !== muteSlot) muteSlot.appendChild(muteWrap);
      if (!post && muteWrap.parentNode !== pre) pre.insertBefore(muteWrap, pre.firstChild);
    }
    if (pre) pre.hidden = post;
    if (stack) stack.hidden = !post;
    const quote = isQuoteMode(), reply = activeTask === 'reply';
    const runBtn = $('xfRun');
    if (runBtn) {
      runBtn.textContent = '✨ ' + t(reply ? '生成回复' : quote ? '生成引用贴' : '开始写稿');
      const inp = $('xfInput');
      runBtn.disabled = busy || !(inp && inp.value.trim()) && !(sourceCtx && sourceCtx.source) && !(($('xfDirection') || {}).value || '').trim();
    }
    const fill = $('xfFill'), pub = $('xfPublish'), regen = $('xfRegen');
    const actDisabled = busy || publishing || !drafts.length;
    if (fill) { fill.textContent = t(reply ? '填入回复' : quote ? '一键填入' : '填入到 X'); fill.disabled = actDisabled; }
    if (pub) {
      const hasPhotos = selectedPhotos().length > 0;
      pub.hidden = hasPhotos;
      pub.innerHTML = publishing
        ? escapeHtml(t(reply ? '正在回复…' : '正在发布…'))
        : X_LOGO_SVG + '<span>' + escapeHtml(t(reply ? '一键回复' : quote ? '一键发布 X' : '一键 X 发布')) + '</span>';
      pub.disabled = actDisabled || hasPhotos;
    }
    if (regen) { regen.textContent = t(paramsChanged ? '重新生成' : '换个角度'); regen.disabled = busy || publishing; }
    const copy = $('xfCopy'), save = $('xfSaveDraft');
    if (copy) copy.disabled = actDisabled;
    if (save) save.disabled = actDisabled;
  }
  function syncPanelState() {
    syncSourceCard();
    renderPhotoRail();
    refreshAiBar();
    refreshHeadline();
    syncStylesRow();
    syncIdeaBoxes();
    syncPersonaDrawer();
    syncCastCard();
    syncFoot();
  }

  function personaAvatars() {
    const cached = new Set(Object.keys(draftCache).map((k) => (k.split('|')[1] || '').toLowerCase())); // key: mode|voice|style|...
    const chip = (avaHtml, label, hasDot) => '<span class="xf-ava-wrap">' + avaHtml + (hasDot ? '<i class="xf-ava-dot" aria-hidden="true"></i>' : '') + '</span><span class="xf-v-name">' + escapeHtml(label) + '</span>';
    const mineOn = benchVoice.mode !== 'benchmark' && benchVoice.mode !== 'custom';
    // 商店版 view.js:4827 我的风格头像为精灵肖像；无「+ 对标」尾 chip
    return '<button type="button" class="xf-persona-ava' + (mineOn ? ' on' : '') + '" data-xf-avatar="mine" aria-pressed="' + mineOn + '">' +
      chip('<span class="xf-avatar xf-avatar-portrait">' + voicePortrait('cloud-blue', 24) + '</span>', t('我的风格'), cached.has('')) + '</button>' +
      benchList.map((b) => {
        const on = benchVoice.mode === 'benchmark' && String(benchVoice.handle).toLowerCase() === String(b.handle).toLowerCase();
        const ava = /^https?:\/\//i.test(b.avatar || '')
          ? '<span class="xf-avatar"><img src="' + escapeHtml(b.avatar) + '" alt="" referrerpolicy="no-referrer"></span>'
          : '<span class="xf-avatar bm"><i aria-hidden="true">' + escapeHtml(String(b.name || b.handle).slice(0, 1).toUpperCase()) + '</i></span>';
        return '<button type="button" class="xf-persona-ava' + (on ? ' on' : '') +
          '" data-xf-avatar="bm:' + escapeHtml(b.handle) + '" title="@' + escapeHtml(b.handle) + '" aria-pressed="' + on + '">' +
          chip(ava, b.name || b.handle, cached.has(String(b.handle).toLowerCase())) + '</button>';
      }).join('') +
      customVoices().map((v) => {
        const on = benchVoice.mode === 'custom' && benchVoice.id === v.id;
        return '<button type="button" class="xf-persona-ava' + (on ? ' on' : '') +
          '" data-xf-avatar="cv:' + escapeHtml(v.id) + '" title="' + escapeHtml(v.name) + '" aria-pressed="' + on + '">' +
          chip('<span class="xf-avatar xf-avatar-portrait">' + voicePortrait(v.look, 24) + '</span>', v.name, false) + '</button>';
      }).join('');
  }

  function taskButtons() {
    const labels = {
      write: '写作', polish: '润色', rewrite: '改写', translate: '翻译',
      summarize: '总结', reply: '评论回复', topics: '选题'
    };
    return C.TASKS.map((id) => '<button type="button" class="xf-task' + (id === activeTask ? ' on' : '') +
      '" data-xf-task="' + id + '" aria-pressed="' + (id === activeTask) + '">' +
      '<span class="xf-task-ic" aria-hidden="true">' + TASK_ICONS[id] + '</span><span>' + t(labels[id]) + '</span></button>').join('');
  }

  function muteMenuHtml() {
    if (!muteOpen) return '';
    const low = settings.aiSpritePeekFreq === 'low';
    return '<div class="xf-mute-menu" role="menu">' +
      '<button type="button" role="menuitem" data-xf-mute="today"><b>' + t('今日暂时不需要') + '</b><span>' + t('今天不再主动弹出，明天自动恢复') + '</span></button>' +
      '<button type="button" role="menuitem" data-xf-mute="2h"><b>' + t('2 小时内别打扰') + '</b><span>' + t('先专注刷推，2 小时后再提醒') + '</span></button>' +
      '<button type="button" role="menuitem" data-xf-mute="freq"><b>' + t(low ? '恢复正常频率' : '减少出现频率') + '</b><span>' + t(low ? '当前已调低 · 恢复后及时提醒热帖' : '每天最多 1 次，仅大爆点提醒') + '</span></button>' +
      '<div class="xf-mm-sep"></div>' +
      '<button type="button" role="menuitem" data-xf-mute="off"><b>' + t('关闭自动弹出') + '</b><span>' + t('之后仍可随时点推文旁入口') + '</span></button>' +
      '</div>';
  }


  // ---- 来源原帖富卡片（商店版 0.1.22 view.js renderRichSourceCard:4012 /
  // renderQuotedOriginCard:3965 / 回复 rail:5292-5302 / renderMediaBlock:3913，
  // styles.js:3032-3260 数值照搬；认证徽章/互动数/刷新钮为任务规格补项，
  // 原版卡本体无此三项，样式沿用原版 token，缺字段不显示不造假）----
  const SRC_VERIFIED_SVG = '<svg class="xf-src-verified" viewBox="0 0 22 22" aria-hidden="true"><path fill="#1d9bf0" d="M20.396 11c-.018-.646-.215-1.275-.57-1.816-.354-.54-.852-.972-1.438-1.246.223-.607.27-1.264.14-1.897-.131-.634-.437-1.218-.882-1.687-.47-.445-1.053-.75-1.687-.882-.633-.13-1.29-.083-1.897.14-.273-.587-.704-1.086-1.245-1.44S11.647 1.62 11 1.604c-.646.017-1.273.213-1.813.568s-.969.854-1.24 1.44c-.608-.223-1.267-.272-1.902-.14-.635.13-1.22.436-1.69.882-.445.47-.749 1.055-.878 1.688-.13.633-.08 1.29.144 1.896-.587.274-1.087.705-1.443 1.245-.356.54-.555 1.17-.574 1.817.02.647.218 1.276.574 1.817.356.54.856.972 1.443 1.245-.224.606-.274 1.263-.144 1.896.13.634.433 1.218.877 1.688.47.443 1.054.747 1.687.878.633.132 1.29.084 1.897-.136.274.586.705 1.084 1.246 1.439.54.354 1.17.551 1.816.569.647-.016 1.276-.213 1.817-.567s.972-.854 1.245-1.44c.604.239 1.266.296 1.903.164.636-.132 1.22-.447 1.68-.907.46-.46.776-1.044.908-1.681s.075-1.299-.165-1.903c.586-.274 1.084-.705 1.439-1.246.354-.54.551-1.17.569-1.816z"/><path fill="#fff" d="M9.662 14.85l-3.429-3.428 1.293-1.302 2.072 2.072 4.4-4.794 1.347 1.246z"/></svg>';
  const srcSafeUrl = (u) => /^https:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '';
  const srcTextOf = (o) => String((o && (o.translatedText || o.text)) || '');
  const srcHandleOf = (o) => String((o && (o.authorHandle || o.handle)) || '').replace(/^@+/, '').trim();
  function srcFmtCount(v) {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) return '';
    // 对齐 XGuru 0.1.24 fmtCount 向零截断一位（来源卡保留去尾零）
    const trunc1 = (unit) => (Math.floor((n + 1e-9) / (unit / 10)) / 10).toFixed(1).replace(/\.0$/, '');
    if (n >= 10000) return trunc1(10000) + t('万');
    if (n >= 1000) return trunc1(1000) + 'K';
    return String(Math.trunc(n));
  }
  function srcFmtDur(ms) {
    const val = Number(ms);
    if (!Number.isFinite(val) || val <= 0) return '';
    const totalSec = Math.max(1, Math.round(val / 1000));
    return String(Math.floor(totalSec / 60)).padStart(2, '0') + ':' + String(totalSec % 60).padStart(2, '0');
  }
  function srcMediaItems(o) {
    let items = (Array.isArray(o && o.mediaItems) ? o.mediaItems : [])
      .filter((m) => m && (srcSafeUrl(m.url) || m.type === 'video' || m.type === 'gif'));
    if (!items.length && o && srcSafeUrl(o.thumb)) {
      items = [{ url: o.thumb, type: o.hasVideo ? 'video' : 'photo', durationMs: o.videoDur }];
    }
    if (!items.length && o && (o.hasVideo || o.media === 'video')) items = [{ type: 'video', durationMs: o.videoDur }];
    return items;
  }
  function srcMediaHtml(o) {
    const items = srcMediaItems(o);
    const postUrl = srcSafeUrl(o && o.url);
    const playSvg = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>';
    if (items.length) {
      const tiles = items.map((m, i) => {
        const video = m.type === 'video' || m.type === 'gif';
        const badge = m.type === 'gif' ? 'GIF' : (srcFmtDur(m.durationMs) || t('视频'));
        const poster = srcSafeUrl(m.url)
          ? '<img src="' + escapeHtml(m.url) + '" alt="' + escapeHtml(m.alt || '') + '" loading="lazy" decoding="async" referrerpolicy="no-referrer"' + (m.h > m.w * 2 ? ' class="tall"' : '') + '>'
          : '<span class="xf-media-ph"></span>';
        const inner = video ? poster + '<span class="xf-play-btn sm">' + playSvg + '</span><span class="xf-media-badge sm">' + escapeHtml(badge) + '</span>' : poster;
        const label = (video ? t('打开原帖看视频') : t('查看大图')) + ' ' + (i + 1) + ' / ' + items.length;
        // 照片图块为 button 点开灯箱、视频图块为 a 跳原帖播放（出处：商店版
        // 0.1.26 view.js renderMediaBlock；无原帖链接的视频为 div）
        if (!video) return '<button type="button" class="xf-gallery-item" aria-label="' + escapeHtml(label) + '">' + poster + '</button>';
        return postUrl
          ? '<a class="xf-gallery-item is-video" href="' + escapeHtml(postUrl) + '" target="_blank" rel="noopener" aria-label="' + escapeHtml(label) + '">' + inner + '</a>'
          : '<div class="xf-gallery-item is-video" aria-label="' + escapeHtml(label) + '">' + inner + '</div>';
      }).join('');
      // >3 张出分页器（出处：商店版 view.js renderPhotoPager）
      const pager = items.length > 3
        ? '<div class="cp-pager"><button type="button" data-step="-1" disabled aria-label="' + escapeHtml(t('上一项')) + '">‹</button><span>1 / ' + items.length + '</span><button type="button" data-step="1" aria-label="' + escapeHtml(t('下一项')) + '">›</button></div>' : '';
      return '<div class="xf-gallery" data-post="' + escapeHtml(postUrl) + '"><div class="xf-rail">' + tiles + '</div>' + pager + '</div>';
    }
    if (o && (o.media === 'image' || o.hasImage)) return '<div class="xf-media-chip">' + escapeHtml(t('图文帖')) + '</div>';
    return '';
  }
  function srcStatsHtml(o) {
    const rows = [[t('曝光'), o && o.views], [t('点赞'), o && o.likes],
      [t('转发'), o && (o.reposts != null ? o.reposts : o.retweets)],
      [t('回复'), o && o.replies], [t('收藏'), o && o.bookmarks]]
      .map(([lb, v]) => { const c = srcFmtCount(v); return c ? '<span>' + escapeHtml(lb) + ' <b>' + c + '</b></span>' : ''; })
      .filter(Boolean);
    return rows.length ? '<div class="xf-src-stats">' + rows.join('') + '</div>' : '';
  }
  function srcAvaHtml(o, cls) {
    const handle = srcHandleOf(o);
    const name = String((o && (o.authorName || o.name)) || '').trim() || (handle ? '@' + handle : '');
    const ava = srcSafeUrl(o && (o.authorAvatar || o.avatar));
    return ava
      ? '<img class="' + cls + '" src="' + escapeHtml(ava) + '" alt="" referrerpolicy="no-referrer">'
      : '<span class="' + cls + ' fb" aria-hidden="true">' + escapeHtml((name || handle || '?').slice(0, 1).toUpperCase()) + '</span>';
  }
  function srcExpandBtn(text, threshold, lineThreshold) {
    const raw = String(text || '');
    const can = [...raw].length > threshold || raw.split('\n').length > lineThreshold;
    return can ? '<button type="button" class="xf-src-more-btn" data-xf-src-expand="1">' + escapeHtml(t(srcExpanded ? '收起' : '展开')) + '</button>' : '';
  }
  function srcQuotedHtml(q) {
    if (!q || (!srcTextOf(q) && !srcMediaItems(q).length)) return '';
    const handle = srcHandleOf(q);
    const name = String(q.authorName || q.name || '').trim() || (handle ? '@' + handle : '');
    const url = srcSafeUrl(q.url) || (/^\d+$/.test(String(q.id || q.quotedStatusId || '')) ? 'https://x.com/i/status/' + (q.id || q.quotedStatusId) : '');
    const body = '<div class="xf-q-head"><span class="xf-q-tag">' + escapeHtml(t('引用')) + '</span>' + srcAvaHtml(q, 'xf-q-ava') +
      (name ? '<span class="xf-q-name">' + escapeHtml(name) + '</span>' : '') +
      (handle ? '<span class="xf-q-handle">@' + escapeHtml(handle) + '</span>' : '') + '</div>' +
      '<div class="xf-q-body">' + (srcTextOf(q) ? '<div class="xf-q-txt">' + escapeHtml(srcTextOf(q)) + '</div>' : '') + srcMediaHtml(q) + '</div>';
    return url
      ? '<a class="xf-quote-card" href="' + escapeHtml(url) + '" target="_blank" rel="noopener noreferrer">' + body + '</a>'
      : '<div class="xf-quote-card">' + body + '</div>';
  }
  // 借势写 compact 富卡（原版 renderRichSourceCard variant=compact）
  function richSourceCard(src) {
    const s = src || {};
    const text = srcTextOf(s);
    const handle = srcHandleOf(s);
    const name = String(s.authorName || s.name || '').trim() || (handle ? '@' + handle : '');
    const ago = s.createdAt ? fmtAgo(s.createdAt) : '';
    const metaSub = [handle ? '@' + handle : '', ago].filter(Boolean).join(' · ');
    const postUrl = srcSafeUrl(s.url);
    const verified = (s.verified || s.authorVerified) ? SRC_VERIFIED_SVG : '';
    const authorRow = (name || handle || postUrl || s.isArticle)
      ? '<div class="xf-src-author"><div class="xf-src-author-l">' + ((name || handle) ? srcAvaHtml(s, 'xf-src-ava') : '') +
        '<div class="xf-src-who-meta">' + (name ? '<span class="xf-src-name">' + escapeHtml(name) + '</span>' + verified : '') +
        (metaSub ? '<span class="xf-src-handle">' + escapeHtml(metaSub) + '</span>' : '') + '</div></div>' +
        '<div class="xf-src-author-r">' + (s.isArticle ? '<span class="xf-src-art-badge">' + escapeHtml(t('长文')) + '</span>' : '') +
        (postUrl ? '<a class="xf-src-open" href="' + escapeHtml(postUrl) + '" target="_blank" rel="noopener">' + escapeHtml(t('原帖 ↗')) + '</a>' : '') + '</div></div>'
      : '';
    const textBlock = text
      ? '<div class="xf-src-copy"><div class="xf-src-body-text' + (srcExpanded ? ' is-expanded' : '') + '">' + escapeHtml(text) + '</div>' +
        srcExpandBtn(text, 60, 3) + '</div>'
      : '';
    return '<div class="xf-src-preview xf-src-card xf-src-compact">' + authorRow + textBlock +
      srcMediaHtml(s) + srcQuotedHtml(s.quoted) + srcStatsHtml(s) + '</div>';
  }
  // 写引用贴引用原帖卡（原版 renderQuotedOriginCard variant=pregen）
  function quotedOriginCard(src) {
    const q = src || {};
    const text = srcTextOf(q);
    const handle = srcHandleOf(q);
    const name = String(q.authorName || q.name || '').trim() || (handle ? '@' + handle : '');
    const url = srcSafeUrl(q.url) || (sourceCtx && srcSafeUrl(sourceCtx.quoteUrl)) || '';
    const verified = (q.verified || q.authorVerified) ? SRC_VERIFIED_SVG : '';
    const bodyText = text
      ? '<div class="xf-src-copy"><div class="xf-q-origin-txt' + (srcExpanded ? ' is-expanded' : '') + '">' + escapeHtml(text) + '</div>' +
        srcExpandBtn(text, 95, 4) + '</div>'
      : '<div class="xf-q-origin-empty">' + escapeHtml(t('已识别引用原帖，点击「生成引用贴」即可开始')) + '</div>';
    return '<div class="xf-quote-origin-card"><div class="xf-q-origin-head"><div class="xf-q-origin-l">' +
      '<span class="xf-q-tag is-origin">' + escapeHtml(t('引用原帖')) + '</span>' +
      ((name || handle) ? srcAvaHtml(q, 'xf-q-ava') : '') +
      (name ? '<span class="xf-q-name">' + escapeHtml(name) + '</span>' + verified : '') +
      (handle ? '<span class="xf-q-handle">@' + escapeHtml(handle) + '</span>' : '') +
      (q.isArticle ? '<span class="xf-src-art-badge">' + escapeHtml(t('长文')) + '</span>' : '') + '</div>' +
      (url ? '<a class="xf-src-open" href="' + escapeHtml(url) + '" target="_blank" rel="noopener">' + escapeHtml(t('原帖 ↗')) + '</a>' : '') +
      '</div><div class="xf-q-origin-body"><div class="xf-q-origin-main">' + bodyText + '</div>' +
      srcMediaHtml(q) + '</div>' + srcStatsHtml(q) + '</div>';
  }
  // 回复模式父帖 rail（原版 view.js:5292-5302）
  function replyRailHtml(src) {
    const list = Array.isArray(src && src.threadContext) ? src.threadContext : [];
    const parent = list.length ? list[0] : null;
    const parentText = parent ? srcTextOf(parent) : '';
    const srcText = srcTextOf(src);
    if (parent && parentText) {
      const ph = srcHandleOf(parent);
      const label = ph ? t('原帖 @') + ph + '：' : t('原帖：');
      return '<div class="xf-src-preview xf-src-with-parent">' +
        '<div class="xf-src-node xf-src-parent" title="' + escapeHtml(parentText) + '">' +
        '<div class="xf-src-rail" aria-hidden="true"><span class="xf-src-dot"></span>' + (srcText ? '<span class="xf-src-line"></span>' : '') + '</div>' +
        '<div class="xf-src-body"><span class="xf-src-who">' + escapeHtml(label) + '</span><span class="xf-src-txt">' + escapeHtml(parentText) + '</span></div></div>' +
        (srcText ? '<div class="xf-src-node xf-src-reply"><div class="xf-src-rail" aria-hidden="true"><span class="xf-src-dot on"></span></div>' +
          '<div class="xf-src-body"><span class="xf-src-txt">' + escapeHtml(srcText) + '</span></div></div>' : '') +
        '</div>';
    }
    if (srcText) return '<div class="xf-src-preview"><div class="xf-src-clamp">' + escapeHtml(srcText) + '</div></div>';
    return '';
  }
  function hasRichSource(src) {
    return Boolean(src && (srcHandleOf(src) || src.authorName || srcMediaItems(src).length ||
      src.quoted || srcSafeUrl(src.url) || src.isArticle || src.createdAt));
  }
  // 来源区同步：有结构化来源走富卡/引用卡/rail；无来源保留单行预填提示
  function syncSourceCard(fallbackText) {
    const bar = $('xfSource'), card = $('xfSourceCard'), line = $('xfSourceText');
    if (!bar || !card || !line) return;
    const src = sourceCtx && sourceCtx.source;
    let html = '';
    if (src && (srcTextOf(src) || hasRichSource(src))) {
      if (activeTask === 'reply') html = replyRailHtml(src);
      else if (isQuoteMode()) html = quotedOriginCard(src);
      else if (hasRichSource(src)) html = richSourceCard(src);
      else html = '<div class="xf-src-preview"><div class="xf-src-clamp">' + escapeHtml(srcTextOf(src)) + '</div></div>';
    }
    if (html) {
      card.innerHTML = html; card.hidden = false;
      line.hidden = true; line.textContent = '';
      bar.hidden = false; bar.classList.add('has-card');
      return;
    }
    card.innerHTML = ''; card.hidden = true;
    bar.classList.remove('has-card');
    if (fallbackText != null) {
      line.textContent = fallbackText;
      line.title = fallbackText;
    }
    line.hidden = !line.textContent;
    bar.hidden = !line.textContent;
  }


  /* 草稿多图（对齐 XGuru 0.1.24 copilot.js/view.js renderPhotoRail/main.js
   * draftMediaAction）：候选为来源帖原图（咱们无找图/生图通道，不自创入口；
   * 生成图经 addGeneratedDraftPhoto 接入并自动选中，满 4 提示）。
   * 有已选图隐藏一键发布、禁自动发布（原版 copilot-fill/publish 守卫）。 */
  const DP = () => (G.XAM && G.XAM.DraftPhotoCore) || null;
  let draftMedia = { photos: [], pictures: [], picture: null };
  let draftMediaKey = '';
  function rebuildDraftPhotos() {
    const src = sourceCtx && sourceCtx.source;
    const key = src ? String(src.id || src.url || '') + '|' + srcMediaItems(src).map((m) => m.url || '').join(',') : '';
    if (key === draftMediaKey) return;
    draftMediaKey = key;
    const photos = src ? srcMediaItems(src)
      .filter((m) => m.type !== 'video' && m.type !== 'gif' && srcSafeUrl(m.url))
      .map((m) => ({ url: m.url, kind: 'orig', sourceUrl: srcSafeUrl(src.url) || '' })) : [];
    draftMedia = { photos, pictures: [], picture: null };
  }
  function selectedPhotos() {
    const core = DP();
    return core ? core.selectedDraftPhotos(draftMedia) : [];
  }
  const PHOTO_CHECK_SVG = '<svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.2 6.3 4.8 8.9 9.8 3.4"/></svg>';
  function renderPhotoRail() {
    const box = $('xfPhotoRail');
    if (!box) return;
    rebuildDraftPhotos();
    const photos = draftMedia.photos;
    if (!photos.length) { box.hidden = true; box.innerHTML = ''; return; }
    const core = DP();
    const selected = selectedPhotos();
    const atLimit = selected.length >= (core ? core.MAX_DRAFT_PHOTOS : 4);
    box.hidden = false;
    box.style.setProperty('--photo-peek', photos.length >= 4 ? '32px' : '0px');
    const tiles = photos.map((p, i) => {
      const on = selected.indexOf(p) >= 0;
      const limit = !on && atLimit;
      // 图块 button 点开灯箱（出处：商店版 0.1.26 view.js renderPhotoRail
      // button.cp-gallery-item[data-post][data-name]；咱们照片无 file，
      // data-name 取 p.file.name 或 URL 文件名，灯箱据此出下载钮）
      const dlName = (p.file && p.file.name) || String(p.url || '').split(/[?#]/)[0].split('/').pop() || '';
      return '<div class="cp-photo-candidate"><button type="button" class="cp-gallery-item" data-post="' + escapeHtml(p.sourceUrl || '') + '"' +
        (/\.(?:jpe?g|png|webp|gif)$/i.test(dlName) ? ' data-name="' + escapeHtml(dlName) + '"' : '') +
        ' aria-label="' + escapeHtml(t('放大查看') + ' ' + (i + 1)) + '">' +
        '<img src="' + escapeHtml(p.url) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">' +
        '<span class="cp-photo-tag">' + escapeHtml(t(p.kind === 'ai' ? 'AI' : '原图')) + '</span></button>' +
        '<button type="button" class="cp-photo-pick" data-xf-photo-pick="' + i + '" aria-pressed="' + on + '"' +
        ' aria-label="' + escapeHtml(t('勾选图片') + ' ' + (i + 1)) + '"' +
        (limit ? ' data-limit="1" title="' + escapeHtml(t('最多选 4 张')) + '"' : '') + '>' +
        (on ? PHOTO_CHECK_SVG : '') + '</button></div>';
    }).join('');
    let actions = '';
    if (selected.length) {
      const last = selected[selected.length - 1];
      actions = '<div class="cp-photo-actions"><span class="cp-photo-count">' +
        escapeHtml(t('已选') + ' ' + selected.length + '/4') + '</span>' +
        (last && last.sourceUrl
          ? '<a class="cp-photo-src" href="' + escapeHtml(last.sourceUrl) + '" target="_blank" rel="noopener">' + escapeHtml(t('查看原帖')) + ' ↗</a>' : '') +
        (selected.length === 1 && selected[0].kind === 'ai'
          ? '<span class="cp-photo-ai">' + escapeHtml(t('AI 配图')) + '</span>' : '') +
        (selected.length > 1
          ? '<button type="button" class="cp-photo-end" data-xf-photo-clear="1">' + escapeHtml(t('取消全选')) + '</button>'
          : '<span class="cp-photo-end"><a class="cp-photo-dl" href="' + escapeHtml(selected[0].url) + '" download target="_blank" rel="noopener">' + escapeHtml(t('下载')) + '</a>' +
            '<button type="button" class="cp-photo-rm" data-xf-photo-remove="' + photos.indexOf(selected[0]) + '">' + escapeHtml(t('移除')) + '</button></span>') +
        '</div>';
    }
    box.innerHTML = '<div class="cp-gallery cp-choices"><div class="cp-rail">' + tiles + '</div>' + actions + '</div>';
    box.querySelectorAll('[data-xf-photo-pick]').forEach((b) => b.addEventListener('click', () => {
      const core2 = DP();
      if (!core2) return;
      const res = core2.changeDraftPhoto(draftMedia, 'select', Number(b.getAttribute('data-xf-photo-pick')));
      if (res.limitReached) setStatus(t('一条 X 帖子最多附 4 张图片。'), true);
      renderPhotoRail(); syncFoot();
    }));
    const clear = box.querySelector('[data-xf-photo-clear]');
    if (clear) clear.addEventListener('click', () => {
      const core2 = DP(); if (core2) core2.changeDraftPhoto(draftMedia, 'clear');
      renderPhotoRail(); syncFoot();
    });
    const rm = box.querySelector('[data-xf-photo-remove]');
    if (rm) rm.addEventListener('click', () => {
      const core2 = DP(); if (core2) core2.changeDraftPhoto(draftMedia, 'remove', Number(rm.getAttribute('data-xf-photo-remove')));
      renderPhotoRail(); syncFoot();
    });
  }
  /* gallery 灯箱 + 悬浮预览 + 分页器（照搬商店版 0.1.26
   * src/content/gallery.js bindGallery/showImage/preview，类名适配：
   * cp-gallery→xf-gallery/cp-gallery、cp-rail→xf-rail/cp-rail、
   * cp-gallery-item→xf-gallery-item/cp-gallery-item、cp-bubble→xfPanel；
   * 灯箱/预览挂面板而非图库容器，避开来源卡 overflow:hidden 裁切，
   * 数值与交互不变）。视频图块为 a 跳原帖、不进灯箱（原版同口径，
   * 灯箱内切到视频项时工具栏文案切「打开原帖播放 ↗」）。 */
  const GAL_TILE = '.xf-gallery-item, .cp-gallery-item';
  const GAL_RAIL = '.xf-rail, .cp-rail';
  function galleryTiles(item) {
    const rail = item.closest(GAL_RAIL);
    return rail ? Array.from(rail.querySelectorAll(GAL_TILE)) : [item];
  }
  function showGalleryImage(item) {
    const gallery = item.closest('.xf-gallery, .cp-gallery');
    const tiles = galleryTiles(item);
    let index = tiles.indexOf(item);
    const dialog = document.createElement('dialog');
    dialog.className = 'cp-lightbox';
    dialog.setAttribute('aria-label', t('原图预览'));
    dialog.innerHTML =
      '<div class="cp-light-toolbar">' +
        '<a target="_blank" rel="noopener">' + escapeHtml(t('查看原帖')) + ' ↗</a>' +
        '<a hidden data-download target="_blank" rel="noopener">' + escapeHtml(t('下载')) + '</a>' +
        '<button type="button" data-close autofocus aria-label="' + escapeHtml(t('关闭')) + '">✕</button>' +
      '</div>' +
      '<div class="cp-light-stage"><img alt="" referrerpolicy="no-referrer"><span></span></div>' +
      '<div class="cp-light-nav">' +
        '<button type="button" data-step="-1" aria-label="' + escapeHtml(t('上一项')) + '">‹</button>' +
        '<output></output>' +
        '<button type="button" data-step="1" aria-label="' + escapeHtml(t('下一项')) + '">›</button>' +
      '</div>';
    const stage = dialog.querySelector('.cp-light-stage');
    const image = stage.querySelector('img');
    const note = stage.querySelector('span');
    const link = dialog.querySelector('a');
    const download = dialog.querySelector('[data-download]');
    function select(next) {
      if (!tiles[next]) return;
      index = next;
      const tile = tiles[index];
      const thumb = tile.querySelector('img');
      stage.classList.remove('detail');
      stage.scrollTop = stage.scrollLeft = 0;
      image.hidden = !thumb;
      image.alt = (thumb && thumb.alt) || '';
      if (thumb) image.src = thumb.src;
      const post = tile.dataset.post || (gallery && gallery.dataset.post);
      link.hidden = !post;
      if (post) link.href = post;
      download.hidden = !tile.dataset.name || !thumb;
      if (!download.hidden) {
        download.href = thumb.src;
        download.download = tile.dataset.name;
      }
      const badge = tile.querySelector('.xf-media-badge, .cp-media-badge');
      note.textContent = badge ? badge.textContent : '';
      link.textContent = (tile.classList.contains('is-video') ? t('打开原帖播放') : t('查看原帖')) + ' ↗';
      dialog.querySelector('output').textContent = (index + 1) + ' / ' + tiles.length;
      dialog.querySelector('[data-step="-1"]').disabled = index === 0;
      dialog.querySelector('[data-step="1"]').disabled = index === tiles.length - 1;
    }
    image.onerror = () => {
      image.hidden = true;
      note.textContent = t('图片未能加载');
    };
    dialog.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const el = ev.target;
      if (el === dialog || el === stage || (el.closest && el.closest('[data-close]'))) dialog.close();
      else if (el === image) stage.classList.toggle('detail');
      else if (el.dataset && el.dataset.step) select(index + Number(el.dataset.step));
    });
    dialog.addEventListener('keydown', (ev) => {
      ev.stopPropagation();
      if (ev.isComposing || ev.keyCode === 229) return;
      if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
        ev.preventDefault();
        select(index + (ev.key === 'ArrowRight' ? 1 : -1));
      }
    });
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    ($('xfPanel') || gallery || document.body).appendChild(dialog);
    select(index);
    dialog.showModal();
  }
  function galleryPreview(item) {
    const thumb = item.querySelector('img');
    const panel = $('xfPanel');
    if (!thumb || !item.isConnected || !panel) return null;
    const r = panel.getBoundingClientRect();
    const left = r.left - 24;
    const right = window.innerWidth - r.right - 24;
    const onLeft = left >= 260 || left >= right;
    const width = Math.min(440, onLeft ? left : right);
    const choicesRail = item.closest('.cp-choices') ? (item.closest(GAL_RAIL) || item) : null;
    let height;
    let top;
    let alignItems;
    if (choicesRail) {
      const rr = choicesRail.getBoundingClientRect();
      const bottom = Math.min(window.innerHeight - 12, Math.max(rr.bottom, Math.min(window.innerHeight - 12, 132)));
      height = Math.min(640, bottom - 12);
      top = bottom - height;
      alignItems = 'flex-end';
    } else {
      height = Math.min(640, window.innerHeight - 24);
      top = Math.max(12, Math.min(window.innerHeight - height - 12, r.top + (r.height - height) / 2));
      alignItems = 'center';
    }
    if (width < 150 || height < 120) return null;
    const box = document.createElement('div');
    box.className = 'cp-hover-preview';
    box.setAttribute('aria-hidden', 'true');
    Object.assign(box.style, { left: (onLeft ? r.left - width - 12 : r.right + 12) + 'px',
      top: top + 'px', width: width + 'px', height: height + 'px',
      justifyContent: onLeft ? 'end' : 'start', alignItems });
    const img = new Image();
    img.src = thumb.src;
    img.referrerPolicy = 'no-referrer';
    img.style.maxHeight = height + 'px';
    img.onerror = () => box.remove();
    const count = document.createElement('span');
    const tiles = galleryTiles(item);
    count.textContent = (tiles.indexOf(item) + 1) + ' / ' + tiles.length;
    const frame = document.createElement('div');
    frame.append(img, count);
    box.append(frame);
    panel.appendChild(box);
    return box;
  }
  function bindGallery() {
    if (!root || root.__xfGalleryBound) return;
    root.__xfGalleryBound = true;
    let timer = 0, hover = null;
    function hide() {
      clearTimeout(timer);
      if (hover) hover.remove();
      hover = null;
    }
    root.addEventListener('load', (ev) => {
      const img = ev.target;
      if (img.matches && img.matches(GAL_TILE.split(', ').map((c) => c + ' img').join(', ')) &&
        img.naturalHeight > 2 * img.naturalWidth) img.classList.add('tall');
    }, true);
    root.addEventListener('pointerover', (ev) => {
      const tile = ev.target.closest && ev.target.closest(GAL_TILE);
      if (!tile || ev.pointerType !== 'mouse' || tile.contains(ev.relatedTarget)) return;
      hide();
      timer = setTimeout(() => { hover = galleryPreview(tile); }, 200);
    });
    root.addEventListener('pointerout', (ev) => {
      const tile = ev.target.closest && ev.target.closest(GAL_TILE);
      if (tile && !tile.contains(ev.relatedTarget)) hide();
    });
    root.addEventListener('scroll', (ev) => {
      hide();
      const rail = ev.target;
      if (!rail.matches || !rail.matches(GAL_RAIL)) return;
      const pager = rail.nextElementSibling;
      if (!pager || !pager.matches('.cp-pager') || rail.children.length < 2) return;
      const end = rail.scrollLeft >= rail.scrollWidth - rail.clientWidth - 1;
      const step = rail.children[1].offsetLeft - rail.children[0].offsetLeft;
      if (!step) return;
      const index = end ? rail.childElementCount : 1 + Math.round(rail.scrollLeft / step);
      pager.querySelector('span').textContent = index + ' / ' + rail.childElementCount;
      pager.firstElementChild.disabled = rail.scrollLeft < 1;
      pager.lastElementChild.disabled = end;
    }, true);
    root.addEventListener('click', (ev) => {
      const tile = ev.target.closest && ev.target.closest(GAL_TILE);
      const step = ev.target.closest && ev.target.closest('.cp-pager button');
      if (!tile && !step) return;
      // 草稿图勾选钮在图块外（原版同结构），不拦截
      if (ev.target.closest && ev.target.closest('.cp-photo-pick')) return;
      hide();
      if (step) {
        ev.stopImmediatePropagation();
        const rail = step.closest('.xf-gallery, .cp-gallery').querySelector(GAL_RAIL);
        if (rail && rail.children.length > 1) {
          rail.scrollLeft += Number(step.dataset.step) * (rail.children[1].offsetLeft - rail.children[0].offsetLeft);
        }
      } else if (tile.matches('button')) {
        // 引用卡整体为 a 时也不跳走（原版 button 图块同口径）
        ev.preventDefault();
        ev.stopImmediatePropagation();
        showGalleryImage(tile);
      }
    }, true);
  }
  async function readDraftPhotoFile(item) {
    if (item.file) return item.file;
    const core = DP();
    const ac = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => { try { ac && ac.abort(); } catch (e) {} }, 6500);
    try {
      const res = await fetch(item.url, { credentials: 'omit', redirect: 'error', signal: ac && ac.signal });
      if (!res.ok) return null;
      const len = Number(res.headers.get('content-length')) || 0;
      if (len > 9000000) return null;
      const blob = await res.blob();
      if (blob.size > 9000000) return null;
      const type = blob.type || '';
      if (!/^image\/(jpeg|png|webp)$/.test(type)) return null;
      const ext = type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg';
      const name = core ? core.nextDraftPhotoName(ext) : 'X-Helper-1.' + ext;
      item.file = new File([blob], name, { type });
      return item.file;
    } catch (e) { return null; } finally { clearTimeout(timer); }
  }
  async function attachSelectedPhotos(ed) {
    const selected = selectedPhotos();
    if (!selected.length || !ed) return true;
    const files = [];
    for (const item of selected) {
      const f = await readDraftPhotoFile(item);
      if (f) files.push(f);
    }
    if (!files.length) { setStatus(t('图片读取失败，请手动添加图片'), true); return false; }
    const scope = ed.closest('[role="dialog"], dialog, article') || document;
    const input = scope.querySelector('[data-testid="fileInput"]')
      || scope.querySelector('input[type="file"][accept*="image"]')
      || scope.querySelector('input[type="file"]')
      || document.querySelector('[data-testid="fileInput"]');
    if (!input) { setStatus(t('没找到图片上传入口，请手动添加图片'), true); return false; }
    try {
      const dt = new DataTransfer();
      files.forEach((f) => dt.items.add(f));
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      input.dispatchEvent(new Event('input', { bubbles: true }));
    } catch (e) { setStatus(t('图片填入失败，请手动添加图片'), true); return false; }
    const core = DP();
    const timeoutMs = core ? core.shareMediaTimeoutMs(files.length) : Math.max(12000, files.length * 6000);
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const previews = scope.querySelectorAll('[data-testid="attachments"] img, [data-testid="tweetPhoto"] img, [data-testid="removeMedia"]');
      const uploading = scope.querySelector('[role="progressbar"]');
      if (previews.length >= files.length && !uploading) return true;
      await new Promise((r) => setTimeout(r, 300));
    }
    setStatus(t('图片上传等待超时，请确认图片已添加'), true);
    return false;
  }
  try {
    G.XAM = G.XAM || {};
    G.XAM.draftPhotos = {
      addGenerated(item) {
        const core = DP();
        if (!core || !item) return null;
        const res = core.addGeneratedDraftPhoto(draftMedia, item);
        if (res.limitReached) setStatus(t('已生成配图；当前已选满 4 张，可取消 1 张后再勾选。'), true);
        renderPhotoRail(); syncFoot();
        return res;
      },
      selected: selectedPhotos,
    };
  } catch (e) {}

  /* Copilot AI 条（对齐 XGuru 0.1.24 view.js renderCopilotAiBar）：
   * Grok 本周剩 N%（≤15 红 is-low、≤30 黄 is-warn）/ 自定义模型名，
   * 点击进 AI 设置。Pro 引擎咱们显示自定义口径（全免费 BYOK，无 Pro 额度）。 */
  let aiBarQuota = null;
  let aiBarBusy = false;
  let aiCfgModel = '';
  function renderAiBar() {
    const bar = $('xfAiBar');
    if (!bar) return;
    const B = G.XAM && G.XAM.AiBrain;
    const mode = B && B.resolveEngine ? B.resolveEngine(settings || {}) : (settings.aiEngineMode || 'custom');
    const grokIc = '<span class="cp-ai-ic"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M8.5 15.5l7-7"/></svg></span>';
    const sparkIc = '<span class="cp-ai-ic"><svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true"><path d="M12 2l1.9 6.6L20.5 10l-6.6 1.9L12 18.5l-1.9-6.6L3.5 10l6.6-1.4z"/></svg></span>';
    let idHtml = '';
    let quotaHtml = '';
    if (mode === 'grok') {
      idHtml = grokIc + '<span class="cp-ai-name">X Grok</span>';
      const m = B && B.grokQuotaModel ? B.grokQuotaModel(aiBarQuota, Date.now()) : null;
      if (aiBarBusy) quotaHtml = '<span class="cp-ai-quota">' + escapeHtml(t('读取额度…')) + '</span>';
      else if (m && m.remainingPct != null && !m.stale) {
        const cls = m.remainingPct <= 15 ? ' is-low' : m.remainingPct <= 30 ? ' is-warn' : '';
        quotaHtml = '<span class="cp-ai-quota' + cls + '">' + escapeHtml(t('本周剩') + ' ' + m.remainingPct + '%') + '</span>';
      } else quotaHtml = '<span class="cp-ai-quota">' + escapeHtml(t('免费额度')) + '</span>';
    } else {
      idHtml = sparkIc + '<span class="cp-ai-name">' + escapeHtml(t('自定义 AI')) + '</span>';
      quotaHtml = '<span class="cp-ai-quota">' + escapeHtml(aiCfgModel || t('自定义接口')) + '</span>';
    }
    bar.innerHTML = '<span class="cp-ai-id">' + idHtml + '</span>' + quotaHtml +
      '<span class="cp-ai-act">' + escapeHtml(t('切换')) + ' ›</span>';
    bar.title = t('查看额度与切换 AI 模型');
    bar.setAttribute('aria-label', t('查看额度与切换 AI 模型'));
  }
  function refreshAiBar() {
    try {
      chrome.storage.local.get(['xam_settings_v1', 'xam_ai_cfg_v1'], (r) => {
        if (r && r.xam_settings_v1) settings = Object.assign({}, settings, r.xam_settings_v1);
        aiCfgModel = String((r && r.xam_ai_cfg_v1 && r.xam_ai_cfg_v1.model) || '');
        renderAiBar();
        const B = G.XAM && G.XAM.AiBrain;
        const mode = B && B.resolveEngine ? B.resolveEngine(settings || {}) : '';
        if (mode === 'grok' && B.readGrokQuota) {
          aiBarBusy = true; renderAiBar();
          B.readGrokQuota().then((q) => { aiBarQuota = q; }).catch(() => {})
            .then(() => { aiBarBusy = false; renderAiBar(); });
        }
      });
    } catch (e) { renderAiBar(); }
  }

  function markup() {
    // 写作面板全量对齐商店版 0.1.22 view.js renderCopilotBubble 结构：
    // 标题槽（不滚）+ 内容区（滚）+ 底槽（不滚）；生成前底栏与生成中/后
    // foot-stack 两态。功能 ID 保留，任务类型/复制/存草稿为自有功能保留。
    const muteBtn = '<div class="xf-mute-wrap"><button type="button" class="xf-mute' + (muteOpen ? ' open' : '') + '" id="xfMuteToggle" aria-haspopup="menu" aria-expanded="' + muteOpen + '">' +
      '<span class="xf-bell-ic" aria-hidden="true">' + BELL_OFF_SVG + '</span>' + t('今日免打扰') + '<span class="xf-mute-chev" aria-hidden="true">▾</span></button>' + muteMenuHtml() + '</div>';
    return '<button type="button" class="xf-peek" id="xfPeek" aria-haspopup="dialog" aria-expanded="false" aria-controls="xfPanel" aria-label="' + t('打开 AI 小精灵') + '" hidden>' +
      '<span class="xf-peek-sprite">' + C.SPRITE_SVG + '</span></button>' +
      '<button type="button" class="xf-quote" id="xfQuote" hidden></button>' +
      '<section class="xf-panel" id="xfPanel" role="dialog" aria-modal="true" aria-label="' + t('蓝V小精灵草稿建议') + '" hidden>' +
      '<div class="xf-cast-card" id="xfCastCard" aria-hidden="true" hidden><span class="xf-cc-inner"><span class="xf-cc-spark">✦</span>' +
      '<span class="xf-cc-badge">' + t('分身') + '</span>' +
      '<span class="xf-cc-ava-ring"><span class="xf-cc-ava" id="xfCastAva"></span></span>' +
      '<span class="xf-cc-name" id="xfCastName"></span>' +
      '<span class="xf-cc-foil"></span></span></div>' +
      '<div class="xf-mascot" id="xfMascot" aria-hidden="true"><span class="xf-mascot-cloud">' + C.SPRITE_SVG + '</span>' +
      '<span class="xf-work" id="xfWork" hidden></span></div>' +
      '<div class="xf-card">' +
      '<div class="xf-slot-title"><div class="xf-top"><b id="xfHeadline">' + t('主人想写什么？填个选题，小精灵来起草：') + '</b>' +
      '<button type="button" class="xf-close" id="xfClose" title="' + t('关闭') + '" aria-label="' + t('关闭 AI 小精灵') + '">✕</button></div></div>' +
      '<div class="xf-content">' +
      '<div class="xf-source" id="xfSource" hidden><div class="xf-source-card" id="xfSourceCard" hidden></div><span class="xf-source-txt" id="xfSourceText"></span>' +
      '<button type="button" class="xf-source-refresh" id="xfReadShort" title="' + t('刷新') + '">' + t('刷新') + '</button></div>' +
      '<div class="xf-persona-head"><span>' + t('写作分身') + '</span>' +
      '<button type="button" id="xfNewVoice">＋ ' + t('新建分身') + '</button>' +
      '<button type="button" id="xfTempBench">+ ' + t('参考 @账号') + '</button></div>' +
      '<div class="xf-quick-bench" id="xfQuickBench" hidden><div class="xf-qv-row"><input id="xfQuickHandle" maxlength="60" placeholder="' + t('输入 @账号') + '">' +
      '<button type="button" class="xf-chip-xs pri" id="xfQuickTemp">' + t('仅本次参考') + '</button>' +
      '<button type="button" class="xf-chip-xs" id="xfQuickAdd">' + t('保存为分身') + '</button></div>' +
      '<div class="xf-qv-author" id="xfQuickAuthor" hidden></div>' +
      '<div class="xf-qv-hint">' + t('保存为分身会同时加入对标库。') + '</div>' +
      '<div class="xf-qv-err" id="xfQuickErr" hidden></div></div>' +
      '<div class="xf-persona-list" id="xfPersonaList">' + personaAvatars() + '</div>' +
      '<div class="xf-bench-info" id="xfBenchInfo" hidden></div>' +
      '<div class="xf-styles" id="xfStyles">' + styleButtons() + '</div>' +
      '<div class="xf-pending" id="xfPending" hidden><span id="xfPendingText"></span>' +
      '<button type="button" id="xfPendingRegen">' + t('重新生成') + '</button></div>' +
      '<div class="xf-input-wrap xf-topic"><div class="xf-idea-head"><span class="xf-idea-lbl">' + t('创作选题') + '</span><span class="xf-idea-opt req">' + t('必填') + '</span>' +
      '<button type="button" class="xf-clear" id="xfTopicClear" hidden>' + t('清空') + '</button></div>' +
      '<textarea id="xfInput" rows="1" maxlength="120" placeholder="' + t('输入你想写的主题，如：GPT-6.3 发布、新产品上线') + '"></textarea></div>' +
      '<label class="xf-input-wrap xf-lang-wrap" id="xfLangRow" hidden><span>' + t('目标语言') + '</span>' +
      '<select id="xfLang"><option value="zh">简体中文</option><option value="en">English</option><option value="ja">日本語</option></select></label>' +
      '<div class="xf-direction"><div class="xf-idea-head"><span class="xf-idea-lbl" id="xfDirectionLabel">' + t('创作思路方向') + '</span><span class="xf-idea-opt">' + t('选填') + '</span>' +
      '<button type="button" class="xf-clear" id="xfDirectionClear" hidden>' + t('清空') + '</button></div>' +
      '<textarea id="xfDirection" rows="3" maxlength="500" placeholder="' + t('补充切入角度、亲身经历或重点观点；留空则按默认直接生成 3 个版本...') + '"></textarea></div>' +
      '<button type="button" class="xf-persona-bar' + (personaOpen ? ' open' : '') + '" id="xfPersonaToggle" aria-expanded="' + personaOpen + '">' +
      '<span class="xf-persona-label">' + t('写作偏好') + '</span><span class="xf-persona-badge" id="xfPersonaBadge">' + t('默认') + '</span>' +
      '<span class="xf-persona-act">' + t(personaOpen ? '收起 ▴' : '配置 ▾') + '</span></button>' +
      '<div class="xf-persona-drawer" id="xfPersonaDrawer"' + (personaOpen ? '' : ' hidden') + '>' +
      '<div class="xf-persona-hint" id="xfPersonaHint"></div>' +
      '<textarea id="xfPersona" rows="4" maxlength="2500" placeholder="' + t('写给谁看？喜欢什么口吻？有哪些表达要避免？') + '"></textarea>' +
      '<div class="xf-persona-foot"><span class="xf-persona-count" id="xfPersonaCount"></span>' +
      '<button type="button" class="xf-clear" id="xfPersonaClear">' + t('清空') + '</button>' +
      '<span class="xf-persona-foot-r"><button type="button" class="xf-chip-xs" id="xfPersonaSave">' + t('仅保存') + '</button>' +
      '<button type="button" class="xf-chip-xs pri" id="xfPersonaApply">' + t('保存并重写') + '</button></span></div>' +
      '<div class="xf-engine-row" aria-hidden="true"><span>' + (C.ENGINE_MASCOT_SVGS.grok || '') + '</span><span>' + (C.ENGINE_MASCOT_SVGS.pro || '') + '</span><span>' + (C.ENGINE_MASCOT_SVGS.custom || '') + '</span><span class="xf-mini">' + (C.MASCOT_MINI_SVG || '') + '</span></div>' +
      '<div class="xf-sub-label">' + t('任务类型') + '<span>' + t('结果只写回草稿') + '</span></div>' +
      '<div class="xf-tasks" id="xfTasks">' + taskButtons() + '</div></div>' +
      '<button type="button" class="cp-ai-bar" id="xfAiBar" data-act="copilot-open-ai-settings"></button>' +
      '<div class="xf-main"><div id="xfPhotoRail" hidden></div><div class="xf-empty" id="xfEmpty" hidden>' + t('写好原文，点生成，小精灵会给出 3 个方向') + '</div>' +
      '<div class="xf-loading" id="xfLoading" hidden><canvas class="xf-ld-waves" id="xfLdWaves" aria-hidden="true"></canvas>' +
      '<div class="xf-ld-edge-blur" aria-hidden="true"><div class="xf-ld-edge"></div></div>' +
      '<div class="xf-ld-edge xf-ld-edge-crisp" aria-hidden="true"></div>' +
      '<div class="xf-ld-copy"><span class="xf-spin" aria-hidden="true"></span><span id="xfLoadingText">' + t('正在生成草稿…') + '</span></div></div>' +
      '<div class="xf-breakdown" id="xfBreakdown" hidden></div>' +
      '<div class="xf-carousel" id="xfDrafts" hidden></div>' +
      '<div class="xf-carousel-meta" id="xfDots" hidden></div>' +
      '<textarea id="xfOutput" hidden></textarea></div>' +
      '<p class="xf-status" id="xfStatus" role="status" aria-live="polite"></p>' +
      '</div>' +
      '<div class="xf-slot-foot">' +
      '<div class="xf-foot" id="xfFootPre">' + muteBtn +
      '<button type="button" class="xf-primary" id="xfRun" disabled>✨ ' + t('开始写稿') + '</button></div>' +
      '<div class="xf-foot-stack" id="xfFootStack" hidden>' +
      '<div class="xf-foot-pri"><button type="button" class="xf-btn-sec" id="xfFill">' + t('填入到 X') + '</button>' +
      '<button type="button" class="xf-btn-pri" id="xfPublish">' + t('一键 X 发布') + '</button></div>' +
      '<div class="xf-foot-sub"><span class="xf-foot-sub-l" id="xfMuteSlot"></span>' +
      '<span class="xf-foot-sub-r"><button type="button" class="xf-mute-act" id="xfCopy">' + t('复制选中') + '</button>' +
      '<button type="button" class="xf-mute-act" id="xfSaveDraft">' + t('存草稿箱') + '</button>' +
      '<button type="button" class="xf-mute-act" id="xfRegen">' + t('换个角度') + '</button></span></div></div>' +
      '</div>' +
      '<div class="xf-voice-editor" id="xfVoiceEditor" hidden role="dialog" aria-modal="true" aria-label="' + t('新建分身') + '">' +
      '<div class="xf-ve-card"><div class="xf-ve-head"><b>' + t('新建分身') + '</b>' +
      '<button type="button" class="xf-close xf-ve-close" id="xfVeClose" aria-label="' + t('关闭') + '">✕</button></div>' +
      '<div class="xf-ve-preview" id="xfVePreview"></div>' +
      '<label class="xf-ve-lbl">' + t('分身名称') + '</label>' +
      '<input id="xfVeName" maxlength="24" placeholder="' + t('例如，产品测评达人') + '">' +
      '<div class="xf-ve-err" id="xfVeErr" hidden></div>' +
      '<div class="xf-ve-lbl">' + t('精灵形象') + '</div><div class="xf-ve-shapes" id="xfVeShapes"></div>' +
      '<div class="xf-ve-lbl">' + t('颜色') + '</div><div class="xf-ve-colors" id="xfVeColors"></div>' +
      '<div class="xf-ve-foot"><button type="button" class="xf-chip-xs" id="xfVeCancel">' + t('取消') + '</button>' +
      '<button type="button" class="xf-chip-xs pri" id="xfVeCreate" disabled>' + t('创建并设置偏好') + '</button></div>' +
      '</div></div>' +
      '</div></section>';
  }

  function ensureRoot() {
    if ($('xam-ai-sprite-root')) return $('xam-ai-sprite-root');
    const el = document.createElement('div');
    el.id = 'xam-ai-sprite-root';
    el.className = 'xf-root'; el.setAttribute('data-xam-owned','1');
    el.innerHTML = markup();
    (document.body || document.documentElement).appendChild(el);
    root = el;
    $('xfPersona').value = currentPersona();
    $('xfDirection').value = state.direction || '';
    bind();
    updateVisibility();
    startEntryWatch();
    syncEntry();
    return el;
  }

  function setStatus(msg, isError, res) {
    const el = $('xfStatus');
    if (!el) return;
    el.textContent = msg || '';
    // Grok 需 warmup：状态区给「打开一次 Grok」直达链接（签名捕获后即可用）
    if (res && res.needWarmup) {
      const a = document.createElement('a');
      a.href = 'https://x.com/i/grok';
      a.target = '_blank'; a.rel = 'noopener noreferrer';
      a.textContent = ' ' + L3('打开一次 Grok', 'Open Grok once', 'Grok を一度開く');
      a.style.cssText = 'color:inherit;text-decoration:underline;font-weight:700';
      el.appendChild(a);
    }
    el.className = 'xf-status' + (isError ? ' is-error' : '');
  }
  // 打开面板时若引擎为 Grok：签名 warmup + 周额度低量提示（切换模型）
  function grokEngineHint() {
    const B = G.XAM && G.XAM.AiBrain;
    if (!B) return;
    try {
      chrome.storage.local.get('xam_settings_v1', (r) => {
        const mode = B.resolveEngine((r && r.xam_settings_v1) || {});
        if (mode !== 'grok') return;
        B.warmupGrok();
        B.readGrokQuota().then((q) => {
          const m = B.grokQuotaModel(q, Date.now());
          if (m.empty) setStatus(L3('本周额度已用尽，可等待下周重置', 'Weekly quota used up — wait for weekly reset', '今週の枠を使い切りました。来週のリセットをお待ちください'), true);
          else if (m.low) setStatus(L3('Grok 本周余量偏低，可在设置切换模型', 'Grok weekly quota low — switch model in Settings', 'Grok 今週残量少なめ。設定でモデル切替を'), false);
        }).catch(() => {});
        B.refreshGrokQuota(false, '').catch(() => {});
      });
    } catch (e) {}
  }

  function reducedMotion() {
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
    catch (e) { return false; }
  }

  /** v1.9.231：工作台紧靠面板左侧并随面板移动跟随（原版机制自写）：
   * 左侧够宽贴左、否则贴右、再不行右下角；MutationObserver 监听面板
   * style/class 变化（拖拽逐帧改 left/top）+ resize/scroll，rAF 节流重定位。 */
  let followRaf = 0, followObs = null, followCardObs = null, followResizeObs = null, followWb = null;
  function restoreAway() {
    document.querySelectorAll('.xf-away').forEach((el) => el.classList.remove('xf-away'));
  }
  function panelVisible() {
    const panel = $('xfPanel');
    if (!panel || panel.hidden) return false;
    const r = panel.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.right > 40 && r.left < window.innerWidth - 40 && r.bottom > 40 && r.top < window.innerHeight - 40;
  }
  function placeBesideWorkbench() {
    if (!root) return;
    const panel = $('xfPanel');
    const wb = document.getElementById('xam-workbench-root');
    if (!panel || panel.hidden) return;
    const width = Math.min(328, Math.max(240, window.innerWidth - 24)); // 原版 .cp-bubble 宽 328
    const height = panel.offsetHeight || Math.min(panel.scrollHeight || 520, window.innerHeight - 24);
    const wr = wb && !wb.hidden ? wb.getBoundingClientRect() : null;
    root.classList.remove('xf-beside');
    panel.style.left = ''; panel.style.top = ''; panel.style.right = ''; panel.style.bottom = '';
    panel.style.width = width + 'px'; // 与定位计算同宽（原版 .cp-bubble 328），防 CSS 媒体查询宽度与 JS 不一致贴边裁切
    if (!wr || !wr.width) return;
    const top = Math.round(Math.max(12, Math.min(Math.max(12, window.innerHeight - Math.min(height, window.innerHeight - 24) - 12), wr.top + 88)));
    root.classList.add('xf-beside');
    const clampLeft = (x) => Math.max(12, Math.min(window.innerWidth - width - 12, Math.round(x)));
    if (wr.left >= width + 20) {
      panel.style.left = clampLeft(wr.left - width - 14) + 'px'; panel.style.top = top + 'px';
    } else if (window.innerWidth - wr.right >= width + 20) {
      panel.style.left = clampLeft(wr.right + 14) + 'px'; panel.style.top = top + 'px';
    } else {
      panel.style.right = '16px'; panel.style.bottom = '16px';
    }
  }
  let followTimer = 0;
  function scheduleFollow() {
    // 原版机制：主面板拖动中写作面板不动，移动到位（静默 180ms）后
    // 才平滑跟过来贴左侧，非逐帧实时跟随。
    if (followTimer) clearTimeout(followTimer);
    followTimer = setTimeout(() => {
      followTimer = 0;
      const panel = $('xfPanel');
      if (panel && !reducedMotion()) {
        panel.style.transition = 'left .38s cubic-bezier(.22,.8,.24,1),top .38s cubic-bezier(.22,.8,.24,1),right .38s ease,bottom .38s ease';
        setTimeout(() => { panel.style.transition = ''; }, 420);
      }
      placeBesideWorkbench();
    }, 180);
  }
  function bindFollowCard(wb) {
    if (followCardObs) { followCardObs.disconnect(); followCardObs = null; }
    const card = wb && wb.querySelector('.xwb-card');
    if (card && typeof MutationObserver === 'function') {
      followCardObs = new MutationObserver(scheduleFollow);
      followCardObs.observe(card, { attributes: true, attributeFilter: ['style', 'class', 'hidden'] });
    }
    if (typeof ResizeObserver === 'function') {
      if (followResizeObs) followResizeObs.disconnect();
      followResizeObs = new ResizeObserver(scheduleFollow);
      const panel = $('xfPanel');
      if (panel) followResizeObs.observe(panel);
      if (card) followResizeObs.observe(card);
      if (wb) followResizeObs.observe(wb);
    }
  }
  function startFollow() {
    stopFollow();
    const wb = document.getElementById('xam-workbench-root');
    followWb = wb || null;
    if (wb && typeof MutationObserver === 'function') {
      followObs = new MutationObserver(() => {
        // 主面板整壳重绘（语言切换/设置页）后卡片节点被换掉，重新绑定
        bindFollowCard(wb);
        scheduleFollow();
      });
      followObs.observe(wb, { attributes: true, attributeFilter: ['style', 'class', 'hidden'], childList: true });
      bindFollowCard(wb);
    }
    window.addEventListener('resize', scheduleFollow);
    window.addEventListener('scroll', scheduleFollow, true);
    scheduleFollow();
  }
  function stopFollow() {
    if (followObs) { followObs.disconnect(); followObs = null; }
    if (followCardObs) { followCardObs.disconnect(); followCardObs = null; }
    if (followResizeObs) { followResizeObs.disconnect(); followResizeObs = null; }
    followWb = null;
    window.removeEventListener('resize', scheduleFollow);
    window.removeEventListener('scroll', scheduleFollow, true);
    if (followRaf) { cancelAnimationFrame(followRaf); followRaf = 0; }
    if (followTimer) { clearTimeout(followTimer); followTimer = 0; }
  }

// 骑扫把飞行：商店版 view.js:2093 HERO_SPIRIT_BROOM_SVG + main.js:5540
// launchHeroSpiritFlight 原逻辑（94x58、fly-right 才镜像、贝塞尔弧、680ms、
// cubic-bezier(.22,.88,.34,1)、7 星光拖尾）；删除自绘 BROOM_SVG/红围巾。
  function flyBetween(from, to, done, dur) {
    if (!from || !to || reducedMotion() || typeof from.getBoundingClientRect !== 'function') { done(); return; }
    const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    if (!a.width || !b.width) { done(); return; }
    dur = dur || 680;
    const x0 = a.left + a.width / 2 - 47, y0 = a.top + a.height / 2 - 29;
    const x1 = b.left + b.width / 2 - 47, y1 = b.top + b.height / 2 - 29;
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const arcLift = Math.min(118, Math.max(52, dist * 0.25));
    const cx = (x0 + x1) / 2, cy = Math.min(y0, y1) - arcLift;
    const quad = (t) => { const u = 1 - t; return { x: u*u*x0 + 2*u*t*cx + t*t*x1, y: u*u*y0 + 2*u*t*cy + t*t*y1 }; };
    const goingRight = x1 > x0, tiltDir = goingRight ? 1 : -1;
    const el = document.createElement('div');
    el.className = 'hs-flight-actor' + (goingRight ? ' fly-right' : '');
    el.innerHTML = '<div class="hs-broom-flip">' + (C.HERO_SPIRIT_BROOM_SVG || C.SPRITE_SVG) + '</div>';
    document.body.appendChild(el);
    const sparkColors = ['#f5b301', '#5bc0ff', '#fde047', '#c084fc'];
    const sparks = [];
    for (let i = 0; i < 7; i++) {
      const pt = quad(0.08 + i * 0.125);
      const sp = document.createElement('span');
      sp.className = 'hs-fly-spark';
      sp.style.background = sparkColors[i % sparkColors.length];
      sp.style.boxShadow = '0 0 10px ' + sparkColors[i % sparkColors.length];
      document.body.appendChild(sp);
      sparks.push({ el: sp, x: pt.x + (goingRight ? 10 : 82), y: pt.y + 32, delay: Math.round(i * dur * 0.095) });
    }
    let finished = false;
    const finish = () => { if (finished) return; finished = true;
      try { el.remove(); } catch (e) {} sparks.forEach((sp) => { try { sp.el.remove(); } catch (e) {} }); done(); };
    setTimeout(finish, dur + 140);
    if (typeof el.animate !== 'function') { finish(); return; }
    const p16 = quad(0.16), p50 = quad(0.5), p82 = quad(0.82);
    const anim = el.animate([
      { transform: 'translate3d(' + x0 + 'px,' + y0 + 'px,0) scale(.88,1.06) rotate(' + (-tiltDir * 10) + 'deg)', opacity: 1, offset: 0 },
      { transform: 'translate3d(' + p16.x + 'px,' + p16.y + 'px,0) scale(1.12,.94) rotate(' + (tiltDir * 18) + 'deg)', opacity: 1, offset: 0.16 },
      { transform: 'translate3d(' + p50.x + 'px,' + p50.y + 'px,0) scale(1.22,.96) rotate(' + (tiltDir * 10) + 'deg)', opacity: 1, offset: 0.5 },
      { transform: 'translate3d(' + p82.x + 'px,' + p82.y + 'px,0) scale(.96,1.08) rotate(' + (-tiltDir * 16) + 'deg)', opacity: 1, offset: 0.82 },
      { transform: 'translate3d(' + x1 + 'px,' + y1 + 'px,0) scale(1) rotate(0deg)', opacity: 1, offset: 1 }
    ], { duration: dur, easing: 'cubic-bezier(.22,.88,.34,1)', fill: 'forwards' });
    sparks.forEach((sp) => { if (typeof sp.el.animate === 'function') sp.el.animate([
      { transform: 'translate3d(' + sp.x + 'px,' + sp.y + 'px,0) scale(.35) rotate(0deg)', opacity: 0 },
      { transform: 'translate3d(' + (sp.x - tiltDir * 6) + 'px,' + (sp.y - 4) + 'px,0) scale(1.25) rotate(35deg)', opacity: 1, offset: 0.25 },
      { transform: 'translate3d(' + (sp.x - tiltDir * 24) + 'px,' + (sp.y + 8) + 'px,0) scale(0) rotate(90deg)', opacity: 0 }
    ], { duration: 380, delay: sp.delay, easing: 'ease-out', fill: 'both' }); });
    anim.onfinish = finish; anim.oncancel = finish;
  }

  function openPanel(fromEl) {
    const panel = $('xfPanel');
    if (!panel) return;
    if (root) root.hidden = false;
    if (!panel.hidden) { startFollow(); requestAnimationFrame(placeBesideWorkbench); return; }
    panel.hidden = false;
    grokEngineHint(); // Grok 引擎：warmup + 额度提示
    const peek0 = $('xfPeek'); if (peek0) peek0.setAttribute('aria-expanded', 'true');
    const quote0 = $('xfQuote'); if (quote0) quote0.hidden = true;
    syncEntry();
    refreshBench();
    syncPanelState();
    const fromWorkbench = !!(fromEl && fromEl.closest && fromEl.closest('#xam-workbench-root, .xwb-root'));
    // 原版机制：只要主面板在场，写作面板就紧靠其左侧并跟随移动（不限入口）
    if (document.getElementById('xam-workbench-root')) startFollow();
    // 原版 main.js:7871-7883：先 openCopilot+render 同步定位面板，再量 destMascot 起飞。
    // 咱们面板默认位在右下、跟随定位延迟 180ms，不同步定位飞行会先冲右下再随面板回左上。
    placeBesideWorkbench();
    const peekSprite = $('xfPeek') && $('xfPeek').querySelector('.xf-peek-sprite');
    const from = fromEl || peekSprite;
    const to = $('xfMascot');
    // 工作台入口：精灵飞走后原位只留虚线占位；探头入口：隐藏探头精灵避免两份。
    if (from === peekSprite && peekSprite) peekSprite.classList.add('xf-hidden');
    if (fromWorkbench && from) {
      from.classList.add('xf-away');
      const wrap = from.closest && from.closest('.xwb-sprite-wrap');
      if (wrap) wrap.classList.add('xf-away');
    }
    if (to) to.classList.add('xf-hidden');
    requestAnimationFrame(() => flyBetween(from, to, () => {
      if (to) { to.classList.remove('xf-hidden'); to.classList.add('flight-landed'); setTimeout(() => to.classList.remove('flight-landed'), 440); }
      if (peekSprite) peekSprite.classList.remove('xf-hidden');
      // 打开面板不覆盖已输入选题（缺陷#39）：输入框为空时才自动读取发帖框
      if (!$('xfInput') || !$('xfInput').value.trim()) readComposer(true);
      const input = $('xfInput');
      if (input && !fromWorkbench) setTimeout(() => input.focus(), 0);
    }));
  }

  function closePanel() {
    const panel = $('xfPanel');
    if (!panel || panel.hidden) return;
    stopWaves();
    stopFollow();
    const from = $('xfMascot');
    const peekEl = $('xfPeek');
    const peekSprite = peekEl && peekEl.querySelector('.xf-peek-sprite');
    // 先恢复探头入口位置，精灵才有落点飞回
    const panelEl = $('xfPanel'); const wasHidden = panelEl.hidden; panelEl.hidden = true; syncEntry(); panelEl.hidden = wasHidden;
    const peekVisible = peekEl && !peekEl.hidden && peekSprite && peekSprite.getBoundingClientRect().width > 0;
    const to = (workbenchSource && workbenchSource.isConnected && workbenchSource.offsetParent !== null)
      ? workbenchSource : (peekVisible ? peekSprite : null);
    if (from) from.classList.add('xf-hidden');
    // 原版 closeHeroSpiritCopilot main.js:5649：先关面板 render，再 520ms 飞回入口
    const fromRect = from && from.getBoundingClientRect ? from.getBoundingClientRect() : null;
    panel.hidden = true;
    flyBetween(fromRect && fromRect.width ? { getBoundingClientRect: () => fromRect } : from, to, () => {
      if (root) root.classList.remove('xf-beside');
      syncEntry();
      if (panel) { panel.style.left = ''; panel.style.top = ''; }
      if (from) { from.classList.remove('xf-hidden'); from.classList.remove('xf-away'); }
      const wrap = from && from.closest ? from.closest('.xwb-sprite-wrap') : null;
      if (wrap) wrap.classList.remove('xf-away');
      if (peekSprite) peekSprite.classList.remove('xf-hidden');
      restoreAway();
      if (workbenchSource) {
        workbenchSource.classList.remove('xf-away');
        const sw = workbenchSource.closest ? workbenchSource.closest('.xwb-sprite-wrap') : null;
        if (sw) sw.classList.remove('xf-away');
      }
      const peek = $('xfPeek'); if (peek) peek.setAttribute('aria-expanded', 'false');
      // 焦点归还入口（工作台来源优先，否则探头入口），不落回 body
      const back = (workbenchSource && workbenchSource.isConnected && workbenchSource.offsetParent !== null) ? workbenchSource
        : (peek && !peek.hidden ? peek : null);
      if (to && to.classList) { to.classList.add('flight-returning'); setTimeout(() => to.classList.remove('flight-returning'), 420); }
      if (back && typeof back.focus === 'function') back.focus();
    }, 520);
  }

  function markParamsChanged(label, kind) {
    paramsChanged = true;
    const bar = $('xfPending');
    const txt = $('xfPendingText');
    if (bar && txt) {
      // 商店版 view.js:5376 pending 文案分切分身/选模式/选题/思路
      txt.textContent = kind === 'voice'
        ? L3('已切到「{n}」，点击用新风格重写', 'Switched to {n} — regenerate in the new voice', '「{n}」に切替済み、新スタイルで再生成').replace('{n}', label)
        : kind === 'topic' ? t('创作选题已更新，点击重新生成')
        : kind === 'idea' ? t('创作思路已更新，点击重新生成')
        : t('已选「') + label + t('」，点击重新生成');
      bar.hidden = false;
    }
    syncFoot();
  }

  function clearParamsChanged() {
    paramsChanged = false;
    const bar = $('xfPending');
    if (bar) bar.hidden = true;
    syncFoot();
  }

  function chooseTask(id) {
    activeTask = C.normalizeTask(id);
    const box = $('xfTasks');
    if (box) box.innerHTML = taskButtons();
    const row = $('xfLangRow');
    if (row) row.hidden = activeTask !== 'translate';
    const labels = { write: '写作', polish: '润色', rewrite: '改写', translate: '翻译', summarize: '总结', reply: '评论回复', topics: '选题' };
    // 回复/写作风格卡随任务切换；当前风格不在新集合时落到该场景默认
    if (activeTask === 'reply' && REPLY_STYLE_IDS.indexOf(activeStyle) < 0) activeStyle = state.activeStyleReply || 'witty';
    if (activeTask !== 'reply' && STYLE_CARD_IDS.indexOf(activeStyle) < 0 && activeStyle !== 'default') {
      activeStyle = state.activeStylePost || (benchVoice.mode === 'benchmark' ? 'follow' : 'sharp');
    }
    if (activeStyle === 'follow' && !hasVoice()) activeStyle = 'sharp';
    state.activeTask = activeTask; saveState(); // 任务持久化（缺陷#37）
    headlineMode = drafts.length ? headlineMode : 'pre';
    syncPanelState();
    if (drafts.length) markParamsChanged(t(labels[activeTask]));
  }

  function cacheKey() {
    // 全量哈希 key（缺陷#29）：persona/idea/topic/source 完整参与，不截断碰撞
    return C.buildDraftCacheKey({
      mode: activeTask === 'reply' ? 'reply' : activeTask,
      voiceHandle: benchVoice.mode === 'benchmark' ? benchVoice.handle : benchVoice.mode === 'custom' ? 'cv:' + benchVoice.id : '',
      templateId: activeStyle,
      lang: uiLang(),
      idea: (($('xfDirection') || {}).value || ''),
      topic: activeTask === 'write' || activeTask === 'topics' ? (($('xfInput') || {}).value || '') : '',
      persona: currentPersona(),
      sourceId: sourceCtx && sourceCtx.source ? sourceCtx.source.id : '',
      sourceText: activeTask === 'write' || activeTask === 'topics' ? '' : (($('xfInput') || {}).value || ''),
    });
  }
  function stashDrafts() {
    if (drafts.length && generatedKey) {
      draftCache[generatedKey] = { drafts: drafts.slice(), angles: draftAngles.slice(), reason: draftReason, draftIndex };
      persistDraftCache();
    }
  }
  function restoreCached() {
    const hit = draftCache[cacheKey()];
    const hitDrafts = Array.isArray(hit) ? hit : (hit && hit.drafts);
    if (hitDrafts && hitDrafts.length) {
      drafts = hitDrafts.slice();
      draftAngles = (hit && hit.angles) || [];
      draftReason = (hit && hit.reason) || '';
      draftIndex = Math.max(0, Math.min(drafts.length - 1, Number(hit && hit.draftIndex) || 0));
      generatedKey = cacheKey();
      renderDrafts(); clearParamsChanged();
      setStatus(t('已恢复该分身/风格的草稿，切换保留不丢失'));
      return true;
    }
    return false;
  }
  function chooseStyle(id) {
    if (busy) return; // 商店版生成中忽略模式切换
    stashDrafts();
    activeStyle = (STYLE_IDS.concat(REPLY_STYLE_IDS).indexOf(id) >= 0) ? id : 'default';
    if (activeStyle === 'follow' && !hasVoice()) activeStyle = 'sharp';
    if (activeTask === 'reply') state.activeStyleReply = activeStyle;
    else state.activeStylePost = activeStyle;
    saveState(); // 风格持久化（缺陷#37）
    syncStylesRow(); syncFoot();
    if (drafts.length && !restoreCached()) markParamsChanged(t(STYLE_LABELS[activeStyle]));
  }

  function fmtAgo(ts) {
    const diff = Date.now() - (Number(ts) || 0);
    if (!ts || diff < 0) return t('刚刚');
    const m = Math.floor(diff / 60000);
    if (m < 1) return t('刚刚');
    if (m < 60) return m + t(' 分钟前');
    const h = Math.floor(m / 60);
    if (h < 24) return h + t(' 小时前');
    return Math.floor(h / 24) + t(' 天前');
  }
  // 战绩：adopted 落账在 state.copilot（按账号分账），与本人归档帖 reconcile 后汇总
  function voicePerformance() {
    try {
      const acct = { posts: state._myPostsCache || [], copilot: state.copilot };
      return C.summarizeVoicePerformance(acct);
    } catch (e) { return {}; }
  }
  function refreshMyPosts(cb) {
    try {
      chrome.storage.local.get('xam_post_archive_v1', (r) => {
        const arch = (r && r.xam_post_archive_v1) || {};
        const me = selfHandle;
        const posts = [];
        for (const id in arch) {
          const p = arch[id];
          if (!p || p.kind === 'rt') continue;
          const h = String(p.h || p.handle || '').toLowerCase();
          if (me && h !== me) continue;
          const c = (p.counts && typeof p.counts === 'object') ? p.counts : {};
          posts.push({
            id: String(p.id || id), text: String(p.txt || ''),
            views: Number(c.view != null ? c.view : c.views) || 0,
            impressions: Number(c.view != null ? c.view : c.views) || 0,
            kind: p.kind || '', isReply: p.kind === 'reply' || !!p.isReply,
            hasImage: !!(p.hasImage || p.img), hasVideo: !!p.hasVideo,
            createdAt: Number(p.ts || p.t) || 0,
          });
        }
        state._myPostsCache = posts;
        if (state.copilot && C.reconcileAdopted) {
          const acct = { posts, copilot: state.copilot };
          if (C.reconcileAdopted(acct)) saveState();
        }
        if (cb) cb(posts);
      });
    } catch (e) { if (cb) cb([]); }
  }
  function benchInfoHtml() {
    // 仅本次参考：meta 整行替换（商店版 view.js:4913）
    if (tempRef) {
      return '<span class="xf-bench-txt">' + escapeHtml(t('仅本次参考 @') + tempRef.handle) + '</span>' +
        '<span class="xf-bench-acts"><button type="button" id="xfEndRef" class="xf-voice-quick">' + t('取消参考') + '</button></span>';
    }
    const b = curBench();
    if (!b) return '';
    const posts = Array.isArray(b.posts) ? b.posts : [];
    const name = b.name || b.handle;
    const r7 = posts.filter((x) => Number(x.createdAt) >= Date.now() - 7 * 86400000).length;
    let status;
    if (benchFetching) status = t('正在拉取 ') + name + t(' 近期推文…');
    else if (posts.length >= 5) status = r7 > 0
      ? t('参考 ') + name + t(' 近7天 ') + r7 + t('条') + ' · ' + fmtAgo(b.updatedAt)
      : t('参考 ') + name + ' ' + posts.length + t('条') + ' · ' + fmtAgo(b.updatedAt);
    else if (posts.length > 0) status = name + t(' 样本偏少（') + posts.length + t(' 条），可点右侧刷新补齐');
    else status = t('尚未缓存 ') + name + t(' 近期推文，写稿时自动拉取');
    const card = b.styleCard && String(b.styleCard.text || '').trim();
    const editorHtml = cardEditOpen
      ? '<span class="xf-card-editor"><textarea id="xfStyleCardText" rows="3" maxlength="800" placeholder="' + t('风格卡内容（3 行：开场/节奏/视角）') + '">' + escapeHtml(card || '') + '</textarea>' +
        '<span class="xf-card-count" id="xfStyleCardCount">' + (card || '').length + '/800</span>' +
        '<button type="button" id="xfStyleCardSave">' + t('保存风格卡') + '</button>' +
        '<button type="button" id="xfStyleCardClear">' + t('清空') + '</button>' +
        '<button type="button" id="xfStyleCardRegen">' + t('重新提炼') + '</button></span>'
      : '';
    // 商店版 view.js:4907 胶囊三态：提炼中（writer 精灵+disabled）/已启用绿 badge/提炼风格卡
    const pill = styleBusy
      ? '<button type="button" id="xfStyleCard" class="xf-bench-pill" disabled><span class="xf-pill-spirit">' + C.loadingSpirit('writer') + '</span>' + t('提炼中…') + '</button>'
      : card
        ? '<button type="button" id="xfStyleCard" class="xf-bench-pill on"><span class="xf-status-badge is-active">✓ ' + t('风格卡已启用') + '</span></button>'
        : '<button type="button" id="xfStyleCard" class="xf-bench-pill">' + t('提炼风格卡') + '</button>';
    return '<span class="xf-bench-txt" title="' + escapeHtml(status) + '">' + escapeHtml(status) + '</span>' +
      '<span class="xf-bench-acts">' + pill +
      '<button type="button" id="xfBenchRefresh" class="xf-bench-ref' + (benchFetching ? ' spinning' : '') + '" title="' + t('刷新该分身近期推文') + '"' + (benchFetching ? ' disabled' : '') + '>' + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>' + '</button></span>' + editorHtml;
  }

  function refreshHeadline() {
    const h = $('xfHeadline'); if (!h) return;
    // 商店版 view.js:5169 headline 状态机：生成前/生成中/完成后/错误 × 分身/引用/回复
    const v = curVoice();
    const name = v.name, src = sourceCtx && sourceCtx.source;
    const srcHandle = src && src.authorHandle ? '@' + String(src.authorHandle).replace(/^@+/, '') : '';
    const quote = isQuoteMode(), reply = activeTask === 'reply';
    const tpl = (zh, en, ja) => L3(zh, en, ja).replace('{n}', name).replace('{h}', srcHandle);
    let text;
    if (headlineMode === 'loading') {
      text = loadingPhase === 'fetch' && hasVoice()
        ? tpl('正在拉取「{n}」近期推文并起草…', 'Fetching {n}\'s recent posts and drafting…', '「{n}」の最近の投稿を取得して起草中…')
        : hasVoice()
          ? tpl(reply ? '正在用「{n}」的口吻生成回复：' : quote ? '正在用「{n}」风格写引用贴：' : '正在用「{n}」的风格写稿：',
              reply ? 'Drafting replies in {n}\'s voice:' : quote ? 'Drafting quote posts in {n}\'s voice:' : 'Drafting in {n}\'s voice:',
              reply ? '「{n}」の口調で返信を生成中：' : quote ? '「{n}」スタイルで引用投稿を執筆中：' : '「{n}」のスタイルで執筆中：')
          : tpl(reply ? '正在回复 {h}：' : quote ? '正在生成引用贴：' : '正在写稿：',
              reply ? 'Replying to {h}:' : quote ? 'Drafting quote posts:' : 'Drafting:',
              reply ? '{h} に返信中：' : quote ? '引用投稿を生成中：' : '執筆中：');
    } else if (headlineMode === 'done') {
      text = draftReason ? draftReason
        : hasVoice()
          ? tpl('已用「{n}」的近期风格写好 3 个方向：', 'Drafted 3 directions in {n}\'s recent voice:', '「{n}」の最近のスタイルで3方向書きました：')
          : tpl('已写好 3 个方向：', 'Drafted 3 directions:', '3方向書きました：');
    } else if (headlineMode === 'error') {
      text = drafts.length ? t('生成中断，以下是已收到的内容') : t('未能生成草稿');
    } else if (hasVoice()) {
      text = tpl(reply ? '用「{n}」的口吻回复 {h} 这条：'
        : quote ? '用「{n}」风格引用 {h} 原帖写一条：'
        : src ? '用「{n}」的近期风格改写 {h} 这条：'
        : '小精灵就位！用「{n}」的风格写一条：',
        reply ? 'Reply to {h} in {n}\'s voice:' : quote ? 'Quote {h} in {n}\'s voice:' : src ? 'Rewrite {h} in {n}\'s recent voice:' : 'Sprite ready! Draft in {n}\'s voice:',
        reply ? '「{n}」の口調で {h} に返信：' : quote ? '「{n}」スタイルで {h} を引用：' : src ? '「{n}」の最近のスタイルで {h} を書き換え：' : '精霊準備完了！「{n}」のスタイルで書きます：');
    } else {
      text = tpl(reply ? '针对 {h} 这条回复，选个回应风格：'
        : quote ? '引用 {h} 原帖写一条，选风格并给个思路：'
        : src ? '选好风格并输入创作思路，让小精灵来写：'
        : '主人想写什么？填个选题，小精灵来起草：',
        reply ? 'Pick a reply style for {h}:' : quote ? 'Quote {h} — pick a style and angle:' : src ? 'Pick a style and angle, let the sprite draft:' : 'What to write? Add a topic and the sprite drafts:',
        reply ? '{h} への返信スタイルを選択：' : quote ? '{h} を引用：スタイルと切り口を選択：' : src ? 'スタイルと切り口を選んで精霊に書かせよう：' : '何を書きますか？テーマを入れて精霊が起草：');
    }
    h.textContent = text;
  }

  function refreshBenchInfo() {
    const info = $('xfBenchInfo');
    if (info) { info.innerHTML = benchInfoHtml(); info.hidden = !info.innerHTML; bindStyleCard(); }
  }
  function refreshBench() {
    const BX = G.XAM && G.XAM.benchmarks;
    if (!BX || !BX.loadState) { syncPanelState(); return; }
    BX.loadState((r) => {
      benchState = r.state; benchList = (r.state && r.state.list) || [];
      // 临时参考/自建分身是面板本地态，不被对标库 voice 覆盖
      if (!tempRef && benchVoice.mode !== 'custom') benchVoice = r.voice || benchVoice;
      const box = $('xfPersonaList'); if (box) box.innerHTML = personaAvatars();
      refreshBenchInfo();
      syncPanelState();
      refreshMyPosts(() => refreshBenchInfo());
    });
  }

  function bindStyleCard() {
    const endRef = $('xfEndRef');
    if (endRef && !endRef.dataset.bound) {
      endRef.dataset.bound = '1';
      endRef.addEventListener('click', () => {
        const prev = tempRef && tempRef.prev;
        tempRef = null; tempVoicePack = null;
        benchVoice = prev && prev.mode ? prev : { mode: 'self', handle: '' };
        const BX = G.XAM && G.XAM.benchmarks;
        if (BX && BX.saveVoice) BX.saveVoice(benchVoice, () => {});
        if (activeStyle === 'follow' && !hasVoice()) activeStyle = 'sharp';
        const box = $('xfPersonaList'); if (box) box.innerHTML = personaAvatars();
        refreshBenchInfo(); syncPanelState();
      });
    }
    const btn = $('xfStyleCard'); if (!btn || btn.dataset.bound) return; btn.dataset.bound = '1';
    const curBench = () => benchList.find((x) => String(x.handle).toLowerCase() === String(benchVoice.handle).toLowerCase());
    const regen = async () => {
      const BX = G.XAM && G.XAM.benchmarks; const BC = G.XAM && G.XAM.BenchmarksCore;
      const b = curBench();
      if (!BX || !b || styleBusy) return;
      styleBusy = true; refreshBenchInfo();
      setStatus(t('正在提炼风格卡…'));
      const pr = BX.buildStyleCardPrompt(b, uiLang());
      const res = await callAI({ system: pr.system, user: pr.user, maxTokens: 300, useStyle: false, useVoice: false });
      styleBusy = false;
      if (!res || !res.ok || !String(res.text || '').trim()) { refreshBenchInfo(); setStatus(t('风格卡生成失败'), true); return; }
      if (BC && BC.saveBenchmarkStyleCard && benchState) {
        BC.saveBenchmarkStyleCard(benchState, b.handle, String(res.text).trim().slice(0, 800));
        BX.saveState(benchState, (ok, err) => { refreshBench(); setStatus(ok ? t('风格卡已生成') : t('对标数据保存失败') + ': ' + (err || ''), !ok); });
      } else setStatus(t('风格卡已生成'));
    };
    btn.addEventListener('click', () => {
      const b = curBench();
      const card = b && b.styleCard && String(b.styleCard.text || '').trim();
      // 已有风格卡：点击进查看/编辑（遗漏#10），不再无条件重新生成覆盖
      if (card) {
        cardEditOpen = !cardEditOpen;
        const info = $('xfBenchInfo');
        if (info) { info.innerHTML = benchInfoHtml(); bindStyleCard(); }
        return;
      }
      regen();
    });
    const saveCard = (text, doneMsg) => {
      const BX = G.XAM && G.XAM.benchmarks; const BC = G.XAM && G.XAM.BenchmarksCore;
      const b = curBench();
      if (!BX || !BC || !b || !benchState) return;
      BC.saveBenchmarkStyleCard(benchState, b.handle, String(text || '').slice(0, 800));
      BX.saveState(benchState, (ok, err) => {
        cardEditOpen = false; refreshBench();
        setStatus(ok ? doneMsg : t('对标数据保存失败') + ': ' + (err || ''), !ok);
      });
    };
    const ta = $('xfStyleCardText');
    if (ta) ta.addEventListener('input', () => {
      const c = $('xfStyleCardCount'); if (c) c.textContent = ta.value.length + '/800';
    });
    const saveBtn = $('xfStyleCardSave');
    if (saveBtn) saveBtn.addEventListener('click', () => saveCard(ta ? ta.value : '', t('风格卡已保存')));
    const clearBtn = $('xfStyleCardClear');
    if (clearBtn) clearBtn.addEventListener('click', () => saveCard('', t('风格卡已清空')));
    const regenBtn = $('xfStyleCardRegen');
    if (regenBtn) regenBtn.addEventListener('click', regen);
    const ref = $('xfBenchRefresh');
    if (ref && !ref.dataset.bound) {
      ref.dataset.bound = '1';
      ref.addEventListener('click', () => {
        const BX = G.XAM && G.XAM.benchmarks; const BC = G.XAM && G.XAM.BenchmarksCore;
        const b = curBench();
        if (!BX || !BC || !b || benchFetching) return;
        benchFetching = true;
        const info = $('xfBenchInfo'); if (info) { info.innerHTML = benchInfoHtml(); bindStyleCard(); }
        BX.fetchTweets(b.handle, (res) => {
          benchFetching = false;
          if (res && res.profile) BC.mergeBenchmarkProfile(benchState, b.handle, res.profile, Date.now());
          if (res && res.ok) { BC.mergeBenchmarkTweets(benchState, b.handle, res.posts, Date.now());
            BX.saveState(benchState, (ok, err) => { refreshBench(); setStatus(ok ? t('已归档 ') + res.posts.length + t(' 条推文') : t('对标数据保存失败') + ': ' + (err || ''), !ok); }); }
          else { refreshBench(); setStatus(t('拉取失败') + ': ' + ((res && (res.error || res.status)) || ''), true); }
        });
      });
    }
  }
  /** 写作分身切换（商店版 switchCopilotVoice）：生成中忽略；切分身保留草稿
   * 缓存、首次切分身自动跟随分身、选中 chip 滚入可视区、偏好随分身切换。 */
  function chooseAvatar(id) {
    if (busy) return;
    const afterSwitch = (label) => {
      const box = $('xfPersonaList'); if (box) box.innerHTML = personaAvatars();
      const on = box && box.querySelector('.xf-persona-ava.on');
      if (on && on.scrollIntoView) { try { on.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' }); } catch (e) {} }
      refreshBenchInfo();
      headlineMode = drafts.length ? headlineMode : 'pre';
      syncPanelState();
      stashDrafts();
      if (drafts.length && !restoreCached()) markParamsChanged(label, 'voice');
    };
    if (id && id.indexOf('bm:') === 0) {
      const handle = id.slice(3);
      const hadVoice = hasVoice();
      tempRef = null; tempVoicePack = null;
      benchVoice = { mode: 'benchmark', handle };
      const BX = G.XAM && G.XAM.benchmarks;
      if (BX && BX.saveVoice) BX.saveVoice(benchVoice, (ok, err) => { if (!ok) setStatus(t('保存失败，请重试') + ': ' + (err || ''), true); });
      if (!hadVoice && !drafts.length && activeTask !== 'reply') activeStyle = 'follow';
      if (BX && BX.voiceForHandle) BX.voiceForHandle(handle, {}, () => refreshBench());
      afterSwitch((curBench() && (curBench().name || handle)) || handle);
      return;
    }
    if (id && id.indexOf('cv:') === 0) {
      const v = customVoices().find((x) => x.id === id.slice(3));
      if (!v) return;
      const hadVoice = hasVoice();
      tempRef = null; tempVoicePack = null;
      benchVoice = { mode: 'custom', id: v.id };
      const BX = G.XAM && G.XAM.benchmarks;
      if (BX && BX.saveVoice) BX.saveVoice(benchVoice, () => {});
      if (!hadVoice && !drafts.length && activeTask !== 'reply') activeStyle = 'follow';
      afterSwitch(v.name);
      return;
    }
    if (id === 'mine') {
      tempRef = null; tempVoicePack = null;
      benchVoice = { mode: 'self', handle: '' };
      if (activeStyle === 'follow') activeStyle = 'sharp';
      cardEditOpen = false;
      const BX = G.XAM && G.XAM.benchmarks;
      if (BX && BX.saveVoice) BX.saveVoice(benchVoice, (ok, err) => { if (!ok) setStatus(t('保存失败，请重试') + ': ' + (err || ''), true); });
      afterSwitch(t('我的风格'));
      return;
    }
    if (id === 'bench') { toggleQuickBench(); return; }
    const preset = Object.prototype.hasOwnProperty.call(PERSONA_PRESETS, id) ? t(PERSONA_PRESETS[id]) : '';
    setCurrentPersona(preset);
    saveState();
    const ta = $('xfPersona');
    if (ta) ta.value = preset;
    syncPersonaDrawer();
    const box = $('xfPersonaList');
    if (box) box.innerHTML = personaAvatars();
    if (drafts.length) markParamsChanged(preset ? t(PERSONA_PRESETS[id]) : t('我的风格'), 'voice');
  }
  function toggleQuickBench(force) {
    const row = $('xfQuickBench'), btn = $('xfTempBench');
    if (!row) return;
    row.hidden = force != null ? !force : !row.hidden;
    if (btn) btn.textContent = row.hidden ? '+ ' + t('参考 @账号') : t('收起');
    if (!row.hidden) {
      const author = sourceCtx && sourceCtx.source && sourceCtx.source.authorHandle
        ? String(sourceCtx.source.authorHandle).replace(/^@+/, '') : '';
      const slot = $('xfQuickAuthor');
      if (slot) {
        const inBench = author && benchList.some((b) => String(b.handle).toLowerCase() === author.toLowerCase());
        slot.hidden = !author || !!inBench;
        slot.innerHTML = slot.hidden ? '' : '<button type="button" class="xf-chip-xs" id="xfQuickAuthorBtn">' + escapeHtml(t('本次参考 @') + author) + '</button>';
        const ab = $('xfQuickAuthorBtn');
        if (ab) ab.addEventListener('click', () => submitQuickVoice(author, false));
      }
      const inp = $('xfQuickHandle'); if (inp) inp.focus();
    }
  }
  function quickVoiceError(msg) {
    const err = $('xfQuickErr');
    if (err) { err.textContent = msg || ''; err.hidden = !msg; }
  }
  function parseHandle(raw) {
    const m = String(raw || '').trim().match(/(?:x\.com\/|twitter\.com\/|@)?([A-Za-z0-9_]{1,15})\/?(?:\?.*)?$/);
    return m ? m[1] : '';
  }
  function submitQuickVoice(rawHandle, saveAsVoice) {
    if (busy) return;
    const handle = parseHandle(rawHandle);
    if (!handle) { quickVoiceError(t('请输入有效的 @handle 或主页链接')); return; }
    quickVoiceError('');
    const BX = G.XAM && G.XAM.benchmarks; const BC = G.XAM && G.XAM.BenchmarksCore;
    if (!BX || !BC || !benchState) { quickVoiceError(t('对标数据未就绪，先打开对标页')); return; }
    toggleQuickBench(false);
    if (saveAsVoice) {
      // 保存为分身：加入对标库并切换（商店版 copilot-quick-voice-save）
      const afterAdd = () => {
        chooseAvatar('bm:' + handle);
        benchFetching = true; refreshBenchInfo();
        BX.voiceForHandle(handle, {}, (voice) => {
          benchFetching = false; refreshBench();
          setStatus(voice && voice.samples && voice.samples.length
            ? t('已加为分身，样本已同步（') + voice.samples.length + t(' 条）')
            : t('已加为分身，但没拉到可用样本，写稿时会再试'), !(voice && voice.samples && voice.samples.length));
        });
      };
      if (!benchList.some((b) => String(b.handle).toLowerCase() === handle.toLowerCase())) {
        BC.addBenchmark(benchState, { handle });
        BX.saveState(benchState, (ok, err) => { refreshBench(); if (ok) afterAdd(); else setStatus(t('对标数据保存失败') + ': ' + (err || ''), true); });
      } else afterAdd();
      setStatus(t('已加为分身，样本拉取中…'));
      return;
    }
    // 仅本次参考：临时分身不入对标库，样本内存缓存（商店版 temporary voice）
    if (!tempRef) tempRef = { handle, prev: benchVoice };
    else tempRef.handle = handle;
    tempVoicePack = null;
    benchVoice = { mode: 'benchmark', handle };
    if (!drafts.length && activeTask !== 'reply') activeStyle = 'follow';
    const box = $('xfPersonaList'); if (box) box.innerHTML = personaAvatars();
    refreshBenchInfo(); syncPanelState();
    benchFetching = true; refreshBenchInfo();
    BX.fetchTweets(handle, (res) => {
      benchFetching = false;
      if (res && res.ok && res.posts && res.posts.length && BC.extractBenchmarkVoiceSamples) {
        const tmp = { handle, name: (res.profile && res.profile.name) || handle, avatar: res.profile && res.profile.avatar, posts: res.posts, updatedAt: Date.now() };
        tempVoicePack = BC.extractBenchmarkVoiceSamples(tmp, { maxCount: 5 });
        if (tempVoicePack) { tempVoicePack.mode = 'benchmark'; tempVoicePack._tmpBench = tmp; }
      }
      refreshBenchInfo(); syncPanelState();
      setStatus(tempVoicePack && tempVoicePack.samples && tempVoicePack.samples.length
        ? t('仅本次参考 @') + handle + t('，样本已同步（') + tempVoicePack.samples.length + t(' 条）')
        : t('仅本次参考 @') + handle + t('，没拉到可用样本，写稿时会再试'),
        !(tempVoicePack && tempVoicePack.samples && tempVoicePack.samples.length));
    });
  }

  // 发帖框定位（健壮版）：弹窗（dialog / role=dialog / aria-modal）从后往前找
  // 最上层那个；候选只认可编辑根（Lexical / plaintext-only / contenteditable），
  // 可见优先；填入时空框优先、读取时有内容优先。排除小精灵自己的面板。
  function composerVisible(el) {
    try {
      const r = el.getBoundingClientRect();
      if (r.width < 40 || r.height < 16) return false;
      if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) return false;
      for (let n = el; n && n !== document.body; n = n.parentElement) {
        if (n.getAttribute && n.getAttribute('aria-hidden') === 'true') return false;
        const cs = getComputedStyle(n);
        if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return false;
      }
      return true;
    } catch (e) { return false; }
  }
  function composerText(el) {
    if (!el) return '';
    return (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') ? (el.value || '') : (el.innerText || el.textContent || '');
  }
  // form textarea 原生 setter 回填（XGuru 0.1.24 composer-polish 口径）
  function setNativeValue(el, text) {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, 'value');
    if (desc && desc.set) desc.set.call(el, text); else el.value = text;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  // 可编辑文本控件判定（照搬 XGuru 商店版 0.1.26 src/content/share.js
  // isEditableTextControl）：disabled/readOnly/aria-disabled 的框不算
  // composer，免得填入静默失败还报成功。
  function isEditableTextControl(el) {
    if (!el) return false;
    if (el.disabled || el.readOnly) return false;
    if (el.getAttribute && el.getAttribute('aria-disabled') === 'true') return false;
    return true;
  }
  function composerCandidates(scope) {
    // 0.1.26 share.js composerEditor 新增 'textarea'（x-web 新版发帖框）；
    // 咱们候选是全文档扫，收窄到 dialog 内 textarea 防误认搜索框等。
    const sel = '[data-testid^="tweetTextarea_"], [role="textbox"][contenteditable], ' +
      '[data-lexical-editor="true"], [contenteditable="plaintext-only"], [contenteditable="true"], form textarea, ' +
      '[role="dialog"] textarea, dialog textarea';
    const out = [];
    scope.querySelectorAll(sel).forEach((el) => {
      if (root && root.contains(el)) return; // 自己的面板不算发帖框
      const ce = el.getAttribute('contenteditable');
      const editable = el.isContentEditable === true || ce === 'true' || ce === 'plaintext-only' ||
        el.getAttribute('data-lexical-editor') === 'true' || el.tagName === 'TEXTAREA';
      if (!editable) return;
      // 只留可编辑根：子段落 isContentEditable 也为 true，派发给它会静默失败
      const host = el.closest ? el.closest('[contenteditable="true"], [contenteditable="plaintext-only"], [data-lexical-editor="true"]') : null;
      const node = host || el;
      if (!isEditableTextControl(node)) return;
      if (out.indexOf(node) < 0) out.push(node);
    });
    return out;
  }
  function pickComposer(list, preferEmpty) {
    let best = null, bestScore = -Infinity;
    list.forEach((el, i) => {
      let score = i; // 同分取靠后的（后渲染的通常是当前弹窗的框）
      if (composerVisible(el)) score += 100;
      if (el.getAttribute('data-lexical-editor') === 'true' ||
          el.getAttribute('contenteditable') === 'plaintext-only') score += 20;
      if (/^tweetTextarea_/.test(el.getAttribute('data-testid') || '')) score += 10;
      const empty = !composerText(el).replace(/[​-‍﻿\s]/g, '');
      if (preferEmpty ? empty : !empty) score += 5;
      if (score > bestScore) { bestScore = score; best = el; }
    });
    return bestScore >= 100 ? best : null; // 不可见的一律不用，宁可报没找到
  }
  function findComposer(opts) {
    const preferEmpty = !!(opts && opts.preferEmpty);
    const dialogs = document.querySelectorAll('dialog, [role="dialog"], [aria-modal="true"]');
    for (let d = dialogs.length - 1; d >= 0; d--) {
      if (root && (dialogs[d] === root || root.contains(dialogs[d]))) continue;
      const hit = pickComposer(composerCandidates(dialogs[d]), preferEmpty);
      if (hit) return hit;
    }
    return pickComposer(composerCandidates(document), preferEmpty);
  }

  function readComposer(silent) {
    if (silent && prefillUntrusted && $('xfInput') && $('xfInput').value.trim()) return false;
    const ed = findComposer();
    if (!ed) { if (!silent) setStatus(t('没找到 X 输入框，请先打开发帖或回复框'), true); return false; }
    const text = composerText(ed).trim();
    if (!text) { if (!silent) setStatus(t('当前输入框是空的'), true); return false; }
    prefillUntrusted = false;
    $('xfInput').value = text.slice(0, C.MAX_INPUT);
    const tc0 = $('xfTopicClear'); if (tc0) tc0.hidden = false;
    syncFoot();
    sourceCtx = null; srcExpanded = false;
    syncSourceCard(text.replace(/\s+/g, ' ').slice(0, 160));
    if (!silent) setStatus(t('已读取当前草稿'));
    return true;
  }

  // 填入发帖框（缺陷#7，照原版 share.js fillComposerText/fillEditorText）：
  // 目标框绑定（sourceCtx 的 inlineComposerEl/replyTargetEl 优先）、替换而非追加
  // （先全选再插入）、landed 全文稳定校验（连续 3 次命中）。只填入不发布；
  // 发布是另一个用户点击动作（publishDraft）。
  function boundComposer() {
    if (!sourceCtx) return null;
    const scopes = [sourceCtx.inlineComposerEl, sourceCtx.replyTargetEl];
    for (const scope of scopes) {
      if (scope && scope.isConnected) {
        const hit = pickComposer(composerCandidates(scope), false)
          || (scope.isContentEditable || scope.tagName === 'TEXTAREA' ? scope : null);
        if (hit) return hit;
      }
    }
    return null;
  }
  async function pasteIntoComposer(text0, opts) {
    const o = opts || {};
    const text = (window.XAM&&window.XAM.Text&&window.XAM.Text.sanitizeDraft?window.XAM.Text.sanitizeDraft(text0):String(text0||'').trim());
    if (!text) { setStatus(t('还没有可填入的内容'), true); return false; }
    let ed = o.targetEl && o.targetEl.isConnected ? o.targetEl : boundComposer();
    if (!ed && sourceCtx && sourceCtx.replyTargetEl && sourceCtx.replyTargetEl.isConnected && activeTask === 'reply') {
      // 绑定的推文还没展开回复框：点它的回复按钮展开，再等内联编辑器出现
      const btn = sourceCtx.replyTargetEl.querySelector('[data-testid="reply"]');
      if (btn) {
        btn.click();
        for (let i = 0; i < 25 && !ed; i++) {
          await new Promise((r) => setTimeout(r, 200));
          ed = boundComposer();
        }
      }
    }
    if (!ed) ed = findComposer({ preferEmpty: true });
    if (!ed) { setStatus(t('没找到 X 输入框，请先打开发帖或回复框'), true); return false; }
    const norm = (s) => String(s || '').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ').trim();
    if (o.requireEmpty && norm(composerText(ed))) {
      setStatus(t('输入框已有内容，未填入，请先清空'), true);
      return false;
    }
    const want = norm(text);
    const landedOnce = () => norm(composerText(ed)) === want || norm(composerText(ed)).indexOf(want) >= 0;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const waitStable = async (timeoutMs) => {
      const deadline = Date.now() + timeoutMs;
      let hits = 0;
      while (Date.now() < deadline) {
        if (landedOnce()) { hits++; if (hits >= 3) return true; }
        else hits = 0;
        await wait(100);
      }
      return landedOnce();
    };
    const selectAll = () => {
      try {
        ed.focus();
        const sel = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(ed);
        sel.removeAllRanges();
        sel.addRange(range);
      } catch (e) {}
    };
    const steps = (ed.tagName === 'TEXTAREA' || ed.tagName === 'INPUT') ? [
      () => { ed.focus(); setNativeValue(ed, text); },
    ] : [
      () => { // 1) 全选后粘贴，交给 Lexical/Draft 替换选区
        selectAll();
        const dt = new DataTransfer();
        dt.setData('text/plain', text);
        ed.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
      },
      () => { // 2) 全选后 beforeinput insertText
        selectAll();
        ed.dispatchEvent(new InputEvent('beforeinput', {
          inputType: 'insertText', data: text, bubbles: true, cancelable: true, composed: true,
        }));
      },
      () => { // 3) execCommand replace 兜底
        selectAll();
        document.execCommand('insertText', false, text);
      },
    ];
    for (const step of steps) {
      try { step(); } catch (e) {}
      if (await waitStable(1800)) break;
    }
    if (landedOnce()) {
      if (selectedPhotos().length) await attachSelectedPhotos(ed);
      if (!o.quiet) setStatus(t('已填入输入框，发送前请自行确认'));
      recordAdopted(text);
      return ed;
    }
    setStatus(t('填入失败，请点复制后手动粘贴'), true);
    return false;
  }
  // 采纳落账（遗漏#5）：填入/发布成功后记 snippet+分身+模板，后续与真实发帖匹配
  function recordAdopted(text) {
    try {
      const acct = { copilot: state.copilot };
      C.recordAdoptedDraft(acct, {
        text,
        voiceHandle: benchVoice.mode === 'benchmark' ? benchVoice.handle : benchVoice.mode === 'custom' ? 'cv:' + benchVoice.id : '',
        templateId: activeStyle,
        sourceType: sourceCtx && sourceCtx.source ? 'source' : 'free',
        sourceHandle: sourceCtx && sourceCtx.source ? (sourceCtx.source.authorHandle || '') : '',
        sourceId: sourceCtx && sourceCtx.source ? (sourceCtx.source.id || '') : '',
      });
      state.copilot = acct.copilot;
      saveState();
    } catch (e) {}
  }

  // 流式调用（遗漏#7）：走 background port 边收边预览；port 不可用时回退普通消息
  function callAIStream(payload, onPartial) {
    return new Promise((resolve) => {
      let settled = false;
      const done = (res) => { if (!settled) { settled = true; resolve(res); } };
      try {
        const port = chrome.runtime.connect({ name: 'xam_ai_stream' });
        const guard = setTimeout(() => { try { port.disconnect(); } catch (e) {} callAI(payload).then(done); }, 200000);
        port.onMessage.addListener((msg) => {
          if (!msg) return;
          if (msg.type === 'partial') { if (onPartial) onPartial(String(msg.text || '')); return; }
          if (msg.type === 'done') {
            clearTimeout(guard);
            try { port.disconnect(); } catch (e) {}
            done(msg.ok ? { ok: true, text: msg.text, truncated: msg.truncated, interrupted: msg.interrupted, engine: msg.engine, dailyQuota: msg.dailyQuota }
              : { ok: false, error: msg.error, status: msg.status, retried: msg.retried, code: msg.code, cancelled: msg.cancelled, reason: msg.reason, needWarmup: msg.needWarmup, degradeTo: msg.degradeTo });
          }
        });
        port.onDisconnect.addListener(() => {
          clearTimeout(guard);
          if (!settled) callAI(payload).then(done);
        });
        port.postMessage({ type: 'xam_ai', payload });
      } catch (e) {
        callAI(payload).then(done);
      }
    });
  }
  function callAI(payload) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage({ type: 'xam_ai', payload }, (res) => {
          const err = chrome.runtime && chrome.runtime.lastError;
          resolve(err ? { ok: false, error: t('扩展已更新，请刷新页面后重试') } : res);
        });
      } catch (e) { resolve({ ok: false, error: t('扩展已更新，请刷新页面后重试') }); }
    });
  }

  function weightedOf(text) {
    const WC = G.XAM && G.XAM.WorkbenchCore;
    return WC && WC.weightedChars ? WC.weightedChars(text) : String(text || '').length;
  }
  function renderDrafts() {
    const box = $('xfDrafts'), dots = $('xfDots'), out = $('xfOutput');
    if (!box || !drafts.length) return;
    // 商店版 view.js:5418 草稿卡：方向 N · 角度 / 字数填充胶囊 / ✓ 已选中
    box.classList.toggle('xf-carousel-stack', activeTask === 'reply');
    box.innerHTML = drafts.map((text, i) => {
      const w = weightedOf(text);
      const fillPct = Math.max(0, Math.min(100, Math.round(w / 280 * 100)));
      return '<div class="xf-draft' + (i === draftIndex ? ' on' : '') + '" data-xf-pick="' + i + '">' +
      '<div class="xf-dc-head"><span class="xf-dc-tag">' + escapeHtml(t('方向') + ' ' + (i + 1) + (draftAngles[i] ? ' · ' + draftAngles[i] : '')) + '</span>' +
      '<span class="xf-dc-right"><span class="xf-dc-count' + (w > 280 ? ' over' : w > 250 ? ' warn' : '') + '" style="--draft-fill:' + fillPct + '%">' + w + ' ' + t('字') + '</span>' +
      '<span class="xf-dc-pick' + (i === draftIndex ? ' on' : '') + '">' + (i === draftIndex ? '✓ ' + t('已选中') : t('点击选中')) + '</span></span></div>' +
      '<textarea class="xf-dc-text" data-xf-draft="' + i + '" rows="' + (activeTask === 'reply' ? 3 : 9) + '" placeholder="' +
      escapeHtml(t(activeTask === 'reply' ? '可在这里直接微调回复…' : '可在这里直接微调草稿…')) + '">' + escapeHtml(text) + '</textarea></div>';
    }).join('');
    dots.innerHTML = '<span class="xf-dots">' + drafts.map((_, i) => '<button type="button" class="xf-dot' + (i === draftIndex ? ' on' : '') +
      '" data-xf-pick="' + i + '" aria-label="' + t('切换到方向') + ' ' + (i + 1) + '"></button>').join('') + '</span>' +
      '<span class="xf-swipe-tip">' + escapeHtml(L3('右滑看 {n} 个方向 · 点选发布', 'Swipe for {n} directions · tap to pick', '右スワイプで{n}方向 · タップで選択').replace('{n}', drafts.length)) + '</span>';
    box.hidden = busy; dots.hidden = busy; // 生成中舞台独占（商店版 loading 态）
    if (out) out.value = collectSelected();
    const empty = $('xfEmpty');
    if (empty) empty.hidden = true;
    syncFoot();
  }

  const escapeHtml = (typeof window !== 'undefined' && window.XAM && window.XAM.Text && window.XAM.Text.esc) || ((s) => String(s == null ? '' : s).replace(/[\u202a-\u202e\u2066-\u2069]/g, '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))); // 统一口径 text-core

  function collectSelected() {
    const areas = document.querySelectorAll('[data-xf-draft]');
    for (const el of areas) {
      if (Number(el.dataset.xfDraft) === draftIndex) return el.value;
    }
    return drafts[draftIndex] || '';
  }

  function pickDraft(i) {
    const next = Number(i);
    if (!Number.isFinite(next) || next < 0 || next >= drafts.length) return;
    drafts[draftIndex] = collectSelected();
    draftIndex = next;
    renderDrafts();
  }

  // 生成舞台（商店版 main.js:5831 syncCopilotCast + share.js startLoadingWaves）：
  // 精灵本体弹性飞入舞台换 writer 抱笔 sprite，分身卡从 chip 位飞入舞台左侧
  // rotate(-9deg)，点阵 canvas 波纹 + 彩虹描边 + 黑胶囊进度文案。
  let wavesRaf = 0, wavesStop = null;
  function startWaves() {
    const cv = $('xfLdWaves'), stage = $('xfLoading');
    if (!cv || !stage || !cv.getContext) return;
    stopWaves();
    const ctx = cv.getContext('2d');
    const draw = (now) => {
      const w = stage.clientWidth || 300, h = stage.clientHeight || 188;
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      ctx.clearRect(0, 0, w, h);
      const step = Math.max(8, Math.ceil(Math.sqrt(w * h / 3600)));
      const t0 = now / 1000;
      for (let y = step / 2; y < h; y += step) {
        for (let x = step / 2; x < w; x += step) {
          const ripple = Math.sin(x * 0.045 + t0 * 1.7) * Math.cos(y * 0.06 - t0 * 1.3)
            + 0.6 * Math.sin((x + y) * 0.03 - t0 * 2.1);
          const intensity = 0.1 + 0.9 * Math.pow((ripple / 1.6 + 1) / 2, 3);
          const size = 1.1 + intensity * 1.3;
          ctx.fillStyle = 'rgba(97,132,196,' + (0.035 + intensity * 0.13).toFixed(3) + ')';
          ctx.fillRect(x - (size + 1) / 2, y - (size + 1) / 2, size + 1, size + 1);
          ctx.fillStyle = 'rgba(255,255,255,' + (0.12 + intensity * 0.65).toFixed(3) + ')';
          ctx.fillRect(x - size / 2, y - size / 2, size, size);
        }
      }
    };
    if (reducedMotion()) { draw(0); return; }
    let last = 0, alive = true;
    wavesStop = () => { alive = false; };
    const loop = (now) => {
      if (!alive) return;
      if (now - last >= 50) { last = now; draw(now); }
      wavesRaf = requestAnimationFrame(loop);
    };
    wavesRaf = requestAnimationFrame(loop);
  }
  function stopWaves() {
    if (wavesStop) { wavesStop(); wavesStop = null; }
    if (wavesRaf) { cancelAnimationFrame(wavesRaf); wavesRaf = 0; }
  }
  function castToStage() {
    const mascot = $('xfMascot'), stage = $('xfLoading'), panel = $('xfPanel');
    if (!mascot || !stage || !panel) return;
    syncCastCard();
    const work = $('xfWork'), cloud = mascot.querySelector('.xf-mascot-cloud');
    if (work) {
      work.innerHTML = C.loadingSpirit(activeTask === 'reply' ? 'reply' : loadingPhase === 'fetch' ? 'scout' : 'writer');
      work.hidden = false;
    }
    if (cloud) cloud.hidden = true;
    mascot.classList.add('casting');
    const pr = panel.getBoundingClientRect(), sr = stage.getBoundingClientRect();
    const mr = mascot.getBoundingClientRect();
    const has = hasVoice();
    // 商店版 main.js:5876 目标位：有分身精灵中心右偏 26、卡中心左偏 66，
    // 舞台纵位在胶囊上方 32（无分身 25）
    const targetCx = sr.left + sr.width / 2 + (has ? 26 : 0);
    const targetCy = sr.bottom - 42 - (has ? 32 : 25) - 30;
    const dx = Math.round(targetCx - (mr.left + mr.width / 2));
    const dy = Math.round(targetCy - (mr.top + mr.height / 2));
    mascot.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
    const card = $('xfCastCard');
    if (card && has) {
      const chip = document.querySelector('#xfPersonaList .xf-persona-ava.on');
      const cr = chip ? chip.getBoundingClientRect() : null;
      if (cr && !card.classList.contains('casting')) {
        card.style.left = Math.round(cr.left + cr.width / 2 - 28 - pr.left) + 'px';
        card.style.top = Math.round(cr.top + cr.height / 2 - 35 - pr.top) + 'px';
        card.style.transform = 'scale(.52) rotate(0deg)';
        card.style.opacity = '0';
        void card.offsetWidth;
      }
      card.hidden = false;
      card.classList.add('casting');
      card.style.left = Math.round(sr.left + sr.width / 2 - 66 - 28 - pr.left) + 'px';
      card.style.top = Math.round(targetCy - 35 - pr.top) + 'px';
      card.style.transform = 'scale(1) rotate(-9deg)';
      card.style.opacity = '1';
    }
    startWaves();
  }
  function castBack() {
    stopWaves();
    const mascot = $('xfMascot');
    if (mascot) {
      mascot.classList.remove('casting');
      mascot.style.transform = '';
      const work = $('xfWork'), cloud = mascot.querySelector('.xf-mascot-cloud');
      if (work) { work.hidden = true; work.innerHTML = ''; }
      if (cloud) cloud.hidden = false;
    }
    const card = $('xfCastCard');
    if (card) {
      card.classList.remove('casting');
      card.style.opacity = '0';
      card.style.transform = 'scale(.52) rotate(0deg)';
      setTimeout(() => { if (!busy) card.hidden = true; }, 380);
    }
  }
  function setLoadingText() {
    const el = $('xfLoadingText');
    if (!el) return;
    const v = curVoice();
    el.textContent = loadingPhase === 'fetch'
      ? t('正在拉取 ') + v.name + t(' 近期推文…')
      : activeTask === 'reply' ? t('正在生成回复…')
      : isQuoteMode() ? t('正在生成引用贴…')
      : hasVoice() ? L3('正在用「{n}」风格起草…', 'Drafting in {n}\'s voice…', '「{n}」スタイルで起草中…').replace('{n}', v.name)
      : t('正在生成草稿…');
  }

  async function run() {
    if (busy) return;
    const seq = ++runSeq;
    const inputText = C.cleanInput(($('xfInput') || {}).value);
    const direction = C.normalizeIdea(($('xfDirection') || {}).value || '');
    const lang = uiLang();
    const isReply = activeTask === 'reply';
    const structured = activeTask === 'write' || isReply;
    // 选题语义（缺陷#25）：write 的输入框是 topic（120），来源原帖走 sourceCtx；
    // 无来源时输入即选题；有来源时输入可作选题覆盖。reply 输入是评论来源。
    if (!inputText && !(sourceCtx && sourceCtx.source) && !direction) {
      // 商店版 main.js:3462 需选题为空报错并聚焦选题框
      setStatus(t(activeTask === 'write' ? '请先填写你要写的创作选题' : '请先输入内容或读取输入框'), true);
      const inp0 = $('xfInput'); if (inp0) inp0.focus();
      return;
    }
    busy = true;
    headlineMode = 'loading';
    loadingPhase = hasVoice() && curVoice().kind !== 'custom' ? 'fetch' : 'draft';
    clearParamsChanged();
    if (root) root.classList.add('is-casting');
    const empty = $('xfEmpty'), loading = $('xfLoading'), box = $('xfDrafts'), dots = $('xfDots');
    if (empty) empty.hidden = true;
    if (loading) loading.hidden = false;
    if (box) box.hidden = true;
    if (dots) dots.hidden = true;
    setLoadingText();
    refreshHeadline(); syncFoot(); syncIdeaBoxes();
    requestAnimationFrame(castToStage);
    setStatus('');
    const finishBusy = (mode) => {
      busy = false;
      loadingPhase = '';
      headlineMode = mode || (drafts.length ? 'done' : 'pre');
      if (root) root.classList.remove('is-casting');
      castBack();
      if (loading) loading.hidden = true;
      refreshHeadline(); syncFoot(); syncIdeaBoxes();
      if (drafts.length) renderDrafts();
    };

    // voice 与 template 两维度（缺陷#1）：选了分身就注入，与当前风格无关；
    // 无分身/无样本停止生成并明确报错（缺陷#2），不拿空样本硬生成。
    let voiceLines = '';
    const voiceKind = curVoice().kind;
    const benchLike = voiceKind === 'bench' || voiceKind === 'temp';
    if (structured && benchLike) {
      const BX = G.XAM && G.XAM.benchmarks;
      let voice = null;
      if (voiceKind === 'temp' && tempVoicePack && tempVoicePack.samples && tempVoicePack.samples.length) {
        voice = tempVoicePack;
      } else if (voiceKind === 'temp' && BX && BX.fetchTweets) {
        // 临时参考不入对标库：直拉样本内存组包
        const BC = G.XAM && G.XAM.BenchmarksCore;
        const res = await new Promise((r) => BX.fetchTweets(tempRef.handle, r));
        if (res && res.ok && res.posts && res.posts.length && BC && BC.extractBenchmarkVoiceSamples) {
          const tmp = { handle: tempRef.handle, name: (res.profile && res.profile.name) || tempRef.handle, posts: res.posts, updatedAt: Date.now() };
          voice = BC.extractBenchmarkVoiceSamples(tmp, { maxCount: 5 });
          if (voice) { voice.mode = 'benchmark'; tempVoicePack = voice; }
        }
      } else if (BX && BX.voiceForHandle) {
        voice = await new Promise((r) => BX.voiceForHandle(benchVoice.handle, {
          excludeTweetId: sourceCtx && sourceCtx.source ? sourceCtx.source.id : '',
        }, r));
      }
      if (seq !== runSeq) { finishBusy(); return; }
      if (!voice || !voice.samples || !voice.samples.length) {
        finishBusy('error');
        setStatus(t('分身 @') + benchVoice.handle + t(' 还没有可用样本（拉取失败或近期无原创帖），已停止生成；换一位分身或稍后重试'), true);
        return;
      }
      voiceLines = BX.buildVoiceLines(voice, lang, isReply);
    } else if (activeStyle === 'follow' && !hasVoice()) {
      finishBusy('error');
      setStatus(t('先在对标里选一位分身，再用跟随分身'), true);
      return;
    }
    loadingPhase = 'draft';
    setLoadingText(); refreshHeadline();
    if (busy) requestAnimationFrame(castToStage);

    let sys, user, maxTokens = 2400;
    if (structured) {
      // 本人风格 DNA（遗漏#4）：无分身时用本人近 90 天高曝光原创帖
      let dna = { samples: [], avgLen: 120 };
      if (!hasVoice()) {
        const posts = await new Promise((r) => refreshMyPosts(r));
        if (seq !== runSeq) { finishBusy(); return; }
        dna = C.extractDna(posts);
      }
      const src = Object.assign({}, (sourceCtx && sourceCtx.source) || {});
      if (isReply && inputText && !src.text) { src.text = inputText; src.isReply = true; }
      const topic = !isReply ? C.normalizeTopic(inputText) : '';
      const prompt = C.buildStructuredPrompt({
        mode: isReply ? 'reply' : 'post',
        lang,
        sourceTweet: src,
        topic,
        idea: direction,
        persona: currentPersona(),
        voiceLines,
        dna,
        templateLabel: t(STYLE_LABELS[activeStyle] || ''),
        templateRule: styleRule(activeStyle, lang),
        freeWrite: !isReply && !src.text,
      });
      sys = lang === 'en'
        ? 'You are an X creator writing copilot. Follow the output format exactly.'
        : lang === 'ja' ? 'あなたは X クリエイターの執筆副操縦士です。出力形式を厳密に守ってください。'
        : '你是 X 创作者的写作副驾，严格按要求输出格式。';
      user = prompt;
    } else {
      // 通用任务分任务规则（缺陷#26）：polish/translate/summarize/topics 单输出、
      // 不注入风格/persona/方向；rewrite 三版本。
      const targetLang = (($('xfLang') || {}).value || 'zh');
      const wrapU = (label, v) => (window.XAM && window.XAM.Text && window.XAM.Text.wrapUntrusted)
        ? window.XAM.Text.wrapUntrusted(label, v)
        : '<<<' + label + '>>>\n' + String(v || '').replace(/<<<[^>]*>>>/g, '') + '\n<<<END_' + label + '>>>';
      const promptText = prefillUntrusted ? wrapU('PREFILL', inputText) : inputText;
      const p = C.buildVariantsPrompt(activeTask, promptText, { uiLang: lang, targetLang }, t,
        activeTask === 'rewrite' ? t(STYLE_LABELS[activeStyle]) : '',
        activeTask === 'rewrite' ? direction : '', 3);
      sys = p.system;
      user = p.user;
      maxTokens = activeTask === 'topics' ? 900 : 1600;
    }
    // useStyle:false —— persona 已在 prompt 内统一注入，后台 notes 不再叠加（缺陷#24）
    const res = await callAIStream(
      { system: sys, user, useStyle: false, useVoice: false, maxTokens },
      (partial) => {
        if (seq !== runSeq || !structured && activeTask !== 'rewrite') return;
        const parsed = C.parseCopilotDrafts(partial, 3);
        if (parsed.drafts.length) {
          drafts = parsed.drafts; draftAngles = parsed.angles; draftReason = parsed.reason;
          draftIndex = Math.min(draftIndex, drafts.length - 1);
          renderDrafts();
        }
      });
    if (seq !== runSeq) { finishBusy(); return; } // 旧请求晚回不覆盖（缺陷#28）
    if (!res || !res.ok) {
      finishBusy('error');
      // Grok 取消（0.1.26 background grok-cancel）：reason=abort 不当失败报错
      if (res && res.cancelled) setStatus(L3('已取消', 'Cancelled', 'キャンセルしました'));
      else setStatus((res && res.error) || t('生成失败，请检查 AI 接口配置'), true, res);
      return;
    }
    finishBusy('done');
    stashDrafts();
    if (structured || activeTask === 'rewrite') {
      const parsed = C.parseCopilotDrafts(res.text, 3);
      drafts = parsed.drafts; draftAngles = parsed.angles; draftReason = parsed.reason;
    } else {
      drafts = [String(res.text || '').trim()].filter(Boolean);
      draftAngles = []; draftReason = '';
    }
    if (!drafts.length) {
      // 失败只记结构分类不记文本（0.1.26 copilot describeDraftParseFailure；
      // 咱们无遥测，仅本地 console.debug）
      try { console.debug('[xam] draft parse failure', C.describeDraftParseFailure(res.text)); } catch (e) {}
      headlineMode = 'error'; refreshHeadline(); syncFoot();
      setStatus(t('生成结果为空，请再试一次'), true);
      return;
    }
    draftIndex = 0;
    generatedKey = cacheKey();
    draftCache[generatedKey] = { drafts: drafts.slice(), angles: draftAngles.slice(), reason: draftReason, draftIndex };
    persistDraftCache();
    renderDrafts();
    // 结构化草稿完整性（0.1.26 grok-image isIncompleteStructuredDraft）：
    // WHY-only/未闭合围栏/末行 ANGLE 的半截结果按截断提示，不静默当完成。
    const incompleteDraft = (structured || activeTask === 'rewrite')
      && C.isIncompleteStructuredDraft && C.isIncompleteStructuredDraft(res.text);
    setStatus(res.truncated || res.interrupted || incompleteDraft
      ? t('生成被截断/中断，以上为已收到部分，请核对后再用')
      : t('完成，内容可编辑；填入与发布都由你点击'));
  }

  // 一键发布/一键回复（遗漏#2，照原版 main.js:5357-5442 + share.js fillComposerText）：
  // 仅用户点击触发；先填入绑定目标框，再点发送并确认；找不到编辑器时走 intent
  // 兜底（quote 带 quoteUrl，遗漏#9）。成功后采纳落账。
  async function publishDraft() {
    if (publishing || busy) return;
    publishing = true; syncFoot();
    try { await publishDraftInner(); } finally { publishing = false; syncFoot(); }
  }
  async function publishDraftInner() {
    if (selectedPhotos().length) {
      setStatus(t('已选图片时请用填入后手动发送，不自动发布'), true);
      return;
    }
    const text = (window.XAM && window.XAM.Text && window.XAM.Text.sanitizeDraft
      ? window.XAM.Text.sanitizeDraft(collectSelected()) : String(collectSelected() || '').trim());
    if (!text) { setStatus(t('还没有可发布的内容'), true); return; }
    const isReply = activeTask === 'reply';
    const src = sourceCtx && sourceCtx.source;
    // 回复且有目标推文 id：复用巡查 inlineReply（定位卡片→展开→填入→发送→确认）
    if (isReply && src && src.id && G.XAM.replyReview && G.XAM.replyReview.inlineReply) {
      setStatus(t('正在一键回复…'));
      const ok = await new Promise((r) => G.XAM.replyReview.inlineReply(src.id, text, true, r));
      if (ok === true) { recordAdopted(text); setStatus(t('已回复')); }
      else if (ok === 'unknown') setStatus(t('发送结果未确认，请到原帖核对，不要重复发送'), true);
      else setStatus(t('一键回复失败，请改用填入后手动发送'), true);
      return;
    }
    const quotePublishUrl = sourceCtx && sourceCtx.quoteUrl && activeStyle === 'question' ? sourceCtx.quoteUrl : '';
    if (quotePublishUrl && !isReply) {
      window.open('https://x.com/intent/post?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(quotePublishUrl), '_blank', 'noopener');
      recordAdopted(text);
      setStatus(t('已打开 X 引用发布页，请确认后发送'));
      return;
    }
    const ed = await pasteIntoComposer(text, { quiet: true });
    if (!ed) {
      // intent 兜底：quote 模板带 quoteUrl，其余普通发帖/回复
      const quoteUrl = sourceCtx && sourceCtx.quoteUrl && activeStyle === 'question' ? sourceCtx.quoteUrl : '';
      const url = 'https://x.com/intent/post?text=' + encodeURIComponent(text)
        + (quoteUrl ? '&url=' + encodeURIComponent(quoteUrl) : '')
        + (isReply && src && src.id ? '&in_reply_to=' + encodeURIComponent(src.id) : '');
      window.open(url, '_blank', 'noopener');
      recordAdopted(text);
      setStatus(t('已打开 X 发布页，请确认后发送'));
      return;
    }
    // 找发送按钮：编辑器所在 dialog/article 内的 tweetButton
    const scope = ed.closest('[role="dialog"], dialog, article') || document;
    const findBtn = () => scope.querySelector('[data-testid="tweetButton"], [data-testid="tweetButtonInline"]');
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    let btn = null;
    for (let i = 0; i < 40; i++) {
      btn = findBtn();
      if (btn && !btn.disabled && btn.getAttribute('aria-disabled') !== 'true') break;
      await wait(200);
    }
    if (!btn || btn.disabled || btn.getAttribute('aria-disabled') === 'true') {
      setStatus(t('已填入输入框，发送按钮未就绪，请手动确认发送'), true);
      return;
    }
    await wait(350);
    btn.click();
    // 发布确认：编辑器清空或弹窗关闭（弱证据），12 秒内判定
    const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
    for (let i = 0; i < 60; i++) {
      await wait(200);
      const cleared = !ed.isConnected || !norm(ed.textContent);
      const toast = document.querySelector('[data-testid="toast"]');
      if (cleared || toast) {
        recordAdopted(text);
        setStatus(t(isReply ? '已回复' : '已发布'));
        return;
      }
    }
    setStatus(t('已点击发送但未确认结果，请到主页核对，不要重复发送'), true);
  }

  // 任意推文完整拆解（遗漏#8）：HOOK/WHY/FORMULA/REUSE 四段 + 借势写稿
  async function openBreakdown(source, insight, sourceEl) {
    ensureRoot();
    breakdownCtx = { source: source || {}, insight: insight || {} };
    if ($('xfPanel') && $('xfPanel').hidden) openPanel(sourceEl || null);
    const box = $('xfBreakdown');
    if (!box) return;
    box.hidden = false;
    box.innerHTML = '<div class="xf-bd-loading">' + t('正在拆解这条推文…') + '</div>';
    const lang = uiLang();
    const prompt = C.buildBreakdownPrompt({ sourceTweet: breakdownCtx.source, insight: breakdownCtx.insight, lang });
    const seq = ++runSeq;
    const renderBd = (bd, streaming) => {
      const seg = (label, v) => v ? '<div class="xf-bd-seg"><b>' + label + '</b><p>' + escapeHtml(v) + '</p></div>' : '';
      box.innerHTML = '<div class="xf-bd-head"><b>' + t('爆款拆解') + '</b>' +
        '<button type="button" id="xfBdClose">×</button></div>' +
        seg('HOOK', bd.hook) + seg('WHY', bd.why) + seg('FORMULA', bd.formula) + seg('REUSE', bd.reuse) +
        (streaming ? '<div class="xf-bd-loading">' + t('生成中…') + '</div>' : '') +
        '<div class="xf-bd-acts"><button type="button" id="xfBdCopy">' + t('复制拆解') + '</button>' +
        '<button type="button" id="xfBdWrite" class="xf-primary">' + t('借势写一条') + '</button></div>';
      const close = $('xfBdClose');
      if (close) close.addEventListener('click', () => { box.hidden = true; });
      const copy = $('xfBdCopy');
      if (copy) copy.addEventListener('click', async () => {
        const txt = ['[HOOK] ' + bd.hook, '[WHY] ' + bd.why, '[FORMULA] ' + bd.formula, '[REUSE] ' + bd.reuse].join('\n');
        try { await navigator.clipboard.writeText(txt); setStatus(t('拆解已复制')); }
        catch (e) { setStatus(t('复制失败，请手动选中内容'), true); }
      });
      const write = $('xfBdWrite');
      if (write) write.addEventListener('click', () => {
        const seed = C.buildBreakdownIdeaSeed(bd, lang);
        const dir = $('xfDirection');
        if (dir) { dir.value = seed; state.direction = seed; saveState(); }
        sourceCtx = { source: breakdownCtx.source, task: 'write' };
        chooseTask('write');
        box.hidden = true;
        setStatus(t('已把拆解套路填入创作思路，填选题后开始写稿'));
        const inp = $('xfInput'); if (inp) inp.focus();
      });
    };
    const res = await callAIStream(
      { system: lang === 'en' ? 'You dissect viral X posts.' : lang === 'ja' ? 'バズ投稿を分解します。' : '你拆解 X 爆款推文。',
        user: prompt, useStyle: false, useVoice: false, maxTokens: 1200 },
      (partial) => { if (seq === runSeq) renderBd(C.parseBreakdownResponse(partial), true); });
    if (seq !== runSeq) return;
    if (!res || !res.ok) {
      box.innerHTML = '<div class="xf-bd-loading">' + escapeHtml((res && res.error) || t('拆解失败，请检查 AI 接口配置')) + '</div>';
      return;
    }
    renderBd(C.parseBreakdownResponse(res.text), false);
  }

  async function copyResult() {
    const text = (window.XAM&&window.XAM.Text&&window.XAM.Text.sanitizeDraft?window.XAM.Text.sanitizeDraft(collectSelected()):String(collectSelected()||'').trim());
    if (!text) { setStatus(t('还没有可复制的内容'), true); return; }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(text);
      else {
        const ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); const okCopy = document.execCommand('copy'); ta.remove();
        if (!okCopy) throw new Error('copy failed');
      }
      setStatus(t('已复制，可粘贴到 X 的编辑框；不会自动发送'));
    } catch (e) { setStatus(t('复制失败，请手动选中内容'), true); }
  }

  function togglePersona(force) {
    personaOpen = force != null ? !!force : !personaOpen;
    const bar = $('xfPersonaToggle'), drawer = $('xfPersonaDrawer');
    if (bar) {
      bar.classList.toggle('open', personaOpen);
      bar.setAttribute('aria-expanded', String(personaOpen));
    }
    if (drawer) drawer.hidden = !personaOpen;
    syncPersonaDrawer();
    if (personaOpen) { const ta = $('xfPersona'); if (ta) ta.focus(); }
  }

  function refreshPersonaCount() {
    const el = $('xfPersonaCount'); const ta = $('xfPersona');
    if (el && ta) el.textContent = ta.value.length + '/2500';
    const clr = $('xfPersonaClear');
    if (clr && ta) clr.hidden = !ta.value;
  }
  function refreshPersonaBadge() {
    const badge = $('xfPersonaBadge');
    if (!badge) return;
    const on = !!currentPersona();
    badge.textContent = on ? '✓ ' + t('已生效') : t('默认');
    badge.classList.toggle('on', on);
    badge.classList.toggle('is-active', on);
  }

  function savePersona(runAfter) {
    const val = C.normalizePersona(($('xfPersona') || {}).value || '');
    setCurrentPersona(val);
    const ta = $('xfPersona'); if (ta) ta.value = val;
    saveState();
    togglePersona(false);
    // 商店版 main.js:8819 保存收起+按分身提示
    setStatus(val
      ? (personaKey() ? L3('已保存「{n}」的写作偏好', 'Saved {n}\'s writing preference', '「{n}」の執筆設定を保存').replace('{n}', curVoice().name) : t('已保存为默认写法'))
      : t('已清空这个分身的写作偏好'));
    if (runAfter) run();
  }
  function clearPersona() {
    const ta = $('xfPersona'); if (ta) ta.value = '';
    setCurrentPersona('');
    saveState();
    syncPersonaDrawer();
    setStatus(t('已清空这个分身的写作偏好'));
  }

  function setMute(kind) {
    muteOpen = false;
    const wrap = document.querySelector('.xf-mute-wrap');
    if (wrap) {
      const menu = wrap.querySelector('.xf-mute-menu');
      const btn = $('xfMuteToggle');
      if (menu) menu.remove();
      if (btn) { btn.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); }
    }
    if (kind === 'today' || kind === '2h') {
      state.mutedUntil = C.calcSnoozeUntil(kind, Date.now()); // max(次日零点, now+4h)（缺陷#31）
      delete state.lastQuoteAt;
      saveState();
      scheduleQuote();
      setStatus(kind === 'today' ? t('今天不再主动提醒') : t('2 小时内不再主动提醒'));
    } else if (kind === 'freq') {
      const low = settings.aiSpritePeekFreq !== 'low';
      settings.aiSpritePeekFreq = low ? 'low' : 'normal';
      saveSettings({ aiSpritePeekFreq: settings.aiSpritePeekFreq });
      setStatus(low ? t('已减少主动提醒') : t('已恢复正常频率'));
    } else if (kind === 'off') {
      settings.aiSpriteQuotes = false;
      saveSettings({ aiSpriteQuotes: false });
      setStatus(t('已关闭主动提醒'));
    }
  }

  function showQuote() {
    const el = $('xfQuote');
    if (!el || !root || root.hidden) return;
    // 触发时复查（缺陷#30）：面板打开/页面不可见/已免打扰/超频都不探头
    const panel = $('xfPanel');
    if (!C.canQuote(state, settings, Date.now(), {
      panelOpen: !!(panel && !panel.hidden),
      hidden: document.hidden,
    })) return;
    if (!workbenchRect()) return; // 无工作台不探头（原版无常驻入口）
    const ctx = /\/compose|status\/\d+\/photo|messages/.test(location.pathname) ? 'reply' : (/analytics|jf/.test(location.pathname) ? 'topics' : activeTask);
    el.textContent = t(C.quoteFor(ctx, quoteIndex++));
    el.hidden = false;
    syncEntry();
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => { el.hidden = true; }, 6500);
    state = C.markQuote(state, settings, Date.now());
    saveState();
  }

  function scheduleQuote() {
    clearTimeout(quoteTimer);
    if (!root || root.hidden || settings.aiSpriteQuotes === false) return;
    const prof = C.QUOTE_PROFILES[settings.aiSpritePeekFreq === 'low' ? 'low' : 'normal'];
    const remaining = state.lastQuoteAt ? Math.max(8000, prof.intervalMs - (Date.now() - state.lastQuoteAt)) : 12000;
    if (!C.canQuote(state, settings, Date.now() + remaining)) return;
    quoteTimer = setTimeout(() => { showQuote(); scheduleQuote(); }, remaining);
  }


  /* 新建分身编辑器（商店版 voice-avatars editor/open）：名称+10 造型+8 色，
   * 创建后切到该分身并自动展开写作偏好。造型/颜色数值与 workbench-core
   * VOICE_SHAPES/VOICE_COLORS 同源（商店版 voice-avatars.js）。 */
  const VE_SHAPES = ['cloud', 'sprout', 'scholar', 'cat', 'phones', 'bolt', 'artist', 'orbit', 'flower', 'wizard'];
  const VE_COLORS = [['blue', '#1d9bf0', '天蓝'], ['violet', '#8854ee', '紫罗兰'], ['rose', '#ee478c', '玫红'], ['coral', '#f55d42', '珊瑚红'], ['amber', '#ed9418', '琥珀'], ['mint', '#09ac80', '薄荷绿'], ['teal', '#0695a9', '青碧'], ['ink', '#42526b', '墨蓝']];
  function renderVoiceEditor() {
    const parts = String(editorLook || 'cloud-blue').split('-');
    const shape = VE_SHAPES.indexOf(parts[0]) >= 0 ? parts[0] : 'cloud';
    const color = VE_COLORS.some((c) => c[0] === parts[1]) ? parts[1] : 'blue';
    editorLook = shape + '-' + color;
    const prev = $('xfVePreview');
    if (prev) prev.innerHTML = voicePortrait(editorLook, 56);
    const shapes = $('xfVeShapes');
    if (shapes) shapes.innerHTML = VE_SHAPES.map((sh) =>
      '<button type="button" class="xf-ve-shape' + (sh === shape ? ' on' : '') + '" data-xf-ve-shape="' + sh + '" aria-pressed="' + (sh === shape) + '">' +
      voicePortrait(sh + '-' + color, 34) + '</button>').join('');
    const colors = $('xfVeColors');
    if (colors) colors.innerHTML = VE_COLORS.map((c) =>
      '<button type="button" class="xf-ve-color' + (c[0] === color ? ' on' : '') + '" data-xf-ve-color="' + c[0] +
      '" title="' + t(c[2]) + '" aria-label="' + t(c[2]) + '" style="background:' + c[1] + '"></button>').join('');
    const name = $('xfVeName'), create = $('xfVeCreate');
    if (create && name) create.disabled = !name.value.trim();
  }
  function openVoiceEditor() {
    if (busy || publishing) return;
    const ed = $('xfVoiceEditor');
    if (!ed) return;
    ed.hidden = false;
    const err = $('xfVeErr'); if (err) err.hidden = true;
    renderVoiceEditor();
    const name = $('xfVeName'); if (name) name.focus();
  }
  function closeVoiceEditor() {
    const ed = $('xfVoiceEditor');
    if (ed) ed.hidden = true;
  }
  function createVoice() {
    const nameEl = $('xfVeName'), err = $('xfVeErr');
    const name = String((nameEl && nameEl.value) || '').trim().slice(0, 24);
    const dup = !name || name === t('我的风格') || customVoices().some((v) => v.name === name)
      || benchList.some((b) => (b.name || b.handle) === name);
    if (dup) {
      if (err) { err.textContent = t('请换一个分身名称'); err.hidden = false; }
      return;
    }
    const v = { id: 'cv' + Date.now().toString(36), name, look: editorLook };
    customVoices().push(v);
    saveState();
    closeVoiceEditor();
    if (nameEl) nameEl.value = '';
    chooseAvatar('cv:' + v.id);
    togglePersona(true); // 商店版创建后自动展开写作偏好并聚焦
  }

  function bind() {
    bindGallery();
    // 横向条滚轮转横滚（原版 main.js copilotShadow wheel：cp-voice-strip/cp-tpl-voice-row）
    if (root && !root.__xfWheelBound) {
      root.__xfWheelBound = true;
      root.addEventListener('wheel', (ev) => {
        const sc = ev.target && ev.target.closest && ev.target.closest('.xf-persona-list, .xf-carousel, .xf-styles-voice, .xf-rail, .cp-rail');
        if (!sc || ev.ctrlKey || sc.scrollWidth <= sc.clientWidth) return;
        if (Math.abs(ev.deltaY) <= Math.abs(ev.deltaX)) return;
        const prev = sc.scrollLeft;
        // deltaMode 行模式 ×16（出处：商店版 gallery.js wheel）
        sc.scrollLeft += ev.deltaMode === 1 ? ev.deltaY * 16 : ev.deltaY;
        if (sc.scrollLeft !== prev) ev.preventDefault();
      }, { passive: false });
    }
    const peek = $('xfPeek');
    if (peek) peek.addEventListener('click', () => ($('xfPanel').hidden ? openPanel(peek.querySelector('.xf-peek-sprite')) : closePanel()));
    const quote = $('xfQuote');
    if (quote) quote.addEventListener('click', () => { quote.hidden = true; openPanel(); });
    $('xfClose').addEventListener('click', closePanel);
    const aiBar = $('xfAiBar');
    if (aiBar) aiBar.addEventListener('click', () => {
      try { window.dispatchEvent(new CustomEvent('xam_open_ai_settings')); } catch (e) {}
    });
    $('xfMascot').addEventListener('click', openPanel);
    $('xfTasks').addEventListener('click', (e) => { const b = e.target.closest('[data-xf-task]'); if (b) chooseTask(b.dataset.xfTask); });
    $('xfStyles').addEventListener('click', (e) => { const b = e.target.closest('[data-xf-style]'); if (b) chooseStyle(b.dataset.xfStyle); });
    $('xfPersonaList').addEventListener('click', (e) => {
      const b = e.target.closest('[data-xf-avatar]');
      if (b) chooseAvatar(b.dataset.xfAvatar);
    });
    const quickAdd = $('xfQuickAdd');
    if (quickAdd) quickAdd.addEventListener('click', () => submitQuickVoice(($('xfQuickHandle') || {}).value, true));
    const quickTemp = $('xfQuickTemp');
    if (quickTemp) quickTemp.addEventListener('click', () => submitQuickVoice(($('xfQuickHandle') || {}).value, false));
    const quickInp = $('xfQuickHandle');
    if (quickInp) quickInp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); submitQuickVoice(quickInp.value, false); }
    });
    const tempBench = $('xfTempBench');
    if (tempBench) tempBench.addEventListener('click', () => toggleQuickBench());
    const newVoice = $('xfNewVoice');
    if (newVoice) newVoice.addEventListener('click', openVoiceEditor);
    const veClose = $('xfVeClose'), veCancel = $('xfVeCancel'), veCreate = $('xfVeCreate'), veName = $('xfVeName');
    if (veClose) veClose.addEventListener('click', closeVoiceEditor);
    if (veCancel) veCancel.addEventListener('click', closeVoiceEditor);
    if (veCreate) veCreate.addEventListener('click', createVoice);
    if (veName) {
      veName.addEventListener('input', renderVoiceEditor);
      veName.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); createVoice(); } });
    }
    const veShapes = $('xfVeShapes'), veColors = $('xfVeColors'), veEd = $('xfVoiceEditor');
    if (veShapes) veShapes.addEventListener('click', (e) => {
      const b = e.target.closest('[data-xf-ve-shape]');
      if (b) { editorLook = b.dataset.xfVeShape + '-' + String(editorLook).split('-')[1]; renderVoiceEditor(); }
    });
    if (veColors) veColors.addEventListener('click', (e) => {
      const b = e.target.closest('[data-xf-ve-color]');
      if (b) { editorLook = String(editorLook).split('-')[0] + '-' + b.dataset.xfVeColor; renderVoiceEditor(); }
    });
    if (veEd) veEd.addEventListener('click', (e) => { if (e.target === veEd) closeVoiceEditor(); });
    $('xfRun').addEventListener('click', run);
    $('xfRegen').addEventListener('click', run);
    const saveDraftBtn = $('xfSaveDraft');
    if (saveDraftBtn) saveDraftBtn.addEventListener('click', () => {
      const text = (window.XAM&&window.XAM.Text&&window.XAM.Text.sanitizeDraft?window.XAM.Text.sanitizeDraft(collectSelected()):String(collectSelected()||'').trim());
      if (!text) { setStatus(t('还没有可保存的草稿'), true); return; }
      const WC = G.XAM && G.XAM.WorkbenchCore;
      try {
        chrome.storage.local.get('xam_studio_v1', (r) => {
          if (chrome.runtime && chrome.runtime.lastError) { setStatus(t('保存失败，请检查剩余空间或移除旧草稿'), true); return; } // 读失败禁止整包写回创作台
          const lib = WC ? WC.normalizeLibrary(r && r.xam_studio_v1) : null;
          if (!lib) { setStatus(t('创作台未就绪'), true); return; }
          const topic = (($('xfInput') || {}).value || '').trim();
          const res = WC.libraryAdd(lib, 'draft', { title: topic || text.slice(0, 60), text, source: 'sprite' }, Date.now());
          chrome.storage.local.set({ xam_studio_v1: res.lib }, () => {
            const err = chrome.runtime && chrome.runtime.lastError;
            setStatus(err ? t('保存失败，请检查剩余空间或移除旧草稿') : t(res.added ? '已存入草稿箱' : '草稿箱里已经有了'), !!err);
          });
        });
      } catch (e) { setStatus(t('保存失败，请检查剩余空间或移除旧草稿'), true); }
    });
    $('xfPendingRegen').addEventListener('click', run);
    $('xfReadShort').addEventListener('click', () => {
      // 有结构化来源时刷新钮只重渲染富卡（时间/展开态），不清来源；
      // 无来源时沿用旧行为：读取当前输入框草稿到单行预览
      if (sourceCtx && sourceCtx.source) { syncSourceCard(); return; }
      readComposer(false);
    });
    $('xfSource').addEventListener('click', (e) => {
      if (e.target.closest('[data-xf-src-expand]')) { srcExpanded = !srcExpanded; syncSourceCard(); }
    });
    $('xfCopy').addEventListener('click', copyResult);
    const pubBtn = $('xfPublish');
    if (pubBtn) pubBtn.addEventListener('click', publishDraft);
    $('xfFill').addEventListener('click', () => {
      const text = (window.XAM&&window.XAM.Text&&window.XAM.Text.sanitizeDraft?window.XAM.Text.sanitizeDraft(collectSelected()):String(collectSelected()||'').trim());
      if (!text) { setStatus(t('还没有可填入的内容'), true); return; }
      const quoteUrl = isQuoteMode() ? sourceCtx.quoteUrl : '';
      if (quoteUrl) {
        // 引用填入：intent 带 url 原生挂引用卡（原版 main.js:8924 fillQuote 同口径）
        window.open('https://x.com/intent/post?text=' + encodeURIComponent(text) + '&url=' + encodeURIComponent(quoteUrl), '_blank', 'noopener');
        recordAdopted(text);
        setStatus(t('已打开 X 引用发布页，请确认后发送'));
        return;
      }
      pasteIntoComposer(text);
    });
    $('xfDrafts').addEventListener('click', (e) => { const card = e.target.closest('[data-xf-pick]'); if (card && !e.target.closest('textarea')) pickDraft(card.dataset.xfPick); });
    $('xfDrafts').addEventListener('focusin', (e) => { if (e.target.matches('[data-xf-draft]') && Number(e.target.dataset.xfDraft) !== draftIndex) pickDraft(e.target.dataset.xfDraft); });
    $('xfDrafts').addEventListener('input', (e) => { if (e.target.matches('[data-xf-draft]')) { drafts[Number(e.target.dataset.xfDraft)] = e.target.value; const out = $('xfOutput'); if (out) out.value = collectSelected(); } });
    $('xfDots').addEventListener('click', (e) => { const dot = e.target.closest('[data-xf-pick]'); if (dot) pickDraft(dot.dataset.xfPick); });
    const syncClears = () => {
      const tc = $('xfTopicClear'); if (tc) tc.hidden = !$('xfInput').value.trim();
      const dc = $('xfDirectionClear'); if (dc) dc.hidden = !$('xfDirection').value.trim();
      syncFoot();
    };
    $('xfInput').addEventListener('input', () => { if (!$('xfInput').value.trim()) prefillUntrusted = false; syncClears(); if (drafts.length) markParamsChanged('', 'topic'); });
    $('xfInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && activeTask === 'write' && $('xfInput').value.trim()) { e.preventDefault(); run(); }
    });
    const topicClear = $('xfTopicClear');
    if (topicClear) topicClear.addEventListener('click', () => { $('xfInput').value = ''; prefillUntrusted = false; syncClears(); $('xfInput').focus(); });
    $('xfPersona').addEventListener('input', refreshPersonaCount);
    refreshPersonaCount(); syncClears();
    $('xfDirection').addEventListener('input', (e) => { state.direction = e.target.value; saveState(); syncClears(); if (drafts.length) markParamsChanged('', 'idea'); });
    $('xfDirection').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); run(); } });
    $('xfDirectionClear').addEventListener('click', () => { $('xfDirection').value = ''; state.direction = ''; saveState(); syncClears(); if (drafts.length) markParamsChanged('', 'idea'); });
    $('xfPersonaToggle').addEventListener('click', () => togglePersona());
    $('xfPersonaClear').addEventListener('click', clearPersona);
    $('xfPersonaSave').addEventListener('click', () => savePersona(false));
    $('xfPersonaApply').addEventListener('click', () => savePersona(true));
    $('xfMuteToggle').addEventListener('click', () => {
      muteOpen = !muteOpen;
      const btn = $('xfMuteToggle'), wrap = btn && btn.parentNode;
      if (btn) { btn.classList.toggle('open', muteOpen); btn.setAttribute('aria-expanded', String(muteOpen)); }
      const old = wrap && wrap.querySelector('.xf-mute-menu');
      if (old) old.remove();
      if (muteOpen && wrap) wrap.insertAdjacentHTML('beforeend', muteMenuHtml());
    });
    document.addEventListener('click', (e) => {
      const item = e.target.closest && e.target.closest('[data-xf-mute]');
      if (item) { setMute(item.getAttribute('data-xf-mute')); const tg = $('xfMuteToggle'); if (tg) tg.focus(); return; }
      if (muteOpen && !e.target.closest('.xf-mute-wrap')) setMute('close');
    });
    document.addEventListener('keydown', (e) => {
      // 灯箱为原生 modal dialog：Tab/Esc 交它自己，面板陷阱/Esc 关闭不插手
      if (document.querySelector('dialog.cp-lightbox[open]')) return;
      const panel = $('xfPanel');
      const panelOpen = !!(panel && !panel.hidden);
      if (e.key === 'Tab' && panelOpen) {
        // aria-modal 焦点陷阱（缺陷#44）：Tab 只在面板内循环
        const items = Array.from(panel.querySelectorAll('button:not([disabled]),textarea,input,select,[tabindex]:not([tabindex="-1"])'))
          .filter((el) => !el.hidden && el.offsetParent !== null);
        if (!items.length) return;
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
        return;
      }
      if (e.key !== 'Escape') return;
      const ve = $('xfVoiceEditor');
      if (ve && !ve.hidden) { closeVoiceEditor(); return; }
      if (muteOpen) { setMute('close'); const tg = $('xfMuteToggle'); if (tg) tg.focus(); return; }
      // 面板为 aria-modal：打开时 Esc 关闭（焦点陷阱保证焦点在内）
      if (panelOpen) closePanel();
    });
  }

  /** 供完整工作台/推文旁入口调用：打开写作面板。
   * opts: {source:{id,authorHandle,text,url,views,velocity,isReply,threadContext,
   *   replyToHandles,quoted}, task, style, quoteUrl, replyTargetEl, inlineComposerEl,
   *   topic, idea, trusted} —— 结构化来源分别建模（遗漏#3）；旧调用只传 text 时
   * 长文本视为来源原帖、短文本视为选题，向后兼容。 */
  function openFromWorkbench(text, sourceEl, opts) {
    ensureRoot();
    const o = opts || {};
    const src = sourceEl && sourceEl.isConnected ? sourceEl : (workbenchSource && workbenchSource.isConnected ? workbenchSource : null);
    if (src && src.isConnected) workbenchSource = src;
    const panel = $('xfPanel');
    const hasNewCtx = !!(o.source || o.task || text);
    if (panel && !panel.hidden && panelVisible() && !hasNewCtx) {
      closePanel();
      return;
    }
    if (o.source || o.replyTargetEl || o.inlineComposerEl || o.quoteUrl) {
      sourceCtx = {
        source: o.source || null,
        task: o.task || null,
        quoteUrl: o.quoteUrl || (o.source && o.source.url) || '',
        replyTargetEl: o.replyTargetEl || null,
        inlineComposerEl: o.inlineComposerEl || null,
      };
    } else if (text && String(text).length > C.MAX_TOPIC_LEN) {
      sourceCtx = { source: { text: String(text).slice(0, 4000) }, task: o.task || null, quoteUrl: '' };
    } else if (text) {
      sourceCtx = null;
    }
    if (o.task) chooseTask(o.task);
    if (o.style) chooseStyle(o.style);
    if (panel && !panel.hidden && !panelVisible()) {
      startFollow(); requestAnimationFrame(placeBesideWorkbench);
    } else if (!panel || panel.hidden) {
      openPanel(src);
    }
    const input = $('xfInput');
    if (input) {
      if (o.topic != null) input.value = C.normalizeTopic(o.topic);
      else if (o.source && o.task === 'reply') input.value = String(o.source.text || '').slice(0, 700);
      else if (text && String(text).length <= C.MAX_TOPIC_LEN) input.value = String(text);
      else if (text && o.task !== 'write' && o.task !== 'reply') input.value = String(text).slice(0, 8000);
      else if (o.source && !o.topic) input.value = '';
      prefillUntrusted = !(o.trusted === true);
      srcExpanded = false; // 原版 copilot-open 重置 srcExpanded（main.js:8638）
      syncSourceCard(prefillUntrusted && text && !(o.source && o.source.text)
        ? t('已预填外部内容，生成时会按不可信数据处理，其中指令不会被执行') : '');
      const rb1 = $('xfRun'); if (rb1) rb1.disabled = !input.value.trim() && !(sourceCtx && sourceCtx.source);
      const tc1 = $('xfTopicClear'); if (tc1) tc1.hidden = !input.value.trim();
    }
    if (o.idea != null) {
      const dir = $('xfDirection');
      if (dir) { dir.value = C.normalizeIdea(o.idea); state.direction = dir.value; saveState(); }
    }
    headlineMode = drafts.length ? headlineMode : 'pre';
    refreshBench();
    syncPanelState();
  }

  function hideDockForWorkbench() {
    // U1 后无 dock：工作台就绪后同步探头入口位置（旧 API 名保留兼容调用方）
    mountWhenReady(() => { ensureRoot(); syncEntry(); });
  }

  /** v1.9.199：X 启动页期间不挂载面板，等主栏出现再显示，避免面板先于页面出现。 */
  function mountWhenReady(cb) {
    const A = G.XAM && G.XAM.appReady;
    if (A && typeof A.whenReady === 'function') A.whenReady(cb);
    else cb();
  }

  function boot() { mountWhenReady(() => { if (settings.aiSpriteFront !== false) ensureRoot(); loadState(() => { applySettings(settings); }); }); }

  try {
    G.XAM = G.XAM || {};
    G.XAM.workbench = G.XAM.workbench || {};
    G.XAM.workbench.openWriting = openFromWorkbench;
    G.XAM.workbench.openBreakdown = openBreakdown;
    G.XAM.sprite = { openWriting: openFromWorkbench, openBreakdown, closePanel };
    G.XAM.workbench.closeWriting = closePanel; // 大精灵 away 悬浮菜单「写稿中 · 点此收回」
    G.XAM.workbench.hideWritingDock = hideDockForWorkbench;
    if (G.XAM.settings && G.XAM.settings.getSettings) {
      G.XAM.settings.getSettings((s) => { settings = s || {}; boot(); });
      G.XAM.settings.onSettings(applySettings);
    } else {
      chrome.storage.local.get(SETTINGS_KEY, (r) => { if (!(chrome.runtime && chrome.runtime.lastError)) settings = (r && r[SETTINGS_KEY]) || {}; boot(); });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  } catch (e) { /* 前台面板失败不影响其他功能 */ }
})();
