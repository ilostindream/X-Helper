/* 首次引导 · 纯逻辑层（v1.9.155）
 * 数据状态驱动的四段式：数据引导(A) → 庆祝(C) → AI 人设(D)，加静态兼容三步。
 * 只在设置页内展示，绝不在 X 页面加浮层/聚光灯（铁律）。
 * 纯函数：无 DOM/网络/存储，全部状态由调用方传入。 */
(function (root) {
  'use strict';
  const KEY = 'xam_onboard_v1';
  const STYLE_KEY = 'xam_onboard_style_v1';
  const STAGES = ['welcome', 'guide', 'reward', 'persona'];
  const STYLES = ['口语短句', '干货清单', '犀利观点', '实操对比'];

  const finite = (v) => typeof v === 'number' && Number.isFinite(v);
  const count = (v) => (finite(v) && v >= 0 ? v : 0);

  /**
   * 根据已同步的数据判断三个"数据到位"项。
   * earn: xam_earnings_sync_v1；posts: 已采集推文数；rel: 已标记关系数。
   * 一律以"实际有数据"为准，不用布尔猜测。
   */
  function dataMilestones(state) {
    const s = state || {};
    const earn = s.earn && typeof s.earn === 'object' ? s.earn : {};
    const earnDone = !!(earn.verifiedFollowers != null || earn.verifiedImpressions90d != null || earn.updatedAt);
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
    // 全程完成：四段都看过（或庆祝因数据未齐被跳过但其余都完成）
    if (s.seenWelcome && s.seenGuide && s.personaDone) s.completed = true;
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
    const text = String(notes == null ? '' : notes).replace(/\s+/g, ' ').trim().slice(0, 2000);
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

  const api = {
    KEY, STYLE_KEY: STYLE_KEY, STAGES, STYLES,
    dataMilestones, nextStage, markSeen, normalizeStyles, buildPersona, celebration,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.XAM = root.XAM || {};
  root.XAM.OnboardingCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
