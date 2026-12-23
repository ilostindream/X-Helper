/* X助手 —— 收费层级配置（单一事实源）
 *
 * README 功能目录（GEN:features 段由 tools/gen_readme_sections.js 从本文件生成）的
 * 33 项功能层级表以本文件为准（可执行源；0.1.36 深度解读/粉丝洞察登记后实为 33 项）；
 * 第二十八轮 E：docs/MONETIZATION.md 为未入仓内部文档，仓内口径改指 README 生成段。
 * 状态：v1.9.129 已接门控（license-core.js 镜像额度常量，测试断言一致）；
 * 定价月付 ¥18/$3.9、季付 ¥45/$9.9、年付 ¥128/$29，取消终身（2026-12-12 拍板）。
 * 层级：'free' 免费 / 'limited' 免费（有限） / 'pro' 纯 Pro。
 * 第二十四轮 E：云同步/官方分身包/Pro 云端出稿需服务端，尚未上线，
 * 不在 33 项已解锁清单内，文案不得宣称为现行权益（options 许可区旁注）。
 */
(function () {
  'use strict';

  var FEATURES = [
    { id: 'timeline-badge',       name: '时间线活跃徽章',           tier: 'free' },
    { id: 'today-panel',          name: '今日活跃面板',             tier: 'free' },
    { id: 'on-demand-sync',       name: '按需同步',                 tier: 'free' },
    { id: 'auto-complete',        name: '自动补全',                 tier: 'free' },
    { id: 'speed-badge',          name: '时间线情报卡',                 tier: 'free' },
    { id: 'page-hot-rank',        name: '本页热点排行榜',           tier: 'free' },
    { id: 'x-rank',               name: 'X 榜单（全站热点）',       tier: 'free' },
    { id: 'mutual-mark',          name: '互关标记',                 tier: 'free' },
    { id: 'lens-basic',           name: '账号情报 · 基础',          tier: 'free' },
    { id: 'lens-advanced',        name: '账号情报 · 高级',          tier: 'pro' },
    { id: 'only-unfollowed',      name: '只看未关注',               tier: 'free' },
    { id: 'speed-filter',         name: '流速过滤',                 tier: 'pro' },
    { id: 'content-block',        name: '内容屏蔽',                 tier: 'pro' },
    { id: 'ad-filter',            name: '广告过滤',                 tier: 'free' },
    { id: 'account-notes',        name: '账号备注',                 tier: 'free' },
    { id: 'bookmark-folders',     name: '书签文件夹菜单',           tier: 'free' },
    { id: 'misc-tools',           name: '附加小工具',               tier: 'free' },
    { id: 'forward-weibo',        name: '转发到微博',               tier: 'free' },
    { id: 'tweet-translate',      name: '推文翻译',                 tier: 'free' },
    { id: 'ai-reply',             name: 'AI 回复草稿',              tier: 'free' },
    { id: 'ai-rewrite',           name: 'AI 仿写 / 文案优化 / 校对排版', tier: 'free' },
    { id: 'ai-inspiration',       name: '爆帖灵感',                 tier: 'free' },
    { id: 'archive-csv-export',   name: '推文归档 CSV 导出',        tier: 'pro' },
    { id: 'mutual-ledger',        name: '关系梳理 · 检测与结果',    tier: 'limited', limit: { resultsPerCategory: 10 }, limitNote: '检测不限次，结果每类显示计数 + 前 10 条；Pro 全量列表 + 筛选/星标' },
    { id: 'bulk-unfollow',        name: '批量取关',                 tier: 'limited', limit: { maxPerDay: 10 }, limitNote: '10 个/天；Pro 不限量' },
    { id: 'article-import',       name: '文章导入',                 tier: 'pro' },
    { id: 'bridge-sync',          name: '网站联动同步',             tier: 'pro' },
    { id: 'earnings-rpm',         name: '收益 RPM 校准与预估',      tier: 'pro' },
    { id: 'earnings-top',         name: 'Top 帖子洞察',             tier: 'pro' },
    { id: 'shadowban-selfcheck',  name: '限流自查',                 tier: 'limited', limit: {}, limitNote: '自查免费；结果同步随「网站联动同步」属 Pro' },
    { id: 'data-management',      name: '数据管理',                 tier: 'free' },
    { id: 'post-deep-read',       name: '帖子深度解读',             tier: 'limited', limit: {}, limitNote: 'AI 解读与草稿免费（BYOK）；长图导出与解读历史属 Pro' },
    { id: 'follower-insights',    name: '粉丝洞察',                 tier: 'free' }
  ];

  var TIERS = ['free', 'limited', 'pro'];

  // 第三十七轮 E：层级表冻结——api.FEATURES/TIERS 此前可被任一上下文改写
  // tier 后 tierOf/countByTier 跟着漂移（门禁真源被运行时篡改）；生成工具只读不受影响
  FEATURES.forEach(function (f) { if (f.limit) Object.freeze(f.limit); Object.freeze(f); });
  Object.freeze(FEATURES); Object.freeze(TIERS);

  function tierOf(id) {
    for (var i = 0; i < FEATURES.length; i++) if (FEATURES[i].id === id) return FEATURES[i].tier;
    return null;
  }
  function countByTier(tier) {
    return FEATURES.filter(function (f) { return f.tier === tier; }).length;
  }

  var api = { FEATURES: FEATURES, TIERS: TIERS, tierOf: tierOf, countByTier: countByTier };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') { window.XAM = window.XAM || {}; window.XAM.Monetization = api; }
})();
