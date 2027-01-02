/* X助手 —— 配置模块（内容脚本与设置页共用）
 * 统一默认值、范围约束与读写入口，避免两处默认值漂移。
 */
(function () {
  const root = typeof window !== 'undefined' ? window : globalThis;
  if (root.XAM && root.XAM.settings) return; // 双重注入不重置观察总线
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
    panelTab: 'active',       // active=今日活跃 | hot=本页热点（动态速览上次选项卡，Stone 2026-12-22）
    panelDefaultTab: 'last',  // last=记住上次 | active=今日活跃 | hot=本页热点（Stone 2026-12-23 拍板加）
    panelTabBadge: true,      // 页签数字徽章（活跃人数/榜单条数）
    panelHeadId: true,        // 头部账号行（头像/昵称/粉丝数；关掉只显面板标题，录屏分享防露）
    panelHideSelf: false,     // 今日活跃隐藏自己置顶行（汇总数字仍含自己）
    panelScopes: { home:true, list:true, profile:true, detail:true }, // 动态速览生效范围（页面类型，照热点齿轮口径；通知/设置等无类型页不受限，Stone 2026-12-23 全做）
    panelSkin: 'warm',        // warm 暖色（现状）| blue 蓝白（照工作台 --bg/--fg/--mute/--line/--blue）
    panelOpacity: 100,        // 面板透明度 %（60~100，默认不透明保现状）
    panelCompact: false,      // 紧凑密度（行距更密，默认关保现状）
    panelAutoCollapse: false, // 发帖/回复弹窗打开时自动收起面板、关弹窗恢复（默认关）
    panelHotkey: '',          // 开关动态速览快捷键（如 alt+p；空=关，需含 Ctrl/Alt/⌘ 防与 X 单键快捷键冲突）
    panelMergeV: 1,           // 动态速览迁移版本：v1 只开热点存量沿用热榜位置/贴边/尺寸，一次性迁移后不再覆盖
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
    wbModeV: 2,               // 面板显示方式版本：v2 新用户默认嵌入右侧栏，存量 float 尊重不强改
    tzV: 2,                   // 统计时区版本：v2 默认 auto，存量旧默认 Asia/Shanghai 一次性迁移
    // 自动补全
    autoSync: false,
    autoGap: 5000,            // ms，两次启动的间隔
    autoParallel: 3,          // 并行后台页签数
    autoTTL: 15,              // 分钟，同一用户冷却
    autoMax: 60,              // 单会话上限
    // 统计
    selfHandle: '',           // 手动指定本人账号（留空=自动识别）
    // 互关标记
    relEnabled: true,
    relPos: 'avatar',         // avatar=头像上方 | name=名字后面（Stone 2026-12-22 定默认头像上方）
    relPosV: 2,               // 标记位置版本：v2 起默认头像上方，存量名字后面一次性迁移，之后手选尊重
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
    feedViewsCount: true,     // 推文浏览量补全（对齐 上游 0.1.24 默认开；原生入口已显示时不挂）
    profileInsights: true,    // 作者洞察（含主页洞察，2026-12-29 自有重写恢复 D013，默认开）
    // 流速三档固定 1000/10000（S2-22-2 删可调设置，单源 insight-core）
    hideAds: false,           // 隐藏带广告标记的推文（默认关）
    showNotes: true,          // 时间线上显示账号备注色标
    // 本页热门推流雷达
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
    rankMinViews: 0,          // 热点最低浏览量门槛（0=不设保原版口径，Stone 2026-12-23）
    rankMinVph: 0,            // 热点最低增速门槛 /h（0=不设，动态速览统一批，⚙ 内可调）
    rankRefreshSec: 0,        // 热点定时刷新间隔秒 0/5/10/30/60（0=随滚动防抖+2s 兜底保现状）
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
    // 自动显示敏感内容 + 归档收集滚动节奏（键名沿用存量）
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
    // 巡检窗口/批量现行默认（旧默认 24 小时/5 条由下方一次性迁移改写，
    // 版本标记 2 表示已迁移、手选值不再被迁）
    replyReviewWindowHours: 12,
    replyReviewBatchLimit: 10,
    replyReviewDefaultsVersion: 2,
    replyReviewIntervalMinutes: 60,
    replyReviewDailyLimit: 4,
    replyReviewFreq: 'normal', // 巡检提醒频率：high 高频（30 分钟）| normal 正常（1 小时）| low 低打扰（4 小时）
    replyReviewVoiceHandle: '', // 回复风格分身 handle（空=我的风格）
    earningsHidden: false, // 收益金额隐藏（小眼睛切换，持久化）
    // AI 小推前台常驻与主动搭话（v1.9.172）
    aiSpriteFront: true,
    aiSpriteSkin: 'robot-v2', // 小推形象：robot-v2 小机器人（默认）| fox 灵笔小狐 | crown-ghost 皇冠幽灵 | lucky-cat 招财猫 | retro-tv 复古小电视 | custom 自定义上传
    aiSpriteCustomSvg: '', // 自定义皮肤 SVG（净化后文本，core sanitizeCustomSvg 口径；随 xam_settings_v1 整包备份）
    aiSpriteQuotes: true,
    copilotAutoPeek: true, metricAutoPeek: true, replyGuardAutoPeek: true, // 0.1.30 三类提醒
    aiSpritePeekFreq: 'normal',
    aiSpriteMoodFreq: 'normal', // 招财猫动作频率：off 关闭 | low 低频 | normal 标准 | high 高频
    aiSpritePeekCooldownMin: 45, // 趋势热帖自动弹出冷却（分钟，可自定义）
    aiSpritePeekDailyMax: 5,     // 趋势热帖自动弹出每天最多次数（可自定义）
    aiSpriteReplyStyle: '',   // 小推回复风格模板（空=用 reply-review-core 默认模板，设置页可编辑）
    aiSpriteTweetEntry: true, // 推文旁小推快捷入口
    feedWriteEntry: true, // 推文旁创作按钮（S1-04 与精灵入口拆开关；存量无此键时继承 aiSpriteTweetEntry）
    aiEngineMode: 'custom',   // AI 模型：grok | pro | custom（默认 custom 自备 Key；grok 走 X 页面私密对话，pro 服务端未上线时降级报错，见 background callAIByEngine）
    wbDisplayMode: 'dock',    // 工作台面板显示方式：dock 嵌入右侧栏（默认，对齐 上游 embedSidebar）| float 悬浮弹窗
    timezone: 'auto',         // 统计时区：auto 按语言（zh→Asia/Shanghai，en→America/New_York，其他系统时区）| IANA 时区
    // 调试
    debug: false
  };

  // 第三十轮 E：自由位置坐标只认有限数值（数字串兼容旧存量）；
  // 此前 isFinite(null/'')===true，导入 {left:null,top:null} 被洗成
  // {0,0} 贴左上角而非回默认四角定位
  function normPosFree(v) {
    if (!v || typeof v !== 'object') return null;
    const num = (x) => (typeof x === 'number' && isFinite(x)) ? x
      : (typeof x === 'string' && x.trim() !== '' && isFinite(Number(x)) ? Number(x) : NaN);
    const l = num(v.left), t = num(v.top);
    if (!isFinite(l) || !isFinite(t)) return null;
    return { left: Math.min(4000, Math.max(0, Math.round(l))), top: Math.min(4000, Math.max(0, Math.round(t))) };
  }
  // 第三十轮 E：嵌套布尔只认布尔值，非布尔回默认（同第二十九轮默认关
  // 只认 true 口径推广）：此前 rankCols {user:'false'} 经 !! 洗成开、
  // rankScopes {home:'false'} 同样洗成开，导入手改备份开关反转
  function normBool(v, def) { return typeof v === 'boolean' ? v : def; }

  // 第三十一轮 E：数值只认数字/纯数字串。此前 parseInt 把 '1e9' 洗成 1、
  // '300abc' 洗成 300、[300] 洗成 300，导入手改备份阈值/宽度静默错位；
  // 纯数字串（含科学计数）按 Number 全串解析，非数字一律回默认。
  function strictNum(v) {
    if (typeof v === 'number') return v;
    if (typeof v === 'string' && v.trim() !== '') return Number(v);
    return NaN;
  }
  function clampInt(v, min, max, def) {
    const n = strictNum(v);
    if (!isFinite(n)) return def;
    return Math.min(max, Math.max(min, Math.round(n)));
  }
  // 第三十一轮 E：档位枚举同 strictNum——此前 Number(true)===1 使
  // 布尔值洗成 1 档、Number([30])===30 冒充手选档位。
  function enumInt(v, list, def) {
    const n = strictNum(v);
    return list.indexOf(n) >= 0 ? n : def;
  }


  /* handle 输入归一：一处收口本人账号/分身 handle/内容屏蔽名单
   * 三处。接受主页 URL 形式（剥 https://(www.|mobile.)?(x|twitter).com/
   * 前缀再取首段）与首部 @；整串须合 ^[a-z0-9_]{0,15}$（名单
   * 要求非空另判），否则作废——不把 elon@musk 洗成 elonmusk、
   * x.com/jack 洗成 xcom 的假账号。stripAtFirst 用于分身 handle
   * 先剥 @ 再剥 URL 的既有顺序。 */
  const HANDLE_URL_RE = /^https?:\/\/(?:www\.|mobile\.)?(?:x|twitter)\.com\//i;
  function normHandleInput(value, stripAtFirst) {
    let text = (typeof value === 'string' ? value : '').trim();
    if (stripAtFirst) text = text.replace(/^@+/, '');
    text = text.replace(HANDLE_URL_RE, '').split(/[/?#]/)[0]
      .replace(/^@+/, '').trim().toLowerCase();
    return /^[a-z0-9_]{0,15}$/.test(text) ? text : '';
  }
  // 巡检旧默认一次性迁移表：无版本标记时旧值改现行默认
  const REPLY_REVIEW_MIGRATIONS = [
    ['replyReviewWindowHours', 24, 12],
    ['replyReviewBatchLimit', 5, 10],
  ];
  const PEEK_FREQS = ['high', 'normal', 'low'];

  // 规范化：补齐缺省字段 + 纠正越界值 + 清洗类型
  function normSettings(raw) {
    const rawObj = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}; const s = Object.assign({}, DEFAULTS); for (const k of Object.keys(DEFAULTS)) if (k in rawObj) s[k] = rawObj[k]; if (Number.isFinite(rawObj._rev)) s._rev = Math.min(2147483647, Math.max(0, Math.floor(rawObj._rev))); // 第二十九轮 E：导入超大/负/小数 _rev 封顶取整，否则 saveSettings 乐观锁 _rev+1 在 1e18 量级不再变化、并发覆盖检测失效
    s.showBadge = s.showBadge !== false;
    s.badgeShowReply = s.badgeShowReply !== false;
    s.badgeShowRt = s.badgeShowRt === true; // 第二十九轮 E：默认关布尔只认 true（同 copyPlainRich 口径），导入备份字符串 'false' 不得洗成开
    s.badgeShowFans = s.badgeShowFans === true;
    s.badgeShowYesterday = s.badgeShowYesterday !== false;
    s.panelEnabled = s.panelEnabled !== false;
    s.panelTab = s.panelTab === 'hot' ? 'hot' : 'active';
    s.panelDefaultTab = ['last', 'active', 'hot'].indexOf(s.panelDefaultTab) >= 0 ? s.panelDefaultTab : 'last';
    s.panelTabBadge = s.panelTabBadge !== false;
    s.panelHeadId = s.panelHeadId !== false;
    s.panelHideSelf = s.panelHideSelf === true;
    const panelScopesRaw = (raw && raw.panelScopes && typeof raw.panelScopes === 'object') ? raw.panelScopes : {};
    const panelScopes = {};
    ['home', 'list', 'profile', 'detail'].forEach((k) => { panelScopes[k] = normBool(panelScopesRaw[k], true); });
    s.panelScopes = panelScopes;
    s.panelSkin = s.panelSkin === 'blue' ? 'blue' : 'warm';
    s.panelOpacity = clampInt(s.panelOpacity, 60, 100, 100);
    s.panelCompact = s.panelCompact === true;
    s.panelAutoCollapse = s.panelAutoCollapse === true;
    // 快捷键只认 ctrl/alt/meta + 单键的规范形，其余作废为关（防导入备份写进单键与 X 快捷键打架）；
    // 第十二轮 C：修饰键去重并按录制口径（ctrl/alt/meta/shift）排序——此前 crafted
    // 'ctrl+ctrl+p' 原样落盘、content 集合比对永远不命中成死键，'shift+ctrl+p'
    // 与录制显示形不一致、备份往返后设置页/弹窗显示两种写法。
    s.panelHotkey = (function (v) {
      if (typeof v !== 'string') return '';
      const m = /^((?:(?:ctrl|alt|meta|shift)\+)+)([a-z0-9])$/.exec(v.trim().toLowerCase());
      if (!m) return '';
      const mods = m[1].split('+').filter(Boolean);
      if (!mods.some((x) => x === 'ctrl' || x === 'alt' || x === 'meta')) return '';
      const canon = ['ctrl', 'alt', 'meta', 'shift'].filter((x) => mods.indexOf(x) >= 0);
      return canon.join('+') + '+' + m[2];
    })(s.panelHotkey);
    s.panelPos = ['br', 'bl', 'tr', 'tl'].indexOf(s.panelPos) >= 0 ? s.panelPos : 'tr';
    // 一次性迁移：早期默认位置是右下（v1）→ 左下（v2）→ 右上（v3，与返回顶部扩展错开）。
    // 迁移后写入 posV=3，用户之后在设置页显式选择的位置会被尊重
    if (!(raw && strictNum(raw.posV) >= 3) && (s.panelPos === 'br' || s.panelPos === 'bl')) s.panelPos = 'tr';
    s.posV = 3;
    s.panelWidth = clampInt(s.panelWidth, 260, 560, 306);
    // 贴边隐藏 + 自由位置 + 高度记忆（v1.9.32，与 rank 系列同构）
    s.panelEdgeHide = s.panelEdgeHide !== false;
    s.panelPosFree = normPosFree(s.panelPosFree);
    s.panelHiddenEdge = ['left', 'right', 'top', 'bottom'].indexOf(s.panelHiddenEdge) >= 0 ? s.panelHiddenEdge : null;
    s.panelH = (raw && strictNum(raw.panelH) > 0) // 第三十二轮 E：与 normPosFree/clampInt 同认数字串，导入 "400" 不再丢高度记忆；第三十六轮 E：0/负数是无效尺寸回 null 自适应，不再钳成 180 假记忆
      ? Math.min(960, Math.max(180, Math.round(strictNum(raw.panelH)))) : null;
    s.panelTheme = ['auto', 'light', 'dark'].indexOf(s.panelTheme) >= 0 ? s.panelTheme : 'auto';
    s.listLimit = clampInt(s.listLimit, 10, 200, 60);
    s.sortBy = ['activity', 'post', 'reply', 'fans'].indexOf(s.sortBy) >= 0 ? s.sortBy : 'activity';
    s.autoSync = s.autoSync === true;
    s.autoGap = clampInt(s.autoGap, 2000, 60000, 5000);
    s.autoParallel = clampInt(s.autoParallel, 1, 5, 3);
    s.autoTTL = clampInt(s.autoTTL, 2, 720, 15);
    s.autoMax = clampInt(s.autoMax, 0, 500, 60);
    // 本人账号 handle 走统一归一（URL 形式剥成 handle、非法作废）
    s.selfHandle = normHandleInput(s.selfHandle, false);
    s.relEnabled = s.relEnabled !== false;
    s.relPos = ['avatar', 'name'].indexOf(s.relPos) >= 0 ? s.relPos : 'avatar';
    // 一次性迁移（Stone 2026-12-22）：标记位置默认改头像上方；无 relPosV 标记的
    // 存量（含已存「名字后面」）一律迁 avatar 并写 relPosV=2，之后用户再改回
    // name 会被尊重、不再覆盖（同 posV/tzV 口径）。
    if (!(raw && strictNum(raw.relPosV) >= 2)) s.relPos = 'avatar';
    s.relPosV = 2;
    const hex = (v, def) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : def); // 第三十三轮 E：颜色只认字符串，['#00ba7c'] 数组不 String() 冒充（同第三十二轮非字符串口径）
    const baseItems = (raw && raw.relItems && typeof raw.relItems === 'object') ? raw.relItems : {};
    const items = {};
    ['mutual', 'nofb', 'followme', 'none', 'self', 'partial', 'unknown'].forEach((k) => {
      const it = baseItems[k] || {};
      items[k] = {
        on: normBool(it.on, true), // 第三十轮 E：非布尔回默认开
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
      flTags[k] = normBool(flTagsRaw[k], true);   // 默认 true（第三十轮 E 非布尔回默认）
    });
    s.flTags = flTags;
    s.flTierColors = s.flTierColors !== false;
    s.flShowRatio = s.flShowRatio === true;
    s.flHoverCard = s.flHoverCard !== false;
    const flCardRaw = (raw && raw.flCardFields && typeof raw.flCardFields === 'object') ? raw.flCardFields : {};
    const flCardFields = {};
    ['followers', 'following', 'ratio', 'tweets', 'created', 'engagement', 'delta', 'domain'].forEach((k) => {
      flCardFields[k] = normBool(flCardRaw[k], true);   // 默认 true（第三十轮 E 非布尔回默认）
    });
    s.flCardFields = flCardFields;
    s.flHistory = s.flHistory !== false;
    s.flDimLowQuality = s.flDimLowQuality !== false;
    s.flLayout = ['below', 'auto', 'inline'].indexOf(s.flLayout) >= 0 ? s.flLayout : 'below';
    s.flMaxTags = clampInt(s.flMaxTags, 0, 3, 3);
    s.flCustomDomains = (typeof s.flCustomDomains === 'string' ? s.flCustomDomains : '').slice(0, 20000);   // v1.9.110 封顶；第二十四轮 E 非字符串不 String() 冒充（导入 {} 此前落盘 '[object Object]'）
    s.showHeat = s.showHeat !== false;
    // feedViewsCount 为现行名（原版口径）；存量只有旧 showViews 时继承其开关，
    // 之后两名同步写回，options 旧开关与新开关都不会把用户关掉的状态洗回默认开。
    if (raw && raw.feedViewsCount == null && raw.showViews != null) s.feedViewsCount = raw.showViews !== false;
    else s.feedViewsCount = s.feedViewsCount !== false;
    s.showViews = s.feedViewsCount;
    s.profileInsights = s.profileInsights !== false; // 作者洞察默认开（D013）
    delete s.heatRise; delete s.heatHot; delete s.heatV; // S2-22-2 固定阈值，存量键剥离不旅行
    s.hideAds = s.hideAds === true;
    s.showNotes = s.showNotes !== false;
    s.earnBackfill90 = s.earnBackfill90 !== false;
    s.earnAutoSync = s.earnAutoSync !== false;
    s.earnSyncIntervalMin = enumInt(s.earnSyncIntervalMin, [3, 5, 10, 15, 30], 3); // 原版下限 3 分钟
    s.hotAutoSync = s.hotAutoSync !== false;
    s.hotSyncIntervalMin = enumInt(s.hotSyncIntervalMin, [5, 10, 15, 30], 15);
    s.replyReviewAuto = s.replyReviewAuto !== false;
    // 一次性迁移：无版本标记时旧默认值迁到现行默认（见迁移表）；
    // 迁移后写版本 2，手选值不再被迁。strictNum 口径同 posV/tzV，
    // 'false'/1/[2] 真值与数组不冒充已迁移/旧默认。
    if (!(raw && strictNum(raw.replyReviewDefaultsVersion) >= 2)) {
      for (const [key, oldValue, newValue] of REPLY_REVIEW_MIGRATIONS) {
        if (strictNum(s[key]) === oldValue) s[key] = newValue;
      }
    }
    s.replyReviewDefaultsVersion = 2;
    if (strictNum(s.replyReviewWindowHours) === 72) s.replyReviewWindowHours = 48; // round11：原版时间范围四档无 72，旧值就近落 48
    s.replyReviewWindowHours = enumInt(s.replyReviewWindowHours, [12, 24, 48, 168], 12);
    s.replyReviewBatchLimit = enumInt(s.replyReviewBatchLimit, [3, 5, 8, 10], 10);
    s.replyReviewIntervalMinutes = enumInt(s.replyReviewIntervalMinutes, [15, 30, 60, 120, 240, 360], 60);
    s.replyReviewDailyLimit = enumInt(s.replyReviewDailyLimit, [1, 2, 4, 6, 12], 4);
    s.replyReviewFreq = PEEK_FREQS.includes(s.replyReviewFreq) ? s.replyReviewFreq : 'normal'; // 提醒频率只认三档，其余回 normal
    s.earningsHidden = s.earningsHidden === true;
    // 分身 handle 同走统一归一（先剥 @ 再剥 URL，超 15 位或含
    // 非法字符整串作废，不截断冒充有效 handle；非字符串不冒充）
    s.replyReviewVoiceHandle = normHandleInput(s.replyReviewVoiceHandle, true);
    s.aiSpriteFront = s.aiSpriteFront !== false;
    // 自定义皮肤文本：只认字符串且不超净化上限（256K 字符，core 同口径），
    // 超限整串作废不截断冒充有效 SVG；custom 无图时形象回默认小机器人
    s.aiSpriteCustomSvg = (typeof s.aiSpriteCustomSvg === 'string' && s.aiSpriteCustomSvg.length <= 256 * 1024) ? s.aiSpriteCustomSvg : '';
    s.aiSpriteSkin = ['fox', 'robot-v2', 'crown-ghost', 'lucky-cat', 'retro-tv', 'custom'].indexOf(s.aiSpriteSkin) >= 0
      && (s.aiSpriteSkin !== 'custom' || s.aiSpriteCustomSvg) ? s.aiSpriteSkin : 'robot-v2'; // 形象只认五款+自定义，非法/被砍值/存量缺失/custom 无图回默认小机器人；存量合法值不覆盖
    s.aiSpriteQuotes = s.aiSpriteQuotes !== false;
    // 0.1.30 三类提醒开关（原版 store.js）：metricAutoPeek 存量迁移——
    // 原 copilotAutoPeek 关或频率 low 的存量用户，数据变化提醒默认关
    if (raw && raw.metricAutoPeek == null && (raw.copilotAutoPeek === false || raw.aiSpriteQuotes === false || raw.copilotPeekFreq === 'low' || raw.aiSpritePeekFreq === 'low')) s.metricAutoPeek = false;
    s.copilotAutoPeek = (raw && raw.copilotAutoPeek != null ? raw.copilotAutoPeek : s.aiSpriteQuotes) !== false;
    s.metricAutoPeek = s.metricAutoPeek !== false;
    s.replyGuardAutoPeek = (raw && raw.replyGuardAutoPeek != null ? raw.replyGuardAutoPeek : s.replyReviewAuto) !== false;
    s.aiSpriteQuotes = s.copilotAutoPeek;
    s.replyReviewAuto = s.replyGuardAutoPeek;
    s.aiSpritePeekFreq = s.aiSpritePeekFreq === 'low' ? 'low' : 'normal';
    s.aiSpriteMoodFreq = ['off', 'low', 'normal', 'high'].indexOf(s.aiSpriteMoodFreq) >= 0 ? s.aiSpriteMoodFreq : 'normal';
    s.aiSpritePeekCooldownMin = clampInt(s.aiSpritePeekCooldownMin, 5, 1440, 45);
    s.aiSpritePeekDailyMax = clampInt(s.aiSpritePeekDailyMax, 1, 50, 5);
    s.aiSpriteReplyStyle = (typeof s.aiSpriteReplyStyle === 'string' ? s.aiSpriteReplyStyle : '').slice(0, 6000); // 第二十四轮 E：同 flCustomDomains 非字符串作废
    s.aiSpriteTweetEntry = s.aiSpriteTweetEntry !== false;
    s.feedWriteEntry = (raw && raw.feedWriteEntry == null ? s.aiSpriteTweetEntry : s.feedWriteEntry) !== false; // S1-04 拆开关存量继承
    s.aiEngineMode = ['grok', 'pro', 'custom'].indexOf(s.aiEngineMode) >= 0 ? s.aiEngineMode : 'custom';
    // v1.9.258 修复：不再把存量 float 强改 dock（v1.9.257 强改 + 未真嵌入曾致满屏）。
    // 存量显式/旧默认 float 一律尊重；只有从未存过该字段的新用户走默认 dock。
    s.wbModeV = 2;
    s.wbDisplayMode = s.wbDisplayMode === 'float' ? 'float' : 'dock';
    // 一次性迁移：旧默认 Asia/Shanghai 迁 auto（zh 界面解析结果仍是上海，无感；
    // en 界面按原版落纽约）。迁移后写 tzV=2，用户再显式选上海会被尊重。
    s.timezone = (typeof s.timezone === 'string' ? s.timezone : '').trim(); // 原版 sanitizeTimezone：非字符串作废、先 trim（第三十二轮 E 补非字符串口径）
    s.tzV = 2;
    // 第三十三轮 E：时区规范化为 Intl 标准名（asia/shanghai→Asia/Shanghai、
    // AUTO→auto），工作台预设按标准名精确匹配，非标准写法此前多出一条
    // 重复预设；旧默认迁移也在规范名上判定，小写存量同样迁 auto
    s.timezone = (function(z){ z = z.trim(); if (!z || z.toLowerCase() === 'auto') return 'auto'; try{ return new Intl.DateTimeFormat('en-US',{timeZone:z}).resolvedOptions().timeZone || 'auto'; }catch(e){ return 'auto'; } })(s.timezone);
    if (!(raw && strictNum(raw.tzV) >= 2) && s.timezone === 'Asia/Shanghai') s.timezone = 'auto';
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
      const hours = enumInt(o.hours, [3, 6, 12, 24], defHours);
      return { lane: lane, hours: hours };
    };
    s.xRankFilters = {
      rate: xrNormFilter(xrfRaw.rate, 3),
      views: xrNormFilter(xrfRaw.views, 24)
    };
    // 本页热门推流雷达
    s.showRank = s.showRank !== false;
    s.rankPos = ['bl', 'br', 'tl', 'tr'].indexOf(s.rankPos) >= 0 ? s.rankPos : 'bl';
    s.rankLimit = clampInt(s.rankLimit, 3, 20, 8);
    s.rankMinViews = clampInt(s.rankMinViews, 0, 100000000, 0);
    s.rankMinVph = clampInt(s.rankMinVph, 0, 1000000, 0);
    s.rankRefreshSec = enumInt(s.rankRefreshSec, [0, 5, 10, 30, 60], 0);
    s.rankPosFree = normPosFree(s.rankPosFree);
    s.rankHiddenEdge = ['left', 'right', 'top', 'bottom'].indexOf(s.rankHiddenEdge) >= 0 ? s.rankHiddenEdge : null;
    s.rankEdgeHide = s.rankEdgeHide !== false;
    const rankColsRaw = (raw && raw.rankCols && typeof raw.rankCols === 'object') ? raw.rankCols : {};
    const rankCols = {};
    ['rank', 'icon', 'user', 'preview', 'views', 'vel'].forEach((k) => {
      // 显式出现的键以用户值为准；未出现的键沿用默认（不能一律 !== false，否则 user 默认关会被洗成开）
      rankCols[k] = normBool(rankColsRaw[k], DEFAULTS.rankCols[k] !== false); // 第三十轮 E：'false' 字符串不再洗成开（user 默认关）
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
    s.rankW = (raw && strictNum(raw.rankW) > 0) // 第三十二轮 E：同 panelH 数字串兼容；第三十六轮 E：0/负数回 null 默认宽
      ? Math.min(560, Math.max(240, Math.round(strictNum(raw.rankW)))) : null;
    s.rankH = (raw && strictNum(raw.rankH) > 0)
      ? Math.min(800, Math.max(170, Math.round(strictNum(raw.rankH)))) : null;
    // 一次性迁移（动态速览，Stone 2026-12-22）：此前只开本页热点的人，整合外壳
    // 沿用热榜的自由位置/贴边/四角/贴边开关/尺寸，不跳位。必须在 norm 做：
    // content boot 先用默认设置建外壳、真设置后到，ensurePanel 里的迁移永远
    // 跑不到（第十一轮 B 实证：only-hot 面板跳到右上角、尺寸回默认）。
    // panelMergeV 标记后不再迁移，之后用户改四角/拖动一律尊重（同 posV 口径）。
    if (!(raw && strictNum(raw.panelMergeV) >= 1) && raw && raw.panelEnabled === false && !s.panelPosFree) {
      if (s.rankPosFree) s.panelPosFree = s.rankPosFree;
      else s.panelPos = s.rankPos;
      if (s.rankHiddenEdge) s.panelHiddenEdge = s.rankHiddenEdge;
      s.panelEdgeHide = s.rankEdgeHide;
      if (s.rankW) s.panelWidth = clampInt(s.rankW, 260, 560, 306);
      if (s.rankH) s.panelH = Math.min(960, Math.max(180, s.rankH));
    }
    s.panelMergeV = 1;
    s.popupTheme = s.popupTheme === 'dark' ? 'dark' : 'light';
    // 第十四轮 E：导入/旧备份的 BCP47 写法（zh-CN/en-US/ja-JP）按前缀归一，
    // 与 i18n-core resolveLang 的 pick 口径一致；此前白名单外一律洗成 auto，
    // 用户显式选的语言被静默丢弃（原版 core/store.js lang:'auto' 同域，咱们多 ja 一档）
    s.lang = (function (v) {
      const n = (typeof v === 'string' ? v : '').trim().toLowerCase(); // 第三十二轮 E：['en'] 数组不 String() 洗成显式语言
      if (n === 'auto') return 'auto';
      // 第三十三轮 E：BCP47 前缀须带分隔符或整串（zh-CN/en_US），
      // english/zhongwen 这类整词不再冒充显式语言（同 i18n resolveLang）
      if (/^zh(?:[-_]|$)/.test(n)) return 'zh';
      if (/^en(?:[-_]|$)/.test(n)) return 'en';
      if (/^ja(?:[-_]|$)/.test(n)) return 'ja';
      return 'auto';
    })(s.lang);
    s.pasteKeepFormat = s.pasteKeepFormat !== false;   // v1.9.46 默认开
    s.undoBtn = s.undoBtn !== false;                   // v1.9.106 默认开
    s.artEnabled = s.artEnabled !== false;             // v1.9.108 默认开
    // 实机原版（更新版）热点只有「为你推荐 / 高流速」两档；开源源码的
    // 全部/高匹配三档与实机不一致（Stone 2026-12-16 截图），存量 all 归一到为你推荐。
    s.hotFilterV = 3;
    s.workbenchHotFilter = s.workbenchHotFilter === 'fast' ? 'fast' : 'match';
    // 第十四轮 E：与 options saveArtUrl 同口径——只收 https（本地调试 http 回环），
    // 且拒带账号密码的 URL；此前 norm 收任意 http://，导入备份可绕过设置页校验
    // 把文章导入指向明文站点（options.js normalizeAiBase 对 AI 地址同规矩）
    s.artUrl = (function (v) {
      const u = typeof v === 'string' ? v.trim() : '';
      if (!u || u.length > 500) return DEFAULTS.artUrl;
      // 第二十四轮 E：URL 实解析（与 options saveArtUrl 同口径）——此前
      // 正则放行含空格/无主机名的 https:// 串，落盘后权限申请与抓取必失败。
      let parsed;
      try { parsed = new URL(u); } catch (e) { return DEFAULTS.artUrl; }
      const host = parsed.hostname.toLowerCase();
      const loopback = host === 'localhost' || host === '127.0.0.1';
      const ok = !parsed.username && !parsed.password && !!host &&
        (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && loopback));
      return ok ? u : DEFAULTS.artUrl;
    })(s.artUrl);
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
      rankScopes[k] = normBool(rankScopesRaw[k], true); // 第三十轮 E：非布尔回默认开
    });
    s.rankScopes = rankScopes;
    s.onlyUnfollowed = s.onlyUnfollowed === true;
    // 流速过滤
    const rfRaw = (raw && raw.rateFilter && typeof raw.rateFilter === 'object') ? raw.rateFilter : {};
    const rfDef = DEFAULTS.rateFilter;
    const rfInt = (k, def) => {
      const n = strictNum(rfRaw[k]); // 第三十一轮 E：同 clampInt 全串解析，'1e6' 不再洗成 1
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
    // 第十八轮 E：与 popup parseHandles 同口径——主页 URL 剥成 handle、
    // 只留合法 handle、去重；此前导入备份的 URL/符号词条原样落盘
    // 占 200 名额且永远匹配不上。名单只认数组/字符串，标量与数字
    // 条目不 String() 洗成假 handle。
    const cfList = (v) => {
      const out = [];
      const entries = Array.isArray(v) ? v
        : (typeof v === 'string' ? v.split(/[\n,，\s]+/) : []);
      for (const entry of entries) {
        if (typeof entry !== 'string') continue;
        const h = normHandleInput(entry, false);
        if (h && out.indexOf(h) < 0) out.push(h);
      }
      return out;
    };
    s.contentFilter = {
      on: cfRaw.on === true,
      level: ['light', 'standard', 'strict'].indexOf(cfRaw.level) >= 0 ? cfRaw.level : 'standard',
      whitelistFollowing: normBool(cfRaw.whitelistFollowing, true), // 第三十轮 E：非布尔回默认
      whitelistHandles: cfList(cfRaw.whitelistHandles).slice(0, 200),
      blacklistHandles: cfList(cfRaw.blacklistHandles).slice(0, 200),
      // 第二十八轮 E：规则 id 唯一化——popup 添加的规则无 id，此前一律赋
      // 'custom-'+type，多条同型规则同 id，content 按 id 去重只生效第一条。
      customRules: (Array.isArray(cfRaw.customRules) ? cfRaw.customRules : []).map((r, ri) => {
        if (!r || typeof r !== 'object' || typeof r.value !== 'string') return null;
        const type = ['keyword', 'regex', 'domain', 'short-symbol'].indexOf(r.type) >= 0 ? r.type : 'keyword';
        const value = r.value.trim().slice(0, 200);
        if (!value) return null;
        if (type === 'regex' && (/\([^)]*(?:[+*]|\|)[^)]*\)(?:[+*]|\{\d+,?\d*\})/.test(value) || /\(\?[:=!]/.test(value) && value.length > 120 || /(?:\.\*|\.\+)(?:\.\*|\.\+)/.test(value) || /([a-z0-9])[*+]\1[*+]/.test(value))) return null; // 拒绝量化组内含交替/量词与相邻宽泛量词，防回溯卡死（round6 .*.* 类）
        // 第二十轮 E：非法正则在 norm 丢弃，与 options/popup 添加时校验、
        // content.js cfMatchRule 的 new RegExp(value,'iu') 同口径；此前导入
        // 备份可塞入死规则，列表显示有、匹配永远不命中
        if (type === 'regex') { try { new RegExp(value, 'iu'); } catch (e) { return null; } }
        return { id: (typeof r.id === 'string' && r.id ? r.id : 'custom-' + type + '-' + ri).slice(0, 96), type,
          field: ['content', 'name', 'screen_name', 'bio', 'url'].indexOf(r.field) >= 0 ? r.field : 'content',
          severity: ['low', 'medium', 'high', 'block'].indexOf(r.severity) >= 0 ? r.severity : 'medium', value };
      }).filter(Boolean).map((r, ri, arr) => {
        // 显式重复 id（options 同毫秒添加/导入）同样唯一化，首条保原 id。
        // 第三十轮 E：96 字顶格 id 加后缀后 slice 会把后缀切掉仍重复，
        // 改为先截主体给后缀留位，且生成后仍撞名则继续递增序号
        if (arr.findIndex((x) => x.id === r.id) !== ri) {
          let n = ri, cand;
          do { const suf = '-' + n; cand = r.id.slice(0, 96 - suf.length) + suf; n++; }
          while (arr.some((x, xi) => xi !== ri && x.id === cand));
          r.id = cand;
        }
        return r;
      }).slice(0, 100)
    };
    // 自动显示敏感内容 + 归档收集滚动节奏
    s.bkNsfw = s.bkNsfw === true; // 第二十九轮 E：自动显示敏感内容默认关，'false' 字符串导入不得开启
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
    s.mutualTracker = s.mutualTracker === true;   // 默认关（v1.9.69：会主动读 X 接口 + 批量取关写操作）
    s.trEngine = ['auto', 'builtin', 'ai'].indexOf(s.trEngine) >= 0 ? s.trEngine : 'auto';
    s.trTarget = ['zh-Hans', 'zh-Hant', 'en', 'ja', 'ko'].indexOf(s.trTarget) >= 0 ? s.trTarget : 'zh-Hans';
    s.debug = s.debug === true;
    return s;
  }

  // 时区 auto 解析（对齐 上游 tz.js defaultTimezoneForBrowser/resolveTimezone，AGPL-3.0）：
  // zh→Asia/Shanghai，en→America/New_York，其他语言→系统时区；显式 IANA 原样返回。
  function resolveTimezone(setting, lang) {
    const z = typeof setting === 'string' ? setting.trim() : '';
    if (z && z.toLowerCase() !== 'auto') { // 第三十三轮 E：AUTO 与 norm 同口径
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
    // 第十五轮 E：无浏览器语言时按界面语言回退（原版 core/tz.js
    // defaultTimezoneForBrowser fallbackLang：en→America/New_York，其余→Asia/Shanghai）；
    // 此前 en 界面在无 navigator.language 的上下文（SW）里误落上海
    return /^en/i.test(String(lang || '')) ? 'America/New_York' : 'Asia/Shanghai';
  }

  /* 第二十六轮 B：getSettings 与 onChanged 竞态守卫。启动时各模块先
   * getSettings 读快照、再 onSettings 订阅（workbench/content/popup/
   * options 同形）：读快照在途时别处改了设置，onChanged 先到、旧快照
   * 回调后到，就会把新设置整包盖回旧值且长会话不再自愈（收益隐藏/
   * 显示方式/开关陈旧）。中央监听记序号+最新归一值，get 在途期间
   * 有变更则回调交付最新值而非旧快照；导入使 _rev 回退也照常以
   * onChanged 的 newValue 为准，不按 _rev 大小判新旧。 */
  let settingsSeq = 0, settingsLatest = null;
  try {
    chrome.storage.onChanged.addListener(function (changes, area) {
      if (area === 'local' && changes[KEY]) { settingsSeq++; settingsLatest = normSettings(changes[KEY].newValue); }
    });
  } catch (e) {}

  const api = {
    SET_KEY: KEY,
    DEFAULTS: DEFAULTS,
    normSettings: normSettings,
    resolveTimezone: resolveTimezone,

    getSettings: function (cb) {
      if (typeof cb !== 'function') return; // 第三十九轮 E：与 saveSettings 的 if(cb) 同口径，非函数回调不再抛错两次
      const seq0 = settingsSeq; // 第二十六轮 B：见上方竞态守卫
      try {
        chrome.storage.local.get([KEY], function (res) {
          if (settingsSeq !== seq0 && settingsLatest) { cb(normSettings(settingsLatest), null); return; } // 交付副本，调用方原地改 s 不污染缓存
          const err = chrome.runtime && chrome.runtime.lastError;
          cb(normSettings(res && res[KEY]), err ? String(err.message || err) : null);
        });
      } catch (e) {
        cb(normSettings(null), String((e && e.message) || e));
      }
    },

    saveSettings: function (patch, cb) {
      if (typeof cb !== 'function') cb = null; // 第四十轮 E：同 getSettings 非函数回调门禁，'x' 不再在 finish/catch 里抛错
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
            const baseRev = (rawStored && Number.isFinite(rawStored._rev)) ? Math.min(2147483646, Math.max(0, Math.floor(rawStored._rev))) : 0; // 第三十轮 E：与 normSettings _rev 封顶同口径——存量 _rev=1e18 时 baseRev+1 浮点不再变化，乐观锁失效（第二十九轮只封了 norm 出口）；第三十七轮 E：只认数字，isFinite(true/'5'/[5]) 此前与 norm 出口（Number.isFinite）口径不一致
            let p = Object.assign({}, (patch && typeof patch === 'object' && !Array.isArray(patch)) ? patch : {}); // 第三十六轮 E：patch 只认普通对象，数组/字符串不再按下标键并入设置包
            // 第七轮 B：旧名/新名别名对中央同步。norm 以新名（copilotAutoPeek/
            // replyGuardAutoPeek）为准回写旧名，UI 只 patch 旧名时 cur 已 norm
            // 带新名旧值、合并后旧名被新名覆盖，开关双向拨动都失效。patch 含
            // 旧名不含新名时把旧名同步到新名；只含新名时 norm 已回写旧名。
            if ('aiSpriteQuotes' in p && !('copilotAutoPeek' in p)) p.copilotAutoPeek = p.aiSpriteQuotes;
            if ('replyReviewAuto' in p && !('replyGuardAutoPeek' in p)) p.replyGuardAutoPeek = p.replyReviewAuto;
            const cur = normSettings(rawStored);
            if (!firstBase) firstBase = cur;
            // relItems / rankCols / rankScopes / rateFilter / contentFilter 深合并：
            // 弹窗或设置页只传部分字段时不能覆盖整组（否则阈值、白名单会被打回默认）
            // 第十二轮 C：panelScopes 同 rankScopes 入深合并——此前弹窗/设置页
            // 只能全量对象回写，基于旧快照的回写会把另一处刚关的页面类型串回开，
            // partial patch 则把其余三类打回默认开。
            const deepMerge = ['relItems', 'rankCols', 'rankScopes', 'panelScopes', 'rateFilter', 'contentFilter', 'flTags', 'flCardFields', 'xRankFilters'];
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
      if (typeof fn !== 'function') return;
      try {
        chrome.storage.onChanged.addListener(function (changes, area) {
          if (area === 'local' && changes[KEY]) fn(normSettings(changes[KEY].newValue));
        });
      } catch (e) {}
    }
  };

  root.XAM = root.XAM || {};
  root.XAM.settings = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  /* v1.9.111：共享 MutationObserver 总线。此前 content / follower-lens / translate
   * 三个模块各挂一个全树观察器，同一批 DOM 变更被过滤三遍。改为全页只建一个
   * （documentElement、childList+subtree），订阅者收到同一份 mutations 各自过滤。
   * 懒创建：只有第一个订阅者出现时才建，设置页/弹窗等不用观察的页面零成本。
   * 返回退订函数。 */
  let busSubs = null, busObs = null;
  root.XAM.observeMutations = function (fn) {
    if (typeof fn !== 'function') return function () {}; // 第四十轮 E：非函数订阅者不进总线
    if (typeof MutationObserver === 'undefined' || !document || !document.documentElement) return function () {};
    if (!busSubs) {
      busSubs = new Set();
      busObs = new MutationObserver(function (muts) {
        // r9-perf：非自有变更推进世代号，供周期兜底全量扫描判「无变更可跳」；
        // allOwned 同批备忘，五订阅者复用本次判定不重算。
        if (!(root.XAM.allOwnedMutations && root.XAM.allOwnedMutations(muts)) &&
            root.XAM.bumpMutationGen) root.XAM.bumpMutationGen();
        busSubs.forEach(function (f) { try { f(muts); } catch (e) {} });
      });
      busObs.observe(document.documentElement, { childList: true, subtree: true });
    }
    busSubs.add(fn);
    const subs = busSubs; let unsubscribed = false;
    return function () {
      if (unsubscribed) return; unsubscribed = true; // 退订幂等：重复退订不抛错、不误拆新一轮总线
      subs.delete(fn);
      if (!subs.size && busSubs === subs && busObs) { busObs.disconnect(); busObs = null; busSubs = null; }
    };
  };
  /* 四路 article 扫描单调度器：content/follower/translate/backup 共用合并计时，
   * Mutation 只传脏 article 集（null=全量）。同任务多次调度合并脏集、只跑一次，
   * 避免同一批推文被四路各自全量 querySelectorAll+装饰。 */
  const scanTasks = new Map();
  /* r9-perf 软全量门：周期兜底全量扫描（content 2.5s/translate 4s）此前
   * 页面静止也每轮全文档查询+逐篇装饰（空闲 5 分钟 content 121 次）。
   * 调用方以 soft=true 标周期兜底；自上次全量执行后无非自有 DOM 变更、
   * 路径未变且未满 30s 上限时跳过（时间型数值最迟 30s 刷新）。显式全量
   * （数据/设置/路由到达）与脏集永不跳，且合并进待跑软任务时将其升级。 */
  let mutGen = 0;
  root.XAM.mutationGen = function () { return mutGen; };
  root.XAM.bumpMutationGen = function () { mutGen++; };
  let scanFrameTs = -1, scanFrameName = ''; // 第三十二轮 D：scanTask 同帧错峰（见 exec 处）
  // 文章列表/编辑页无推文时间线：四路扫描在此页全部停（防 mutation→扫描→写 DOM
  // 自激占满主线程，文章页点不动）。离开文章页后 DOM 变更会重新调度。
  const onArticlesRoute = function () {
    try { return /^\/(compose\/articles|articles)(\/|$)/.test(location.pathname || ''); } catch (e) { return false; }
  };
  const dirtyMemo = typeof WeakMap === 'function' ? new WeakMap() : null;
  /* S1-12 阈值登记表（唯一来源，数值不改只收口）。S1-01/02 白名单（Stone
   * 2026-12-28）：滚动期零撑高装饰、零布局读；行内不撑高者可即时（徽章/
   * 互关/流速/浏览量/译钮），撑高者延后停滚补齐；防饿死例外见下三值。 */
  const TH = root.XAM.THRESHOLDS = {
    scrollEngageMs: 70,      
    scrollRestoreMs: 180,    
    isScrollingWinMs: 400,   
    scanGuardMs: [300, 350, 400], 
    tailMs: [700, 1600],     
    deferSettleMs: 220, deferForceMs: 2500, deferCap: 200, 
    dirtyCap: 600,           
    softFullMaxMs: 30000,    
    tickMaxDeferMs: 3000,    
    ahRevealMs: 1100         
  };
  /* S1-05 选择器登记表（新代码只许引用本表，存量分批迁移）；探针失效只写诊断不崩。 */
  const SEL = root.XAM.SELECTORS = {
    tweet: 'article[data-testid="tweet"]', cell: '[data-testid="cellInnerDiv"]',
    userName: '[data-testid="User-Name"]', userCell: '[data-testid="UserCell"]',
    notification: '[data-testid="notification"]', primaryColumn: '[data-testid="primaryColumn"]',
    sidebar: '[data-testid="sidebarColumn"]', composer: '[data-testid="tweetTextarea_0"]',
    noSidebarRoute: /^\/(i\/account_analytics|i\/jf\/|settings\/|messages|compose\/articles|articles)(\/|$)/,
    notificationsRoute: /^\/notifications(?:\/|$)/
  };
  root.XAM.selectorProbe = function () {
    const miss = [];
    try {
      for (const k of ['primaryColumn']) if (!document.querySelector(SEL[k])) miss.push(k);
      if (SEL.notificationsRoute.test(location.pathname || '') && !document.querySelector(SEL.notification)) miss.push('notification');
    } catch (e) {}
    window.__xamSelectorProbe = { at: Date.now(), miss };
    if (miss.length && typeof console !== 'undefined') console.warn('[X-Helper] selector probe miss:', miss.join(','));
    return miss;
  };
  try { if (/(^|\.)(x|twitter)\.com$/.test(location.hostname)) document.addEventListener('DOMContentLoaded', () => setTimeout(() => root.XAM.selectorProbe(), 3000), { once: true }); } catch (e) {} // 只在 X 页面探，设置页不误报
  /* S1-15 共用垫片唯一一份：onTick800 + ahReveal，各模块只引用。 */
  root.XAM.onTick800 = (fn, ms) => root.XAM.onTick(fn, ms); // onTick 本文件下方注册，调用时恒在
  const ahTimers = typeof WeakMap === 'function' ? new WeakMap() : null;
  root.XAM.ahReveal = function (el) { // 原版 main.js bindAutoHideScrollbars
    if (!el || !el.classList || !ahTimers) return;
    if (!el.classList.contains('xp-scrolling')) el.classList.add('xp-scrolling');
    const prev = ahTimers.get(el);
    if (prev) { prev.until = Date.now() + TH.ahRevealMs; return; }
    const st = { until: Date.now() + TH.ahRevealMs, timer: 0 };
    const arm = () => { st.timer = setTimeout(() => {
      const remain = st.until - Date.now();
      if (remain > 0) { arm(); return; }
      ahTimers.delete(el); el.classList.remove('xp-scrolling');
    }, Math.max(0, st.until - Date.now())); };
    ahTimers.set(el, st); arm();
  };
  /* owned 口径统一；S1-13 类名单一登记表派生三处选择器，新类名只登记一处。 */
  const OWNED_SEL = '[data-xam-owned], [data-xam-ui]';
  const OWNED_CLASSES = root.XAM.OWNED_CLASSES = ['xam-badge','xam-rel','xam-note','xam-heat','xam-ai-btn','xam-a2e-btn','xam-wb-fwd','xam-rank-link','xam-bm-count','xam-md-item','xamfl-badge','xamfl-line','xam-tr-wrap','xam-reply-all-bar'];
  const OWNED_CLASS_SEL = OWNED_CLASSES.map((c) => '.' + c).join(', ') + ', #xam-tt';
  root.XAM.OWNED_ANY_SEL = '[data-xam-owned], [data-xam-ui], ' + OWNED_CLASS_SEL;
  const OWNED_ANY_SEL = OWNED_SEL + ', ' + OWNED_CLASS_SEL;
  root.XAM.isOwnedNode = function (node) {
    if (!node || node.nodeType !== 1) return false;
    try {
      const cl = node.classList;
      for (let i = 0; cl && i < cl.length; i++) if (cl[i].indexOf('xam') === 0) return true;
      if (node.closest && node.closest(OWNED_ANY_SEL)) return true;
    } catch (e) {}
    return false;
  };
  // 整批自有增删→订阅侧跳过（r54a/r54b 同批备忘，五订阅者只算一次）；空批保守放行
  const allOwnedMemo = typeof WeakMap === 'function' ? new WeakMap() : null;
  root.XAM.allOwnedMutations = function (muts) {
    if (!muts || !muts.length) return false;
    if (allOwnedMemo && typeof muts === 'object' && allOwnedMemo.has(muts)) return allOwnedMemo.get(muts);
    let result = true;
    for (const m of muts) {
      if (root.XAM.isOwnedNode(m.target)) continue;
      let changed = 0, allOwn = true;
      for (const list of [m.addedNodes, m.removedNodes]) {
        if (!list) continue;
        for (const n of list) { changed++; if (!root.XAM.isOwnedNode(n)) { allOwn = false; break; } }
        if (!allOwn) break;
      }
      if (!changed || !allOwn) { result = false; break; }
    }
    if (allOwnedMemo && typeof muts === 'object') allOwnedMemo.set(muts, result);
    return result;
  };
  root.XAM.dirtyArticles = function (muts) {
    // round10：同批脏集备忘只算一次（返回同一 Set，消费方只读）
    if (dirtyMemo && muts && typeof muts === 'object') {
      const hit = dirtyMemo.get(muts);
      if (hit) return hit;
    }
    const out = new Set();
    if (onArticlesRoute()) return out; // r38b 路由相关空集不备忘，防同批跨路由复用
    try {
      const seenNode = new Set();
      const visit = (n) => {
        if (!n || n.nodeType !== 1 || seenNode.has(n)) return;
        seenNode.add(n);
        if (n.closest && n.closest(OWNED_SEL)) return;
        const art = n.matches && n.matches('article') ? n : (n.closest ? n.closest('article') : null);
        if (art) out.add(art);
        else if (n.querySelectorAll) n.querySelectorAll('article').forEach((a) => out.add(a));
      };
      for (const m of muts || []) {
        // 增删全自有整条跳过，target 也不脏化防自激
        let changed = 0, allOwn = true;
        for (const list of [m.addedNodes, m.removedNodes]) {
          if (!list) continue;
          for (const n of list) {
            changed++;
            if (!(n && n.nodeType === 1 && n.closest && n.closest(OWNED_SEL))) { allOwn = false; break; }
          }
          if (!allOwn) break;
        }
        if (changed && allOwn) continue;
        visit(m.target);
        if (m.addedNodes) for (const n of m.addedNodes) visit(n);
      }
    } catch (e) {}
    if (dirtyMemo && muts && typeof muts === 'object') dirtyMemo.set(muts, out); // r38b 算完再备忘，异常半成品不毒化后续订阅者
    return out;
  };
  root.XAM.scanTask = function (name, fn, delay, dirty, guard, soft) {
    if (typeof fn !== 'function') return; // 第四十轮 E：非函数任务不登记，防脏集被空任务吞掉
    let t = scanTasks.get(name);
    if (!t) { t = { fn: fn, dirty: new Set(), full: false, timer: null, guard: guard, softOnly: true, lastFullGen: -1, lastFullAt: 0, lastFullPath: '' }; scanTasks.set(name, t); }
    t.fn = fn; if (guard) t.guard = guard;
    if (!(soft === true && dirty == null)) t.softOnly = false; // 显式全量/脏集升级待跑软任务，防合并吞掉真需求
    if (dirty == null) t.full = true;
    else if (!t.full) {
      dirty.forEach((a) => t.dirty.add(a));
      // 守卫长期等待（顶部保护/持续滚动）时脏集囤积已脱离 DOM 的 article
      // 引用只增不减；超限转全量扫描并释放脏集，全量本就覆盖这些节点。
      if (t.dirty.size > TH.dirtyCap) { t.full = true; t.dirty.clear(); }
    }
    if (t.timer) return;
    t.timer = setTimeout(function run() {
      t.timer = null;
      if (onArticlesRoute()) { t.dirty.clear(); t.full = false; t.softOnly = true; return; }
      const wait = t.guard ? t.guard({ full: t.full, dirtySize: t.dirty.size }) : 0; // 守卫可区分脏集/全量：脏集即时装饰对齐原版 rAF 口径，防停滚后批量注入撑高跳动
      if (wait > 0) { t.timer = setTimeout(run, wait); return; }
      let curPath = '';
      try { curPath = location.pathname || ''; } catch (e) {}
      if (t.full && t.softOnly && !t.dirty.size && t.lastFullGen === mutGen &&
          t.lastFullPath === curPath && Date.now() - t.lastFullAt < TH.softFullMaxMs) {
        t.full = false; t.softOnly = true; return; // 无变更软全量跳过，30s 上限保时间型数值刷新
      }
      const arts = t.full ? null : new Set(t.dirty);
      if (t.full) { t.lastFullGen = mutGen; t.lastFullAt = Date.now(); t.lastFullPath = curPath; }
      t.dirty.clear(); t.full = false; t.softOnly = true;
      const exec = () => { try { t.fn(arts); } catch (e) {} };
      if (typeof requestAnimationFrame === 'function') {
        /* 第三十二轮 D：content 脏集装饰写 DOM 后，follower 同帧紧跟
         * 逐条 getBoundingClientRect 会在布局脏时强制同步重排，且两路
         * 长任务叠同一帧。非 content 路与 content 同帧（rAF 时间戳
         * 相同）时顺延一帧：浏览器先完成本帧布局，下一帧 rect 读
         * 干净布局；徽章晚一帧不撑高（名字行内联）。最多顺延 2 帧
         * 防 content 连帧占用时饿死。 */
        const runExec = (ts, tries) => {
          if (name !== 'content' && tries < 2 && typeof ts === 'number' &&
              ts === scanFrameTs && scanFrameName === 'content') {
            requestAnimationFrame((ts2) => runExec(ts2, tries + 1));
            return;
          }
          if (typeof ts === 'number') { scanFrameTs = ts; scanFrameName = name; }
          exec();
        };
        requestAnimationFrame((ts) => runExec(ts, 0));
      } else exec();
    }, (typeof delay === 'number' && isFinite(delay) && delay > 0) ? Math.min(60000, delay) : 0); // 第三十七轮 E：delay 只认有限正数，true/[100] 不冒充、Infinity 不经 setTimeout 溢出变 1ms 忙扫
  };
  root.XAM.storageSet=function(obj,cb){if(typeof cb!=='function')cb=null;/* 第四十轮 E：同 saveSettings 非函数回调门禁 */try{chrome.storage.local.set(obj,function(){const e=chrome.runtime&&chrome.runtime.lastError;if(cb)cb(!e,e?String(e.message||e):'');});}catch(e){if(cb)cb(false,String((e&&e.message)||e));}};
  root.XAM.storageUsage=function(cb){if(typeof cb!=='function')return;try{if(chrome.storage.local.getBytesInUse)chrome.storage.local.getBytesInUse(null,function(n){cb(chrome.runtime.lastError?-1:((typeof n==='number'&&isFinite(n)&&n>=0)?n:-1));});else cb(-1);}catch(e){cb(-1);}}; // 第三十九轮 E：占用只认有限非负数字，'123'/true/-5 不冒充字节数（同 strictNum 口径）；cb 非函数直接返回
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
    'xam_pro_sync_v1', 'xam_pro_quota_v1', 'xam_grok_quota_v1',
    'xam_onboard_spotlight_v1', 'xam_onboard_home_hint_v1', 'xam_onboard_started_v1', 'xam_exposure_advice_v1'
  ];
  // 导出历史里非账号域的部分（全局历史/保险库/活跃账号标记），与账号域拼成完整导出清单
  const EXPORT_EXTRA_KEYS = ['xam_fl_hist', 'xam_fl_dom',     'xam_posts_v1', 'xam_acct_vault_v1', 'xam_active_account_v1', 'xam_onboard_v1', 'xamAuthorNotes', 'xam_acct_copilot_v1']; // 第七轮 B：作者备注随历史备份；第十五轮 C：xam_acct_copilot_v1（按账号模板默认偏好）同入，换机不丢
  const EXPORT_UI_KEYS = ['xam_ui_v1', 'xam_popup_tab', 'xam_autosync_v1', 'xam_xrank_ui_v1', 'xam_mut_autodeep_v1', 'xam_workbench_pos_v1', 'xam_hot_peek_pos_v1']; // round6 面板位置随 UI 偏好导出；S2-14 热点探头位置同入（此前漏导）
  const EXPORT_BASE_KEYS = ['xam_data_v1', 'xam_settings_v1', 'xam_ai_cfg_v1', 'xam_meta_v1'];
  // round10 配额键单一来源：取关配额随历史导出（判断见 options round9 注），
  // options 导出/导入与 background 导入白名单/合并共用本表，不再三处单列。
  const UNFOLLOW_QUOTA_KEY = 'xam_unfollow_quota_v1';
  // 第七轮 B：一次性清理标记随备份旅行，换机导入后不重跑关系库清理/收益
  // 历史清洗（重跑会二次删数据）；标记只认有限正数，归一在 options/background。
  const EXPORT_LOCAL_KEYS = [UNFOLLOW_QUOTA_KEY, 'xam_rel_clean_v2', 'xam_earn_purge_v2'];
  const SWAP_STATE_KEY = 'xam_acct_swap_v1'; // 换仓事务标记：pending/committed/failed，见 background
  const normAcctHandle = (h) => { const s = (typeof h === 'string' ? h : '').trim().replace(/^@+/, '').toLowerCase(); return /^[a-z0-9_]{1,15}$/.test(s) ? s : ''; }; // 第三十轮 E：照原版 benchmarks.normalizeHandle 整串校验——此前 elon@musk 洗成 elonmusk，换仓门控把不同账号判成同一人放行；第三十九轮 E：只认字符串，123/['elon'] 不 String() 洗成假账号（同 options impHandle 第三十三轮口径）
  // round3 安全：服务端状态键（额度/同步/Grok 额度）仍随账号换仓隔离，
  // 但不随备份旅行——crafted 备份不得注入假额度/假已同步展示。
  const SERVER_STATE_KEYS = ['xam_pro_sync_v1', 'xam_pro_quota_v1', 'xam_grok_quota_v1'];
  function exportHistoryKeys() {
    return EXPORT_EXTRA_KEYS.concat(ACCOUNT_SCOPED_KEYS.filter((k) => EXPORT_EXTRA_KEYS.indexOf(k) < 0 && SERVER_STATE_KEYS.indexOf(k) < 0));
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
  root.XAM.storageKeys = {
    ACCOUNT_SCOPED_KEYS: ACCOUNT_SCOPED_KEYS.slice(),
    EXPORT_EXTRA_KEYS: EXPORT_EXTRA_KEYS.slice(),
    EXPORT_UI_KEYS: EXPORT_UI_KEYS.slice(),
    EXPORT_BASE_KEYS: EXPORT_BASE_KEYS.slice(),
    EXPORT_LOCAL_KEYS: EXPORT_LOCAL_KEYS.slice(),
    SERVER_STATE_KEYS: SERVER_STATE_KEYS.slice(),
    UNFOLLOW_QUOTA_KEY: UNFOLLOW_QUOTA_KEY,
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
        if (typeof cb === 'function') cb(gateDecision()); // 第四十轮 E：非函数回调不抛错（同 getSettings）
      });
    } catch (e) { if (typeof cb === 'function') cb(gateDecision()); }
  }
  try {
    chrome.storage.onChanged.addListener(function (ch, area) {
      if (area === 'local' && ch[SWAP_STATE_KEY]) { gateMarker = ch[SWAP_STATE_KEY].newValue || null; gateFlush(); }
    });
  } catch (e) {}
  root.XAM.accountGate = {
    decision: gateDecision,
    isBlocked: function () { return gateDecision().blocked; },
    refresh: gateRefresh,
    whenClear: function (cb, timeoutMs) {
      if (typeof cb !== 'function') return; // 第四十轮 E：非函数等待者不登记计时器
      gateRefresh(function () {
        if (!gateDecision().blocked) { cb(true); return; }
        const w = { cb: cb, timer: setTimeout(function () { gateWaiters.delete(w); cb(false); }, (typeof timeoutMs === 'number' && isFinite(timeoutMs) && timeoutMs > 0) ? Math.min(60000, timeoutMs) : 0) /* 第三十七轮 E：同 scanTask delay 口径 */ };
        gateWaiters.add(w);
      });
    }
  };
  /* 第三十二轮 D 滚动期降级：持续滚 70ms 挂 data-xam-scrolling、停滚 180ms 摘；
   * 暂停自有动画/毛玻璃，阴影不降级（切换闪烁实测）；tick 顺延、长滚 3s 放行。
   * 不变量：engage 须真 scroll 跨度>=50ms/计数>=3/最近 80ms 活动，wheel/touch
   * 只预热 350ms，恢复绝对截止+scrollend 提前，入场/spinner 豁免，写成功才改标志。 */
  const SCROLL_ENGAGE_MS = TH.scrollEngageMs, SCROLL_RESTORE_MS = TH.scrollRestoreMs, TICK_MAX_DEFER_MS = TH.tickMaxDeferMs; // S1-12 阈值表
  let scrollActive = false, scrollDegraded = false, scrollFirstAt = 0, scrollLastAt = 0;
  let scrollSeen = false, scrollCount = 0, scrollRestoreAt = 0, lastScrollTarget = null;
  let scrollLastScrollAt = 0; // 第三十四轮 B：最近真 scroll 时刻（跨度/复查只认它，不认 wheel 预热）
  let scrollNoScrollSince = 0, scrollLastPreheatAt = 0; // 第三十五轮 B：无真 scroll 的预热起算/最近预热（空滚判定跨恢复周期）
  let scrollEngageTimer = null, scrollRestoreTimer = null;
  /* scrollEndHook 在下方 tick 段声明（切片实跑口径）；本段同步执行期间
   * 事件不可能触发，endScrollState 调用时声明早已完成。 */
  /* r54c C 路补漏：.xwb-pub-notice（整屏发布提示，cp-spin 无限转+
   * rg-flight，挂 documentElement 无 owned 标记此前漏暂停）、
   * .hs-flight-actor/.hs-fly-spark（body 级飞行层，内含 broom 无限
   * 动画，WAAPI 位移不受 CSS 暂停影响）一并纳入暂停根。 */
  /* S4-04 令牌真源 --xh-* 一份表（等值零视觉，近似合并另开一轮） */
  const TOKEN_CSS = 'html{--xh-bg:#f7f2ea;--xh-fg:#0f1419;--xh-mute:#7c7369;--xh-line:#eae2d6;--xh-soft:#fffdf9;--xh-blue:#3b82f6;--xh-blue-hover:#2563eb;--xh-warm-bg:#fffcf6;--xh-warm-fg:#24180f;--xh-warm-mute:#6e5b4d;--xh-warm-line:rgba(86,60,34,.18);--xh-warm-accent:#bf5a2a;--xh-radius-control:8px;--xh-radius-card:12px;--xh-radius-panel:16px;--xh-radius-pill:999px;--xh-shadow-panel:0 8px 28px rgba(0,0,0,.18),0 0 0 1px var(--xh-line);--xh-shadow-pop:0 10px 30px rgba(0,0,0,.25);--xh-font-xs:11px;--xh-font-sm:12px;--xh-font-base:13px;--xh-font-lg:15px;--xh-space-1:4px;--xh-space-2:8px;--xh-space-3:12px;--xh-space-4:16px;--xh-duration-fast:.12s;--xh-duration-base:.16s;--xh-ease:cubic-bezier(.2,.8,.2,1);--xh-density:1;--xh-panel-opacity:1;--xh-z-panel:2147483000;--xh-z-toast:2147483500;--xh-z-popover:2147483450;--xh-z-menu:2147483600;--xh-z-tooltip:2147483647;--xh-blue-a08:color-mix(in srgb,var(--xh-blue) 8%,transparent);--xh-blue-a12:color-mix(in srgb,var(--xh-blue) 12%,transparent);--xh-blue-a16:color-mix(in srgb,var(--xh-blue) 16%,transparent);--xh-blue-a24:color-mix(in srgb,var(--xh-blue) 24%,transparent);--xh-blue-a36:color-mix(in srgb,var(--xh-blue) 36%,transparent);--xh-blue-a56:color-mix(in srgb,var(--xh-blue) 56%,transparent)}' +
    'html[data-xam-theme="dark"],html:has(body[data-theme="dark"]){--xh-bg:#16181c;--xh-fg:#e7e9ea;--xh-mute:#8b98a5;--xh-line:#2f3336;--xh-soft:#202327;--xh-warm-bg:#211a14;--xh-warm-fg:#f3e9dc;--xh-warm-mute:#c2ab97;--xh-warm-line:rgba(232,201,168,.18);--xh-warm-accent:#e07a45}' +
    ((typeof location !== 'undefined' && location.protocol === 'chrome-extension:' && /options\.html$/.test(location.pathname)) ? '@media (prefers-color-scheme:dark){:root{--xh-bg:#16181c;--xh-fg:#e7e9ea;--xh-mute:#8b98a5;--xh-line:#2f3336;--xh-soft:#202327}}' : '');
  root.XAM.tokensCss = TOKEN_CSS;
  const SCROLL_PAUSE_ROOTS = '.xwb-root,.xf-root,#xam-rv-root,.xwb-metric-notice,.xwb-hotpeek-wrap,.xwb-tip-layer,#xam-tt,.xgpla-stage,.xgpla-hud,[data-xam-owned],.xam-badge,.xam-rel,.xam-note,.xam-heat,.xam-feed-write-btn,.xamfl-badge,.xam-bm-count,.xam-wb-fwd,.xam-tr-wrap,.xam-rank-link,.xwb-pub-notice,.hs-flight-actor,.hs-fly-spark';
  const SCROLL_PERF_CSS = [
    TOKEN_CSS,
    'html{--xam-scroll-anim:running;--xam-scroll-backdrop:blur(14px) saturate(1.4)}',
    'html[data-xam-scrolling="1"]{--xam-scroll-anim:paused;--xam-scroll-backdrop:none;--xam-scroll-backdrop-off:none}' /* 阴影不降级：固定面板阴影是静态栅格、合成层廉价，降小/恢复切换必闪（Stone 2026-12-26 实测） */,
    'html[data-xam-scrolling="1"] :is(' + SCROLL_PAUSE_ROOTS + '),',
    'html[data-xam-scrolling="1"] :is(' + SCROLL_PAUSE_ROOTS + ') *,',
    'html[data-xam-scrolling="1"] :is(' + SCROLL_PAUSE_ROOTS + ') *::before,',
    'html[data-xam-scrolling="1"] :is(' + SCROLL_PAUSE_ROOTS + ') *::after{animation-play-state:paused!important}',
    /* 第三十三轮 B 豁免：入场动画（冻在 opacity:0 会让滚动中打开的
     * 弹窗/peek/tooltip 不可见）与 spinner/同步指示（冻住像挂死）
     * 保持 running。选择器带 #xam-rv-root 抬特异性压过暂停规则
     * （:is 取最高参数），且排在暂停规则之后。 */
    'html[data-xam-scrolling="1"] :is(#xam-rv-root,.xwb-root,.xf-root,[data-xam-owned],.xwb-pub-notice) :is(.xexp-mask,.xexp-modal,.xwb-ob-backdrop,.ob-backdrop,.xwb-ob-modal,.ob-modal,.xwb-celeb-modal,.celeb-modal,.xwb-hotpeek,.xf-quote,.xf-spin,.xwb-break-spin,.xam-rv-scan-copy i,.rg-cast-spin,.cp-spin,.xwb-sync-st.st-busy i,.xwb-radar-dial,.is-syncing svg,.spinning svg,.xwb-gq-refresh.is-busy,.xf-panel,.xf-mute-menu,.xwb-break-modal,.xwb-hotpeek-menu,.rg-modal.is-entering,.xwb-reading-stage,.xwb-row-enter,.xwb-break-card,.xwb-analysis-hist,.xwb-skel,.xwb-ins-spell,.xwb-ins-loading,.peek-rise,.rg-cards.is-revealing .rg-card,.xf-bench-ref.spinning,.xwb-trend-card.is-loading .xwb-ins-refresh svg,.xgai-scan-bar,.rg-flight[data-phase="done"],.rg-flight[data-phase="done"] .rg-flight-actor,.rg-flight[data-phase="done"] .rg-flight-shout,.rg-flight[data-phase="done"] .rg-flight-drop,.rg-flight[data-phase="done"] .rg-flight-puff,.rg-flight[data-phase="done"] .ws-frame,.rg-flight[data-phase="sent"] .rg-flight-halo,.rg-flight[data-phase="sent"] .work-spirit),',
    'html[data-xam-scrolling="1"] :is(#xam-rv-root .xam-rv-overlay,#xam-rv-root .exp-backdrop,#xam-rv-root .xam-rv-peek,#xam-rv-root .xam-rv-modal,#xam-tt,.xwb-metric-notice,.xwb-spot-tip,#xam-art-panel,.xam-result-card){animation-play-state:running!important} /* S4-12 入场豁免登记：冻住不可见 */',
    /* 第三十六轮 B：伪元素 spinner 单独豁免 */
    'html[data-xam-scrolling="1"] :is(#xam-rv-root,.xwb-root,[data-xam-owned]) :is(.xwb-radar-scan)::after,html[data-xam-scrolling="1"] :is(#xam-rv-root,.xwb-pub-notice) .rg-flight[data-phase="done"]::before,html[data-xam-scrolling="1"] :is(#xam-rv-root,.xwb-pub-notice) .rg-flight[data-phase="done"] .ws-frame::before,html[data-xam-scrolling="1"] :is(#xam-rv-root,.xwb-pub-notice) .rg-flight[data-phase="done"] .ws-frame::after{animation-play-state:running!important}', /* r38b done 飞行有限动画（含伪元素）豁免：pub-notice 入暂停根后 shout 冻 opacity:0、actor 冻屏外，JS 3.4s 移除不等动画；sending/waiting 无限 halo 仍暂停 */
    'html[data-xam-scrolling="1"] :is(.xwb-tip-layer,.xexp-mask,.xwb-ob-backdrop,.ob-backdrop,#xam-tt,#xam-rv-root .xam-rv-overlay,#xam-rv-root .exp-backdrop,.xgpla-hud){-webkit-backdrop-filter:none!important;backdrop-filter:none!important}',
    /* 第三十三轮 B：transition:none 只为关 box-shadow 过渡，还原
     * minicard 的 transform 与 tip 的淡入过渡（原值照抄各自 CSS）；
     * embedded 形态本无阴影，滚动期不许被降级规则加上。 */
    'html[data-xam-scrolling="1"] .xwb-root .xwb-minicard{transition:transform 85ms ease-out!important}',
    'html[data-xam-scrolling="1"] .xwb-root .xwb-tip-layer{transition:opacity .14s ease,transform .14s ease!important}',
    /* r54c：.xgpla-spirit drop-shadow(0 6px 14px) 随 actor left/top
     * 跳动逐帧重绘（丘比特滚动期正是边滚边跳），滚动期停 filter。 */
    'html[data-xam-scrolling="1"] :is(.xf-peek,.xf-portrait .xf-face-img,.hs-flight-actor,.xam-rank-link path,.xam-rank-link circle,.xgpla-spirit){filter:none!important}'
  ].join('\n');
  function ensureScrollPerfStyle() {
    try {
      if (typeof document === 'undefined' || !document.documentElement || !document.createElement) return;
      const old = document.getElementById && document.getElementById('xam-scroll-perf');
      if (old) { if (old.textContent !== SCROLL_PERF_CSS) old.textContent = SCROLL_PERF_CSS; return; } // 旧版残留样式同步新口径
      const st = document.createElement('style');
      st.id = 'xam-scroll-perf';
      st.setAttribute('data-xam-owned', '1');
      st.textContent = SCROLL_PERF_CSS;
      document.documentElement.appendChild(st);
    } catch (e) {}
  }
  function setScrollDegraded(on) {
    if (scrollDegraded === on) return;
    try {
      const de = typeof document !== 'undefined' && document.documentElement;
      if (!de) return; // 写不成不改标志，下轮 engage/restore 重试
      if (on) { ensureScrollPerfStyle(); de.setAttribute('data-xam-scrolling', '1'); }
      else de.removeAttribute('data-xam-scrolling');
      scrollDegraded = on;
    } catch (e) {}
  }
  function endScrollState() {
    if (scrollEngageTimer) { clearTimeout(scrollEngageTimer); scrollEngageTimer = null; }
    if (scrollRestoreTimer) { clearTimeout(scrollRestoreTimer); scrollRestoreTimer = null; }
    const was = scrollActive;
    scrollActive = false; scrollSeen = false; scrollCount = 0; lastScrollTarget = null; scrollLastScrollAt = 0;
    setScrollDegraded(false);
    if (was && scrollEndHook) { try { scrollEndHook(); } catch (e) {} }
  }
  function scheduleScrollRestore() {
    if (scrollRestoreTimer) return;
    const wait = Math.max(0, scrollRestoreAt - Date.now());
    scrollRestoreTimer = setTimeout(function () {
      scrollRestoreTimer = null;
      if (scrollActive && Date.now() < scrollRestoreAt) { scheduleScrollRestore(); return; } // 截止被活动推后：按剩余重排，精确到截止
      endScrollState();
    }, wait);
  }
  function scheduleScrollEngage(delay) {
    if (scrollEngageTimer || scrollDegraded) return;
    scrollEngageTimer = setTimeout(function () {
      scrollEngageTimer = null;
      if (!scrollActive || scrollDegraded) return;
      const now = Date.now();
      if (scrollCount >= 3 && scrollLastScrollAt - scrollFirstAt >= 50 && now - scrollLastScrollAt <= 80) { // 跨度只认真 scroll（wheel 预热不算，第三十四轮 B）；稀疏跳间隔 >120ms 已重置计数
        setScrollDegraded(true);
        if (scrollDegraded) return;
      }
      // 第三十四轮 B：只有近期真 scroll 才复查——wheel-only 边界空滚
      // 此前 40ms 空转触发定时器；停查后下一个 scroll 重新武装（见下）。
      if (scrollSeen && now - scrollLastScrollAt <= 80) scheduleScrollEngage(40);
    }, delay);
  }
  const SCROLL_OWNED_SEL = '[data-xam-owned],[data-xam-ui],#xam-rv-root,#xam-tt,[id^="xam-"],[data-xam-xrank-root],.xwb-ob-backdrop,.ob-backdrop,textarea,input,select,[contenteditable]:not([contenteditable="false"])';
  function scrollEventIgnored(e) {
    if (!e) return false;
    if (e.type === 'wheel' && (e.ctrlKey || !e.deltaY)) return true; // 缩放/横向/零位移 wheel 不算纵滚（真横滚容器有 scroll 事件兜底）
    if (e.type === 'touchmove' && e.touches && e.touches.length > 1) return true; // 捏合缩放
    const t = e.target;
    if (t && t.closest && t !== document.body && t !== document.documentElement) { try { if (t.closest(SCROLL_OWNED_SEL)) return true; } catch (err) {} } // 自有面板/编辑区内滚动不降级全局
    return false;
  }
  function onScrollActivity(e) {
    if (e && e.isTrusted === false) return; // 合成 scroll/wheel 不降级（同各模块顶部保护口径）
    if (scrollEventIgnored(e)) return;
    const now = Date.now();
    const isScrollEv = !!(e && e.type === 'scroll');
    // 第三十五轮 B：wheel/touchmove 预热 350ms 仍无真 scroll 即边界空滚
    // （滚到底/弹窗锁滚/非滚动区拖拽），停预热不续 isScrolling 与恢复
    // 截止；记忆跨恢复周期防每轮重新预热，停顿 >600ms 或真 scroll 重置。
    if (!isScrollEv && !scrollSeen) {
      if (!scrollNoScrollSince || now - scrollLastPreheatAt > 600) scrollNoScrollSince = now;
      scrollLastPreheatAt = now;
      if (now - scrollNoScrollSince > 350) return;
    }
    if (!scrollActive) {
      scrollActive = true;
      scrollFirstAt = 0;
      scrollSeen = false; scrollCount = 0; scrollLastScrollAt = 0;
      scheduleScrollEngage(SCROLL_ENGAGE_MS);
    }
    if (isScrollEv) {
      scrollNoScrollSince = 0; scrollLastPreheatAt = 0; // 真 scroll 到达，空滚判定重置
      // 第三十四轮 B：突发跨度从首个真 scroll 起算，间隔 >120ms 的
      // 稀疏跳重置计数（170ms 一跳的阅读式滚动不闪降级）。
      if (!scrollSeen || now - scrollLastScrollAt > 120) { scrollFirstAt = now; scrollCount = 0; }
      scrollSeen = true; scrollCount++; lastScrollTarget = e.target || null;
      scrollLastScrollAt = now;
      scheduleScrollEngage(SCROLL_ENGAGE_MS); // engage 已停查（预热期）时由真 scroll 重新武装
    }
    // 第三十四轮 B：降级期 wheel/touchmove 空滚不推后恢复（滚到底继续
    // 空滚不再永冻动画）；未降级时仍预热 isScrolling/tick 顺延。
    if (!scrollDegraded || isScrollEv) {
      scrollLastAt = now;
      scrollRestoreAt = now + SCROLL_RESTORE_MS;
      scheduleScrollRestore();
    }
  }
  root.XAM.isScrolling = function () {
    return scrollActive && Date.now() - scrollLastAt < TH.isScrollingWinMs;
  };
  root.XAM.scrollPerfCss = SCROLL_PERF_CSS;
  try {
    if (typeof window !== 'undefined' && root.addEventListener) {
      root.addEventListener('scroll', onScrollActivity, { capture: true, passive: true });
      root.addEventListener('wheel', onScrollActivity, { capture: true, passive: true });
      root.addEventListener('touchmove', onScrollActivity, { capture: true, passive: true });
      root.addEventListener('scrollend', function (e) {
        if (e && e.isTrusted === false) return;
        if (!scrollActive || scrollEventIgnored(e)) return;
        if (lastScrollTarget && e.target && e.target !== lastScrollTarget) return; // 别的容器结束不缩短主滚动恢复
        // 惯性滚动结束信号：恢复截止提前至 +80ms 并重排已挂定时器
        const at = Date.now() + 80;
        if (at < scrollRestoreAt) {
          scrollRestoreAt = at;
          if (scrollRestoreTimer) { clearTimeout(scrollRestoreTimer); scrollRestoreTimer = null; }
          scheduleScrollRestore();
        }
      }, { capture: true, passive: true });
      root.addEventListener('pagehide', function () { endScrollState(); }, { passive: true }); // bfcache 冻页不带降级回来
    }
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState !== 'visible') endScrollState();
        else { scrollNoScrollSince = 0; scrollLastPreheatAt = 0; ensureScrollPerfStyle(); } // 回可见重新预热，不带旧空滚判定
      });
      document.addEventListener('DOMContentLoaded', ensureScrollPerfStyle);
    }
  } catch (e) {}
  ensureScrollPerfStyle();
  /* 0.1.30 第十一轮 B：常驻唤醒合并单 800ms tick。原版 main.js:3847-3870
   * 只有一个 800ms 路由/面板轮询（+30s 自动同步 :9616、整分钟刷新 :9609），
   * 咱们此前十余个常驻 interval 各自唤醒约 9-10 次/秒。现全部常驻任务登记
   * 到本分发器：单一 800ms interval 分发，到期才跑；due 以 +=ms 累进，
   * 周期>=800 的任务平均周期不变（单次抖动 <800ms），周期<800 的任务
   * （700ms syncEntry）落到 800ms 网格（+14%）。页面不可见时整表不跑，
   * 回可见时 everyVisible 任务立即补一轮（原语义），onTick 任务最迟
   * 下一 tick（<=800ms）补跑。返回取消函数。 */
  const tickTasks=new Set();let tickTimer=null;
  let tickDeferredSince=0, scrollEndHook=null;
  const tickDispatch=function(){
    if(typeof document!=='undefined'&&document.visibilityState!=='visible')return;
    const now=Date.now();
    /* 第三十二轮 D：滚动期顺延常驻 tick（applyVisibility/syncEntry/
     * detectSelf 等每轮 rect/getComputedStyle 强制布局正撞滚动帧）；
     * 停滚由 scrollEndHook 立即补跑，连续滚动超上限放行一轮防饿死，
     * 放行后重新计时（长滚期间约 1/4 频率）。到期任务 due 不动，
     * 补跑时落后整周期只补一轮（原口径）。 */
    if(root.XAM&&root.XAM.isScrolling&&root.XAM.isScrolling()){
      if(!tickDeferredSince)tickDeferredSince=now;
      if(now-tickDeferredSince<TICK_MAX_DEFER_MS)return;
      tickDeferredSince=now;
    }else tickDeferredSince=0;
    tickTasks.forEach(function(t){
      if(now<t.due)return;
      t.due+=t.ms;if(t.due<=now)t.due=now+t.ms; /* 落后整周期以上只补一轮，不连发追赶 */
      try{t.fn();}catch(e){}
    });
  };
  if(typeof document!=='undefined'&&document.addEventListener)document.addEventListener('visibilitychange',function(){
    if(typeof document!=='undefined'&&document.visibilityState!=='visible')return;
    const now=Date.now();
    tickTasks.forEach(function(t){if(t.onVisible){t.due=now+t.ms;try{t.fn();}catch(e){}}});
  });
  const tickRegister=function(fn,ms,onVisible){
    if(typeof fn!=='function')return function(){};/* 第四十轮 E：非函数不挂间隔/监听反复抛错 */
    const iv=(typeof ms==='number'&&isFinite(ms)&&ms>=100)?Math.min(60000,ms):1000; /* 第三十七轮 E：间隔只认有限数且下限 100ms，true/0/Infinity 不洗成 1ms 忙轮询 */
    const t={fn:fn,ms:iv,due:Date.now()+iv,onVisible:!!onVisible};
    tickTasks.add(t);
    if(!tickTimer)tickTimer=setInterval(tickDispatch,800);
    return function(){tickTasks.delete(t);if(!tickTasks.size&&tickTimer){clearInterval(tickTimer);tickTimer=null;}};
  };
  root.XAM.onTick=function(fn,ms){return tickRegister(fn,ms,false);};
  root.XAM.everyVisible=function(fn,ms){return tickRegister(fn,ms,true);};
  scrollEndHook=function(){tickDeferredSince=0;tickDispatch();};
  const claimTimers=new Map();
  root.XAM.releaseClaim=function(key,rid){const tk=String(key)+'|'+String(rid||'');const iv=claimTimers.get(tk);if(iv){clearInterval(iv);claimTimers.delete(tk);}try{chrome.runtime.sendMessage({type:'xam_claim_release',key:String(key),rid:String(rid||'')},function(){void(chrome.runtime&&chrome.runtime.lastError);});}catch(e){}};
  root.XAM.claim=function(key,ttlMs,cb){const rid=Math.random().toString(36).slice(2)+Date.now().toString(36);const ttl=Math.min(300000,Math.max(5000,(typeof ttlMs==='number'&&isFinite(ttlMs)&&ttlMs>0)?ttlMs:90000)); /* 第三十七轮 E：ttl 只认有限正数，[60000]/true 不冒充（同 background claim strictNumBg 入盘口径） */try{chrome.runtime.sendMessage({type:'xam_claim',key:String(key),rid:rid,ttl:ttl},function(r){void(chrome.runtime&&chrome.runtime.lastError);const ok=!!(r&&r.ok);if(ok){const tk=String(key)+'|'+rid;const iv=setInterval(function(){try{chrome.runtime.sendMessage({type:'xam_claim_renew',key:String(key),rid:rid,ttl:ttl},function(rr){void(chrome.runtime&&chrome.runtime.lastError);if(!(rr&&rr.ok)){clearInterval(iv);claimTimers.delete(tk);}});}catch(e){clearInterval(iv);claimTimers.delete(tk);}},Math.max(5000,Math.floor(ttl/3)));claimTimers.set(tk,iv);}if(typeof cb==='function')cb(ok,rid);});}catch(e){if(typeof cb==='function')cb(false,rid);}}; // 第四十轮 E：claim 非函数回调不抛错
})();
