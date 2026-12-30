/* 模块适配层：为仍在用的面板/精灵提供 view.fmtCount、tz 时区同步、
 * copilot 写作模板目录与 store 收益固化/免打扰等价物。不接服务端、不上报。 */
(function (root) {
  'use strict';
  const X = (root.XAM ||= {});
  X.view = X.view || {};
  const langOf = () => { try { return (X.I18n && X.I18n.getLang && X.I18n.getLang()) || 'zh'; } catch (e) { return 'zh'; } };
  X.copilot = X.copilot || {};
  // 0.1.31 core/tz.js current()/calendarDaysBetween + content/view.js getTimezone()：
  // 当前时区 = 设置 timezone 经 resolveTimezone 解析（auto 按语言），设置变更即时跟随。
  let tzSetting = 'auto';
  const resolveTzSetting = () => // S2-13 单源（settings 先行装配）
    X.settings.resolveTimezone(tzSetting, (X.I18n && X.I18n.getLang && X.I18n.getLang()) || 'zh');
  // 原版单一 selectedZone：setCurrent 立即对全部消费方生效。tz.current
  // 优先 selectedZone，设置变更同步回写 selectedZone 保持单源。
  const tzCurrent = () => {
    const T = X.Timezone;
    const sel = T && typeof T.currentSelection === 'function' ? T.currentSelection() : null;
    return sel || resolveTzSetting();
  };
  const applyTzSetting = (s) => {
    let z = s && typeof s.timezone === 'string' ? s.timezone : 'auto';
    if (z === 'Asia/Shanghai' && !(s && s.tzV >= 2)) z = 'auto'; // 同 workbench resolveZone 迁移口径
    tzSetting = z;
    try { if (X.Timezone && X.Timezone.setCurrent) X.Timezone.setCurrent(resolveTzSetting()); } catch (e) {}
  };
  try {
    chrome.storage.local.get(['xam_settings_v1'], (r) => applyTzSetting(r && r.xam_settings_v1));
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area === 'local' && ch.xam_settings_v1) applyTzSetting(ch.xam_settings_v1.newValue);
    });
  } catch (e) { /* Node 单测/无 chrome 环境走 auto */ }
  X.tz = X.tz || {
    dayKey: (ms, tz) => X.Timezone && X.Timezone.dayKey(ms, tz),
    isValidTimezone: (tz) => !!(X.Timezone && X.Timezone.isValidTimezone(tz)),
    // 0.1.31 core/tz.js 新增面：当前选定时区/日历换算
    partsInTz: (ms, tz) => X.Timezone && X.Timezone.partsInTz(ms, tz),
    resolveTimezone: (setting, opts) => X.Timezone && X.Timezone.resolveTimezone(setting, opts),
    setCurrent: (zone) => { if (zone) tzSetting = zone; return X.Timezone && X.Timezone.setCurrent(zone); },
    current: tzCurrent,
    calendarDaysBetween: (a, b, tz) => X.Timezone && X.Timezone.calendarDaysBetween(a, b, tz),
    postingCell: (ms, tz) => X.Timezone && X.Timezone.postingCell(ms, tz),    fmtHM: (ms, tz) => X.Timezone && X.Timezone.fmtHM(ms, tz || (X.Timezone.current && X.Timezone.current())),
  };
  X.view.getTimezone = X.view.getTimezone || tzCurrent;
  if (!X.view.fmtCount) X.view.fmtCount = (n) => (X.Text && X.Text.count ? X.Text.count(n, langOf()) : String(n ?? '—'));
  const REACTION_GUIDE = {
    zh: [
      '按事实选一个表情：🤯 难以置信的新发现，😅 让人汗颜的离谱反差，😭 相见恨晚、竟然现在才发现，😱 变化幅度或结果超出预期。',
      '表情后留一个空格，写「。。」和 2–5 个字的口语反应，用「！」收住，紧接着说清哪件具体的事出乎意料。下一句补细节或判断。别夸大结果，也别虚构亲历或发现时间。',
    ].join('\n'),
    en: [
      'Pick one emoji: 🤯 for disbelief, 😅 for an awkward absurdity, 😭 for a belated discovery, 😱 for an unexpectedly large change or result.',
      'Start with that emoji, a space and a short reaction in natural English, then give the specific surprising fact and add a detail or judgment. Do not exaggerate or invent personal experience or timing.',
    ].join('\n'),
  };

  // S3-16-2 checklist/surprise/story 显式格式卡例外保留（主动选、非默认、不漏巡检）。
  const TEMPLATES = [
    {
      id: 'contrarian',
      zh: '反常识',
      en: 'Contrarian',
      iconPath: '',
      descZh: '先破除常见误区，再给一句可落地的反直觉判断',
      descEn: 'Challenge a common belief, then give a crisp takeaway',
      ruleZh: '语气犀利克制，敢下判断：戳破常见误区或表面结论，给实操观察或对比证据，不绕弯子。',
      ruleEn: 'Sharp and restrained, willing to judge: puncture a common misconception with grounded observations, no hedging filler.',
    },
    {
      id: 'surprise',
      zh: '震惊体',
      en: 'Surprise',
      iconPath: 'icons/tpl-surprise.png',
      descZh: '用一个表情和一句短反应开场，马上说清哪里出乎意料',
      descEn: 'Open with one emoji and a quick reaction, then show what surprised you',
      ruleZh: [
        '三稿都用贴合素材的短反应开场。分别从意外的细节、和预期的落差、对读者的影响等角度切入，按各自重点取方向标签。别只换表情，也不用凑齐三种情绪。',
        REACTION_GUIDE.zh,
        '没有反差、题材严肃或与作者要求及口吻冲突时，改用普通开头，直接说具体发现。',
      ].join('\n'),
      ruleEn: [
        'Open all three drafts with a brief, grounded reaction. Give each a distinct angle and label, such as a surprising detail, a gap in expectations or a consequence for the reader. Vary the point, even when the same emoji fits.',
        REACTION_GUIDE.en,
        'If there is no contrast, the topic is serious or the creator’s instructions or voice conflict, use a regular opening and state the finding plainly.',
      ].join('\n'),
    },
    {
      id: 'checklist',
      zh: '干货清单',
      en: 'Checklist',
      iconPath: '',
      descZh: '结论先行 + 清晰编号要点，适合高收藏',
      descEn: 'Lead with the conclusion + clear numbered points for saves',
      ruleZh: '第一行直接给结论或收益点，空一行后用清晰编号逐项列出具体条目或避坑点，每项独立成段（默认 3–5 条精炼短句；若创作者在思路方向中指定了具体条数如 10 个或要求写集合/盘点帖，则严格按指定数量完整列出，不得缩水或省略），适合拿高收藏和蓝V认证曝光。',
      ruleEn: 'Start with a clear payoff line, leave a blank line, then give each numbered item or pitfall its own paragraph (3–5 crisp points by default; if the creator\'s direction asks for a specific count like 10 items or a roundup, list every requested item in full without truncating).',
    },
    {
      id: 'quote',
      zh: '引用短评',
      en: 'Quote Take',
      iconPath: '',
      descZh: '用 2–3 句话快速接住原帖亮点并补上一手视角',
      descEn: '2-3 punchy sentences adding your angle to the source post',
      ruleZh: '用 2–3 句口语化短评补充一个判断、具体建议或延伸结论，控制在 90–140 字。避免复述原帖或把原作者的经历写成自己的。',
      ruleEn: 'Add a judgment, practical suggestion or implication in 2-3 crisp sentences. Do not retell the original or claim its author’s experiences.',
    },
    {
      id: 'story',
      zh: '实操对比',
      en: 'Before/After',
      iconPath: '',
      descZh: '旧做法 vs 新做法的真实切面对比，真实有代入感',
      descEn: 'Contrast old workflow vs new workflow with concrete detail',
      ruleZh: '对比两种做法，点明旧方法的卡点和新方法的具体变化。有本人提供的亲历才写个人前后变化，缺少依据时用条件句对比操作，避免声称已经取得效果。',
      ruleEn: 'Contrast two approaches and the friction each addresses. Only tell a personal story when supplied by the creator. Otherwise compare possible workflows without claiming observed results.',
    },
  ];


  const REPLY_TEMPLATES = [
    {
      id: 'witty',
      zh: '幽默接梗',
      en: 'Witty Riff',
      iconPath: '',
      descZh: '顺着对方的梗或吐槽轻快接一句，拉近距离又有记忆点',
      descEn: 'Playful, sharp one-liner riffing on what they just said',
      ruleZh: '顺着对方这条回复的情绪或关键词接一个巧梗或会心吐槽：短促轻快（15-50字为佳），像熟人闲聊接话，不要端着说教。',
      ruleEn: 'Riff naturally on the commenter\'s point or vibe with light wit and zero stiffness (keep it snappy, 1-2 lines).',
    },
    {
      id: 'warm',
      zh: '真诚致谢',
      en: 'Warm Thanks',
      iconPath: '',
      descZh: '回应对方具体提到的地方，自然地说声谢谢',
      descEn: 'Thank them naturally for something specific',
      ruleZh: '先自然回应对方提到的具体点或肯定，不写“感谢您的认可与支持”这类客服腔；一句真心的感谢就够了，有具体感受再补充。',
      ruleEn: 'Acknowledge the exact detail they mentioned in a warm human voice (avoid scripted customer-service phrases). A simple thank-you can be enough.',
    },
    {
      id: 'engage',
      zh: '走心互动',
      en: 'Conversational Hook',
      iconPath: '',
      descZh: '顺着对方的话聊，有好奇的地方再问',
      descEn: 'Build on their point and ask only if genuinely curious',
      ruleZh: '顺着对方的具体感受或观点接话。确实有想了解的细节才问，别为了互动硬凑问题。',
      ruleEn: 'Respond to their specific point or feeling. Ask a follow-up only out of genuine curiosity.',
    },
    {
      id: 'value',
      zh: '干货补刀',
      en: 'Helpful Add-on',
      iconPath: '',
      descZh: '顺手补一个实操细节、坑点或延伸技巧，让路人看了也点赞',
      descEn: 'Add one practical tip, edge case, or quick behind-the-scenes detail',
      ruleZh: '针对对方回复的内容，直接补一个立刻能用上的小细节、真实踩坑或隐藏用法：开门见山，不写空泛总结。',
      ruleEn: 'Drop one concrete tip, workaround, or behind-the-scenes detail directly relevant to their comment.',
    },
  ];

  const VOICE_NATIVE_TEMPLATE = {
    id: 'voice_native',
    zh: '跟随分身',
    en: 'Match Voice',
    iconPath: '',
    descZh: '保留该分身近期的行文结构与节奏，不强套固定模板',
    descEn: 'Keep this persona\'s natural structure and cadence without forcing a rigid template',
    ruleZh: '严格遵循上方该写作分身近期推文样本（及风格卡）的开场方式、段落节奏、信息密度与收尾习惯，不强行套用外部模板框架。',
    ruleEn: 'Follow the persona\'s natural opening, paragraph cadence, information density, and closing style from their recent posts and style card.',
  };

  // 0.1.38 copilot.js QUOTE_STYLES 照搬（引用帖专属两风格）；iconPath 原版
  // icons/mood-humble.png / mood-hype.png 已随精简优化4 删除海报 mood 图，
  // tpl-*.png 多数亦不存在（仅 tpl-surprise 有真文件+WAR），故置空走无图
  // 分支，不带回被删文件、不拼坏图。TEMPLATES/REPLY_TEMPLATES 同口径。
  const QUOTE_STYLES = [
    {
      id: 'thanks', quoteOnly: true,
      zh: '感谢好评', en: 'Thanks',
      iconPath: '',
      descZh: '感谢对方的认可，让读者看到具体帮上了什么忙',
      descEn: 'Thank the author and share what they found useful',
      ruleZh: '确有好评时，先感谢原作者，再用一两句聊聊被认可的细节为什么让我在意。让具体反馈体现价值，别自夸、推销或把一个人的体验说成普遍效果。没有明确好评时只回应实际内容，不虚构背书，也不感谢自己。',
      ruleEn: 'For genuine praise, thank the author first, then briefly share why that detail matters to you. Let the detail speak for itself without pitching or generalizing. If there is no praise, respond only to the actual point. Never invent an endorsement or thank yourself.',
    },
    {
      id: 'connect', quoteOnly: true,
      zh: '走心互动', en: 'Connect',
      iconPath: '',
      descZh: '聊聊原帖里打动你的细节，邀请读者分享自己的经历',
      descEn: 'Share what resonated and invite readers to join in',
      ruleZh: '从原帖里一个有共鸣的细节说起，向时间线读者讲清为什么在意。像跟熟人聊天一样接着说自己的感受，别硬凑问题或索要点赞。',
      ruleEn: 'Pick a detail that resonates and tell your timeline why it matters. Share a genuine reaction as you would with a friend. Avoid forced questions and engagement bait.',
    },
  ];

  Object.assign(X.copilot, { TEMPLATES, REPLY_TEMPLATES, QUOTE_STYLES, VOICE_NATIVE_TEMPLATE });

  /* ---- 0.1.30 core/store.js 变更：forecastHistory/spiritPause/allowsReminder
   * 逐字照搬；缓存键按咱们 xam 前缀（原版 spiritPause:→xam_spirit_pause_v1:）。 ---- */
  function forecastHistory(acct) {
    const rawPayouts = Array.isArray(acct?.ocr?.payouts) ? acct.ocr.payouts : [];
    const payouts = new Map(rawPayouts
      .filter(p => p && typeof p === 'object' && typeof p.date === 'string')
      .map(p => [p.date, p.amount]));
    return [...payouts].sort(([a], [b]) => b.localeCompare(a)).flatMap(([date, actual]) => {
      const snapshot = acct?.payoutForecasts?.[date] || acct?.payoutEstimateSnapshots?.[date];
      if (!snapshot || snapshot.payDate !== date || !Number.isFinite(snapshot.updatedAt) ||
          snapshot.updatedAt >= Date.parse(date) || !Number.isFinite(snapshot.mid) ||
          snapshot.mid <= 0 || !Number.isFinite(actual) || actual < 0) return [];
      const delta = Math.round((actual - snapshot.mid) * 100) / 100;
      return [{ date, actual, estimated: snapshot.mid, delta,
        deltaPct: actual > 0 ? delta / snapshot.mid : null, snapshot }];
    }).slice(0, 12);
  }
  const spiritPauseKey = (handle) => 'xam_spirit_pause_v1:' + String(handle).toLowerCase();
  const storageLocal = () => (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) || null;
  const readLocal = (key) => new Promise((resolve) => {
    const st = storageLocal(); if (!st) return resolve({});
    try { st.get([key], (r) => resolve(r || {})); } catch (e) { resolve({}); }
  });
  const writeLocal = (obj) => new Promise((resolve) => {
    const st = storageLocal(); if (!st) return resolve();
    try { st.set(obj, () => resolve()); } catch (e) { resolve(); }
  });
  async function loadSpiritPause(handle) {
    const k = spiritPauseKey(handle);
    return (await readLocal(k))[k] || null;
  }
  function nextSpiritPause(duration, previous, now = Date.now()) {
    if (duration === 'resume') {
      return previous?.until > now ? { since: previous.since, until: now } : previous;
    }
    if (duration !== '2h' && duration !== 'today') throw new Error('INVALID_DURATION');
    const midnight = new Date(now);
    midnight.setHours(24, 0, 0, 0);
    return { since: now, until: duration === '2h' ? now + 7200000 : midnight.getTime() };
  }
  async function saveSpiritPause(handle, pause) {
    await writeLocal({ [spiritPauseKey(handle)]: pause });
  }
  function allowsReminder(settings, category, pause, eventTime, now = Date.now()) {
    if (!settings || settings[category] === false) return false;
    // 第三十一轮 C：暂停上限本就是 2 小时/当日午夜，远未来 until
    // （存储毒化）此前让四类提醒永久静默；超 48 小时作废自愈。
    // eventTime 畸形（NaN/字符串）不永久挡提醒，暂停期内仍由 now 门控。
    const rawUntil = Number(pause?.until) || 0;
    const until = rawUntil > 0 && rawUntil <= now + 48 * 3600000 ? rawUntil : 0;
    const et = Number.isFinite(eventTime) ? eventTime : null;
    return !until || (now >= until && (et == null || et >= until));
  }
  X.store = Object.assign(X.store || {}, { forecastHistory, spiritPauseKey, loadSpiritPause,
    nextSpiritPause, saveSpiritPause, allowsReminder });

})(typeof globalThis !== 'undefined' ? globalThis : this);
