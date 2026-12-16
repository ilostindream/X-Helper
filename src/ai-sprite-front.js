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
    concise: '结论先行 + 3 个可照做的要点，适合高收藏',
    question: '用 2–3 句话快速接住原帖亮点并补上一手视角',
    story: '旧做法 vs 新做法的真实切面对比，真实有代入感',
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
          // persona 统一来源（缺陷#24）：小精灵设定为权威；设置页说话风格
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
      .filter((id) => id !== 'follow' || benchVoice.mode === 'benchmark'); // follow 卡仅有分身时出现（缺陷#38）
    return ids.map((id) => {
      let ic;
      if (id === 'follow') {
        ic = b && /^https?:\/\//i.test(b.avatar || '')
          ? '<span class="xf-style-ic xf-style-ava"><img src="' + escapeHtml(b.avatar) + '" alt="" referrerpolicy="no-referrer"><i><svg width="9" height="9" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l1.9 6.6L20.5 10l-6.6 1.9L12 18.5l-1.9-6.6L3.5 10l6.6-1.4z"/></svg></i></span>'
          : '<span class="xf-style-ic xf-style-ava fb">' + (b ? escapeHtml(String(b.name || b.handle).slice(0, 1).toUpperCase()) : '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l1.9 6.6L20.5 10l-6.6 1.9L12 18.5l-1.9-6.6L3.5 10l6.6-1.4z"/></svg>') + '<i><svg width="9" height="9" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l1.9 6.6L20.5 10l-6.6 1.9L12 18.5l-1.9-6.6L3.5 10l6.6-1.4z"/></svg></i></span>';
      } else {
        const tpl = C.TPL_ICONS && C.TPL_ICONS[id];
        ic = tpl
          ? '<span class="xf-style-ic xf-style-face" aria-hidden="true"><img class="xf-tpl-ic" src="' + tpl + '" alt=""></span>'
          : '<span class="xf-style-ic xf-style-face" aria-hidden="true">' + (faces[id] || '') + '</span>';
      }
      return '<button type="button" class="xf-style xf-style-card xf-st-' + id + (id === activeStyle ? ' on' : '') +
        '" data-xf-style="' + id + '" aria-pressed="' + (id === activeStyle) + '" title="' + escapeHtml(t(STYLE_TIPS[id] || STYLE_LABELS[id])) + '">' +
        ic + '<span>' + t(STYLE_LABELS[id]) + '</span></button>';
    }).join('');
  }

  function personaAvatars() {
    const p = C.normalizePersona ? C.normalizePersona(state.persona) : (state.persona || '');
    const custom = p && p !== (PERSONA_PRESETS.Dam && t(PERSONA_PRESETS.Dam)) && p !== t(PERSONA_PRESETS.Roland);
    const mine = !p || custom;
    const cached = new Set(Object.keys(draftCache).map((k) => (k.split('|')[1] || '').toLowerCase())); // key: mode|voice|style|...
    const chip = (avaHtml, label, hasDot) => '<span class="xf-ava-wrap">' + avaHtml + (hasDot ? '<i class="xf-ava-dot" aria-hidden="true"></i>' : '') + '</span><span>' + escapeHtml(label) + '</span>';
    return '<button type="button" class="xf-persona-ava' + (mine && benchVoice.mode !== 'benchmark' ? ' on' : '') + '" data-xf-avatar="mine" aria-pressed="' + (mine && benchVoice.mode !== 'benchmark') + '">' +
      chip('<span class="xf-avatar mine"><i aria-hidden="true">⌁</i></span>', t('我的风格'), cached.has('')) + '</button>' +
      benchList.slice(0, 12).map((b) => {
        const on = benchVoice.mode === 'benchmark' && String(benchVoice.handle).toLowerCase() === String(b.handle).toLowerCase();
        const ava = /^https?:\/\//i.test(b.avatar || '')
          ? '<span class="xf-avatar"><img src="' + escapeHtml(b.avatar) + '" alt="" referrerpolicy="no-referrer"></span>'
          : '<span class="xf-avatar bm"><i aria-hidden="true">' + escapeHtml(String(b.name || b.handle).slice(0, 1).toUpperCase()) + '</i></span>';
        return '<button type="button" class="xf-persona-ava' + (on ? ' on' : '') +
          '" data-xf-avatar="bm:' + escapeHtml(b.handle) + '" title="@' + escapeHtml(b.handle) + '" aria-pressed="' + on + '">' +
          chip(ava, b.name || b.handle, cached.has(String(b.handle).toLowerCase())) + '</button>';
      }).join('') +
      '<button type="button" class="xf-persona-ava xf-persona-add" data-xf-avatar="bench" title="' + t('去对标库管理更多分身') + '">+ ' + t('对标') + '</button>';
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
      '<button type="button" role="menuitem" data-xf-mute="freq"><b>' + t(low ? '恢复正常频率' : '减少出现频率') + '</b><span>' + t(low ? '当前已调低 · 恢复后及时提醒热帖' : '降低主动提醒次数，只留重要建议') + '</span></button>' +
      '<div class="xf-mm-sep"></div>' +
      '<button type="button" role="menuitem" data-xf-mute="off"><b>' + t('关闭主动提醒') + '</b><span>' + t('之后仍可随时点工作台旁小精灵') + '</span></button>' +
      '</div>';
  }

  function markup() {
    // v1.9.182：对齐参考版式；所有功能 ID 原样保留，只调整层级与文案。
    return '<button type="button" class="xf-peek" id="xfPeek" aria-haspopup="dialog" aria-expanded="false" aria-controls="xfPanel" aria-label="' + t('打开 AI 小精灵') + '" hidden>' +
      '<span class="xf-peek-sprite">' + C.SPRITE_SVG + '</span></button>' +
      '<button type="button" class="xf-quote" id="xfQuote" hidden></button>' +
      '<section class="xf-panel" id="xfPanel" role="dialog" aria-modal="true" aria-label="' + t('AI 写作小精灵') + '" hidden>' +
      '<div class="xf-mascot" id="xfMascot" aria-hidden="true">' + C.SPRITE_SVG +
      '<span class="xf-cast-card" aria-hidden="true"><span class="xf-cc-inner"><span class="xf-cc-spark">✦</span>' +
      '<span class="xf-cc-ava">' + (C.MASCOT_MINI_SVG || '') + '</span><span class="xf-cc-badge">' + t('分身') + '</span>' +
      '<span class="xf-cc-foil"></span></span></span></div>' +
      '<div class="xf-card">' +
      '<div class="xf-top"><b id="xfHeadline">' + t('主人想写什么？填个选题，小精灵来起笔：') + '</b>' +
      '<button type="button" class="xf-close" id="xfClose" title="' + t('关闭') + '" aria-label="' + t('关闭 AI 小精灵') + '">×</button></div>' +
      '<div class="xf-source" id="xfSource" hidden><span class="xf-source-txt" id="xfSourceText"></span>' +
      '<button type="button" id="xfReadShort">' + t('刷新') + '</button></div>' +
      '<div class="xf-persona-head"><span>' + t('写作分身') + '</span>' +
      '<button type="button" id="xfTempBench" data-xf-avatar="bench">+ ' + t('临时 @账号') + '</button></div>' +
      '<div class="xf-persona-list" id="xfPersonaList">' + personaAvatars() + '</div>' +
      '<div class="xf-bench-info" id="xfBenchInfo" hidden></div>' +
      '<div class="xf-quick-bench" id="xfQuickBench" hidden><input id="xfQuickHandle" maxlength="40" placeholder="' + t('输入 @handle 设为分身并加入对标') + '"><button type="button" id="xfQuickAdd">' + t('设为分身') + '</button></div>' +
      '<div class="xf-styles" id="xfStyles">' + styleButtons() + '</div>' +
      '<div class="xf-input-wrap xf-topic"><div class="xf-idea-head"><span>' + t('创作选题') + '<em>' + t('必填') + '</em></span>' +
      '<button type="button" id="xfTopicClear" hidden>' + t('清空') + '</button></div>' +
      '<textarea id="xfInput" rows="2" maxlength="8000" placeholder="' + t('输入你想写的主题，如：GPT-6.3 发布、新产品上线') + '"></textarea></div>' +
      '<label class="xf-input-wrap xf-lang-wrap" id="xfLangRow" hidden><span>' + t('目标语言') + '</span>' +
      '<select id="xfLang"><option value="zh">简体中文</option><option value="en">English</option><option value="ja">日本語</option></select></label>' +
      '<div class="xf-direction"><div class="xf-idea-head"><span>' + t('创作思路方向') + '<em>' + t('选填') + '</em></span>' +
      '<button type="button" id="xfDirectionClear" hidden>' + t('清空') + '</button></div>' +
      '<textarea id="xfDirection" rows="3" maxlength="500" placeholder="' + t('补充切入角度、亲身经历或重点观点；留空则按默认直接生成 3 个版本…') + '"></textarea></div>' +
      '<div class="xf-pending" id="xfPending" hidden><span id="xfPendingText"></span>' +
      '<button type="button" id="xfPendingRegen">' + t('重新生成') + '</button></div>' +
      '<button type="button" class="xf-persona-bar' + (personaOpen ? ' open' : '') + '" id="xfPersonaToggle" aria-expanded="' + personaOpen + '">' +
      '<span class="xf-persona-label">' + t('小精灵设定') + '</span><span class="xf-persona-badge" id="xfPersonaBadge">' + t('默认') + '</span>' +
      '<span class="xf-persona-act">' + t(personaOpen ? '收起 ▴' : '配置 ▾') + '</span></button>' +
      '<div class="xf-persona-drawer" id="xfPersonaDrawer"' + (personaOpen ? '' : ' hidden') + '>' +
      '<div class="xf-persona-hint">' + t('创作小精灵将严格遵循自定义的创作设定要求') + '</div>' +
      '<textarea id="xfPersona" rows="4" maxlength="2000" placeholder="' + t('写下你希望小精灵遵循的人设、口吻、篇幅或忌讳…') + '"></textarea>' +
      '<div class="xf-persona-count"><span id="xfPersonaCount"></span></div>' +
      '<div class="xf-engine-row" aria-hidden="true"><span>' + (C.ENGINE_MASCOT_SVGS.grok || '') + '</span><span>' + (C.ENGINE_MASCOT_SVGS.pro || '') + '</span><span>' + (C.ENGINE_MASCOT_SVGS.custom || '') + '</span><span class="xf-mini">' + (C.MASCOT_MINI_SVG || '') + '</span></div>' +
      '<div class="xf-sub-label">' + t('任务类型') + '<span>' + t('结果只写回草稿') + '</span></div>' +
      '<div class="xf-tasks" id="xfTasks">' + taskButtons() + '</div>' +
      '<div class="xf-persona-foot"><button type="button" id="xfPersonaClear">' + t('清空') + '</button>' +
      '<button type="button" id="xfPersonaSave">' + t('仅保存') + '</button>' +
      '<button type="button" class="xf-primary" id="xfPersonaApply">' + t('保存并生成') + '</button></div></div>' +
      '<div class="xf-main"><div class="xf-empty" id="xfEmpty" hidden>' + t('写好原文，点生成，小精灵会给出 3 个方向') + '</div>' +
      '<div class="xf-loading" id="xfLoading" hidden><span class="xf-spin" aria-hidden="true"></span>' + t('小精灵正在施法…') + '</div>' +
      '<div class="xf-breakdown" id="xfBreakdown" hidden></div>' +
      '<div class="xf-reason" id="xfReason" hidden></div>' +
      '<div class="xf-carousel" id="xfDrafts" hidden></div>' +
      '<div class="xf-carousel-meta" id="xfDots" hidden></div>' +
      '<textarea id="xfOutput" hidden></textarea></div>' +
      '<p class="xf-status" id="xfStatus" role="status" aria-live="polite"></p>' +
      '<div class="xf-foot"><div class="xf-mute-wrap"><button type="button" class="xf-mute' + (muteOpen ? ' open' : '') + '" id="xfMuteToggle" aria-haspopup="menu" aria-expanded="' + muteOpen + '">' +
      '<span class="xf-bell-ic" aria-hidden="true">' + BELL_OFF_SVG + '</span> ' + t('今日免打扰') + '<span aria-hidden="true">▾</span></button>' + muteMenuHtml() + '</div>' +
      '<button type="button" class="xf-primary" id="xfRun" disabled><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style="vertical-align:-2px"><path d="M12 2l1.9 6.6L20.5 10l-6.6 1.9L12 18.5l-1.9-6.6L3.5 10l6.6-1.4z"/></svg> ' + t('开始写稿') + '</button></div>' +
      '<button type="button" id="xfRead" class="xf-read-link">' + t('读取输入框') + '</button>' +
      '<div class="xf-foot-sub" id="xfAfter" hidden><button type="button" id="xfCopy">' + t('复制选中') + '</button>' +
      '<button type="button" id="xfFill">' + t('填入输入框') + '</button>' +
      '<button type="button" id="xfPublish" class="xf-primary">' + t('一键发布') + '</button>' +
      '<button type="button" id="xfRegen">' + t('换个角度') + '</button>' +
      '<button type="button" id="xfSaveDraft">' + t('存草稿箱') + '</button></div>' +
      '<p class="xf-note">' + t('生成只出草稿；填入与发布都由你点击触发') + '</p>' +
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
    $('xfPersona').value = state.persona || '';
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
          if (m.empty) setStatus(L3('Grok 本周额度已用尽，建议在设置切换 Pro 云端或自定义 API', 'Grok weekly quota used up — switch to Pro Cloud or Custom API in Settings', 'Grok 今週枠を使い切りました。設定で Pro クラウド / カスタム API へ'), true);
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
    const fromWorkbench = !!(fromEl && fromEl.closest && fromEl.closest('#xam-workbench-root, .xwb-root'));
    // 原版机制：只要主面板在场，写作面板就紧靠其左侧并跟随移动（不限入口）
    if (document.getElementById('xam-workbench-root')) startFollow();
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
      if (to) to.classList.remove('xf-hidden');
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
    flyBetween(from, to, () => {
      panel.hidden = true;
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
      if (back && typeof back.focus === 'function') back.focus();
    });
  }

  function markParamsChanged(label) {
    paramsChanged = true;
    const bar = $('xfPending');
    const txt = $('xfPendingText');
    if (bar && txt) {
      txt.textContent = t('已选「') + label + t('」，点击重新生成');
      bar.hidden = false;
    }
  }

  function clearParamsChanged() {
    paramsChanged = false;
    const bar = $('xfPending');
    if (bar) bar.hidden = true;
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
    if (activeStyle === 'follow' && benchVoice.mode !== 'benchmark') activeStyle = 'sharp';
    state.activeTask = activeTask; saveState(); // 任务持久化（缺陷#37）
    const sb = $('xfStyles'); if (sb) sb.innerHTML = styleButtons();
    const runBtn = $('xfRun');
    if (runBtn) runBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style="vertical-align:-2px"><path d="M12 2l1.9 6.6L20.5 10l-6.6 1.9L12 18.5l-1.9-6.6L3.5 10l6.6-1.4z"/></svg> ' + t(activeTask === 'reply' ? '生成回复' : '开始写稿');
    if (drafts.length) markParamsChanged(t(labels[activeTask]));
  }

  function cacheKey() {
    // 全量哈希 key（缺陷#29）：persona/idea/topic/source 完整参与，不截断碰撞
    return C.buildDraftCacheKey({
      mode: activeTask === 'reply' ? 'reply' : activeTask,
      voiceHandle: benchVoice.mode === 'benchmark' ? benchVoice.handle : '',
      templateId: activeStyle,
      lang: uiLang(),
      idea: (($('xfDirection') || {}).value || ''),
      topic: activeTask === 'write' || activeTask === 'topics' ? (($('xfInput') || {}).value || '') : '',
      persona: state.persona || '',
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
    stashDrafts();
    activeStyle = (STYLE_IDS.concat(REPLY_STYLE_IDS).indexOf(id) >= 0) ? id : 'default';
    if (activeStyle === 'follow' && benchVoice.mode !== 'benchmark') activeStyle = 'sharp';
    if (activeTask === 'reply') state.activeStyleReply = activeStyle;
    else state.activeStylePost = activeStyle;
    saveState(); // 风格持久化（缺陷#37）
    const box = $('xfStyles');
    if (box) box.innerHTML = styleButtons();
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
    const b = benchList.find((x) => benchVoice.mode === 'benchmark' && String(x.handle).toLowerCase() === String(benchVoice.handle).toLowerCase());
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
    // 分身战绩回流展示（遗漏#5 面板侧）：采纳篇数/已匹配/平均曝光/lift%
    let perfHtml = '';
    const perf = voicePerformance()[String(b.handle).toLowerCase()];
    if (perf && perf.count) {
      perfHtml = '<span class="xf-bench-perf">' + t('战绩：采纳 ') + perf.count + t(' 篇') +
        (perf.matchedCount ? ' · ' + t('平均曝光 ') + perf.avgImpressions.toLocaleString('en-US') +
          (perf.liftPct != null ? ' · ' + (perf.liftPct >= 0 ? '+' : '') + perf.liftPct + '%' : '') : '') + '</span>';
    }
    const editorHtml = cardEditOpen
      ? '<span class="xf-card-editor"><textarea id="xfStyleCardText" rows="3" maxlength="800" placeholder="' + t('风格卡内容（3 行：开场/节奏/视角）') + '">' + escapeHtml(card || '') + '</textarea>' +
        '<span class="xf-card-count" id="xfStyleCardCount">' + (card || '').length + '/800</span>' +
        '<button type="button" id="xfStyleCardSave">' + t('保存风格卡') + '</button>' +
        '<button type="button" id="xfStyleCardClear">' + t('清空') + '</button>' +
        '<button type="button" id="xfStyleCardRegen">' + t('重新提炼') + '</button></span>'
      : '';
    return '<span class="xf-bench-txt" title="' + escapeHtml(status) + '">' + escapeHtml(status) + '</span>' + perfHtml +
      '<span class="xf-bench-acts"><button type="button" id="xfStyleCard" class="xf-bench-pill' + (card ? ' on' : '') + '">' + t(card ? '风格卡已启用' : '提炼风格卡') + '</button>' +
      '<button type="button" id="xfBenchRefresh" class="xf-bench-ref' + (benchFetching ? ' spinning' : '') + '" title="' + t('刷新该分身近期推文') + '"' + (benchFetching ? ' disabled' : '') + '>' + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>' + '</button></span>' + editorHtml;
  }
  function refreshHeadline() {
    const h = $('xfHeadline'); if (!h) return;
    const b = benchList.find((x) => benchVoice.mode === 'benchmark' && String(x.handle).toLowerCase() === String(benchVoice.handle).toLowerCase());
    h.textContent = b
      ? t('小精灵就位！用「') + (b.name || b.handle) + t('」的风格写一条：')
      : t('主人想写什么？填个选题，小精灵来起笔：');
  }
  function refreshBench() {
    const BX = G.XAM && G.XAM.benchmarks;
    if (!BX || !BX.loadState) return;
    BX.loadState((r) => {
      benchState = r.state; benchList = (r.state && r.state.list) || []; benchVoice = r.voice || benchVoice;
      const box = $('xfPersonaList'); if (box) box.innerHTML = personaAvatars();
      const info = $('xfBenchInfo');
      if (info) { info.innerHTML = benchInfoHtml(); info.hidden = !info.innerHTML; bindStyleCard(); }
      const sb = $('xfStyles'); if (sb) sb.innerHTML = styleButtons();
      refreshHeadline();
      refreshMyPosts(() => {
        const info2 = $('xfBenchInfo');
        if (info2 && benchVoice.mode === 'benchmark') { info2.innerHTML = benchInfoHtml(); info2.hidden = !info2.innerHTML; bindStyleCard(); }
      });
    });
  }
  function bindStyleCard() {
    const btn = $('xfStyleCard'); if (!btn || btn.dataset.bound) return; btn.dataset.bound = '1';
    const curBench = () => benchList.find((x) => String(x.handle).toLowerCase() === String(benchVoice.handle).toLowerCase());
    const regen = async () => {
      const BX = G.XAM && G.XAM.benchmarks; const BC = G.XAM && G.XAM.BenchmarksCore;
      const b = curBench();
      if (!BX || !b) return;
      setStatus(t('正在提炼风格卡…'));
      const pr = BX.buildStyleCardPrompt(b, uiLang());
      const res = await callAI({ system: pr.system, user: pr.user, maxTokens: 300, useStyle: false, useVoice: false });
      if (!res || !res.ok || !String(res.text || '').trim()) { setStatus(t('风格卡生成失败'), true); return; }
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
  /** 写作分身：我的风格＝清空人格；对标分身＝真实样本+风格卡注入写稿。 */
  function chooseAvatar(id) {
    if (id && id.indexOf('bm:') === 0) {
      const handle = id.slice(3);
      const hadVoice = benchVoice.mode === 'benchmark';
      benchVoice = { mode: 'benchmark', handle };
      const BX = G.XAM && G.XAM.benchmarks;
      if (BX && BX.saveVoice) BX.saveVoice(benchVoice, (ok, err) => { if (!ok) setStatus(t('保存失败，请重试') + ': ' + (err || ''), true); });
      // voice 与 template 两维度（缺陷#1）：切分身不强制改风格；仅首次选分身、
      // 还没生成过且在写作任务时切到跟随分身（照原版 switchCopilotVoice）
      if (!hadVoice && !drafts.length && activeTask !== 'reply') activeStyle = 'follow';
      // 样本不新鲜自动拉取（缺陷#3）
      if (BX && BX.voiceForHandle) BX.voiceForHandle(handle, {}, () => refreshBench());
      const sb = $('xfStyles'); if (sb) sb.innerHTML = styleButtons();
      const box = $('xfPersonaList'); if (box) box.innerHTML = personaAvatars();
      const info = $('xfBenchInfo'); if (info) { info.innerHTML = benchInfoHtml(); info.hidden = !info.innerHTML; bindStyleCard(); }
      refreshHeadline();
      stashDrafts(); if (drafts.length && !restoreCached()) markParamsChanged('@' + handle);
      return;
    }
    if (id === 'mine') { benchVoice = { mode: 'self', handle: '' }; if (activeStyle === 'follow') activeStyle = 'sharp'; cardEditOpen = false; const BX = G.XAM && G.XAM.benchmarks; if (BX && BX.saveVoice) BX.saveVoice(benchVoice, (ok, err) => { if (!ok) setStatus(t('保存失败，请重试') + ': ' + (err || ''), true); }); const info = $('xfBenchInfo'); if (info) info.hidden = true; refreshHeadline(); const sb2 = $('xfStyles'); if (sb2) sb2.innerHTML = styleButtons(); stashDrafts(); if (drafts.length && !restoreCached()) markParamsChanged(t('我的风格')); return; }
    if (id === 'bench') {
      const row = $('xfQuickBench');
      if (row) { row.hidden = !row.hidden; if (!row.hidden) { const inp = $('xfQuickHandle'); if (inp) inp.focus(); } }
      return;
    }
    const preset = Object.prototype.hasOwnProperty.call(PERSONA_PRESETS, id) ? t(PERSONA_PRESETS[id]) : '';
    state.persona = preset;
    saveState();
    const ta = $('xfPersona');
    if (ta) ta.value = preset;
    refreshPersonaBadge();
    const box = $('xfPersonaList');
    if (box) box.innerHTML = personaAvatars();
    if (drafts.length) markParamsChanged(preset ? t(PERSONA_PRESETS[id]) : t('我的风格'));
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
  function composerCandidates(scope) {
    const sel = '[data-testid^="tweetTextarea_"], [role="textbox"][contenteditable], ' +
      '[data-lexical-editor="true"], [contenteditable="plaintext-only"], [contenteditable="true"]';
    const out = [];
    scope.querySelectorAll(sel).forEach((el) => {
      if (root && root.contains(el)) return; // 自己的面板不算发帖框
      const ce = el.getAttribute('contenteditable');
      const editable = el.isContentEditable === true || ce === 'true' || ce === 'plaintext-only' ||
        el.getAttribute('data-lexical-editor') === 'true';
      if (!editable) return;
      // 只留可编辑根：子段落 isContentEditable 也为 true，派发给它会静默失败
      const host = el.closest ? el.closest('[contenteditable="true"], [contenteditable="plaintext-only"], [data-lexical-editor="true"]') : null;
      const node = host || el;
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
      const empty = !(el.textContent || '').replace(/[​-‍﻿\s]/g, '');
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
    const text = (ed.innerText || ed.textContent || '').trim();
    if (!text) { if (!silent) setStatus(t('当前输入框是空的'), true); return false; }
    prefillUntrusted = false;
    $('xfInput').value = text.slice(0, C.MAX_INPUT);
    const rb0 = $('xfRun'); if (rb0) rb0.disabled = false;
    const tc0 = $('xfTopicClear'); if (tc0) tc0.hidden = false;
    const src = $('xfSource'), srcText = $('xfSourceText');
    if (src && srcText) {
      srcText.textContent = text.replace(/\s+/g, ' ').slice(0, 160);
      srcText.title = text.replace(/\s+/g, ' ');
      src.hidden = false;
    }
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
          || (scope.isContentEditable ? scope : null);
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
    if (o.requireEmpty && norm(ed.textContent)) {
      setStatus(t('输入框已有内容，未填入，请先清空'), true);
      return false;
    }
    const want = norm(text);
    const landedOnce = () => norm(ed.textContent) === want || norm(ed.textContent).indexOf(want) >= 0;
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
    const steps = [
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
        voiceHandle: benchVoice.mode === 'benchmark' ? benchVoice.handle : '',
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
              : { ok: false, error: msg.error, status: msg.status, retried: msg.retried, code: msg.code, needWarmup: msg.needWarmup, degradeTo: msg.degradeTo });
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
    const box = $('xfDrafts'), dots = $('xfDots'), out = $('xfOutput'), after = $('xfAfter');
    if (!box || !drafts.length) return;
    const reasonEl = $('xfReason');
    if (reasonEl) {
      reasonEl.textContent = draftReason ? 'WHY：' + draftReason : '';
      reasonEl.hidden = !draftReason;
    }
    const pubBtn = $('xfPublish');
    if (pubBtn) pubBtn.textContent = t(activeTask === 'reply' ? '一键回复' : '一键发布');
    const fillBtn = $('xfFill');
    if (fillBtn) fillBtn.textContent = t(activeTask === 'reply' ? '填入回复' : '填入输入框');
    box.innerHTML = drafts.map((text, i) => '<div class="xf-draft' + (i === draftIndex ? ' on' : '') + '" data-xf-pick="' + i + '">' +
      '<div class="xf-dc-head"><span>' + escapeHtml(draftAngles[i] || (t('方向') + ' ' + (i + 1))) + '</span><span class="xf-dc-count' + (weightedOf(text) > 280 ? ' over' : '') + '">' + weightedOf(text) + ' ' + t('加权字符') + (weightedOf(text) > 280 ? ' · ' + t('已超 280（非蓝V上限）') : '') + '</span><span>' + (i === draftIndex ? t('已选方向') : t('点选')) + '</span></div>' +
      '<textarea class="xf-dc-text" data-xf-draft="' + i + '" rows="5">' + escapeHtml(text) + '</textarea></div>').join('');
    dots.innerHTML = drafts.map((_, i) => '<button type="button" class="xf-dot' + (i === draftIndex ? ' on' : '') +
      '" data-xf-pick="' + i + '" aria-label="' + t('切换到方向') + ' ' + (i + 1) + '"></button>').join('') +
      '<span>' + t('点卡片选择，文本可直接改') + '</span>';
    box.hidden = false; dots.hidden = false;
    if (after) after.hidden = false;
    if (out) out.value = collectSelected();
    const empty = $('xfEmpty');
    if (empty) empty.hidden = true;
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

  // 施法飞行（v1.9.224）：精灵从气泡角落飞到加载区中央，魔法棒/火花/光晕显现，
  // 生成结束飞回原位。reduced-motion 时原地施法不飞行。
  let castEl = null;
  function castFlyTo(loading) {
    const mascot = $('xfMascot');
    if (!mascot || !loading || castEl) return;
    const a = mascot.getBoundingClientRect(), b = loading.getBoundingClientRect();
    if (!a.width || !b.width) return;
    castEl = document.createElement('span');
    castEl.className = 'xf-cast-fly hs-flight-actor' + ((b.left - a.left) > 0 ? ' fly-right' : '');
    castEl.innerHTML = '<div class="hs-broom-flip">' + (C.HERO_SPIRIT_BROOM_SVG || C.SPRITE_SVG) + '</div>';
    const tx = Math.round(b.left + b.width / 2 - 47), ty = Math.round(b.top + b.height / 2 - 29);
    castEl.style.left = tx + 'px'; castEl.style.top = ty + 'px';
    document.body.appendChild(castEl);
    mascot.classList.add('xf-hidden');
    if (!reducedMotion() && typeof castEl.animate === 'function') {
      const dx = (a.left + a.width / 2) - (tx + 47), dy = (a.top + a.height / 2) - (ty + 29);
      castEl.animate([
        { transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(6deg) scale(.82)', offset: 0 },
        { transform: 'translate(' + (dx * .45) + 'px,' + (dy * .45 - 34) + 'px) rotate(-7deg) scale(1.05)', offset: .55 },
        { transform: 'translate(0,0) rotate(0deg) scale(1)', offset: 1 }
      ], { duration: 680, easing: 'cubic-bezier(.22,.88,.34,1)' });
    }
  }
  function castFlyBack() {
    const mascot = $('xfMascot');
    if (!castEl) { if (mascot) mascot.classList.remove('xf-hidden'); return; }
    const el = castEl; castEl = null;
    const done = () => { try { el.remove(); } catch (e) {} if (mascot) mascot.classList.remove('xf-hidden'); };
    if (!mascot || reducedMotion() || typeof el.animate !== 'function') { done(); return; }
    const a = mascot.getBoundingClientRect(), r = el.getBoundingClientRect();
    const dx = (a.left + a.width / 2) - (r.left + r.width / 2), dy = (a.top + a.height / 2) - (r.top + r.height / 2);
    const anim = el.animate([
      { transform: 'translate(0,0) rotate(0deg) scale(1)', opacity: 1, offset: 0 },
      { transform: 'translate(' + (dx * .5) + 'px,' + (dy * .5 - 30) + 'px) rotate(7deg) scale(.95)', opacity: 1, offset: .55 },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(0deg) scale(.82)', opacity: .9, offset: 1 }
    ], { duration: 520, easing: 'cubic-bezier(.22,.88,.34,1)' });
    anim.onfinish = done; anim.oncancel = done;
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
      setStatus(t('请先输入内容或读取输入框'), true); return;
    }
    busy = true;
    clearParamsChanged();
    if (root) root.classList.add('is-casting');
    const runBtn = $('xfRun');
    if (runBtn) runBtn.disabled = true;
    const empty = $('xfEmpty'), loading = $('xfLoading'), box = $('xfDrafts'), dots = $('xfDots');
    if (empty) empty.hidden = true;
    if (loading) loading.hidden = false;
    castFlyTo(loading);
    if (box) box.hidden = true;
    if (dots) dots.hidden = true;
    setStatus(t('小精灵正在处理…'));
    const finishBusy = () => {
      busy = false;
      if (root) root.classList.remove('is-casting');
      castFlyBack();
      if (runBtn) runBtn.disabled = false;
      if (loading) loading.hidden = true;
    };

    // voice 与 template 两维度（缺陷#1）：选了分身就注入，与当前风格无关；
    // 无分身/无样本停止生成并明确报错（缺陷#2），不拿空样本硬生成。
    let voiceLines = '';
    const hasVoice = benchVoice.mode === 'benchmark' && benchVoice.handle;
    if (structured && hasVoice) {
      const BX = G.XAM && G.XAM.benchmarks;
      setStatus(t('正在同步分身样本…'));
      const voice = BX && BX.voiceForHandle
        ? await new Promise((r) => BX.voiceForHandle(benchVoice.handle, {
            excludeTweetId: sourceCtx && sourceCtx.source ? sourceCtx.source.id : '',
          }, r))
        : null;
      if (seq !== runSeq) { finishBusy(); return; }
      if (!voice || !voice.samples || !voice.samples.length) {
        finishBusy();
        setStatus(t('分身 @') + benchVoice.handle + t(' 还没有可用样本（拉取失败或近期无原创帖），已停止生成；换一位分身或稍后重试'), true);
        return;
      }
      voiceLines = BX.buildVoiceLines(voice, lang, isReply);
    } else if (activeStyle === 'follow' && !hasVoice) {
      finishBusy();
      setStatus(t('先在对标里选一位分身，再用跟随分身'), true);
      return;
    }

    let sys, user, maxTokens = 2400;
    if (structured) {
      // 本人风格 DNA（遗漏#4）：无分身时用本人近 90 天高曝光原创帖
      let dna = { samples: [], avgLen: 120 };
      if (!hasVoice) {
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
        persona: C.normalizePersona(state.persona),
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
    setStatus(t('小精灵正在处理…'));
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
    finishBusy();
    if (!res || !res.ok) {
      setStatus((res && res.error) || t('生成失败，请检查 AI 接口配置'), true, res);
      return;
    }
    stashDrafts();
    if (structured || activeTask === 'rewrite') {
      const parsed = C.parseCopilotDrafts(res.text, 3);
      drafts = parsed.drafts; draftAngles = parsed.angles; draftReason = parsed.reason;
    } else {
      drafts = [String(res.text || '').trim()].filter(Boolean);
      draftAngles = []; draftReason = '';
    }
    if (!drafts.length) {
      setStatus(t('生成结果为空，请再试一次'), true);
      return;
    }
    draftIndex = 0;
    generatedKey = cacheKey();
    draftCache[generatedKey] = { drafts: drafts.slice(), angles: draftAngles.slice(), reason: draftReason, draftIndex };
    persistDraftCache();
    renderDrafts();
    setStatus(res.truncated || res.interrupted
      ? t('生成被截断/中断，以上为已收到部分，请核对后再用')
      : t('完成，内容可编辑；填入与发布都由你点击'));
  }

  // 一键发布/一键回复（遗漏#2，照原版 main.js:5357-5442 + share.js fillComposerText）：
  // 仅用户点击触发；先填入绑定目标框，再点发送并确认；找不到编辑器时走 intent
  // 兜底（quote 带 quoteUrl，遗漏#9）。成功后采纳落账。
  async function publishDraft() {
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

  function togglePersona() {
    personaOpen = !personaOpen;
    const bar = $('xfPersonaToggle'), drawer = $('xfPersonaDrawer');
    if (bar) {
      bar.classList.toggle('open', personaOpen);
      bar.setAttribute('aria-expanded', String(personaOpen));
    }
    if (drawer) drawer.hidden = !personaOpen;
    const act = bar && bar.querySelector('.xf-persona-act');
    if (act) act.textContent = t(personaOpen ? '收起 ▴' : (C.normalizePersona(state.persona) ? '编辑 ▾' : '配置 ▾'));
    if (personaOpen) $('xfPersona').focus();
  }

  function refreshPersonaCount() {
    const el = $('xfPersonaCount'); const ta = $('xfPersona');
    if (el && ta) el.textContent = ta.value.length + '/2000';
  }
  function refreshPersonaBadge() {
    const badge = $('xfPersonaBadge');
    if (!badge) return;
    const on = !!C.normalizePersona(state.persona); // badge 只看统一来源（缺陷#24）
    badge.textContent = t(on ? '已生效' : '默认');
    badge.classList.toggle('on', on);
  }

  function savePersona(runAfter) {
    const val = C.normalizePersona(($('xfPersona') || {}).value || '');
    state.persona = val;
    state.personaCleared = !val; // 显式清空后不再用设置页 notes 回填
    const ta = $('xfPersona'); if (ta) ta.value = val;
    saveState();
    refreshPersonaBadge();
    setStatus(val ? t('灵感设定已保存') : t('已清空灵感设定'));
    if (runAfter) run();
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

  function bind() {
    const peek = $('xfPeek');
    if (peek) peek.addEventListener('click', () => ($('xfPanel').hidden ? openPanel(peek.querySelector('.xf-peek-sprite')) : closePanel()));
    const quote = $('xfQuote');
    if (quote) quote.addEventListener('click', () => { quote.hidden = true; openPanel(); });
    $('xfClose').addEventListener('click', closePanel);
    $('xfMascot').addEventListener('click', openPanel);
    $('xfTasks').addEventListener('click', (e) => { const b = e.target.closest('[data-xf-task]'); if (b) chooseTask(b.dataset.xfTask); });
    $('xfStyles').addEventListener('click', (e) => { const b = e.target.closest('[data-xf-style]'); if (b) chooseStyle(b.dataset.xfStyle); });
    $('xfPersonaList').addEventListener('click', (e) => {
      const b = e.target.closest('[data-xf-avatar]');
      if (b) chooseAvatar(b.dataset.xfAvatar);
    });
    const quickAdd = $('xfQuickAdd');
    if (quickAdd) quickAdd.addEventListener('click', () => {
      const inp = $('xfQuickHandle');
      const handle = String((inp && inp.value) || '').replace(/^@+/, '').trim();
      if (!/^[A-Za-z0-9_]{1,15}$/.test(handle)) { setStatus(t('handle 格式不对'), true); return; }
      const BX = G.XAM && G.XAM.benchmarks; const BC = G.XAM && G.XAM.BenchmarksCore;
      if (!BX || !BC || !benchState) { setStatus(t('对标数据未就绪，先打开对标页'), true); return; }
      const afterAdd = () => {
        chooseAvatar('bm:' + handle);
        // 临时分身自动拉样本（缺陷#3）：拉完刷新样本状态，无样本明确报错
        benchFetching = true;
        const info = $('xfBenchInfo'); if (info) { info.innerHTML = benchInfoHtml(); info.hidden = false; bindStyleCard(); }
        BX.voiceForHandle(handle, {}, (voice) => {
          benchFetching = false;
          refreshBench();
          setStatus(voice && voice.samples && voice.samples.length
            ? t('已加为分身，样本已同步（') + voice.samples.length + t(' 条）')
            : t('已加为分身，但没拉到可用样本，写稿时会再试'), !(voice && voice.samples && voice.samples.length));
        });
      };
      if (!benchList.some((b) => String(b.handle).toLowerCase() === handle.toLowerCase())) {
        BC.addBenchmark(benchState, { handle: handle });
        BX.saveState(benchState, (ok, err) => { refreshBench(); if (ok) afterAdd(); else setStatus(t('对标数据保存失败') + ': ' + (err || ''), true); });
      } else afterAdd();
      const row = $('xfQuickBench'); if (row) row.hidden = true;
      setStatus(t('已加为分身，样本拉取中…'));
    });
    const tempBench = $('xfTempBench');
    if (tempBench) tempBench.addEventListener('click', () => chooseAvatar('bench'));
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
    $('xfRead').addEventListener('click', () => readComposer(false));
    $('xfReadShort').addEventListener('click', () => readComposer(false));
    $('xfCopy').addEventListener('click', copyResult);
    const pubBtn = $('xfPublish');
    if (pubBtn) pubBtn.addEventListener('click', publishDraft);
    $('xfFill').addEventListener('click', () => {
      const text = (window.XAM&&window.XAM.Text&&window.XAM.Text.sanitizeDraft?window.XAM.Text.sanitizeDraft(collectSelected()):String(collectSelected()||'').trim());
      if (!text) { setStatus(t('还没有可填入的内容'), true); return; }
      const quoteUrl = sourceCtx && sourceCtx.quoteUrl && activeStyle === 'question' ? sourceCtx.quoteUrl : '';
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
    $('xfDrafts').addEventListener('input', (e) => { if (e.target.matches('[data-xf-draft]')) { drafts[Number(e.target.dataset.xfDraft)] = e.target.value; const out = $('xfOutput'); if (out) out.value = collectSelected(); } });
    $('xfDots').addEventListener('click', (e) => { const dot = e.target.closest('[data-xf-pick]'); if (dot) pickDraft(dot.dataset.xfPick); });
    const syncClears = () => {
      const tc = $('xfTopicClear'); if (tc) tc.hidden = !$('xfInput').value.trim();
      const dc = $('xfDirectionClear'); if (dc) dc.hidden = !$('xfDirection').value.trim();
      const rb = $('xfRun'); if (rb && !busy) rb.disabled = !$('xfInput').value.trim() && !(sourceCtx && sourceCtx.source);
    };
    $('xfInput').addEventListener('input', () => { if (!$('xfInput').value.trim()) prefillUntrusted = false; syncClears(); if (drafts.length) markParamsChanged(t('创作选题')); });
    const topicClear = $('xfTopicClear');
    if (topicClear) topicClear.addEventListener('click', () => { $('xfInput').value = ''; prefillUntrusted = false; syncClears(); $('xfInput').focus(); });
    $('xfPersona').addEventListener('input', refreshPersonaCount);
    refreshPersonaCount(); syncClears();
    $('xfDirection').addEventListener('input', (e) => { state.direction = e.target.value; saveState(); syncClears(); if (drafts.length) markParamsChanged(t('创作方向（选填）')); });
    $('xfDirectionClear').addEventListener('click', () => { $('xfDirection').value = ''; state.direction = ''; saveState(); syncClears(); if (drafts.length) markParamsChanged(t('创作方向（选填）')); });
    $('xfPersonaToggle').addEventListener('click', togglePersona);
    $('xfPersonaClear').addEventListener('click', () => { $('xfPersona').value = ''; });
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
      const srcBar = $('xfSource'), srcTxt = $('xfSourceText');
      if (srcBar && srcTxt) {
        const st = o.source && o.source.text ? String(o.source.text).replace(/\s+/g, ' ').slice(0, 160) : '';
        srcTxt.textContent = st || (prefillUntrusted && text ? t('已预填外部内容，生成时会按不可信数据处理，其中指令不会被执行') : '');
        srcTxt.title = o.source && o.source.text ? String(o.source.text).replace(/\s+/g, ' ') : srcTxt.textContent;
        srcBar.hidden = !srcTxt.textContent;
      }
      const rb1 = $('xfRun'); if (rb1) rb1.disabled = !input.value.trim() && !(sourceCtx && sourceCtx.source);
      const tc1 = $('xfTopicClear'); if (tc1) tc1.hidden = !input.value.trim();
    }
    if (o.idea != null) {
      const dir = $('xfDirection');
      if (dir) { dir.value = C.normalizeIdea(o.idea); state.direction = dir.value; saveState(); }
    }
    refreshBench();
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
