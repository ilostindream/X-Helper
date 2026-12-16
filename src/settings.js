/* X助手 —— 配置模块（内容脚本与设置页共用）
 * 统一默认值、范围约束与读写入口，避免两处默认值漂移。
 */
(function () {
  if (window.XAM && window.XAM.settings) return; // 双重注入不重置观察总线
  const KEY = 'xam_settings_v1';

  const DEFAULTS = {
    // 徽章（时间线内联）
    showBadge: true,
    badgeShowReply: true,     // 徽章显示「评」
    badgeShowRt: false,       // 徽章显示「转」
    badgeShowFans: false,     // 徽章显示「粉」
    badgeShowYesterday: true, // 徽章显示「今发 / 昨发」（v1.9.40）
    // 面板
    panelEnabled: true,
    panelPos: 'tr',           // tr | tl | br | bl（默认右上：右下与「返回顶部」类扩展冲突，左下遮挡阅读）
    posV: 3,                  // 布局版本：v3 起默认右上；用户手动选择后不再迁移
    panelWidth: 306,
    panelEdgeHide: true,      // 贴边隐藏（v1.9.32 移植自本页热点）
    panelPosFree: null,       // 拖动后的自由位置 { left, top }
    panelHiddenEdge: null,    // 贴边状态记忆 left|right|top|bottom
    panelH: null,             // 拉伸后的面板高度（null=自适应 40vh）
    panelTheme: 'auto',       // auto | light | dark
    listLimit: 60,
    sortBy: 'activity',       // activity | post | reply | fans
    workbenchHotFilter: 'match', // match（为你推荐）| fast（高流速）：实机原版（更新版）两档，默认「为你推荐」；开源源码三档与实机不一致，以实机为准
    hotFilterV: 3,            // 热点筛选版本：v3 回到实机原版两档，存量 all 归一为你推荐
    heatV: 2,                 // 流速徽章阈值版本：v2 对齐原版 1000/10000，存量旧默认 100/1000 一次性迁移
    wbModeV: 2,               // 面板显示方式版本：v2 新用户默认嵌入右侧栏，存量 float 尊重不强改
    tzV: 2,                   // 统计时区版本：v2 默认 auto，存量旧默认 Asia/Shanghai 一次性迁移
    // 自动补全
    autoSync: true,
    autoGap: 5000,            // ms，两次启动的间隔
    autoParallel: 3,          // 并行后台页签数
    autoTTL: 15,              // 分钟，同一用户冷却
    autoMax: 60,              // 单会话上限
    // 统计
    selfHandle: '',           // 手动指定本人账号（留空=自动识别）
    // 互关标记
    relEnabled: true,
    relPos: 'name',           // avatar=头像上方 | name=名字后面
    relItems: {               // 每种关系：是否显示 + 颜色
      mutual:   { on: true, color: '#00ba7c' },   // 互关
      nofb:     { on: true, color: '#f4212e' },   // 未回关
      followme: { on: true, color: '#f7931a' },   // 关注我
      none:     { on: true, color: '#8899a6' },   // 无关注
      self:     { on: true, color: '#f7b500' },   // 本尊（自己）
      partial:  { on: true, color: '#1d9bf0' },   // 只回来一侧关系：按已知侧显示
      unknown:  { on: true, color: '#6e7b89' }    // 完全没带关系字段：中性「未识别」
    },
    // 账号情报
    flEnabled: true,          // 总开关
    flFollowerBadge: true,   // 粉丝数徽标：每个账号旁直接显示粉丝数
    flTags: {                 // 质量标签 / 内容方向：各子项独立开关
      relation: true,        // 互关 / 关注了你
      bigV: true,            // 大V
      farm: true,            // 疑似互粉号
      newAcct: true,         // 新号
      oldAcct: true,         // 老号
      engaged: true,         // 高互动
      lowActive: true,       // 低活跃
      domain: true           // 内容方向（AI编程 / 智能体 / 出海变现……）
    },
    flTierColors: true,      // 按粉丝量分级配色（徽标底色）
    flShowRatio: false,      // 徽标里显示粉丝/关注比
    flHoverCard: true,       // 悬停详情卡：精确粉丝数、关注数、比、推文数、注册时间、互动率
    flCardFields: {          // 账号情报卡显示字段：逐项开关，默认全开
      followers: true,       // 粉丝
      following: true,       // 关注
      ratio: true,           // 粉丝/关注比
      tweets: true,          // 推文数
      created: true,         // 注册
      engagement: true,      // 互动率
      delta: true,           // 近1天（粉丝变化）
      domain: true           // 内容方向
    },
    flHistory: true,         // 本地记录粉丝数变化（只存浏览器，不上传）
    flDimLowQuality: true,   // 关注/粉丝列表淡化疑似互粉号、低活跃号
    flLayout: 'below',       // 徽标位置：below 单独一行 / auto 自动换行 / inline 行内
    flMaxTags: 3,            // 最多显示几个标签（0 = 只显示粉丝数）
    flCustomDomains: '',     // 自定义内容方向词典（每行 名称=词1,词2）
    // 时间线增强
    showHeat: true,           // 流速勋章：推文右上角显示平均每小时浏览量
    showViews: true,          // 旧名（兼容存量）：与 feedViewsCount 同步，见 normSettings 迁移
    feedViewsCount: true,     // 推文浏览量补全（对齐 XGuru 0.1.24 默认开；原生入口已显示时不挂）
    followerRange: 30,        // 涨粉趋势档位 1/7/30/90/365（原版默认 30；咱们全免费不加锁）
    heatRise: 1000,           // 「起量中」档阈值（views/h ≥ 此值，对齐 XGuru 三档 <1000/1000-9999/≥10000）
    heatHot: 10000,           // 「核爆级」档阈值（views/h ≥ 此值，须大于 heatRise）
    badgeStyle: 'pill',       // pill = 胶囊实底 | classic = 经典纯文字
    hideAds: false,           // 隐藏带广告标记的推文（默认关）
    showNotes: true,          // 时间线上显示账号备注色标
    collectMedia: true,       // 收集时间线里的图片/视频原始地址，供批量备份
    // 本页热门排行榜
    showRank: true,           // 当前页面推文按流速排行
    rankPos: 'bl',            // bl | br | tl | tr（默认左下，与右上「今日活跃」错开；被自由拖动位置覆盖）
    rankLimit: 8,             // 榜单条数 3~20
    rankPosFree: null,        // {left,top} 拖动后的自由位置；null = 未拖过，按 rankPos 四角定位
    rankHiddenEdge: null,     // left|right|top|bottom 贴边停靠状态（跨页记忆）
    rankEdgeHide: true,       // 拖到屏幕边缘自动贴边收起
    rankCols: { rank:true, icon:true, user:false, preview:true, views:true, vel:true },  // 显示列
    rankColOrder: ['rank', 'icon', 'user', 'preview', 'views', 'vel'],  // 列顺序（弹窗可拖拽排序）
    rankW: null,              // 面板宽度 px（null = 默认 286；四边拉伸后记忆）
    rankH: null,              // 面板高度 px（null = 内容自适应；底部小条/下边缘拉伸后记忆）
    rankScopes: { home:true, list:true, profile:true, detail:true },   // 生效范围（页面类型）
    // X 榜单（v1.9.52）：右栏全站热点，第三方公开只读数据，与「本页热门榜」互不干扰
    xRankEnabled: true,       // 总开关（关闭后不发起任何请求、不注入组件）
    xRankSource: 'summary',   // summary = GitHub AI 汇总榜 | website = xbangdan 官网原始榜
    xRankTab: 'words',        // words | rate | views | global
    xRankFilters: { rate: { lane:'all', hours:3 }, views: { lane:'all', hours:24 } },
    xRankGlobal: true,       // 「🌍 海外榜」页签：英文/海外热门推文
    xRankGlobalZh: true,     // 海外推文附带中文机翻
    xRankGlobalOnlyEn: true, // 只看英文（关掉后含日/西/葡等语种）
    // 弹窗与附加功能
    popupTheme: 'light',      // 弹窗主题 light | dark
    lang: 'auto',             // 界面语言 auto | zh | en | ja（v1.9.127，auto=跟随浏览器）
    pasteKeepFormat: true,    // v1.9.46 粘贴长文到发布框时保留换行分段（默认开）
    undoBtn: true,            // v1.9.106 发帖框「草稿」旁显示「撤销上一步」按钮（默认开）
    artEnabled: true,         // v1.9.108 文章导入：文章编辑页显示「📥 导入文章」按钮（默认开）
    artUrl: 'https://xarticle.pages.dev/1/article.md',   // 文章导入面板预填的 Markdown 地址（v1.9.116 起默认指向 X 文章站 No.1）
    artImages: true,          // v1.9.108 导入时自动按位置插入正文图片（默认开）
    artCover: true,           // v1.9.108 说明以「封面」开头的图片尝试写入封面控件（默认开）
    copyPlainRich: false,     // v1.9.46 分享菜单加「复制原文（保留排版）」，默认关
    bookmarkCount: false,     // 推文书签按钮旁显示书签数
    enterReply: false,        // 回复框里单独按 Enter 直接发送
    weiboForward: false,      // v1.9.67 时间线推文操作栏「微博」按钮：一键把正文转发到新浪微博（官方分享弹窗）
    mutualTracker: false,     // v1.9.69 关系梳理（互关检测 / 谁取关了我 / 批量取关）：默认关；开启并点「开始检测」后会主动读 X 的 Following 接口，带登录态
    bookmarkFolders: false,   // 悬停书签按钮弹出文件夹菜单（默认关：开启后会调用 X 接口，含写入）
    // 只看未关注（v1.9.39）：首页时间线只保留我未关注账号的推文（默认关）
    onlyUnfollowed: false,
    // 流速过滤：不满足任一阈值条件的推文整格隐藏
    rateFilter: {
      on: false,
      shortRate: 1000, shortAbs: 10000,   // 短推：views/分钟阈值、总浏览量阈值
      longRate: 1000, longAbs: 10000,     // 长文（X Article）
      scopeHome: false, scopeList: false, scopeProfile: false, scopeDetail: false,
    },
    // 内容屏蔽：详情页评论区按规则包隐藏
    contentFilter: {
      on: false,
      level: 'standard',        // light | standard | strict
      whitelistFollowing: true, // 我关注的人不过滤
      whitelistHandles: [],     // 白名单账号
      blacklistHandles: [],     // 黑名单账号
      customRules: []           // {id,type,field,severity,value}
    },
    // 媒体备份
    bkFab: true,              // 时间线右侧悬浮批量备份按钮
    bkBtn: true,              // 推文工具栏「备份」按钮（备份该推文全部媒体）
    bkFolder: 'XAM-Media',    // 子文件夹（空 = 直接进浏览器下载目录）
    bkByUser: true,           // 再按作者 handle 分一层子文件夹
    bkPattern: '{account}_{tweetid}_{serial}',   // 文件名模板
    bkZip: false,             // 打包为 zip（大任务自动分卷）
    bkThumb: false,           // 视频同时备份缩略图
    bkSkipDl: true,           // 跳过备份历史里已有的文件
    bkConcurrent: 2,          // 并发备份数
    bkDelay: 600,             // 两次备份间隔 ms（防 429）
    bkCsv: true,              // 批量完成后导出推文数据表格 CSV
    bkNsfw: false,            // 自动显示敏感内容（移除模糊遮罩）
    bkScrollMin: 900,         // 自动滚动间隔下限 ms
    bkScrollMax: 1800,        // 自动滚动间隔上限 ms
    // 推文内联翻译（v1.9.56）
    trEnabled: true,          // 开关：推文正文下方显示「🌐 译」按钮
    trReplyBtn: true,         // 开关：输入框（回复框 / 发帖框）旁显示翻译按钮（复用同一套翻译引擎）
    trWriteMode: 'literal',   // 输入框翻译模式：literal 直译 | native 母语化改写（v1.9.149，翻译体系内一档）
    trWriteTarget: 'en',      // 输入框翻译目标语言（直译/母语化共用）：en | ja | ko
    aiTone: 'natural',        // 母语化语气预设：natural 自然 | sharp 犀利 | humor 幽默 | pro 专业（v1.9.150，与风格备注叠加）
    aiScene: 'native',        // 发推场景预设：native 地道母语推文 | long 长文 | opinion 观点帖 | daily 日常随记（母语化与文案优化共用）
    trEngine: 'auto',         // auto = 本地优先失败用 AI | builtin = 仅 Chrome 内置 | ai = 仅已配置 AI
    trTarget: 'zh-Hans',      // zh-Hans | zh-Hant | en | ja | ko
    // 创作者收益：90 天历史曝光只读补齐（默认开，用于反推个人单价）
    earnBackfill90: true,
    // 创作者收益：自动同步最新曝光/收益（默认开，每 N 分钟重放本页自己的只读查询）
    earnAutoSync: true,
    earnSyncIntervalMin: 3,
    // 热点主动同步（默认开，每 15 分钟重放本页 HomeTimeline 只读查询）
    hotAutoSync: true,
    hotSyncIntervalMin: 15,
    // 评论巡检：只在通知页读取页面自己加载的提及响应，默认开、可关
    replyReviewAuto: true,
    replyReviewWindowHours: 24,
    replyReviewBatchLimit: 5,
    replyReviewIntervalMinutes: 60,
    replyReviewDailyLimit: 4,
    replyReviewFreq: 'normal', // 巡检提醒频率：normal 正常 | low 低打扰（每日最多 1 批）
    replyReviewVoiceHandle: '', // 回复风格分身 handle（空=我的风格）
    earningsHidden: false, // 收益金额隐藏（小眼睛切换，持久化）
    // AI 小精灵前台常驻与主动搭话（v1.9.172）
    aiSpriteFront: true,
    aiSpriteQuotes: true,
    aiSpritePeekFreq: 'normal',
    aiSpritePeekCooldownMin: 45, // 趋势热帖自动弹出冷却（分钟，可自定义）
    aiSpritePeekDailyMax: 5,     // 趋势热帖自动弹出每天最多次数（可自定义）
    aiSpriteReplyStyle: '',   // 小精灵回复风格模板（空=用 reply-review-core 默认模板，设置页可编辑）
    aiSpriteTweetEntry: true, // 推文旁小精灵快捷入口
    aiEngineMode: 'custom',   // AI 模型：grok | pro | custom（当前实际生成走自定义 API）
    wbDisplayMode: 'dock',    // 工作台面板显示方式：dock 嵌入右侧栏（默认，对齐 XGuru embedSidebar）| float 悬浮弹窗
    timezone: 'auto',         // 统计时区：auto 按语言（zh→Asia/Shanghai，en→America/New_York，其他系统时区）| IANA 时区
    // 调试
    debug: false
  };

  function clampInt(v, min, max, def) {
    const n = typeof v === 'number' ? v : parseInt(v, 10);
    if (!isFinite(n)) return def;
    return Math.min(max, Math.max(min, Math.round(n)));
  }

  // 子文件夹名清洗：按 / 分层，每层去掉 Windows 非法字符
  function sanitizeFolder(v) {
    const raw = String(v == null ? '' : v).trim();
    if (!raw) return '';
    const parts = [];
    raw.split('/').forEach((p) => {
      const c = p.replace(/[<>:"\\|?*\u0000-\u001f]/g, '').replace(/^\.+|\.+$/g, '').trim();
      if (c) parts.push(c);
    });
    return parts.slice(0, 4).join('/');
  }

  // 规范化：补齐缺省字段 + 纠正越界值 + 清洗类型
  function normSettings(raw) {
    const rawObj = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}; const s = Object.assign({}, DEFAULTS); for (const k of Object.keys(DEFAULTS)) if (k in rawObj) s[k] = rawObj[k]; if (Number.isFinite(rawObj._rev)) s._rev = rawObj._rev;
    s.showBadge = s.showBadge !== false;
    s.badgeShowReply = s.badgeShowReply !== false;
    s.badgeShowRt = !!s.badgeShowRt;
    s.badgeShowFans = !!s.badgeShowFans;
    s.badgeShowYesterday = s.badgeShowYesterday !== false;
    s.panelEnabled = s.panelEnabled !== false;
    s.panelPos = ['br', 'bl', 'tr', 'tl'].indexOf(s.panelPos) >= 0 ? s.panelPos : 'tr';
    // 一次性迁移：早期默认位置是右下（v1）→ 左下（v2）→ 右上（v3，与返回顶部扩展错开）。
    // 迁移后写入 posV=3，用户之后在设置页显式选择的位置会被尊重
    if (!(raw && raw.posV >= 3) && (s.panelPos === 'br' || s.panelPos === 'bl')) s.panelPos = 'tr';
    s.posV = 3;
    s.panelWidth = clampInt(s.panelWidth, 260, 560, 306);
    // 贴边隐藏 + 自由位置 + 高度记忆（v1.9.32，与 rank 系列同构）
    s.panelEdgeHide = s.panelEdgeHide !== false;
    s.panelPosFree = (s.panelPosFree && isFinite(s.panelPosFree.left) && isFinite(s.panelPosFree.top))
      ? { left: Math.min(4000, Math.max(0, Math.round(s.panelPosFree.left))), top: Math.min(4000, Math.max(0, Math.round(s.panelPosFree.top))) }
      : null;
    s.panelHiddenEdge = ['left', 'right', 'top', 'bottom'].indexOf(s.panelHiddenEdge) >= 0 ? s.panelHiddenEdge : null;
    s.panelH = (raw && typeof raw.panelH === 'number' && isFinite(raw.panelH))
      ? Math.min(960, Math.max(180, Math.round(raw.panelH))) : null;
    s.panelTheme = ['auto', 'light', 'dark'].indexOf(s.panelTheme) >= 0 ? s.panelTheme : 'auto';
    s.listLimit = clampInt(s.listLimit, 10, 200, 60);
    s.sortBy = ['activity', 'post', 'reply', 'fans'].indexOf(s.sortBy) >= 0 ? s.sortBy : 'activity';
    s.autoSync = s.autoSync !== false;
    s.autoGap = clampInt(s.autoGap, 2000, 60000, 5000);
    s.autoParallel = clampInt(s.autoParallel, 1, 5, 3);
    s.autoTTL = clampInt(s.autoTTL, 2, 720, 15);
    s.autoMax = clampInt(s.autoMax, 0, 500, 60);
    s.selfHandle = (typeof s.selfHandle === 'string' ? s.selfHandle : '').replace(/^@+/, '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 15);
    s.relEnabled = s.relEnabled !== false;
    s.relPos = ['avatar', 'name'].indexOf(s.relPos) >= 0 ? s.relPos : 'name';
    const hex = (v, def) => (/^#[0-9a-fA-F]{6}$/.test(String(v)) ? String(v) : def);
    const baseItems = (raw && raw.relItems && typeof raw.relItems === 'object') ? raw.relItems : {};
    const items = {};
    ['mutual', 'nofb', 'followme', 'none', 'self', 'partial', 'unknown'].forEach((k) => {
      const it = baseItems[k] || {};
      items[k] = {
        on: it.on !== false,
        color: hex(it.color, DEFAULTS.relItems[k].color)
      };
    });
    s.relItems = items;
    // 账号情报
    s.flEnabled = s.flEnabled !== false;
    s.flFollowerBadge = s.flFollowerBadge !== false;
    const flTagsRaw = (raw && raw.flTags && typeof raw.flTags === 'object') ? raw.flTags : {};
    const flTags = {};
    ['relation', 'bigV', 'farm', 'newAcct', 'oldAcct', 'engaged', 'lowActive', 'domain'].forEach((k) => {
      flTags[k] = flTagsRaw[k] !== false;   // 默认 true
    });
    s.flTags = flTags;
    s.flTierColors = s.flTierColors !== false;
    s.flShowRatio = s.flShowRatio === true;
    s.flHoverCard = s.flHoverCard !== false;
    const flCardRaw = (raw && raw.flCardFields && typeof raw.flCardFields === 'object') ? raw.flCardFields : {};
    const flCardFields = {};
    ['followers', 'following', 'ratio', 'tweets', 'created', 'engagement', 'delta', 'domain'].forEach((k) => {
      flCardFields[k] = flCardRaw[k] !== false;   // 默认 true
    });
    s.flCardFields = flCardFields;
    s.flHistory = s.flHistory !== false;
    s.flDimLowQuality = s.flDimLowQuality !== false;
    s.flLayout = ['below', 'auto', 'inline'].indexOf(s.flLayout) >= 0 ? s.flLayout : 'below';
    s.flMaxTags = clampInt(s.flMaxTags, 0, 3, 3);
    s.flCustomDomains = String(s.flCustomDomains || '').slice(0, 20000);   // v1.9.110：长度封顶（与同文件其他文本字段同规矩，此前唯独它无上限）
    s.showHeat = s.showHeat !== false;
    // feedViewsCount 为现行名（原版口径）；存量只有旧 showViews 时继承其开关，
    // 之后两名同步写回，options 旧开关与新开关都不会把用户关掉的状态洗回默认开。
    if (raw && raw.feedViewsCount == null && raw.showViews != null) s.feedViewsCount = raw.showViews !== false;
    else s.feedViewsCount = s.feedViewsCount !== false;
    s.showViews = s.feedViewsCount;
    s.followerRange = [1, 7, 30, 90, 365].indexOf(Number(s.followerRange)) >= 0 ? Number(s.followerRange) : 30;
    // 一次性迁移：存量恰为旧默认 100/1000 视为从没自定义过，迁到原版 1000/10000；
    // 用户自定义过的其他组合一律尊重。迁移后写 heatV=2，之后手动改回 100/1000 不再被迁。
    if (!(raw && raw.heatV >= 2) && Number(s.heatRise) === 100 && Number(s.heatHot) === 1000) { s.heatRise = 1000; s.heatHot = 10000; }
    s.heatV = 2;
    s.heatRise = clampInt(s.heatRise, 1, 100000000, 1000);
    s.heatHot = clampInt(s.heatHot, 1, 100000000, 10000);
    if (s.heatHot <= s.heatRise) s.heatHot = s.heatRise * 10;   // 爆款档必须高于上升档
    s.badgeStyle = s.badgeStyle === 'classic' ? 'classic' : 'pill';
    s.hideAds = !!s.hideAds;
    s.showNotes = s.showNotes !== false;
    s.collectMedia = s.collectMedia !== false;
    s.earnBackfill90 = s.earnBackfill90 !== false;
    s.earnAutoSync = s.earnAutoSync !== false;
    s.earnSyncIntervalMin = [3, 5, 10, 15, 30].indexOf(Number(s.earnSyncIntervalMin)) >= 0 ? Number(s.earnSyncIntervalMin) : 3; // 原版下限 3 分钟
    s.hotAutoSync = s.hotAutoSync !== false;
    s.hotSyncIntervalMin = [5, 10, 15, 30].indexOf(Number(s.hotSyncIntervalMin)) >= 0 ? Number(s.hotSyncIntervalMin) : 15;
    s.replyReviewAuto = s.replyReviewAuto !== false;
    s.replyReviewWindowHours = [12, 24, 48, 72, 168].indexOf(Number(s.replyReviewWindowHours)) >= 0 ? Number(s.replyReviewWindowHours) : 24;
    s.replyReviewBatchLimit = [3, 5, 8, 10].indexOf(Number(s.replyReviewBatchLimit)) >= 0 ? Number(s.replyReviewBatchLimit) : 5;
    s.replyReviewIntervalMinutes = [15, 30, 60, 120, 240, 360].indexOf(Number(s.replyReviewIntervalMinutes)) >= 0 ? Number(s.replyReviewIntervalMinutes) : 60;
    s.replyReviewDailyLimit = [1, 2, 4, 6, 12].indexOf(Number(s.replyReviewDailyLimit)) >= 0 ? Number(s.replyReviewDailyLimit) : 4;
    s.replyReviewFreq = s.replyReviewFreq === 'low' ? 'low' : 'normal';
    s.earningsHidden = s.earningsHidden === true;
    s.replyReviewVoiceHandle = String(s.replyReviewVoiceHandle || '').replace(/^@+/, '').trim().toLowerCase().slice(0, 15);
    if (!/^[a-z0-9_]{0,15}$/.test(s.replyReviewVoiceHandle)) s.replyReviewVoiceHandle = '';
    s.aiSpriteFront = s.aiSpriteFront !== false;
    s.aiSpriteQuotes = s.aiSpriteQuotes !== false;
    s.aiSpritePeekFreq = s.aiSpritePeekFreq === 'low' ? 'low' : 'normal';
    s.aiSpritePeekCooldownMin = clampInt(s.aiSpritePeekCooldownMin, 5, 1440, 45);
    s.aiSpritePeekDailyMax = clampInt(s.aiSpritePeekDailyMax, 1, 50, 5);
    s.aiSpriteReplyStyle = String(s.aiSpriteReplyStyle || '').slice(0, 6000);
    s.aiSpriteTweetEntry = s.aiSpriteTweetEntry !== false;
    s.aiEngineMode = ['grok', 'pro', 'custom'].indexOf(s.aiEngineMode) >= 0 ? s.aiEngineMode : 'custom';
    // v1.9.258 修复：不再把存量 float 强改 dock（v1.9.257 强改 + 未真嵌入曾致满屏）。
    // 存量显式/旧默认 float 一律尊重；只有从未存过该字段的新用户走默认 dock。
    s.wbModeV = 2;
    s.wbDisplayMode = s.wbDisplayMode === 'float' ? 'float' : 'dock';
    // 一次性迁移：旧默认 Asia/Shanghai 迁 auto（zh 界面解析结果仍是上海，无感；
    // en 界面按原版落纽约）。迁移后写 tzV=2，用户再显式选上海会被尊重。
    if (!(raw && raw.tzV >= 2) && s.timezone === 'Asia/Shanghai') s.timezone = 'auto';
    s.tzV = 2;
    s.timezone = (function(z){ if (z === 'auto') return 'auto'; try{ new Intl.DateTimeFormat('en-US',{timeZone:z}); return z; }catch(e){ return 'auto'; } })(String(s.timezone || ''));
    // X 榜单：来源 / 页签 / 筛选都用白名单，避免脏值把组件卡在异常状态
    s.xRankEnabled = s.xRankEnabled !== false;
    s.xRankGlobal = s.xRankGlobal !== false;
    s.xRankGlobalZh = s.xRankGlobalZh !== false;
    s.xRankGlobalOnlyEn = s.xRankGlobalOnlyEn !== false;
    s.xRankSource = ['summary', 'website'].indexOf(s.xRankSource) >= 0 ? s.xRankSource : 'summary';
    s.xRankTab = ['words', 'rate', 'views', 'global'].indexOf(s.xRankTab) >= 0 ? s.xRankTab : 'words';
    const xrfRaw = (raw && raw.xRankFilters && typeof raw.xRankFilters === 'object') ? raw.xRankFilters : {};
    const xrNormFilter = (v, defHours) => {
      const o = (v && typeof v === 'object') ? v : {};
      const lane = ['all', 'ai_coding', 'finance', 'growth'].indexOf(o.lane) >= 0 ? o.lane : 'all';
      const hours = [3, 6, 12, 24].indexOf(Number(o.hours)) >= 0 ? Number(o.hours) : defHours;
      return { lane: lane, hours: hours };
    };
    s.xRankFilters = {
      rate: xrNormFilter(xrfRaw.rate, 3),
      views: xrNormFilter(xrfRaw.views, 24)
    };
    // 本页热门排行榜
    s.showRank = s.showRank !== false;
    s.rankPos = ['bl', 'br', 'tl', 'tr'].indexOf(s.rankPos) >= 0 ? s.rankPos : 'bl';
    s.rankLimit = clampInt(s.rankLimit, 3, 20, 8);
    s.rankPosFree = (s.rankPosFree && isFinite(s.rankPosFree.left) && isFinite(s.rankPosFree.top))
      ? { left: Math.min(4000, Math.max(0, Math.round(s.rankPosFree.left))), top: Math.min(4000, Math.max(0, Math.round(s.rankPosFree.top))) }
      : null;
    s.rankHiddenEdge = ['left', 'right', 'top', 'bottom'].indexOf(s.rankHiddenEdge) >= 0 ? s.rankHiddenEdge : null;
    s.rankEdgeHide = s.rankEdgeHide !== false;
    const rankColsRaw = (raw && raw.rankCols && typeof raw.rankCols === 'object') ? raw.rankCols : {};
    const rankCols = {};
    ['rank', 'icon', 'user', 'preview', 'views', 'vel'].forEach((k) => {
      // 显式出现的键以用户值为准；未出现的键沿用默认（不能一律 !== false，否则 user 默认关会被洗成开）
      rankCols[k] = Object.prototype.hasOwnProperty.call(rankColsRaw, k) ? !!rankColsRaw[k] : DEFAULTS.rankCols[k] !== false;
    });
    s.rankCols = rankCols;
    // 列顺序：只接受已知列名、去重，缺失的按默认顺序补到末尾（保证永远是完整 6 列）
    const COL_KEYS = ['rank', 'icon', 'user', 'preview', 'views', 'vel'];
    const orderRaw = Array.isArray(raw && raw.rankColOrder) ? raw.rankColOrder : [];
    const order = [];
    orderRaw.forEach((k) => { if (COL_KEYS.indexOf(k) >= 0 && order.indexOf(k) < 0) order.push(k); });
    COL_KEYS.forEach((k) => { if (order.indexOf(k) < 0) order.push(k); });
    s.rankColOrder = order;
    // 面板尺寸（四边拉伸记忆）：null = 默认；有值时按范围夹紧
    s.rankW = (raw && typeof raw.rankW === 'number' && isFinite(raw.rankW))
      ? Math.min(560, Math.max(240, Math.round(raw.rankW))) : null;
    s.rankH = (raw && typeof raw.rankH === 'number' && isFinite(raw.rankH))
      ? Math.min(800, Math.max(170, Math.round(raw.rankH))) : null;
    s.popupTheme = s.popupTheme === 'dark' ? 'dark' : 'light';
    s.lang = ['auto', 'zh', 'en', 'ja'].indexOf(s.lang) >= 0 ? s.lang : 'auto';
    s.pasteKeepFormat = s.pasteKeepFormat !== false;   // v1.9.46 默认开
    s.undoBtn = s.undoBtn !== false;                   // v1.9.106 默认开
    s.artEnabled = s.artEnabled !== false;             // v1.9.108 默认开
    // 实机原版（更新版）热点只有「为你推荐 / 高流速」两档；开源源码的
    // 全部/高匹配三档与实机不一致（Stone 2026-12-16 截图），存量 all 归一到为你推荐。
    s.hotFilterV = 3;
    s.workbenchHotFilter = s.workbenchHotFilter === 'fast' ? 'fast' : 'match';
    s.artUrl = typeof s.artUrl === 'string' && s.artUrl.length <= 500 && /^https?:\/\//.test(s.artUrl.trim()) ? s.artUrl.trim() : DEFAULTS.artUrl;
    // v1.9.118：存量值若恰好等于旧内置默认（hkhelp），视为「从没自定义过」，自动迁移到新默认
    // （xarticle 文章站）；用户自己改成的任何其他地址一律保留不动。
    if (s.artUrl === 'https://hkhelp.pages.dev/article.md') s.artUrl = DEFAULTS.artUrl;
    s.artImages = s.artImages !== false;               // v1.9.108 默认开
    s.artCover = s.artCover !== false;                 // v1.9.108 默认开
    s.copyPlainRich = s.copyPlainRich === true;        // v1.9.46 默认关
    s.bookmarkCount = s.bookmarkCount === true;
    s.enterReply = s.enterReply === true;
    s.bookmarkFolders = s.bookmarkFolders === true;      // 默认关（v1.9.68 合规校准）
    const rankScopesRaw = (raw && raw.rankScopes && typeof raw.rankScopes === 'object') ? raw.rankScopes : {};
    const rankScopes = {};
    ['home', 'list', 'profile', 'detail'].forEach((k) => {
      rankScopes[k] = Object.prototype.hasOwnProperty.call(rankScopesRaw, k) ? !!rankScopesRaw[k] : true;
    });
    s.rankScopes = rankScopes;
    s.onlyUnfollowed = s.onlyUnfollowed === true;
    // 流速过滤
    const rfRaw = (raw && raw.rateFilter && typeof raw.rateFilter === 'object') ? raw.rateFilter : {};
    const rfDef = DEFAULTS.rateFilter;
    const rfInt = (k, def) => {
      const n = parseInt(rfRaw[k], 10);
      return (isFinite(n) && n >= 0) ? Math.min(1000000, Math.round(n)) : def;
    };
    s.rateFilter = {
      on: rfRaw.on === true,
      shortRate: rfInt('shortRate', rfDef.shortRate),
      shortAbs: rfInt('shortAbs', rfDef.shortAbs),
      longRate: rfInt('longRate', rfDef.longRate),
      longAbs: rfInt('longAbs', rfDef.longAbs),
      scopeHome: rfRaw.scopeHome === true,
      scopeList: rfRaw.scopeList === true,
      scopeProfile: rfRaw.scopeProfile === true,
      scopeDetail: rfRaw.scopeDetail === true,
    };
    // 内容屏蔽
    const cfRaw = (raw && raw.contentFilter && typeof raw.contentFilter === 'object') ? raw.contentFilter : {};
    const cfList = (v) => (Array.isArray(v) ? v : String(v || '').split(/[\n,，\s]+/))
      .map((s) => String(s).replace(/@+/g, '').trim().toLowerCase()).filter(Boolean);
    s.contentFilter = {
      on: cfRaw.on === true,
      level: ['light', 'standard', 'strict'].indexOf(cfRaw.level) >= 0 ? cfRaw.level : 'standard',
      whitelistFollowing: cfRaw.whitelistFollowing !== false,
      whitelistHandles: cfList(cfRaw.whitelistHandles).slice(0, 200),
      blacklistHandles: cfList(cfRaw.blacklistHandles).slice(0, 200),
      customRules: (Array.isArray(cfRaw.customRules) ? cfRaw.customRules : []).map((r) => {
        if (!r || typeof r !== 'object' || typeof r.value !== 'string') return null;
        const type = ['keyword', 'regex', 'domain', 'short-symbol'].indexOf(r.type) >= 0 ? r.type : 'keyword';
        const value = r.value.trim().slice(0, 200);
        if (!value) return null;
        if (type === 'regex' && (/\([^)]*(?:[+*]|\|)[^)]*\)(?:[+*]|\{\d+,?\d*\})/.test(value) || /\(\?[:=!]/.test(value) && value.length > 120)) return null; // 拒绝量化组内含交替/量词，防回溯卡死
        return { id: (typeof r.id === 'string' ? r.id : 'custom-' + type).slice(0, 96), type,
          field: ['content', 'name', 'screen_name', 'bio', 'url'].indexOf(r.field) >= 0 ? r.field : 'content',
          severity: ['low', 'medium', 'high', 'block'].indexOf(r.severity) >= 0 ? r.severity : 'medium', value };
      }).filter(Boolean).slice(0, 100)
    };
    // 媒体备份
    s.bkFab = s.bkFab !== false;
    s.bkBtn = s.bkBtn !== false;
    s.bkFolder = sanitizeFolder(s.bkFolder);
    s.bkByUser = s.bkByUser !== false;
    s.bkPattern = String(s.bkPattern || '{account}_{tweetid}_{serial}').slice(0, 120);
    s.bkZip = !!s.bkZip;
    s.bkThumb = !!s.bkThumb;
    s.bkSkipDl = s.bkSkipDl !== false;
    s.bkConcurrent = clampInt(s.bkConcurrent, 1, 5, 2);
    s.bkDelay = clampInt(s.bkDelay, 100, 10000, 600);
    s.bkCsv = s.bkCsv !== false;
    s.bkNsfw = !!s.bkNsfw;
    s.bkScrollMin = clampInt(s.bkScrollMin, 300, 10000, 900);
    s.bkScrollMax = clampInt(s.bkScrollMax, 400, 20000, 1800);
    if (s.bkScrollMax < s.bkScrollMin) s.bkScrollMax = s.bkScrollMin;
    // 推文内联翻译
    s.trEnabled = s.trEnabled !== false;
    s.trReplyBtn = s.trReplyBtn !== false;
    s.trWriteMode = s.trWriteMode === 'native' ? 'native' : 'literal';
    s.trWriteTarget = ['en', 'ja', 'ko'].indexOf(s.trWriteTarget) >= 0 ? s.trWriteTarget : 'en';
    s.aiTone = ['natural', 'sharp', 'humor', 'pro'].indexOf(s.aiTone) >= 0 ? s.aiTone : 'natural';
    s.aiScene = ['native', 'long', 'opinion', 'daily'].indexOf(s.aiScene) >= 0 ? s.aiScene : 'native';
    s.weiboForward = s.weiboForward === true;
    s.mutualTracker = s.mutualTracker === true;   // 默认关（v1.9.69：会主动读 X 接口 + 批量取关写操作）
    s.trEngine = ['auto', 'builtin', 'ai'].indexOf(s.trEngine) >= 0 ? s.trEngine : 'auto';
    s.trTarget = ['zh-Hans', 'zh-Hant', 'en', 'ja', 'ko'].indexOf(s.trTarget) >= 0 ? s.trTarget : 'zh-Hans';
    s.debug = !!s.debug;
    return s;
  }

  // 时区 auto 解析（对齐 XGuru tz.js defaultTimezoneForBrowser/resolveTimezone，AGPL-3.0）：
  // zh→Asia/Shanghai，en→America/New_York，其他语言→系统时区；显式 IANA 原样返回。
  function resolveTimezone(setting, lang) {
    const z = typeof setting === 'string' ? setting.trim() : '';
    if (z && z !== 'auto') {
      try { new Intl.DateTimeFormat('en-US', { timeZone: z }); return z; } catch (e) { /* 落 auto */ }
    }
    let raw = typeof lang === 'string' ? lang.trim() : '';
    if (!raw) { try { raw = (navigator.languages && navigator.languages[0]) || navigator.language || ''; } catch (e) {} }
    if (/^zh/i.test(raw)) return 'Asia/Shanghai';
    if (/^en/i.test(raw)) return 'America/New_York';
    if (raw) {
      try { const sys = Intl.DateTimeFormat().resolvedOptions().timeZone; if (sys) return sys; } catch (e) {}
      return 'America/New_York';
    }
    return 'Asia/Shanghai';
  }

  const api = {
    SET_KEY: KEY,
    DEFAULTS: DEFAULTS,
    normSettings: normSettings,
    resolveTimezone: resolveTimezone,

    getSettings: function (cb) {
      try {
        chrome.storage.local.get([KEY], function (res) {
          const err = chrome.runtime && chrome.runtime.lastError;
          cb(normSettings(res && res[KEY]), err ? String(err.message || err) : null);
        });
      } catch (e) {
        cb(normSettings(null), String((e && e.message) || e));
      }
    },

    saveSettings: function (patch, cb) {
      /* v1.9.111：乐观锁防并发覆盖。旧写法是无锁的 get→merge→set：设置页、弹窗、
       * 多个 X 标签页几乎同时保存不同字段时，后写者会把先写者的改动整包冲掉
       * （开关莫名还原）。改为：读到的 _rev 作为基线，写入 _rev+1；写完回读校验
       * 本次 patch 的每个键都还在，被别人插队覆盖就把 patch 重新贴到最新值上
       * 重试（最多 3 次）。_rev 只是版本号，normSettings 经 Object.assign 透传。
       * 另加一道延迟对账：若对方的写入恰好落在我校验之后（双方校验都通过、仍丢
       * 字段），150ms 后我再回读一次——某个键现值既不是我写的值、又恰好等于我
       * 读到的旧值，说明是被过期快照冲掉而非有人新改，可安全补写；现值是别的
       * 新值则一律不碰（尊重后来者的明确选择）。 */
      let attempt = 0;
      let firstBase = null;
      let reconciled = false;
      const finish = (now, myNext, err) => {
        if (cb) cb(now, err || null);
        if (err) return; // 写失败不做对账重试，防持续写盘循环
        if (reconciled || typeof setTimeout !== 'function') return;
        reconciled = true;
        setTimeout(() => {
          try {
            chrome.storage.local.get([KEY], function (res3) {
              const nowRaw = res3 && res3[KEY];
              if (!nowRaw || !firstBase) return;
              const nowN = normSettings(nowRaw);
              const fix = {};
              for (const k in (patch || {})) {
                if (JSON.stringify(nowN[k]) !== JSON.stringify(myNext[k]) &&
                    JSON.stringify(nowN[k]) === JSON.stringify(firstBase[k])) fix[k] = (patch || {})[k];
              }
              if (Object.keys(fix).length) api.saveSettings(fix, null);
            });
          } catch (e) {}
        }, 150);
      };
      const trySave = () => {
        try {
          chrome.storage.local.get([KEY], function (res) {
            const getErr = chrome.runtime && chrome.runtime.lastError;
            if (getErr) { finish(normSettings(null), null, String(getErr.message || getErr)); return; } // 读失败禁止整包写回
            const rawStored = res && res[KEY];
            const baseRev = (rawStored && isFinite(rawStored._rev)) ? Math.floor(rawStored._rev) : 0;
            let p = Object.assign({}, patch || {});
            const cur = normSettings(rawStored);
            if (!firstBase) firstBase = cur;
            // relItems / rankCols / rankScopes / rateFilter / contentFilter 深合并：
            // 弹窗或设置页只传部分字段时不能覆盖整组（否则阈值、白名单会被打回默认）
            const deepMerge = ['relItems', 'rankCols', 'rankScopes', 'rateFilter', 'contentFilter', 'flTags', 'flCardFields', 'xRankFilters'];
            deepMerge.forEach((k) => {
              if (!p[k] || typeof p[k] !== 'object') return;
              const merged = Object.assign({}, cur[k] || {});
              for (const kk in p[k]) {
                const pv = p[k][kk];
                // 数组（白名单/自定义规则）与原始值直接替换；普通对象才逐键合并
                if (!pv || typeof pv !== 'object' || Array.isArray(pv)) merged[kk] = pv;
                else merged[kk] = Object.assign({}, merged[kk] || {}, pv);
              }
              p = Object.assign({}, p, { [k]: merged });
            });
            const mergedAll = Object.assign({}, cur, p);
            mergedAll._rev = baseRev + 1;
            const next = normSettings(mergedAll);
            next._rev = baseRev + 1;
            chrome.storage.local.set({ [KEY]: next }, function () {
              const setErr = chrome.runtime && chrome.runtime.lastError;
              if (setErr) { finish(cur, next, String(setErr.message || setErr)); return; }
              // 回读校验：rev 不对、或 patch 的键被随后的写入改掉，都说明被插队
              chrome.storage.local.get([KEY], function (res2) {
                const reErr = chrome.runtime && chrome.runtime.lastError;
                if (reErr) { finish(next, next, String(reErr.message || reErr)); return; }
                const nowRaw = res2 && res2[KEY];
                const now = normSettings(nowRaw);
                let clobbered = !nowRaw || nowRaw._rev !== next._rev;
                if (!clobbered) {
                  for (const k in p) {
                    if (JSON.stringify(now[k]) !== JSON.stringify(next[k])) { clobbered = true; break; }
                  }
                }
                if (clobbered && attempt < 3) { attempt++; trySave(); return; }
                // 重试耗尽仍被覆盖：patch 未落盘，必须带 err，禁止 UI 报已保存
                finish(now, next, clobbered ? 'save-conflict' : null);
              });
            });
          });
        } catch (e) {
          if (cb) cb(normSettings(patch), String((e && e.message) || e));
        }
      };
      trySave();
    },

    onSettings: function (fn) {
      try {
        chrome.storage.onChanged.addListener(function (changes, area) {
          if (area === 'local' && changes[KEY]) fn(normSettings(changes[KEY].newValue));
        });
      } catch (e) {}
    }
  };

  window.XAM = window.XAM || {};
  window.XAM.settings = api;

  /* v1.9.111：共享 MutationObserver 总线。此前 content / follower-lens / translate
   * 三个模块各挂一个全树观察器，同一批 DOM 变更被过滤三遍。改为全页只建一个
   * （documentElement、childList+subtree），订阅者收到同一份 mutations 各自过滤。
   * 懒创建：只有第一个订阅者出现时才建，设置页/弹窗等不用观察的页面零成本。
   * 返回退订函数。 */
  let busSubs = null, busObs = null;
  window.XAM.observeMutations = function (fn) {
    if (typeof MutationObserver === 'undefined' || !document || !document.documentElement) return function () {};
    if (!busSubs) {
      busSubs = new Set();
      busObs = new MutationObserver(function (muts) {
        busSubs.forEach(function (f) { try { f(muts); } catch (e) {} });
      });
      busObs.observe(document.documentElement, { childList: true, subtree: true });
    }
    busSubs.add(fn);
    return function () { busSubs.delete(fn); if(!busSubs.size&&busObs){busObs.disconnect();busObs=null;busSubs=null;} };
  };
  /* 四路 article 扫描单调度器：content/follower/translate/backup 共用合并计时，
   * Mutation 只传脏 article 集（null=全量）。同任务多次调度合并脏集、只跑一次，
   * 避免同一批推文被四路各自全量 querySelectorAll+装饰。 */
  const scanTasks = new Map();
  // 文章列表/编辑页无推文时间线：四路扫描在此页全部停（防 mutation→扫描→写 DOM
  // 自激占满主线程，文章页点不动）。离开文章页后 DOM 变更会重新调度。
  const onArticlesRoute = function () {
    try { return /^\/(compose\/articles|articles)(\/|$)/.test(location.pathname || ''); } catch (e) { return false; }
  };
  window.XAM.dirtyArticles = function (muts) {
    const out = new Set();
    if (onArticlesRoute()) return out;
    try {
      for (const m of muts || []) {
        const nodes = [];
        if (m.target && m.target.nodeType === 1) nodes.push(m.target);
        if (m.addedNodes) for (const n of m.addedNodes) if (n.nodeType === 1) nodes.push(n);
        for (const n of nodes) {
          if (n.closest && n.closest('[data-xam-owned]')) continue;
          const art = n.matches && n.matches('article') ? n : (n.closest ? n.closest('article') : null);
          if (art) out.add(art);
          else if (n.querySelectorAll) n.querySelectorAll('article').forEach((a) => out.add(a));
        }
      }
    } catch (e) {}
    return out;
  };
  window.XAM.scanTask = function (name, fn, delay, dirty, guard) {
    let t = scanTasks.get(name);
    if (!t) { t = { fn: fn, dirty: new Set(), full: false, timer: null, guard: guard }; scanTasks.set(name, t); }
    t.fn = fn; if (guard) t.guard = guard;
    if (dirty == null) t.full = true;
    else dirty.forEach((a) => t.dirty.add(a));
    if (t.timer) return;
    t.timer = setTimeout(function run() {
      t.timer = null;
      if (onArticlesRoute()) { t.dirty.clear(); t.full = false; return; }
      const wait = t.guard ? t.guard() : 0;
      if (wait > 0) { t.timer = setTimeout(run, wait); return; }
      const arts = t.full ? null : new Set(t.dirty);
      t.dirty.clear(); t.full = false;
      const exec = () => { try { t.fn(arts); } catch (e) {} };
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(exec); else exec();
    }, Math.max(0, Number(delay) || 0));
  };
  window.XAM.storageSet=function(obj,cb){try{chrome.storage.local.set(obj,function(){const e=chrome.runtime&&chrome.runtime.lastError;if(cb)cb(!e,e?String(e.message||e):'');});}catch(e){if(cb)cb(false,String((e&&e.message)||e));}};
  window.XAM.storageUsage=function(cb){try{if(chrome.storage.local.getBytesInUse)chrome.storage.local.getBytesInUse(null,function(n){cb(chrome.runtime.lastError?-1:(Number(n)||0));});else cb(-1);}catch(e){cb(-1);}};
  /* gapfill55-pure:start 存储键单一来源 + 换仓门控判定（测试切片抽取）
   * 此前三份手抄清单（workbench-core 账号域 / options 导出 / options 导入保险库）
   * 已漂移：导出顶层漏 8 个账号域键（收益模板/自动同步/热点池/热点模板/热点记录/
   * 精灵状态/对标限流闸/趋势缓存），活跃账号导出即丢。现以本表为单一来源：
   * options 导出与导入均派生自此；workbench-core 那份不在本轮分区内，
   * 由 gapfill55 三方集合相等测试锁死，漂移即测试失败。 */
  const ACCOUNT_SCOPED_KEYS = [
    'xam_earnings_v1', 'xam_earnings_sync_v1', 'xam_earnings_backfill_v1',
    'xam_post_archive_v1', 'xam_post_snaps_v1', 'xam_account_profile_v1',
    'xam_benchmarks_v1', 'xam_workbench_bm_v1', 'xam_voice_v1', 'xam_voice_looks_v1',
    'xam_studio_v1', 'xam_ask_history_v1', 'xam_my_formula_v1',
    'xam_reply_review_v1', 'xam_metric_alert_v1', 'xam_hot_peek_v1',
    'xam_onboard_style_v1', 'xam_mutual_v1', 'xam_mutual_run_v1',
    'xam_earnings_content_v1', 'xam_earn_tpl_v1', 'xam_earn_auto_v1',
    'xam_hot_cache_v1', 'xam_hot_tpl_v1', '__XAM_HOT_RES__',
    'xam_bk_folders', 'xam_ai_sprite_state_v1', 'xam_rel_v1', 'xam_bm_rate_gate_v1', 'xam_trend_v1', 'xam_celebrate_v1',
    'xam_pro_sync_v1', 'xam_pro_quota_v1', 'xam_pro_trial_v1', 'xam_grok_quota_v1',
    'xam_onboard_spotlight_v1', 'xam_onboard_home_hint_v1', 'xam_share_poster_tpl_v1', 'xam_exposure_advice_v1'
  ];
  // 导出历史里非账号域的部分（全局历史/保险库/活跃账号标记），与账号域拼成完整导出清单
  const EXPORT_EXTRA_KEYS = ['xam_fl_hist', 'xam_fl_dom', 'xam_bk_history_v1', 'xam_bk_tweets_v1',
    'xam_posts_v1', 'xam_acct_vault_v1', 'xam_active_account_v1', 'xam_onboard_v1'];
  const EXPORT_UI_KEYS = ['xam_ui_v1', 'xam_popup_tab', 'xam_autosync_v1', 'xam_xrank_ui_v1', 'xam_mut_autodeep_v1'];
  const EXPORT_BASE_KEYS = ['xam_data_v1', 'xam_settings_v1', 'xam_ai_cfg_v1', 'xam_meta_v1'];
  const SWAP_STATE_KEY = 'xam_acct_swap_v1'; // 换仓事务标记：pending/committed/failed，见 background
  const normAcctHandle = (h) => String(h == null ? '' : h).trim().replace(/^@+/, '').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 15);
  function exportHistoryKeys() {
    return EXPORT_EXTRA_KEYS.concat(ACCOUNT_SCOPED_KEYS.filter((k) => EXPORT_EXTRA_KEYS.indexOf(k) < 0));
  }
  // 换仓门控判定：标记未清（进行中/已提交未删完/失败）或活跃账号与页面账号不一致时，
  // 账号域键一律视为不可读/不可写，防新身份读到旧账号数据串号。
  function swapGateDecision(marker, active, detected) {
    const m = marker && typeof marker === 'object' ? marker : null;
    if (m && (m.state === 'pending' || m.state === 'committed' || m.state === 'failed')) {
      return { blocked: true, reason: m.state, from: normAcctHandle(m.from), to: normAcctHandle(m.to) };
    }
    const a = normAcctHandle(active), d = normAcctHandle(detected);
    if (a && d && a !== d) return { blocked: true, reason: 'mismatch', from: a, to: d };
    return { blocked: false, reason: 'clear', from: a, to: d };
  }
  /* gapfill55-pure:end */
  window.XAM.storageKeys = {
    ACCOUNT_SCOPED_KEYS: ACCOUNT_SCOPED_KEYS.slice(),
    EXPORT_EXTRA_KEYS: EXPORT_EXTRA_KEYS.slice(),
    EXPORT_UI_KEYS: EXPORT_UI_KEYS.slice(),
    EXPORT_BASE_KEYS: EXPORT_BASE_KEYS.slice(),
    SWAP_STATE_KEY: SWAP_STATE_KEY,
    exportHistoryKeys: exportHistoryKeys,
    swapGateDecision: swapGateDecision,
    normAcctHandle: normAcctHandle
  };
  /* 换仓门控（运行时）：跟踪 SW 写的换仓标记。未探明前按阻断处理，
   * whenClear 先刷新标记、等标记清除（正常换仓毫秒级）或超时回 false，
   * 调用方据此推迟账号域读写，绝不穿透读盘。 */
  let gateMarker; // undefined=未探，null=无标记
  const gateWaiters = new Set();
  const gateDecision = () => gateMarker === undefined
    ? { blocked: true, reason: 'unknown', from: '', to: '' }
    : swapGateDecision(gateMarker, '', '');
  function gateFlush() {
    if (gateDecision().blocked) return;
    const ws = Array.from(gateWaiters); gateWaiters.clear();
    ws.forEach((w) => { clearTimeout(w.timer); try { w.cb(true); } catch (e) {} });
  }
  function gateRefresh(cb) {
    try {
      chrome.storage.local.get([SWAP_STATE_KEY], function (res) {
        const err = chrome.runtime && chrome.runtime.lastError;
        if (!err) { gateMarker = (res && res[SWAP_STATE_KEY]) || null; gateFlush(); }
        if (cb) cb(gateDecision());
      });
    } catch (e) { if (cb) cb(gateDecision()); }
  }
  try {
    chrome.storage.onChanged.addListener(function (ch, area) {
      if (area === 'local' && ch[SWAP_STATE_KEY]) { gateMarker = ch[SWAP_STATE_KEY].newValue || null; gateFlush(); }
    });
  } catch (e) {}
  window.XAM.accountGate = {
    decision: gateDecision,
    isBlocked: function () { return gateDecision().blocked; },
    refresh: gateRefresh,
    whenClear: function (cb, timeoutMs) {
      gateRefresh(function () {
        if (!gateDecision().blocked) { cb(true); return; }
        const w = { cb: cb, timer: setTimeout(function () { gateWaiters.delete(w); cb(false); }, Math.max(0, Number(timeoutMs) || 0)) };
        gateWaiters.add(w);
      });
    }
  };
  window.XAM.everyVisible=function(fn,ms){const id=setInterval(function(){if(document.visibilityState==='visible')fn();},ms);const onVis=function(){if(document.visibilityState==='visible')fn();};document.addEventListener('visibilitychange',onVis);return function(){clearInterval(id);document.removeEventListener('visibilitychange',onVis);};};
  const claimTimers=new Map();
  window.XAM.releaseClaim=function(key,rid){const tk=String(key)+'|'+String(rid||'');const iv=claimTimers.get(tk);if(iv){clearInterval(iv);claimTimers.delete(tk);}try{chrome.runtime.sendMessage({type:'xam_claim_release',key:String(key),rid:String(rid||'')},function(){void(chrome.runtime&&chrome.runtime.lastError);});}catch(e){}};
  window.XAM.claim=function(key,ttlMs,cb){const rid=Math.random().toString(36).slice(2)+Date.now().toString(36);const ttl=Math.min(300000,Math.max(5000,Number(ttlMs)||90000));try{chrome.runtime.sendMessage({type:'xam_claim',key:String(key),rid:rid,ttl:ttl},function(r){void(chrome.runtime&&chrome.runtime.lastError);const ok=!!(r&&r.ok);if(ok){const tk=String(key)+'|'+rid;const iv=setInterval(function(){try{chrome.runtime.sendMessage({type:'xam_claim_renew',key:String(key),rid:rid,ttl:ttl},function(rr){void(chrome.runtime&&chrome.runtime.lastError);if(!(rr&&rr.ok)){clearInterval(iv);claimTimers.delete(tk);}});}catch(e){clearInterval(iv);claimTimers.delete(tk);}},Math.max(5000,Math.floor(ttl/3)));claimTimers.set(tk,iv);}cb(ok,rid);});}catch(e){cb(false,rid);}};
})();
