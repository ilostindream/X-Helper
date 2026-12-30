/* 首次引导 · 纯逻辑层（v1.9.155；审计 C 批遗漏 #16/#18 补全屏聚光灯与庆祝第二步）
 * 数据状态驱动的四段式：数据引导(A) → 庆祝(C) → AI 人设(D)，加静态兼容三步。
 * 聚光灯步骤判定与 persona chips 为纯函数，DOM 渲染在 workbench.js。
 * 纯函数：无 DOM/网络/存储，全部状态由调用方传入。 */
(function (root) {
  'use strict';
  const KEY = 'xam_onboard_v1';
  const STYLE_KEY = 'xam_onboard_style_v1';
  const STAGES = ['welcome', 'guide', 'reward', 'persona'];
  const STYLES = ['口语短句', '干货清单', '犀利观点', '实操对比'];

  // 第三十六轮 B：persona 上限与 textarea maxlength/保存 slice 同为
  // UTF-16 码元口径。此前按字素簇封顶：1245 个 emoji 草稿（2490 码元）
  // 点 chip 后 2501 码元超限，保存 slice 截出半截 chip 残文且 chip
  // 显未选；slice 本身还会劈代理对留孤立代理。capPersona 按码元预算
  // 逐码点累加封顶，不劈代理对、尾随 ZWJ/变体选择符一并去掉。
  function capPersona(s, n) {
    const str = String(s == null ? '' : s);
    const cap = n == null ? PERSONA_MAX : n;
    if (str.length <= cap) return str;
    let out = '', len = 0;
    for (const ch of str) { if (len + ch.length > cap) break; out += ch; len += ch.length; }
    return out.replace(/[\u200d\ufe0f]+$/, '');
  }
  const finite = (v) => typeof v === 'number' && Number.isFinite(v);
  // S2-12 count 档（text-core 单源）
  const getText = () => (root.XAM && root.XAM.Text)
    || (typeof require === 'function' ? (function () { try { return require('./text-core.js'); } catch (e) { return require('../src/text-core.js'); } })() : null);
  const count = (v) => getText().numCount(v);
  const hasCount = (v) => (typeof v === 'number' || (typeof v === 'string' && !!v.trim()))
    && Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 1e12;

  /**
   * 根据已同步的数据判断三个"数据到位"项。
   * earn: xam_earnings_sync_v1；posts: 已采集推文数；rel: 已标记关系数。
   * 一律以"实际有数据"为准，不用布尔猜测。
   */
  function dataMilestones(state) {
    const s = state || {};
    const earn = s.earn && typeof s.earn === 'object' ? s.earn : {};
    // 第三十五轮 C：false/'garbage' 等畸形字段不算已同步（旧口径 !=null/真值
    // 会让导入的坏账本假报「三步都齐了」）；0 是真实同步结果，照算到位。
    const earnDone = hasCount(earn.verifiedFollowers) || hasCount(earn.verifiedImpressions90d)
      || (finite(earn.updatedAt) && earn.updatedAt > 0);
    const postsDone = count(s.postCount) > 0;
    const relDone = count(s.relationCount) > 0;
    const done = [earnDone, postsDone, relDone].filter(Boolean).length;
    return { earnDone, postsDone, relDone, done, total: 3, allDone: done === 3 };
  }

  /**
   * 推进引导阶段。
   * state: { completed:boolean, seenWelcome:boolean, seenGuide:boolean, celebrated:boolean, personaDone:boolean }
   * 返回 { stage:null|'welcome'|'guide'|'reward'|'persona', reason }
   * stage=null 表示无需展示。庆祝只在三项数据齐备且未庆祝过时触发。
   */
  function nextStage(state) {
    const s = state || {};
    if (s.completed) return { stage: null, reason: 'completed' };
    // 第三十五轮 C：三段都看过即完成（旧版/导入状态可能缺 completed 标记），
    // 不在数据后来齐备时隔很久再补弹庆祝，与 markSeen 置 completed 同口径。
    if (s.seenWelcome && s.seenGuide && s.personaDone) return { stage: null, reason: 'completed' };
    // 第三十六轮 B：数据先齐备的新用户先走 reward→persona 两段（options
    // segments 同序），此前完成后 seenWelcome/Guide 仍假，下次开设置页
    // 又补弹 welcome/guide——庆祝+人设做完即完成，不回头补静态段。
    if (s.celebrated && s.personaDone) return { stage: null, reason: 'completed' };
    const m = dataMilestones(s.milestones);
    if (m.allDone && !s.celebrated) return { stage: 'reward', reason: 'milestones-done' };
    if (!s.seenWelcome) return { stage: 'welcome', reason: 'first-visit' };
    if (!s.seenGuide) return { stage: 'guide', reason: 'after-welcome' };
    if (!s.personaDone) return { stage: 'persona', reason: 'after-guide' };
    return { stage: null, reason: 'all-seen' };
  }

  /** 标记某阶段已看，返回新的 state（不改入参） */
  function markSeen(state, stage) {
    const s = Object.assign({}, state || {});
    if (stage === 'welcome') s.seenWelcome = true;
    else if (stage === 'guide') s.seenGuide = true;
    else if (stage === 'reward') s.celebrated = true;
    else if (stage === 'persona') s.personaDone = true;
    if (STAGES.indexOf(stage) < 0) return s;
    // 全程完成：四段都看过（或庆祝因数据未齐被跳过但其余都完成）；
    // 第三十六轮 B：reward 先行路径 celebrated+personaDone 同样完成
    if ((s.seenWelcome && s.seenGuide && s.personaDone) || (s.celebrated && s.personaDone)) s.completed = true;
    return s;
  }

  /** 人设选择归一化：多选、去重、限 4 项 */
  function normalizeStyles(input) {
    const arr = Array.isArray(input) ? input : [];
    const out = [];
    for (const x of arr) {
      const k = STYLES.indexOf(String(x));
      if (k >= 0 && out.indexOf(STYLES[k]) < 0) out.push(STYLES[k]);
    }
    return out.slice(0, 4);
  }

  /** 把人设选择拼成给 AI 的口吻备注（与现有 aiNotes 口径兼容），字数受限 */
  function buildPersona(selected, notes) {
    const styles = normalizeStyles(selected);
    const text = capPersona(String(notes == null ? '' : notes).replace(/\s+/g, ' ').trim(), 2000);
    const parts = [];
    if (styles.length) parts.push(' preferred styles: ' + styles.join(' / ') + ' ');
    if (text) parts.push(text);
    return parts.join('\n').trim();
  }

  /** 生成庆祝卡文案数据（纯数据，渲染层决定样式） */
  function celebration(milestones) {
    const m = dataMilestones(milestones);
    return {
      done: m.done, total: m.total, allDone: m.allDone,
      title: m.allDone ? '引导完成' : '数据同步进行中',
    };
  }


  /* ---------- 全屏聚光灯引导（遗漏#16，照原版 main.js:4119-4340） ----------
   * step1 同步收益页 → step2 同步曝光趋势 → stepContent 同步近期爆款 → homeCard 完成定位。
   * state: { hasRewards, hasOverview, hasContent, pathname, dismissed, homeHintPending,
   *          analyticsLocked, panelOpen, collapsed } */
  const SPOTLIGHT_STEPS = {
    step1: { badgeZh: '第 1/3 步', badgeEn: 'Step 1 of 3', badgeJa: 'ステップ 1/3', titleZh: '点这里同步收益页', titleEn: 'Click to sync Rewards', titleJa: 'ここをクリックして収益を同期',
      descZh: '打开一次原创内容奖励页，即可确认开通状态与收益/进度', descEn: 'Open Creator Rewards once to check enrollment and rewards or progress', descJa: 'クリエイター収益を一度開くと、状況と収益・進捗を確認できます',
      hintZh: '直接点击高亮卡片 →', hintEn: 'Click highlighted card →', hintJa: 'ハイライトされたカードをクリック →',
      href: 'https://x.com/i/jf/creators/original_content_rewards', pathRe: /^\/i\/jf\/creators\/original_content_rewards(?:\/|$)/ }, // 第三十五轮 C：后缀页（…_rewards_evil）不冒充收益页抑制引导
    step2: { badgeZh: '第 2/3 步', badgeEn: 'Step 2 of 3', badgeJa: 'ステップ 2/3', titleZh: '点这里同步曝光趋势', titleEn: 'Click to sync Analytics', titleJa: 'ここをクリックして表示推移を同期',
      descZh: '打开一次数据分析页，即可读取每日曝光与蓝V占比趋势', descEn: 'Open X Analytics once to load daily views and verified share', descJa: 'X 分析を一度開くと、日次表示と認証比率の推移を読み込めます',
      hintZh: '直接点击高亮卡片 →', hintEn: 'Click highlighted card →', hintJa: 'ハイライトされたカードをクリック →',
      href: 'https://x.com/i/account_analytics', pathRe: /^\/i\/account_analytics\/?$/ },
    stepContent: { badgeZh: '第 3/3 步', badgeEn: 'Step 3 of 3', badgeJa: 'ステップ 3/3', titleZh: '点这里同步近期爆款', titleEn: 'Click to sync top posts', titleJa: 'ここをクリックして人気投稿を同期',
      descZh: '打开一次「数据分析 › 内容」页，即可抓取近期爆款榜', descEn: 'Open Analytics › Content once to load your top posts', descJa: '「分析 › コンテンツ」を一度開くと、直近の人気投稿を取得できます',
      hintZh: '去内容页同步 →', hintEn: 'Open Content page →', hintJa: 'コンテンツページで同期 →',
      href: 'https://x.com/i/account_analytics/content', pathRe: /^\/i\/account_analytics\/content(?:\/|$)/ }, // 第三十五轮 C：同上，contentXYZ 不冒充内容页
    homeCard: { badgeZh: '引导完成', badgeEn: 'All set', badgeJa: 'ガイド完了', titleZh: '以后就在这里看数据', titleEn: 'Your dashboard lives right here', titleJa: '今後はここでデータを確認',
      descZh: 'X-Helper 已常驻在 X 页面，以后打开 X 就能直接在这里看收益和爆款。',
      descEn: 'X-Helper stays right here — check earnings and top posts anytime you open X.',
      descJa: 'X-Helper は右下に常駐します。X を開けばここで収益と人気投稿を確認できます。',
      hintZh: '', hintEn: '', hintJa: '', href: '', pathRe: /^\/(home)?$/ },
  };
  function spotlightStep(state) {
    const s = state || {};
    if (s.collapsed || s.panelOpen) return null;
    if (s.ocrPending) return null; // round6 原版 main.js ocrDomPending 时全步抑制防闪烁
    const path = String(s.pathname || '');
    if (s.homeHintPending && s.homeReady !== false && SPOTLIGHT_STEPS.homeCard.pathRe.test(path)) return 'homeCard'; // round6 嵌入未就绪不锚悬浮位
    if (s.dismissed || s.analyticsLocked) return null;
    if (!s.hasRewards && !SPOTLIGHT_STEPS.step1.pathRe.test(path)) return 'step1';
    if (s.hasRewards && !s.hasOverview && !SPOTLIGHT_STEPS.step2.pathRe.test(path)) return 'step2';
    if (s.hasRewards && s.hasOverview && !s.hasContent && !SPOTLIGHT_STEPS.stepContent.pathRe.test(path)) return 'stepContent';
    return null;
  }

  /* ---------- 庆祝弹窗第二步 persona 编辑（遗漏#18，照原版 view.js:2136-2262） ---------- */
  const PERSONA_CHIPS = [
    { id: 'quote', labelZh: '口语短句', labelEn: 'Short & punchy', labelJa: '短い口語文', valZh: '口语短句，少用破折号', valEn: 'Short & punchy, conversational tone', valJa: '短い口語文、ダッシュは少なめ' },
    { id: 'checklist', labelZh: '干货向', labelEn: 'Substance', labelJa: '中身重視', valZh: '干货向，信息密度高', valEn: 'Substance-first, information-dense', valJa: '中身重視、情報密度高め' },
    { id: 'contrarian', labelZh: '犀利观点', labelEn: 'Sharp take', labelJa: '鋭い視点', valZh: '观点犀利，不绕弯子', valEn: 'Sharp take, no hedging', valJa: '鋭い視点、遠回しにしない' },
    { id: 'story', labelZh: '实操对比', labelEn: 'Before / After', labelJa: '実践の前後比較', valZh: '多讲实操细节，真实对比变化', valEn: 'Concrete before/after workflow details', valJa: '実践の詳細と前後の変化を具体的に' },
  ];
  // 第三十五轮 C：与 workbench 庆祝 persona 输入框/保存同口径 2500
  // （旧 2000 会在点 chip 时静默截掉用户已打的 2000-2500 段）。
  const PERSONA_MAX = 2500;
  // chip 按「；」分段整段匹配：用户句子里恰好含 chip 原文不算已选、
  // 移除不掏空用户原句；重复段一次清净；连续分隔符归一。
  const personaSegs = (draft) => String(draft || '').split(/[；;]/).map((x) => x.trim()).filter(Boolean);
  function personaChipOn(draft, val) {
    const v = String(val || '').trim();
    return !!v && personaSegs(draft).indexOf(v) >= 0;
  }
  function togglePersonaChip(draft, val) {
    const v = String(val || '').trim();
    const segs = personaSegs(draft);
    if (!v) return capPersona(segs.join('；'), PERSONA_MAX);
    if (segs.indexOf(v) >= 0) return capPersona(segs.filter((x) => x !== v).join('；'), PERSONA_MAX);
    const next = segs.concat(v).join('；');
    // 装不下整段就不追加：旧口径截断出半截 chip 残文进 persona 且 chip 仍显未选、再点无反应
    // 第三十六轮 B：装入判定同 maxlength 码元口径（码点口径 emoji 草稿超限）
    if (next.length > PERSONA_MAX) return capPersona(segs.join('；'), PERSONA_MAX);
    return next;
  }
  const CELEBRATE_TRUST = [
    { zh: '默认使用你自己的 X Grok', en: 'Uses your own X Grok account by default', ja: '既定では自分の X Grok を使用' },
    { zh: '支持在设置里随时切换 Pro 云端 / 自定义 API', en: 'Switch to Pro Cloud / custom API anytime in Settings', ja: '設定で Pro クラウド / カスタム API へいつでも切替可能' },
    { zh: '数据仅存本地，100% 归你所有', en: 'Local-only storage · 100% your data', ja: 'データはローカルのみ・100% あなたのもの' },
  ];

  const api = {
    KEY, STYLE_KEY: STYLE_KEY, STAGES, STYLES,
    dataMilestones, nextStage, markSeen, normalizeStyles, buildPersona, celebration,
    SPOTLIGHT_STEPS, spotlightStep, PERSONA_CHIPS, PERSONA_MAX, togglePersonaChip, personaChipOn, capPersona, CELEBRATE_TRUST,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.XAM = root.XAM || {};
  root.XAM.OnboardingCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
