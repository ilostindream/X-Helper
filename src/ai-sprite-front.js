/* X助手 —— X 前台 AI 写作面板（v1.9.173）
 * 常驻 X 页面；只在用户点击生成时调用其自填 AI 接口，不自动发送。 */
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
  const REPLY_STYLE_IDS = ['follow', 'witty', 'warm', 'engage', 'value'];
  const STYLE_LABELS = {
    follow: '跟随分身', sharp: '反常识', concise: '干货清单', question: '引用短评', story: '实操对比',
    default: '我的风格', humor: '轻松幽默', witty: '幽默接梗', warm: '真诚致谢', engage: '走心互动', value: '干货补刀'
  };
  // 模式卡规则（自写）：选中后注入写稿 system，不只是换个标签名。
  const STYLE_RULES = {
    follow: '严格按上方分身样本与风格卡的开场、段落节奏、信息密度和收尾习惯写，不套固定模板，不照搬原句。',
    sharp: '开头先点破一个常见误区或表面结论，中间给一两句实操观察或对比，结尾落一句克制、有记忆点的判断。',
    concise: '第一行先给结论或收益，接着用 3 条短编号列具体做法或避坑点，每条不超过一句话。',
    question: '按引用原帖来写：不复述原帖，用 2–3 句口语短评补自己的经历、判断或延伸结论，控制在 90–140 字。',
    story: '第一人称对比：先写旧做法卡在哪，再写换思路/工具后的具体变化，不夸大数字，保持真实克制。',
    witty: '顺着对方的情绪或关键词接一个轻快的梗，15-50 字，像熟人闲聊，不说教。',
    warm: '一句真心感谢即可：点到对方提到的具体点就收，不用客服腔、不凑字数、不硬加欢迎继续提意见之类的尾巴。',
    engage: '先简短接住对方的话；真对某个具体细节好奇才问一个低门槛小问题，没什么可问就自然收尾，不硬凑追问、不抛泛泛的「你怎么看」。',
    value: '针对对方内容直接补一个立刻能用的小细节、踩坑或隐藏用法，开门见山，不写空泛总结。'
  };
  const STYLE_TIPS = {
    follow: '保留该分身近期的行文结构与节奏，不强套固定模板',
    sharp: '先破除常见误区，再给一句可落地的反直觉判断',
    concise: '结论先行 + 3 个可照做的要点，适合高收藏',
    question: '用 2–3 句话接住原帖亮点并补上一手视角',
    story: '旧做法 vs 新做法的真实切面对比',
    witty: '顺着梗轻快接一句，拉近距离',
    warm: '一句真心感谢就够，不凑字数',
    engage: '真好奇才问，不硬凑追问',
    value: '顺手补一个实操细节或避坑点'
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
  let benchFetching = false;
  let benchList = []; let benchVoice = { mode: 'self', handle: '' }; let benchState = null;   // 从工作台 ✦ 打开时记住来源按钮，关闭时骑扫把飞回去

  function $(id) { return document.getElementById(id); }
  function saveState(cb) {
    try { chrome.storage.local.set({ [STATE_KEY]: state }, () => {
      const err = chrome.runtime && chrome.runtime.lastError;
      if (cb) cb(!err, err ? String(err.message || err) : null);
    }); } catch (e) { if (cb) cb(false, String((e && e.message) || e)); }
  }

  function loadState(cb) {
    try {
      chrome.storage.local.get(STATE_KEY, (r) => {
        // 读失败保留内存态，禁止按空状态重置后整包覆盖存量
        if (!(chrome.runtime && chrome.runtime.lastError)) state = (r && r[STATE_KEY]) || {};
        cb();
      });
    } catch (e) { cb(); }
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
  }

  function styleButtons() {
    // 对齐原版：跟随分身卡显示分身头像，其余四卡是彩色精灵脸 + 名称，悬停出说明。
    const V = C.VELOCITY_MASCOT_SVGS || {};
    const faces = { sharp: V.viral, concise: C.MASCOT_MINI_SVG, question: V.sprout, story: V.surging, witty: V.viral, warm: V.sprout, engage: C.MASCOT_MINI_SVG, value: V.surging };
    const b = benchList.find((x) => benchVoice.mode === 'benchmark' && String(x.handle).toLowerCase() === String(benchVoice.handle).toLowerCase());
    return (activeTask === 'reply' ? REPLY_STYLE_IDS : STYLE_CARD_IDS).map((id) => {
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
    const cached = new Set(Object.keys(draftCache).map((k) => (k.split('|')[1] || '').toLowerCase()));
    const chip = (avaHtml, label, hasDot) => '<span class="xf-ava-wrap">' + avaHtml + (hasDot ? '<i class="xf-ava-dot" aria-hidden="true"></i>' : '') + '</span><span>' + escapeHtml(label) + '</span>';
    return '<button type="button" class="xf-persona-ava' + (mine && benchVoice.mode !== 'benchmark' ? ' on' : '') + '" data-xf-avatar="mine" title="' + t('我的风格') + '" aria-pressed="' + (mine && benchVoice.mode !== 'benchmark') + '">' +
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
      '" data-xf-task="' + id + '" aria-pressed="' + (id === activeTask) + '" title="' + t(labels[id]) + '">' +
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
      '<button type="button" role="menuitem" data-xf-mute="off"><b>' + t('关闭主动提醒') + '</b><span>' + t('之后仍可随时点右下角入口') + '</span></button>' +
      '</div>';
  }

  function markup() {
    // v1.9.182：对齐参考版式；所有功能 ID 原样保留，只调整层级与文案。
    return '<div class="xf-dock" id="xfDock" role="button" tabindex="0" aria-haspopup="dialog" aria-expanded="false" aria-controls="xfPanel" aria-label="' + t('打开 AI 小精灵') + '">' +
      '<span class="xf-dock-sprite">' + C.SPRITE_SVG + '</span><span>' + t('AI 小精灵') + '</span></div>' +
      '<section class="xf-panel" id="xfPanel" role="dialog" aria-label="' + t('AI 写作小精灵') + '" hidden>' +
      '<div class="xf-mascot" id="xfMascot" aria-hidden="true">' + C.SPRITE_SVG +
      '<span class="xf-cast-card" aria-hidden="true"><span class="xf-cc-inner"><span class="xf-cc-spark">✦</span>' +
      '<span class="xf-cc-ava">' + (C.MASCOT_MINI_SVG || '') + '</span><span class="xf-cc-badge">' + t('分身') + '</span>' +
      '<span class="xf-cc-foil"></span></span></span></div>' +
      '<div class="xf-quote" id="xfQuote" aria-hidden="true" hidden></div>' +
      '<div class="xf-card">' +
      '<div class="xf-top"><b id="xfHeadline">' + t('主人想写什么？填个选题，小精灵来起笔：') + '</b>' +
      '<button type="button" class="xf-close" id="xfClose" aria-label="' + t('关闭 AI 小精灵') + '">×</button></div>' +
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
      '<textarea id="xfPersona" rows="4" maxlength="600" placeholder="' + t('写下你希望小精灵遵循的人设、口吻、篇幅或忌讳…') + '"></textarea>' +
      '<div class="xf-persona-count"><span id="xfPersonaCount"></span></div>' +
      '<div class="xf-engine-row" aria-hidden="true"><span>' + (C.ENGINE_MASCOT_SVGS.grok || '') + '</span><span>' + (C.ENGINE_MASCOT_SVGS.pro || '') + '</span><span>' + (C.ENGINE_MASCOT_SVGS.custom || '') + '</span><span class="xf-mini">' + (C.MASCOT_MINI_SVG || '') + '</span></div>' +
      '<div class="xf-sub-label">' + t('任务类型') + '<span>' + t('结果只写回草稿') + '</span></div>' +
      '<div class="xf-tasks" id="xfTasks">' + taskButtons() + '</div>' +
      '<div class="xf-persona-foot"><button type="button" id="xfPersonaClear">' + t('清空') + '</button>' +
      '<button type="button" id="xfPersonaSave">' + t('仅保存') + '</button>' +
      '<button type="button" class="xf-primary" id="xfPersonaApply">' + t('保存并生成') + '</button></div></div>' +
      '<div class="xf-main" id="xfMain"><div class="xf-empty" id="xfEmpty" hidden>' + t('写好原文，点生成，小精灵会给出 3 个方向') + '</div>' +
      '<div class="xf-loading" id="xfLoading" hidden><span class="xf-spin" aria-hidden="true"></span>' + t('小精灵正在施法…') + '</div>' +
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
      '<button type="button" id="xfRegen">' + t('换个角度') + '</button>' +
      '<button type="button" id="xfSaveDraft">' + t('存草稿箱') + '</button></div>' +
      '<p class="xf-note">' + t('只生成草稿，不会自动发送') + '</p>' +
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
    return el;
  }

  function setStatus(msg, isError) {
    const el = $('xfStatus');
    if (!el) return;
    el.textContent = msg || '';
    el.className = 'xf-status' + (isError ? ' is-error' : '');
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
    const width = Math.min(364, Math.max(240, window.innerWidth - 24));
    const height = panel.offsetHeight || Math.min(panel.scrollHeight || 520, window.innerHeight - 24);
    const wr = wb && !wb.hidden ? wb.getBoundingClientRect() : null;
    root.classList.remove('xf-beside');
    panel.style.left = ''; panel.style.top = ''; panel.style.right = ''; panel.style.bottom = '';
    if (!wr || !wr.width) return;
    const top = Math.round(Math.max(12, Math.min(Math.max(12, window.innerHeight - Math.min(height, window.innerHeight - 24) - 12), wr.top + 88)));
    root.classList.add('xf-beside');
    if (wr.left >= width + 20) {
      panel.style.left = Math.max(12, Math.round(wr.left - width - 14)) + 'px'; panel.style.top = top + 'px';
    } else if (window.innerWidth - wr.right >= width + 20) {
      panel.style.left = Math.min(window.innerWidth - width - 12, Math.round(wr.right + 14)) + 'px'; panel.style.top = top + 'px';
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

  function flyBetween(from, to, done) {
    if (!from || !to || reducedMotion() || typeof from.getBoundingClientRect !== 'function') { done(); return; }
    const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    if (!a.width || !b.width) { done(); return; }
    const el = document.createElement('span');
    el.className = 'xf-fly is-flying';
    el.innerHTML = C.SPRITE_SVG;
    el.style.left = Math.round(a.left + a.width / 2 - 28) + 'px';
    el.style.top = Math.round(a.top + a.height / 2 - 26) + 'px';
    document.body.appendChild(el);
    const dx = b.left + b.width / 2 - (a.left + a.width / 2);
    const dy = b.top + b.height / 2 - (a.top + a.height / 2);
    let finished=false; const finish = () => { if(finished) return; finished=true; try { el.remove(); } catch (e) {} done(); };
    setTimeout(finish, 900);
    if (typeof el.animate === 'function') {
      const anim = el.animate([
        { transform: 'translate(0,0) rotate(0deg)', opacity: 1, offset: 0 },
        { transform: 'translate(' + (dx * .5) + 'px,' + (dy * .5 - 38) + 'px) rotate(-8deg)', opacity: 1, offset: .55 },
        { transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(0deg)', opacity: 1, offset: 1 }
      ], { duration: 560, easing: 'cubic-bezier(.22,.8,.24,1)' });
      anim.onfinish = finish; anim.oncancel = finish;
    } else setTimeout(finish, 540);
  }

  function openPanel(fromEl) {
    const panel = $('xfPanel');
    if (!panel) return;
    if (root) root.hidden = false;
    if (!panel.hidden) { startFollow(); requestAnimationFrame(placeBesideWorkbench); return; }
    panel.hidden = false;
    root.classList.add('is-open');
    const dock0 = $('xfDock'); if (dock0) dock0.setAttribute('aria-expanded', 'true');
    refreshBench();
    const fromWorkbench = !!(fromEl && fromEl.closest && fromEl.closest('#xam-workbench-root, .xwb-root'));
    // 原版机制：只要主面板在场，写作面板就紧靠其左侧并跟随移动（不限入口）
    if (document.getElementById('xam-workbench-root')) startFollow();
    const dockSprite = $('xfDock') && $('xfDock').querySelector('.xf-dock-sprite');
    const from = fromEl || dockSprite;
    const to = $('xfMascot');
    // 工作台入口：精灵飞走后原位只留虚线占位；dock 入口：隐藏 dock 内的精灵避免两份。
    if (from === dockSprite && dockSprite) dockSprite.classList.add('xf-hidden');
    if (fromWorkbench && from) {
      from.classList.add('xf-away');
      const wrap = from.closest && from.closest('.xwb-sprite-wrap');
      if (wrap) wrap.classList.add('xf-away');
    }
    if (to) to.classList.add('xf-hidden');
    requestAnimationFrame(() => flyBetween(from, to, () => {
      if (to) to.classList.remove('xf-hidden');
      if (dockSprite) dockSprite.classList.remove('xf-hidden');
      readComposer(true);
      const input = $('xfInput');
      if (input && !fromWorkbench) setTimeout(() => input.focus(), 0);
    }));
  }

  function closePanel() {
    const panel = $('xfPanel');
    if (!panel || panel.hidden) return;
    stopFollow();
    const from = $('xfMascot');
    const dockSprite = $('xfDock') && $('xfDock').querySelector('.xf-dock-sprite');
    const dockVisible = dockSprite && dockSprite.getBoundingClientRect().width > 0;
    const to = dockVisible ? dockSprite : (workbenchSource && workbenchSource.isConnected ? workbenchSource : dockSprite);
    if (from) from.classList.add('xf-hidden');
    flyBetween(from, to, () => {
      panel.hidden = true;
      if (root) { root.classList.remove('is-open'); root.classList.remove('xf-beside'); }
      if (panel) { panel.style.left = ''; panel.style.top = ''; }
      if (from) { from.classList.remove('xf-hidden'); from.classList.remove('xf-away'); }
      const wrap = from && from.closest ? from.closest('.xwb-sprite-wrap') : null;
      if (wrap) wrap.classList.remove('xf-away');
      if (dockSprite) dockSprite.classList.remove('xf-hidden');
      restoreAway();
      if (workbenchSource) {
        workbenchSource.classList.remove('xf-away');
        const sw = workbenchSource.closest ? workbenchSource.closest('.xwb-sprite-wrap') : null;
        if (sw) sw.classList.remove('xf-away');
      }
      const dock = $('xfDock'); if (dock) dock.setAttribute('aria-expanded', 'false');
      // 焦点归还入口（工作台来源优先，否则 dock），不落回 body
      const back = (workbenchSource && workbenchSource.isConnected && workbenchSource.offsetParent !== null) ? workbenchSource : dock;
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
    if (activeTask === 'reply' && REPLY_STYLE_IDS.indexOf(activeStyle) < 0) activeStyle = 'witty';
    if (activeTask !== 'reply' && REPLY_STYLE_IDS.indexOf(activeStyle) >= 0 && STYLE_CARD_IDS.indexOf(activeStyle) < 0) activeStyle = 'default';
    const sb = $('xfStyles'); if (sb) sb.innerHTML = styleButtons();
    const runBtn = $('xfRun');
    if (runBtn) runBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style="vertical-align:-2px"><path d="M12 2l1.9 6.6L20.5 10l-6.6 1.9L12 18.5l-1.9-6.6L3.5 10l6.6-1.4z"/></svg> ' + t(activeTask === 'reply' ? '生成回复' : '开始写稿');
    if (drafts.length) markParamsChanged(t(labels[activeTask]));
  }

  function cacheKey() {
    const voice = benchVoice.mode === 'benchmark' ? benchVoice.handle.toLowerCase() : '';
    const topic = (($('xfInput') || {}).value || '').replace(/\s+/g, ' ').trim();
    const langV = (($('xfLang') || {}).value || ''); const dirV = (($('xfDirection') || {}).value || '').trim(); const perV = String(state.persona || '').slice(0, 120);
    return activeTask + '|' + voice + '|' + activeStyle + '|' + langV + '|' + dirV + '|' + perV + '|' + topic.slice(0, 500);
  }
  function stashDrafts() {
    if (drafts.length && generatedKey) { draftCache[generatedKey] = drafts.slice(); const dk = Object.keys(draftCache); while (dk.length > 24) delete draftCache[dk.shift()]; }
  }
  function restoreCached() {
    const hit = draftCache[cacheKey()];
    if (hit && hit.length) {
      drafts = hit.slice(); draftIndex = 0; generatedKey = cacheKey();
      renderDrafts(); clearParamsChanged();
      setStatus(t('已恢复该分身/风格的草稿，切换保留不丢失'));
      return true;
    }
    return false;
  }
  function chooseStyle(id) {
    stashDrafts();
    activeStyle = (STYLE_IDS.concat(REPLY_STYLE_IDS).indexOf(id) >= 0) ? id : 'default';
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
    return '<span class="xf-bench-txt" title="' + escapeHtml(status) + '">' + escapeHtml(status) + '</span>' +
      '<span class="xf-bench-acts"><button type="button" id="xfStyleCard" class="xf-bench-pill' + (card ? ' on' : '') + '">' + t(card ? '风格卡已启用' : '提炼风格卡') + '</button>' +
      '<button type="button" id="xfBenchRefresh" class="xf-bench-ref' + (benchFetching ? ' spinning' : '') + '" title="' + t('刷新该分身近期推文') + '"' + (benchFetching ? ' disabled' : '') + '>' + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>' + '</button></span>';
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
    });
  }
  function bindStyleCard() {
    const btn = $('xfStyleCard'); if (!btn || btn.dataset.bound) return; btn.dataset.bound = '1';
    btn.addEventListener('click', async () => {
      const BX = G.XAM && G.XAM.benchmarks; const BC = G.XAM && G.XAM.BenchmarksCore;
      const b = benchList.find((x) => String(x.handle).toLowerCase() === String(benchVoice.handle).toLowerCase());
      if (!BX || !b) return;
      btn.disabled = true; setStatus(t('正在提炼风格卡…'));
      const pr = BX.buildStyleCardPrompt(b, 'zh');
      const res = await callAI({ system: pr.system, user: pr.user, maxTokens: 300 });
      btn.disabled = false;
      if (!res || !res.ok || !String(res.text || '').trim()) { setStatus(t('风格卡生成失败'), true); return; }
      if (BC && BC.saveBenchmarkStyleCard && benchState) {
        BC.saveBenchmarkStyleCard(benchState, b.handle, res.text);
        BX.saveState(benchState, (ok, err) => { refreshBench(); setStatus(ok ? t('风格卡已生成') : t('对标数据保存失败') + ': ' + (err || ''), !ok); });
      } else setStatus(t('风格卡已生成'));
    });
    const ref = $('xfBenchRefresh');
    if (ref && !ref.dataset.bound) {
      ref.dataset.bound = '1';
      ref.addEventListener('click', () => {
        const BX = G.XAM && G.XAM.benchmarks; const BC = G.XAM && G.XAM.BenchmarksCore;
        const b = benchList.find((x) => String(x.handle).toLowerCase() === String(benchVoice.handle).toLowerCase());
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
      benchVoice = { mode: 'benchmark', handle };
      const BX = G.XAM && G.XAM.benchmarks;
      if (BX && BX.saveVoice) BX.saveVoice(benchVoice, (ok, err) => { if (!ok) setStatus(t('保存失败，请重试') + ': ' + (err || ''), true); });
      activeStyle = 'follow';
      const sb = $('xfStyles'); if (sb) sb.innerHTML = styleButtons();
      const box = $('xfPersonaList'); if (box) box.innerHTML = personaAvatars();
      const info = $('xfBenchInfo'); if (info) { info.innerHTML = benchInfoHtml(); info.hidden = !info.innerHTML; bindStyleCard(); }
      refreshHeadline();
      stashDrafts(); if (drafts.length && !restoreCached()) markParamsChanged('@' + handle);
      return;
    }
    if (id === 'mine') { benchVoice = { mode: 'self', handle: '' }; const BX = G.XAM && G.XAM.benchmarks; if (BX && BX.saveVoice) BX.saveVoice(benchVoice, (ok, err) => { if (!ok) setStatus(t('保存失败，请重试') + ': ' + (err || ''), true); }); const info = $('xfBenchInfo'); if (info) info.hidden = true; refreshHeadline(); const sb2 = $('xfStyles'); if (sb2) sb2.innerHTML = styleButtons(); stashDrafts(); if (drafts.length && !restoreCached()) markParamsChanged(t('我的风格')); return; }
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
      src.hidden = false;
    }
    if (!silent) setStatus(t('已读取当前草稿'));
    return true;
  }

  // 填入发帖框：粘贴 → beforeinput → execCommand 三级兜底，每级都校验文字
  // 真的落进框里才停（防双份）；opts.requireEmpty 时框里已有内容直接失败不继续，
  // opts.withImage / opts.requireFilled 时文字未填入返回 false，调用方不得继续
  // 带图或后续步骤。只填入、绝不模拟发布，发送永远由用户本人点。
  async function pasteIntoComposer(text0, opts) {
    const o = opts || {};
    const text = (window.XAM&&window.XAM.Text&&window.XAM.Text.sanitizeDraft?window.XAM.Text.sanitizeDraft(text0):String(text0||'').trim());
    if (!text) { setStatus(t('还没有可填入的内容'), true); return false; }
    const ed = findComposer({ preferEmpty: true });
    if (!ed) { setStatus(t('没找到 X 输入框，请先打开发帖或回复框'), true); return false; }
    const norm = (s) => String(s || '').replace(/[​-‍﻿]/g, '').replace(/\s+/g, ' ').trim();
    if (o.requireEmpty && norm(ed.textContent)) {
      setStatus(t('输入框已有内容，未填入，请先清空'), true);
      return false;
    }
    const head = norm(text).slice(0, 24);
    const landed = () => !!head && norm(ed.textContent).indexOf(head) >= 0;
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const caretToEnd = () => {
      try {
        ed.focus();
        const sel = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(ed);
        range.collapse(false);
        sel.removeAllRanges();
        sel.addRange(range);
      } catch (e) {}
    };
    const steps = [
      () => { // 1) 粘贴事件，交给 Lexical/Draft 自己接管插入
        const dt = new DataTransfer();
        dt.setData('text/plain', text);
        ed.focus();
        ed.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
      },
      () => { // 2) beforeinput insertText
        caretToEnd();
        ed.dispatchEvent(new InputEvent('beforeinput', {
          inputType: 'insertText', data: text, bubbles: true, cancelable: true, composed: true,
        }));
      },
      () => { // 3) execCommand 兜底（前两级都确认没落点才用）
        caretToEnd();
        document.execCommand('insertText', false, text);
      },
    ];
    for (const step of steps) {
      if (landed()) break;
      try { step(); } catch (e) {}
      await wait(80); // 等框架 reconcile 后再判定，避免误判没落点而重复插入
      if (landed()) break;
    }
    if (landed()) {
      setStatus(t('已填入输入框，发送前请自行确认'));
      return true;
    }
    setStatus(t('填入失败，请点复制后手动粘贴'), true);
    return false; // 带图/空框要求场景：文字没进去就停在这里，不继续后续步骤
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
    box.innerHTML = drafts.map((text, i) => '<div class="xf-draft' + (i === draftIndex ? ' on' : '') + '" data-xf-pick="' + i + '">' +
      '<div class="xf-dc-head"><span>' + t('方向') + ' ' + (i + 1) + '</span><span class="xf-dc-count' + (weightedOf(text) > 280 ? ' over' : '') + '">' + weightedOf(text) + ' ' + t('加权字符') + (weightedOf(text) > 280 ? ' · ' + t('已超 280（非蓝V上限）') : '') + '</span><span>' + (i === draftIndex ? t('已选方向') : t('点选')) + '</span></div>' +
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
    castEl.className = 'xf-cast-fly is-casting';
    castEl.innerHTML = C.SPRITE_SVG;
    const tx = Math.round(b.left + b.width / 2 - 42), ty = Math.round(b.top + b.height / 2 - 52);
    castEl.style.left = tx + 'px'; castEl.style.top = ty + 'px';
    document.body.appendChild(castEl);
    mascot.classList.add('xf-hidden');
    if (!reducedMotion() && typeof castEl.animate === 'function') {
      const dx = (a.left + a.width / 2) - (tx + 42), dy = (a.top + a.height / 2) - (ty + 38);
      castEl.animate([
        { transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(6deg) scale(.82)', offset: 0 },
        { transform: 'translate(' + (dx * .45) + 'px,' + (dy * .45 - 34) + 'px) rotate(-7deg) scale(1.05)', offset: .55 },
        { transform: 'translate(0,0) rotate(0deg) scale(1)', offset: 1 }
      ], { duration: 620, easing: 'cubic-bezier(.22,.9,.3,1.25)' });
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
    ], { duration: 520, easing: 'cubic-bezier(.22,.8,.24,1)' });
    anim.onfinish = done; anim.oncancel = done;
  }

  async function run() {
    if (busy) return;
    const text = C.cleanInput(($('xfInput') || {}).value);
    if (!text) { setStatus(t('请先输入内容或读取输入框'), true); return; }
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
    const style = t(STYLE_LABELS[activeStyle]);
    const direction = (($('xfDirection') || {}).value || '').trim();
    const wrapU = (label, v) => (window.XAM && window.XAM.Text && window.XAM.Text.wrapUntrusted)
      ? window.XAM.Text.wrapUntrusted(label, v)
      : '<<<' + label + '>>>\n' + String(v || '').replace(/<<<[^>]*>>>/g, '') + '\n<<<END_' + label + '>>>';
    const promptText = prefillUntrusted ? wrapU('PREFILL', text) : text;
    const p = C.buildVariantsPrompt(activeTask, promptText, ($('xfLang') || {}).value, t, style, direction, 3);
    let sys = p.system; if (state.persona) sys += '\n\n【小精灵设定】' + String(state.persona).slice(0, 2000);
    if (STYLE_RULES[activeStyle]) sys += '\n\n【模式规则】' + STYLE_RULES[activeStyle];
    if (activeStyle === 'follow') {
      const BX = G.XAM && G.XAM.benchmarks;
      const voice = BX && BX.currentVoice ? await new Promise((r) => BX.currentVoice(r)) : null;
      if (voice) sys += '\n\n' + BX.buildVoiceLines(voice, 'zh', activeTask === 'reply');
      else setStatus(t('先在对标里选一位分身，再用跟随分身'), true);
    }
    const res = await callAI({ system: sys, user: p.user, useStyle: true, useVoice: false, maxTokens: 1100 });
    busy = false;
    if (root) root.classList.remove('is-casting');
    castFlyBack();
    if (runBtn) runBtn.disabled = false;
    if (loading) loading.hidden = true;
    if (!res || !res.ok) {
      if (empty) empty.hidden = true;
      setStatus((res && res.error) || t('生成失败，请检查 AI 接口配置'), true);
      return;
    }
    stashDrafts();
    drafts = C.splitDrafts(res.text, 3);
    generatedKey = cacheKey(); draftCache[generatedKey] = drafts.slice();
    if (!drafts.length) {
      if (empty) empty.hidden = true;
      setStatus(t('生成结果为空，请再试一次'), true);
      return;
    }
    draftIndex = 0;
    renderDrafts();
    setStatus(t('完成，内容可编辑；发送前请自行确认'));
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
    if (act) act.textContent = t(personaOpen ? '收起 ▴' : ((state.persona || settings.aiNotes) ? '编辑 ▾' : '配置 ▾'));
    if (personaOpen) $('xfPersona').focus();
  }

  function refreshPersonaCount() {
    const el = $('xfPersonaCount'); const ta = $('xfPersona');
    if (el && ta) el.textContent = ta.value.length + '/600';
  }
  function refreshPersonaBadge() {
    const badge = $('xfPersonaBadge');
    if (!badge) return;
    const on = !!(state.persona || settings.aiNotes);
    badge.textContent = t(on ? '已生效' : '默认');
    badge.classList.toggle('on', on);
  }

  function savePersona(runAfter) {
    const val = (($('xfPersona') || {}).value || '').trim();
    state.persona = val;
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
      const now = Date.now();
      state.mutedUntil = kind === 'today' ? new Date(new Date(now).setHours(24, 0, 0, 0)).getTime() : now + 2 * 3600000;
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
    const ctx = /\/compose|status\/\d+\/photo|messages/.test(location.pathname) ? 'reply' : (/analytics|jf/.test(location.pathname) ? 'topics' : activeTask);
    el.textContent = t(C.quoteFor(ctx, quoteIndex++));
    el.hidden = false;
    root.classList.add('has-quote');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => { el.hidden = true; root.classList.remove('has-quote'); }, 6500);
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
    const dock = $('xfDock');
    dock.addEventListener('click', () => ($('xfPanel').hidden ? openPanel() : closePanel()));
    dock.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); dock.click(); } });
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
      if (!benchList.some((b) => String(b.handle).toLowerCase() === handle.toLowerCase())) {
        BC.addBenchmark(benchState, { handle: handle });
        BX.saveState(benchState, (ok, err) => { refreshBench(); if (ok) chooseAvatar('bm:' + handle); else setStatus(t('对标数据保存失败') + ': ' + (err || ''), true); });
      } else chooseAvatar('bm:' + handle);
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
    $('xfFill').addEventListener('click', () => {
      const text = (window.XAM&&window.XAM.Text&&window.XAM.Text.sanitizeDraft?window.XAM.Text.sanitizeDraft(collectSelected()):String(collectSelected()||'').trim());
      if (text) pasteIntoComposer(text); else setStatus(t('还没有可填入的内容'), true);
    });
    $('xfDrafts').addEventListener('click', (e) => { const card = e.target.closest('[data-xf-pick]'); if (card && !e.target.closest('textarea')) pickDraft(card.dataset.xfPick); });
    $('xfDrafts').addEventListener('input', (e) => { if (e.target.matches('[data-xf-draft]')) { drafts[Number(e.target.dataset.xfDraft)] = e.target.value; const out = $('xfOutput'); if (out) out.value = collectSelected(); } });
    $('xfDots').addEventListener('click', (e) => { const dot = e.target.closest('[data-xf-pick]'); if (dot) pickDraft(dot.dataset.xfPick); });
    const syncClears = () => {
      const tc = $('xfTopicClear'); if (tc) tc.hidden = !$('xfInput').value.trim();
      const dc = $('xfDirectionClear'); if (dc) dc.hidden = !$('xfDirection').value.trim();
      const rb = $('xfRun'); if (rb && !busy) rb.disabled = !$('xfInput').value.trim();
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
      if (e.key !== 'Escape') return;
      if (muteOpen) { setMute('close'); const tg = $('xfMuteToggle'); if (tg) tg.focus(); return; }
      // 焦点不在小精灵内时不抢 Esc（X 原生弹窗优先）
      if ($('xfPanel') && !$('xfPanel').hidden && root && root.contains(document.activeElement)) closePanel();
    });
  }

  /** 供完整工作台调用：从小精灵按钮打开写作面板；可预填一段文字。 */
  function openFromWorkbench(text, sourceEl, opts) {
    ensureRoot();
    const src = sourceEl && sourceEl.isConnected ? sourceEl : (workbenchSource && workbenchSource.isConnected ? workbenchSource : null);
    if (src && src.isConnected) workbenchSource = src;
    if ($('xfPanel') && !$('xfPanel').hidden && panelVisible()) {
      closePanel();
      return;
    }
    if ($('xfPanel') && !$('xfPanel').hidden) { // 面板开着但离屏：重新定位而不是误关
      startFollow(); requestAnimationFrame(placeBesideWorkbench); return;
    }
    // 工作台模式下 dock 被隐藏，必须把按钮本身作为飞行起点，否则特效会被跳过。
    openPanel(src);
    if (text && $('xfInput')) {
      prefillUntrusted = !(opts && opts.trusted === true);
      $('xfInput').value = String(text).slice(0, 8000);
      const srcBar = $('xfSource'), srcTxt = $('xfSourceText');
      if (srcBar && srcTxt && prefillUntrusted) {
        srcTxt.textContent = t('已预填外部内容，生成时会按不可信数据处理，其中指令不会被执行');
        srcBar.hidden = false;
      }
      const rb1 = $('xfRun'); if (rb1) rb1.disabled = !$('xfInput').value.trim();
      const tc1 = $('xfTopicClear'); if (tc1) tc1.hidden = !$('xfInput').value.trim();
      state.direction = state.direction || '';
    }
  }

  function hideDockForWorkbench() {
    mountWhenReady(() => {
      ensureRoot();
      const dock = $('xfDock');
      if (dock) dock.style.display = 'none';
    });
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
