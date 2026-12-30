# 决策日志

## D001 删减路线取代纯重建（2026-12-29 Stone 定）
- 决策：旧版 1.9.284 完整复制到新目录 X-Helper-legacy 为底，版本号降 0.0.1，先规范文件与代码命名（清竞品留痕、测试命名科学化），再删 B 类、切 E 类增量；重建版 0.0.2 已于 2026-12-29 经 Stone 确认彻底删除、永不恢复，不移植。
- 理由：审计显示工作台等核心为自有外壳加商店版增量混合，纯重建把自有部分一并推倒，UI 反复不合格；删减保留自有版式与手感，合规靠删干净切干净。
- 备选项：继续纯重建（已否决）；旧版原样上架（审计 NO-GO，否决）。
- 可逆：是，旧源原样保留。

## D002 整块删除清单（2026-12-29 Stone 拍板）
- 分享数据与海报整块去掉；P0 整组整删不重写：帖子追踪、通知人物卡/父帖/老帖升温、帖子深度解读、限流检测、作者洞察/主页洞察、粉丝洞察外壳、收益商店版子模块（analytics-range/follower-trend-core/payout-history）、更新提示与签名/QR 增量（update-*/xct-signer/qr-core，QR 无明确许可实现整删）；微博转发整块去掉。
- 保留：巡检飞行特效（未点名，等下一批）、收益 AGPL/自有核、限流自查 shadowban 网站联动（与 visibility 面板无关）、follower-lens、复制文案/预填分享。
- 备选项：clean-room 重写各组（Stone 拍板整删，否决）；QR 补 Nayuki MIT 署名保留（文件明示照搬商店版增量，整删更干净）。
- 存量 storage 旧键（xam_deep_read_v1:* 等）未写主动清理名单，避免保留字面量；键表已移除，后续如需清理另行安排。

## D003 删减版独立扩展 ID（2026-12-29 Stone 拍板）
- 决策：删减版生成全新密钥对，manifest key 换新，扩展 ID 为 `bgincdfbjfnkpgchbdllhpekfhnkhnlo`，与旧版 `aiedklibigkgfochfbjeoiphnanemfhg` 独立共存。私钥存仓库外（workspace/.secrets/，权限 600，不进 git、备份排除 *.pem 与 *secret*）。
- 理由：完整复制带旧 key 导致 ID 相同，加载删减版顶替旧版入口，无法新旧对比。
- 备选项：同 ID 顶替旧版（设置数据继承、避免重复注入；Stone 否决）；独立 ID 共存（设置数据与旧版不互通、双开重复注入，对比时只开一个；Stone 选此）。
- 可逆：是，换回旧 key 即恢复同 ID（数据随 ID 走）。

## D004 涨粉趋势自有重写恢复（2026-12-29 Stone 拍板）
- 决策：涨粉趋势卡恢复，位置在数据页今日实时双卡正下方（旧版原位）；功能与交互按旧版规格逐项对齐（五档分段 今天/7天/30天/90天/1年、区间净增与环比、折线/面积图、悬浮点定位线+圆点+预览气泡跟随切换移出消失、折叠、空状态带立即同步），代码结构与文案自有重写，不搬回已删 B 文件 follower-trend-core。
- 数据：只用保留的自有记录 followDaily + recentFollows 每日关注/取关计数（含蓝V分项），汇总分桶在 WorkbenchCore.fanTrendSummary；缺失日期不补零，覆盖天数如实标注。
- 备选项：保持删除（Stone 否决）；搬回旧文件（审计 B 类，否决）。
- 与旧版差距如实记录：今日档为当日汇总单点（无日内实时轨迹曲线与当日涨粉贡献帖子列表，因对应数据管线随粉丝洞察外壳删除）；其余规格对齐。

## D005 断连刷新提示条保留（2026-12-29 Stone 定）
- 决策：扩展重新加载/更新后旧 content script 断连时的页面提示（src/content.js ctxReloadCard：刷新重连说明、刷新前保存草稿提醒、刷新按钮、幂等只提示一次）为保留功能，后续 E 类切除不得误删。
- 验证：tests/context-reload-banner.test.js 存在性回归。

## D006 涨粉趋势两项差距补齐（2026-12-29 Stone 拍板「需要」）
- 决策：补齐 D004 记录的两项差距——今天档日内实时轨迹曲线、悬浮气泡「当日涨粉贡献帖子」列表。功能规格对齐旧版（采样密度、轨迹抽稀24点、贡献帖判定 follows>0/同id去重/Top3/排序、气泡字段），代码与文案自有实现，不搬 B 类表达。
- 采集：概览同步落盘时采样当日累计新增/取关与总粉丝到 meta.fanSamples（中性命名，纯本地零额外请求）；跨日/满4分钟/跨小时/变化且满30秒追加，否则变化只更新末点；保留3天、上限192点。存量 followerTrace 点一并读入。
- 诚实口径：无日内快照时标注「暂无日内快照，同步一次后开始记录」并保留当日汇总单点；只有1点时标注点数；不补零点不插值。贡献帖按发布日与单帖新增关注统计，气泡注明不代表全部涨粉都来自该帖。
- 备选项：保持差距（Stone 否决）；搬回旧管线（审计 B 类，否决）。

## D007 指标气泡图标自绘替换（2026-12-29 Stone 定）
- 决策：粉丝变化等指标悬浮气泡右上角的蓝色团子/图表图标（metricSpiritSvg，views/earnings 两变体共用商店版团子素材）整换自绘 SVG：圆角渐变徽章（工作台蓝→绿）+ 白色趋势线/柱（views）或金币（earnings）+ 小星芒；viewBox/尺寸/位置不变，CSS 动效类同步改名（ms-badge/ms-spark，删 ms-eyes）。
- 覆盖：全仓同款仅此一处函数，metricDetailHtml 全部调用方（views 15 处、earnings 12 处）自动同换；小精灵本体（ai-sprite）不在本项范围。

## D008 指标气泡徽章高对比重绘（2026-12-29 Stone 反馈「黑底黑图标」）
- 根因：D007 徽章用 linearGradient defs 且多处气泡同名 id，填充引用失效，深色气泡上只剩暗轮廓。
- 决策：徽章改奶油亮底（#fff6e0）+ 金边（#ffb300）实心填充，禁用渐变/url 引用；views 蓝趋势线+绿柱、earnings 蓝趋势线+金币、橙星芒，深/浅底均高对比；位置尺寸 40x36 不变，27 处调用方同换。
- 验证：本地渲染深/浅两种气泡截图自检；tests/fan-trend-intraday.test.js 断言亮底金边且徽章片段无渐变。

## D009 注册密钥模块由 Muse 接手（2026-12-29 Stone 定）
- 决策：XH1 离线 Ed25519 验签机制不变（payload 档位 monthly/quarterly/annual/lifetime，lifetime exp=null 终身），签发密钥对全新生成：私钥存仓库外 Muse 保管处（600 权限，不进 git、不进备份），新公钥写入 src/license-core.js 内置验签处。
- 后果：旧公钥签发的注册码全部失效；Stone 本人新注册码已重新签发（最高档 lifetime 终身），码原文只经对话转达，不入任何文件/日志/commit。
- 备选项：取回旧私钥续用（Stone 定不取，否决）；双公钥兼容旧码（旧码本就只有作者自用，无兼容必要，否决）。
- 验证：新码验签通过、篡改码拒绝、非内置钥签名拒绝。

## D010 今日发布本地归档补缺（2026-12-29 Stone 反馈今日发布为 0）
- 根因：今日发布只认内容同步库（contentPageQuery 累积库）；新 ID 全新存储无内容查询模板，立即同步只能重放概览，内容库为空故恒 0。文章标题回填还会刷空库 updatedAt，冒充内容已同步。
- 决策：内容库优先，本地本人归档（archiveHitPosts 按本人 handle 过滤）补今日缺口，按 id 去重、本地日历日归属；来源行如实标注「本地归档补充 · 内容未同步」。文章标题回填保留内容库原 updatedAt，不冒充内容同步。
- 备选项：构造 contentPageQuery 请求（变量形态未知、属新请求面，否决）；保持 0 等进分析「内容」页捕获模板（Stone 已反馈不同步，否决）。
- 边界：归档只含本机已捕获的本人帖，未捕获的今日帖仍需进一次 X 数据分析「内容」页捕获模板后由立即同步全量回填。

## D012 帖子深度解读自有重写恢复（2026-12-29 Stone 拍板）
- 决策：现有功能都保留、删掉的整组逐个自有重写恢复，先深度解读再作者洞察；本批只做深度解读。功能与旧版规格逐项对齐（正文下胶囊入口与翻译同列、模态面板源帖卡/一句洞察/四分支/文字解读、引用来源悬浮预览跳原帖、重新解读、解读历史搜索/类型筛选/分页、长图导出/复制、AI 写一篇填框或复制），代码结构与文案自有（src/post-deep-read.js + .css，图标自绘），不搬 B 类代码/文案/素材；分享海报/微博转发不恢复。
- 门控：AI 解读与草稿免费（BYOK 走 background xam_ai 三引擎，未配置诚实报错给去配置入口，绝不自动发送）；长图导出与解读历史 Pro。monetization-config 恢复 post-deep-read（limited），功能计数 30→31。
- 数据：历史落 chrome.storage.local 的 xam_deep_read_v1:<当前账号>，上限 200 条/账号 + 字节预算淘汰；该前缀自 DEAD_KEY_PREFIXES 移除（活键不清扫），xam_post_tracking: 保留死前缀。
- 与旧版差距如实记录：入口由旧版菜单项改为正文下胶囊（本批规格）；AI 写一篇不带写作分身/风格模板选择与长图附件（分享组不恢复），草稿只填框/复制；历史入口在解读面板内（旧版在工作台）。
- 备选项：保持删除（Stone 否决）；搬回旧文件（审计 B 类，否决）。

## D011 删减残留清理与来源门禁（2026-12-29 Stone 定继续第二步）
- 决策：i18n 已删功能孤儿词条 111 键三语同步删除、孤儿上限收紧为 0；断连横幅标题接回 Stone 截图文案「请刷新页面，重新连接 X助手」。
- 披露文案（LISTING/README/privacy/listing-assets）已删功能表述整段移除，权限理由与现 manifest 对齐（无 alarms、无版本检查、WAR 6 条、content_scripts 段2/段3 为 33/8 文件）。
- 存量死键启动清扫：DEAD_KEYS/DEAD_KEY_PREFIXES 补已删功能 8 键/前缀，SW 启动即 sweepDeadKeys 一次，幂等不误删现行键。
- 来源门禁 tools/source-gate.js 接入测试：运行时与对外文案竞品留痕 0，仅 AGPL 署名与 ZH_BRAND 品牌防御映射放行；历史记录文件不扫（审计链保留）。
- 备选项：孤儿词条保留待 E 类切除后一并清（词典继续膨胀且与已删功能绑定，否决）；门禁扫历史记录文件（会逼删改名对照与审计链，否决）。

## D013 作者洞察（含主页洞察）自有重写恢复（2026-12-29 Stone 拍板）
- 决策：删掉的整组逐个自有重写恢复，深度解读（D012）之后做作者洞察。功能与旧版规格逐项对齐（信息流作者悬浮入口点开作者面板：资料头、当前帖破圈/收藏比/热度指数、账号底细四格、AI 拆解与按角度写回复、加入对标库、私有备注；主页资料下方虚线框面板：近 30 天表现、发布时段、内容分布、近期热门/最新发布/与我相关、收起记忆），代码结构与文案自有（src/creator-insight.js + .css，图标自绘），不搬 B 类代码/文案/素材；分享海报/微博转发不恢复。
- 门控：与旧版一致——底细四格/加入对标库/备注/发布时段/内容分布为 Pro，AI 拆解与「与我相关」免费（BYOK 走 background xam_ai，未配置诚实报错给去配置入口，绝不自动发送）；monetization-config 旧版无本组条目，故不新增条目、功能计数保持 31。
- 数据：帖子经对标同通道（users/show、UserByScreenName、UserTweets/user_timeline）拉 40 条样本本地计算近 30 天表现，内存缓存 5 分钟/12 账号不落盘；底细经 inject 既有 AboutAccountQuery nonce 通道按需拉取，本机缓存 xamAuthorAboutCache 24 小时/200 条；备注 xamAuthorNotes 500 条/120 字；AI 结果内存缓存 30 分钟。拿不到的字段标「暂无法判断」不编造。
- 与旧版差距如实记录：悬浮入口由旧版作者卡展开槽改为作者名旁悬停图标点开模态面板（作者卡组未恢复）；本人简介无本地缓存时「与我相关」只用本人近期帖（本地无样本时点开才拉本人帖作依据）；标题不做服务端翻译富集，用帖子原文；样本为 40 条拉取窗口，条数如实标注。
- 备选项：保持删除（Stone 否决）；搬回旧文件（审计 B 类，否决）。

## D014 E 类切除第一批 · workbench 批（2026-12-29 Stone 拍板现有功能全保留）
- 决策：只切/重写商店版表达段，功能/位置/悬浮/点击不变，自有段不动；不升版、不 push，commit 后同步 Stone 电脑 load-this-folder 哈希回读。
- 本批已切（workbench.js）：①精选技能封面精确同哈希图片 data URI 整删，换自绘 SVG（长文章页+段落线+星芒，纯色填充），入口与免费徽标保留，workbench.js 无内嵌位图；②hero 精灵气泡五句原文换自有三语文案轮换（起稿指令映射与气泡节奏不变；文案源头 ai-sprite-core 的 QUOTES/HERO_SPIRIT_THOUGHTS/揉脸文案不在本批三文件范围，列残留随小精灵批切）；③面板显示方式 MODE_SVGS 两卡自绘重构（同 viewBox/类名/布局语义，几何与图表形态自有）；④揉脸弹簧整表自有参数（刚度/阻尼/钳制/橡皮筋/阈值/松手速度/收敛判据），拖拽/回弹/旋转手感同等；⑤发布飞行喊话自有动效参数（时长 3400→3200ms、入场/喘气/汗滴/气团/喊话关键帧与尺寸），最小化↔展开过渡自有参数（过冲/阻尼/采样 40→36 帧/时长 500·440→480·425ms/交叉淡化/轮廓阴影/按压回弹）。
- 本批已切（workbench-core.js）：爆款共性 topTraits 三语文案自有重写（阈值/维度/顺序不变）；热点趋势 buildTrendPrompt 提示词自有重写（JSON 契约/长度口径不变）及样本/速率/加速段注释清理；parseCompactMetricCount 结构重写（单位表驱动，解析口径逐值不变）；精灵菜单 spiritMenuPosition/clampFloatingPosRB 结构重写（gap/侧别/钳制口径不变）。
- 本批已切（workbench.css）：左侧拖动手柄、参考说明条、选题媒体画廊/长文徽标/pager/chip、数据提醒气泡与 peek 动效、Grok 额度条、图片悬浮预览、指标详情悬浮窗、分身选择器菜单、最小化过渡轮廓/按压回弹、技能封面 art 铺满规则——数值自有化（尺寸/间距/圆角/阴影/时长小幅调整），布局与交互不变。
- 注释清理：上述段落相关商店版出处/照搬自述已清；AGPL 署名保留（LICENSE/NOTICE/README 未动）。
- 盘点口径：三文件注释明示照搬/原样/原值/逐值类命中，本批前 workbench-core 25 处、workbench.css 31 处；本批后 core 残 18 处、css 残 21 处、workbench.js 残 54 处（商店版提及 workbench.js 398 处，多为行为对齐注释，随后续按表面分批切）。
- 残留 E 段（下批）：core——蓝V洞察 exposureFindings 与蓝V洞察 AI 建议全套（样本配对/提示词/解析校验）、爆款公式底行 traits 说明段、累计/预估分栏口径段、writing-pack summary 序列化段、visibleHotTweets 过滤口径注释段；css——曝光明细弹窗、曲线悬浮窗、涨跌箭头、0.1.22 原值覆盖层、insight 动效编排、hero 心情系统、work-spirit 姿态帧、设置页逐值段、本期曝光卡、分身素材 cp-media、第三轮 A 区（分析聊天/庆祝/同步骨架/对标 pill/分身包 chip/AI 引擎卡/精选包轮播）、蓝V洞察条、支付徽章、chart-scroll；workbench.js——其余按表面分布的商店版增量段（设置/创作/热点/对标/数据各表面逐段）；ai-sprite-core 气泡/揉脸文案源头与精灵资产随小精灵批。
- 验证：每段后 harness 真执行渲染四页签（数据/创作/热点/对标，创作含技能子屏封面核查）；受影响测试断言改新表达、功能断言保留；全量 node tests/run-all.js 与来源门禁 tools/source-gate.js 结果见本批交付报告。

## D015 E 类切除第一批 · content 批（2026-12-29 Stone 拍板现有功能全保留）
- 决策：只切/重写商店版表达段，功能/位置/悬浮/点击不变，自有段不动；巡检飞行特效（reply-flight）去留未拍板，本批未动；不升版、不 push，commit 后同步 Stone 电脑 load-this-folder 哈希回读。
- 本批已切（src/content.js）：①精灵入口图标 feedSpiritSvg 不再引用 ai-sprite-core 的 FEED_SPIRITS/MASCOT_MINI，content 内自绘（圆角团子+稿纸铅笔/对话气泡/引号卡/星芒棒，24x21 同位、纯色无渐变）；②增速悬浮卡 showHeatTip/heatKind 结构与文案自有重写（势头句/归因标签/来源行/<6 分钟提示/互动率公式与收藏注，先算文本再组装卡片），公式与数据口径、悬浮行为不变，徽章 hover 动效数值自有化；③信息流浏览量补全自有重写（findTweetActionButtons 表驱动、formatFeedViewCount 单位表驱动且逐值等价、徽章图标自绘眼睛牌 21x19），徽章位置与点击开卡不变；④创作悬停菜单 showWriteMenu 条目表组装、菜单/动作悬停/创作钮文案与长 aria 自有重写（参考本文创作/帮我写回复/帮我写引用，去 Copilot 品牌词），模式判定与点击行为不变，菜单 CSS 数值自有化；⑤其余明示段：form 提交识别改标签集合实现、动态速览拖动手柄/页签/页签徽章/热点行/热榜设置弹层 CSS 数值自有化；本批段落行为注释出处引用清理（商店版提及 143→99，照搬自述清零）。
- 残留 E 段（下批）：ai-sprite-core 精灵资产本体（FEED_SPIRITS/actionSpirit/velocitySvg/MASCOT_MINI 等，workbench 引用卡与 reply-review 仍在用，随小精灵批切）；content 其余段外商店版行为注释 99 处所涉段（私密对话/私密页签、RESERVED_X_PATHS、账号识别链、书签文件夹 picker、热榜与动态速览拖拽/贴边、AI 菜单 picker、composer 润色钮等，按表面分批）；workbench 批 D014 残留清单不变。
- 验证：每段后 harness 真执行渲染（精灵四模式 SVG、悬浮卡 payload 数值、浏览量格式化逐值对照旧实现、动作钮 aria 兜底、创作菜单条目与长 aria、动态速览 PANEL_CSS）；受影响测试断言改新表达、功能断言保留；全量 node tests/run-all.js 与来源门禁 tools/source-gate.js 结果见本批交付报告。

## D016 E 类切除第二批 · workbench-core 蓝V洞察 + workbench.css 五段（2026-12-29 Stone 说「继续吧」）
- 决策：只切/重写本组商店版表达段，功能/位置/悬浮/点击不变，自有段不动；content 余下段留下一批；巡检飞行特效未拍板不动，小精灵本体资产未选方向不动（ai-sprite-core 不动），断连提示条保留（D005）；不升版、不 push，commit 后同步 Stone 电脑 load-this-folder 哈希回读。
- 本批已切（workbench-core.js）：①蓝V洞察 exposureFindings 自有重写（转化/形态/触达三类信号，规格/口径/阈值/输出结构一致）；②蓝V洞察 AI 建议全套自有重写（样本配对/同题材对照/方向复核/引文回查/已覆盖与假设例子校验/提示词六段自有表达/解析校验/刷新与渲染复核，JSON 契约、限长、缓存 entry 形状不变，样本 data/signature 与改前逐字一致）；③小段：爆款公式底行 traits 说明段、累计/预估分栏 payoutBarSplit、writing-pack summary 序列化（classifySkillPrompt/classifiedSkill）、visibleHotTweets 过滤口径。
- 本批已切（workbench.css）：曝光明细弹窗、曲线悬浮窗、涨跌箭头、hero 心情系统、蓝V洞察条——数值自有化（尺寸/间距/圆角/阴影/时长小幅调整），布局/悬浮/点击不变。
- 注释清理：上述段落商店版出处/照搬自述已清；AGPL 署名保留。
- 残留 E 段（下批）：core 其余商店版行为注释所涉段（商店版提及 77 处：雷达入池/评分、爆款排序、数据提醒、可读性、趋势、诊断、分身形象、选题预览、技能包其余、时区、热点池与停用词表、创作者画像等）；css——收益柱左列钉住、0.1.22 原值覆盖层、insight 动效编排、work-spirit 姿态帧、设置页逐值段、本期曝光卡、cp-media、第三轮 A 区、支付徽章、chart-scroll（商店版提及 14 处）；workbench.js 其余按表面分布段（398 处）；content 余下段（99 处，私密对话/RESERVED_X_PATHS/账号识别链/书签 picker/热榜拖拽/AI 菜单 picker/composer 润色钮等）；ai-sprite-core 精灵资产本体与气泡/揉脸文案源头随小精灵批。
- 验证：改前金标准 fixture（findings/样本 data+signature/解析/刷新/渲染复核/分栏/序列化/可见帖/爆款公式）改后逐字一致；每段后 harness 真执行（workbench-data-render 与相关渲染/逻辑测试）；新增 tests/e-class-batch2-regression.test.js；全量 node tests/run-all.js 与来源门禁 tools/source-gate.js 结果见本批交付报告。

## D017 E 类切除第三批 · workbench-core 六段 + workbench.css 八段（2026-12-29 Stone 说「继续」）
- 决策：只切/重写本组商店版表达段，功能/位置/悬浮/点击不变，自有段不动；巡检飞行特效未拍板不动，小精灵本体与 ai-sprite-core 不动（work-spirit 姿态帧随小精灵批），断连提示条保留（D005）；不升版、不 push，commit 后同步 Stone 电脑 load-this-folder 哈希回读。
- 本批已切（workbench-core.js）：①相对时间 ago 单位表驱动；②雷达入池/评分 buildRadar（资格判定抽出、计数表钳制、排序键数组逐级定序）；③爆款排序 buildHitPosts（三档排序键表、互动量字段归约、互动率池逐级回退、回复占比循环重组）；④波形 pending 槽 waveSlots；⑤数据提醒 metricAlerts/metricSnapshot/metricCompare（字段规格表、六类事件判定重组）；⑥可读性 sampleText 流水线/spaceChecklist 规整判定/hasUnsupportedExperience 逐句循环；⑦趋势解读 parseTrendReading/trendSnapshot/trendShouldReread（新话题判定抽 hasSharedNewTopic）。阈值/口径/输出结构不变，改前金标准 fixture 改后逐字一致。
- 本批已切（workbench.css）：收益柱左列钉住+chart-scroll、支付徽章、0.1.22 覆盖层（日历贴纸/热点行按钮/趋势卡/查看原帖）、insight 动效编排（光点/轨道/加载数值，精灵飞行与姿态帧未动）、设置页逐值段、本期曝光卡、cp-media、第三轮 A 区（分析聊天/创作台/公式舞台/庆祝/同步骨架/分身菜单/对标 pill/分身包 chip/AI 引擎卡/精选包轮播/整屏历史）及 bmava/pick-ava/patrol-seg/资格条/设置按钮 active/技能样本小段——数值自有化（尺寸/间距/圆角/阴影/时长小幅调整），布局/悬浮/点击/吸附不变。
- 注释清理：上述段落商店版出处/照搬自述已清；AGPL 署名保留。商店版提及 core 77→60、css 14→2（余 hero idle 注释与 work-spirit 姿态帧，随小精灵批）。
- 残留 E 段（下批）：core 其余 60 处（分身形象、选题预览、技能包其余、时区、热点池与停用词表、创作者画像、诊断、区间深链等）；css 余 2 处随小精灵批；workbench.js 其余按表面分布段（398 处）；content 余下段（99 处）；ai-sprite-core 精灵资产本体与气泡/揉脸文案源头随小精灵批。
- 验证：改前金标准 fixture（ago/雷达/爆款三档/波形/数据提醒/可读性/趋势）改后逐字一致；新增 tests/e-class-batch3-regression.test.js；harness 真执行 workbench-data-render 0 错误；全量 node tests/run-all.js 与来源门禁 tools/source-gate.js 结果见本批交付报告。

## D018 通知页去掉深度解读胶囊（2026-12-29 Stone 定）
- 决策：通知页（/notifications 及子路径）不注入「深度解读」胶囊，翻译胶囊保留；时间线、帖子详情与长文视图保留胶囊。路由判定抽纯函数 capsuleRouteAllowed（post-deep-read 纯逻辑核，可直测），scan 切到排除路由时清掉已注入胶囊；原排除路由（分析/私信/文章编辑与列表等）口径不变。
- 验证：tests/post-deep-read.test.js 新增路由回归（通知页无胶囊、时间线/详情有胶囊、原排除不变、翻译路由未动）；全量与来源门禁见交付报告；单独 commit，同步 Stone 电脑 load-this-folder 哈希回读。

## D019 E 类切除第四批 · core 八段 + workbench.js 三组（2026-12-29 Stone 说「继续」）
- 决策：只切/重写本组商店版表达段，功能/位置/悬浮/点击不变，自有段不动；巡检飞行特效未拍板不动，小精灵本体与 ai-sprite-core 不动，css 余 2 处随小精灵批，断连提示条保留（D005），通知页无深度解读胶囊保持（D018）；不升版、不 push，commit 后同步 Stone 电脑 load-this-folder 哈希回读。
- 本批已切（workbench-core.js）：①时区搜索 matchTimezones（英文搜索面表 TZ_EN_SEARCH 抽出、偏移搜索面/子序列/单词命中拆独立函数，搜索面拼串顺序与归一口径不变）；②区间深链 parsePeriod（分段解析替整正则，合法/非法/空时间 undefined 口径不变）；③面板路由 panelRouteAllowed+tabBadge（静态路由 some 判定、本主页签判定重组）；④限流闸门 rateGateUntil（raiseGate 钳制收口，429/剩余额度/脏 reset 口径不变）；⑤热点池判定 hasCurrentHotItems（谓词逐项判定）；⑥诊断报告 buildDiagnosticReport 的 reporting/deliveryFailures 组装（先建主体再附段，键序与脱敏不变）；⑦整词分词 tokenizeWordsRaw 与 ngram 分词注释/循环组织、探头停用表注释。阈值/口径/输出结构不变，改前金标准 fixture 改后逐字一致。
- 本批已切（workbench.js，设置表面与头部/页脚最低风险组）：①头部 helpers——区间分隔符表 RANGE_SEPS、原帖链接 radarPostUrl 函数化、巡检钮 aria 文案表 REPLY_ARIA、exactCount 函数化、涨跌箭头 CHANGE_ARROW 自绘几何（同 viewBox/描边/色值/aria/金额口径，下降翻转不变）、IC.log 图标自绘（同尺寸描边）；②页脚同步提示——setSyncText 明细组装、showSyncNote/showFlash 时长口径（warn 4000ms/成功 1800ms）与 isArticleOf 注释；③设置页时区选择器——tzBadgeHtml/tzOptionHtml 抽出、tzListHtml/tzPickerHtml 组装重组，渲染 HTML 逐字一致（金标准对照 auto/选中/搜索/空态/自定义区）。
- 注释清理：上述段落商店版出处/照搬自述已清；AGPL 署名保留。商店版提及 core 60→44、workbench.js 398→382（按行计）；content 99、css 2 未动。
- 残留 E 段（下批）：core 其余 44 处（分身形象、选题预览、技能包其余、创作者画像、热点 proof/learn、学习上下文、分身选择器模型等）；workbench.js 其余 382 处按表面分布（创作/热点/对标/数据与设置余段逐段）；content 99 处；ai-sprite-core 精灵资产本体与气泡/揉脸文案源头随小精灵批。
- 验证：改前金标准 fixture（时区/深链/路由/徽章/限流/热点池/诊断/分词/workbench helpers 三语/时区选择器六态）改后逐字一致（仅涨跌箭头路径为自绘几何）；新增 tests/e-class-batch4-regression.test.js（切片真执行 workbench 渲染函数）；harness 真执行 workbench-data-render 0 错误；全量 node tests/run-all.js 与来源门禁 tools/source-gate.js 结果见本批交付报告。

## D020 E 类切除第五批 · core 尾组 + workbench 数据组（2026-12-29 Stone 说「继续下一批」）
- 决策：只切/重写本组商店版表达段，功能/位置/悬浮/点击不变，自有段不动；巡检飞行特效未拍板不动，小精灵本体与 ai-sprite-core 不动，css 余 2 处随小精灵批，断连提示条保留（D005），通知页无深度解读胶囊保持（D018）；不升版、不 push，commit 后同步 Stone 电脑 load-this-folder 哈希回读。
- 本批已切（workbench-core.js 尾组）：①创作者画像 peekProfile 与匹配 matchScoreFor（曝光回退/主导语言抽共用、资格与命中循环重组）；②证明词 proofTerms（均值/1.15 倍/90 天/区分度排序）；③比率 ratioStat 与拆解 breakdownMeta（计数钳制收口、判定表、流速回退档）；④换一条 swapPick（候选池循环、三级降级表）；⑤热点 proof/learn 排序 studioRank（信号加权/半衰期/备注权重/less 隐藏/why 与计分）；⑥学习上下文 studioInterests/learnedLength；⑦分身选择器模型 voicePickerModel（行组装收口）。阈值/口径/输出结构不变，改前金标准 fixture 改后逐字一致。
- 本批已切（workbench.js 数据组）：①占比波形命中区 aria（月日/占比文本抽出、7 天前对比 description）；②单日悬停明细 renderShareDayTip（占比文本统一、对比表/无对比公式/双列排行组装重组）；③按天排行聚合 postsOfDay 循环；④占比条 ratioBarHtml 组装。渲染 HTML 三语金标准逐字一致。
- 注释清理：上述段落商店版出处/照搬自述已清；AGPL 署名保留。商店版提及 core 44→26、workbench.js 382→364（按行计）；content 99、css 2 未动。
- 残留 E 段（下批）：core 其余 26 处（分身形象、选题预览、技能包其余等）；workbench.js 其余 364 处按表面分布（创作/热点/对标/数据余段与设置余段逐段）；content 99 处；ai-sprite-core 精灵资产本体与气泡/揉脸文案源头随小精灵批。
- 验证：改前金标准 fixture 72 键（画像/匹配/证明词/比率/拆解/换一条/proof-learn/学习上下文/选择器/悬停明细与占比条三语/按天聚合）改后逐字一致；新增 tests/e-class-batch5-regression.test.js（切片真执行 workbench 渲染函数）；harness 真执行 workbench-data-render 0 错误；全量 node tests/run-all.js 与来源门禁 tools/source-gate.js 结果见本批交付报告。

## D021 E 类切除第六批 · core 清零 + workbench 热点组（2026-12-29 Stone 说「继续下一批」）
- 决策：只切/重写本组商店版表达段，功能/位置/悬浮/点击不变，自有段不动；巡检飞行特效未拍板不动，小精灵本体与 ai-sprite-core 不动，css 余 2 处随小精灵批，断连提示条保留（D005），通知页无深度解读胶囊保持（D018）；不升版、不 push，commit 后同步 Stone 电脑 load-this-folder 哈希回读。
- 本批已切（workbench-core.js 余段全清）：①分身形象（颜色/形状行表驱动、云朵身形与十形状配件几何自绘，同 viewBox/类名/色值/旧 id 映射）；②选题预览 mediaItemsOf/topicPreview/libPostFields（httpsOnly 收口、循环组装）；③per-card 全套（studioCardId/cleanProfileExtra/normalizeProfile 表驱动、normalizeLibItems/normalizeSkillPack 抽出、少看分账/切卡/写前合并循环重组）；④学习信号 pushSignal/recordSignal/forgetSignal 与资料库 libraryAdd/libraryRemove/dismissHotPost/undismissHotPost/filterDismissedHotPosts；⑤profileText 标签表；⑥写作技能行表+skillRules/skillEquipPreview；⑦导入检查 parseSkillText（方法行表、风险/用途/候选正则抽常量、候选行循环）；⑧技能装配 skillPackInstall/effectiveSkillRules 约束映射表；⑨文章队列 articleDraftUpsert/articleProposal/capStudioPrompt/buildArticlePrompt 段落组装；⑩zip 条目 parseSkillZipEntries。阈值/口径/输出结构/键序不变，改前金标准 fixture 207 键改后逐字一致（分身几何与趋势舞台为自绘预期差异，结构指纹一致）。
- 本批已切（workbench.js 热点组，创作/热点/对标中风险最低一组）：renderTrendCard/renderHot 拆 trendSourceRowHtml/trendStageHtml/hotNoticeText/hotThumbHtml/hotQuotedHtml/hotRowHtml，状态文案表驱动、行组装收口；趋势加载舞台轨道/曲线/星光几何自绘（同类名/动效/精灵飞行未动）。渲染 HTML 三语金标准逐字一致（舞台几何除外）。
- 注释清理：上述段落商店版出处/照搬自述已清；AGPL 署名保留。商店版提及（按行）：core 26→0、workbench.js 364→342；content 99、css 2 未动。
- 残留 E 段（下批）：workbench.js 其余 342 处按表面分布（创作/对标/数据余段与设置余段逐段，含数据组另一份 ins-spell 舞台副本）；content 99 处；ai-sprite-core 精灵资产本体与气泡/揉脸文案源头随小精灵批（css 余 2 处同批）。
- 验证：改前金标准 fixture 207 键（core 十段 + 热点组三语渲染/空态/同步态/状态行）改后逐字一致；新增 tests/e-class-batch6-regression.test.js（core 十段口径 + workbench 切片真执行热点组三语渲染含舞台路径 + core 清零断言）；全量 node tests/run-all.js 与来源门禁 tools/source-gate.js 结果见本批交付报告。

## D022 E 类切除第七批 · workbench 数据组爆款榜 + content AI 菜单 picker（2026-12-29 Stone 说「放行」）
- 决策：只切/重写本组商店版表达段，功能/位置/悬浮/点击不变，自有段不动；巡检飞行特效未拍板不动，小精灵本体与 ai-sprite-core 不动，css 余 2 处随小精灵批，断连提示条保留（D005），通知页无深度解读胶囊保持（D018）；不升版、不 push，commit 后同步 Stone 电脑 load-this-folder 哈希回读。
- 本批已切（workbench.js 数据组，创作/对标/数据余组中风险最低一组）：renderHits 拆 hitFilterBar/formulaCardHtml/formulaStageHtml/hitRowHtml/hitsEmptyHtml，formulaBulletsHtml 图标规则表驱动、formulaStatsLine/engineBadgeHtml 组装重组；类型段图标与公式提炼加载舞台（数据组 ins-spell 副本）几何自绘（同 viewBox/尺寸/描边/类名/动效）。渲染 HTML 三语金标准逐字一致（图标与舞台几何除外）。
- 本批已切（content.js AI 菜单 picker + composer 润色钮组）：外点判定收口 aiMenuOwns、按下隔离选择器与两段处理表驱动、点击委托路由表 AI_CLICK_ROUTES（润色/表情/表情格/重写，AI 钮 toggle 逻辑不变）、键盘导航表 AI_MENU_NAV（方向/Home/End 循环、Enter/repeat、Esc 回焦口径不变）、positionMenu 定位夹取 clampToView 收口。合成事件守卫、350ms outside 宽限、aria-expanded/controls 口径不变，金标准行为 fixture 逐项一致。
- 注释清理：上述段落商店版出处/照搬自述已清；AGPL 署名保留。商店版提及（按行）：workbench.js 342→316、content 99→83；css 2 未动。
- 残留 E 段（下批）：workbench.js 其余 316 处按表面分布（创作/对标/数据余段与设置余段逐段）；content 83 处（私密对话/书签 picker/热榜拖拽/账号识别链等）；ai-sprite-core 精灵资产本体与气泡/揉脸文案源头随小精灵批（css 余 2 处同批）。
- 验证：改前金标准 fixture 35 键（爆款榜七态三语/要点/底行/徽章/picker 键盘与外点/定位五例）改后逐字一致（仅类型图标与舞台几何为自绘预期差异）；新增 tests/e-class-batch7-regression.test.js（切片真执行两段渲染/注入路径）；全量 node tests/run-all.js 与来源门禁 tools/source-gate.js 结果见本批交付报告。

## D023 E 类切除第八批 · workbench 对标详情组 + content 书签 picker（2026-12-29 Stone 说「继续下一批」）
- 决策：只切/重写本组商店版表达段，功能/位置/悬浮/点击不变，自有段不动；巡检飞行特效未拍板不动，小精灵本体与 ai-sprite-core 不动，css 余 2 处随小精灵批，断连提示条保留（D005），通知页无深度解读胶囊保持（D018）；不升版、不 push，commit 后同步 Stone 电脑 load-this-folder 哈希回读。
- 本批已切（workbench.js 对标组，创作/对标余组中风险最低一组）：bmSyncBarHtml 状态四态表驱动；renderBench 详情段拆 bmUpdAgoText/bmTrendSvg/bmStatsHtml/bmRangeSegHtml/bmCardEditorHtml/bmDetailHeadHtml/bmProfileHtml/bmPerfHtml/bmLookRowHtml/bmStyleHintHtml/bmFormulaHtml/bmToolsHtml/bmStyleCardHtml/bmTopListHtml，近14天趋势折线几何自绘（同 viewBox/描边/14 点）。渲染 HTML 三语金标准逐字一致（趋势几何除外）。对标列表段留下一批。
- 本批已切（content.js 书签 picker 组）：bkEnsure 监听表驱动（保活/排关成对、输入框热键隔离）、bkPosition 离屏判定与 clampTo 夹取收口、bkRender 头部四态表与文件夹项组装（丝带图标自绘几何，同 viewBox）、bkScheduleHide 焦点/悬停守卫注释自有、bkErrToast 错误分型表、bkOnClick 真实点击守卫注释自有、bkOnKey 键盘导航表（方向/Home/End 循环、Enter/Space 同点击路、IME/合成/repeat 守卫不变）。行为金标准逐项一致（丝带几何除外）。
- 注释清理：上述段落商店版出处/照搬自述已清；AGPL 署名保留。商店版提及（按行）：workbench.js 316→298、content 83→71；css 2 未动。
- 残留 E 段（下批）：workbench.js 其余 298 处按表面分布（创作/对标列表/数据余段与设置余段逐段）；content 71 处（私密对话/热榜拖拽/账号识别链等）；ai-sprite-core 精灵资产本体与气泡/揉脸文案源头随小精灵批（css 余 2 处同批）。
- 验证：改前金标准 fixture 20 键（对标详情七态三语/同步条三态/书签三态/定位三例/键盘导航/点击移入移出/合成守卫）改后逐字一致（仅趋势折线与丝带图标为自绘预期差异，归一化后 0 差异）；新增 tests/e-class-batch8-regression.test.js（切片真执行两段渲染/注入路径）；全量 node tests/run-all.js 与来源门禁 tools/source-gate.js 结果见本批交付报告。

## D024 E 类切除第九批 · workbench 对标列表组 + content 私密对话组（2026-12-29 Stone 说「继续下一批」）
- 决策：只切/重写本组商店版表达段，功能/位置/悬浮/点击不变，自有段不动；巡检飞行特效未拍板不动，小精灵本体与 ai-sprite-core 不动，css 余 2 处随小精灵批，断连提示条保留（D005），通知页无深度解读胶囊保持（D018）；不升版、不 push，commit 后同步 Stone 电脑 load-this-folder 哈希回读。
- 本批已切（workbench.js 对标列表段，第八批留下的）：renderBench 列表段拆 bmDrawerHtml（候选/预设抽屉卡片组装）、bmPresetPanelHtml（官方精选包轮播面板）、bmImportPanelHtml（导入预览/勾选）、bmSharePanelHtml（分享勾选/附带风格卡）、bmListHtml（分身行列表与空态，行徽章五档表驱动）；推荐抽屉 chevron 自绘几何（同 viewBox 12/描边 1.8）。渲染 HTML 三语金标准逐字一致（chevron 几何除外，归一化后 0 差异）。
- 本批已切（content.js 私密对话组）：发送方门抽纯函数 grokSenderOk（只认本扩展顶层帧/设置页/background）、转私密通道资格 grokPrivateEligible（后台任务/有流式进度不转）、失败载荷 grokPrivateFailPayload（reason/stage/step 分型、unavailable→private_unavailable、timeout 预热、abort 取消口径不变）；nativeDraft 账号双核与 90s deadline 不变。行为金标准逐项一致。
- 注释清理：上述段落商店版出处/照搬自述已清；AGPL 署名保留。商店版提及（按行）：workbench.js 298→283、content 71→66；css 2、core 0 未动。
- 残留 E 段（下批）：workbench.js 其余 283 处按表面分布（创作/数据余段与设置余段逐段）；content 66 处（热榜拖拽/账号识别链/路由收浮层等）；ai-sprite-core 精灵资产本体与气泡/揉脸文案源头随小精灵批（css 余 2 处同批）。
- 验证：改前金标准 fixture 43 键（对标列表十态三语/私密对话十三场景）改后逐字一致（仅 chevron 自绘几何为预期差异，归一化后 0 差异）；新增 tests/e-class-batch9-regression.test.js（切片真执行两段渲染/注入路径）；全量 node tests/run-all.js 与来源门禁 tools/source-gate.js 结果见本批交付报告。

## D025 E 类切除第十批 · workbench 创作「作品」屏组 + content 热榜拖拽组（2026-12-29 Stone 说「继续下一批」）
- 决策：只切/重写本组商店版表达段，功能/位置/悬浮/点击不变，自有段不动；巡检飞行特效未拍板不动，小精灵本体与 ai-sprite-core 不动，css 余 2 处随小精灵批，断连提示条保留（D005），通知页无深度解读胶囊保持（D018）；不升版、不 push，commit 后同步 Stone 电脑 load-this-folder 哈希回读。
- 本批已切（workbench.js 创作余组风险最低一组，作品屏）：renderStudio 作品屏段拆 learnKindLabel/learnTimeText/learnDateTimeText/studioWeekHtml/learnDaySecHtml/learnToggleHtml/learnResetHtml/learnHistoryHtml/learnDayHtml/libBtnsHtml/topicMediaHtml/topicCardHtml/libRowHtml/studioListHtml/studioWorksHtml，信号标签与条目按钮表驱动、周历类名与两卡组装收口。渲染 HTML 三语金标准逐字一致（无自绘几何差异；周历按钮既有标记形态原样保留）。技能屏/写作偏好屏/分身选择器/头部留下一批。
- 本批已切（content.js 热榜拖拽/拉伸/贴边组）：纯判定抽 rankPointerStartOk/rankResizeDims/rankClickOk/rankKeyOk/rankEscAction，installRankResize/installRankDrag/bindRankGlobal/ensureRank 点击与键盘守卫改走纯判定，snapEdgeAt 双表候选。行为金标准逐项一致（四向拉伸夹取、第二指不抢、blur/无按键收尾、3px 阈值、贴边、Esc 分层、外点）。动态速览面板拖拽/拉伸组留下一批。
- 注释清理：上述段落商店版出处/照搬自述已清；AGPL 署名保留。商店版提及（按行）：workbench.js 283→269、content 66→50；css 2、core 0 未动。
- 残留 E 段（下批）：workbench.js 其余 269 处按表面分布（创作技能/偏好屏与分身选择器、数据/设置余段等逐段）；content 50 处（账号识别链/路由收浮层/面板拖拽/RESERVED_X_PATHS 等）；ai-sprite-core 精灵资产本体与气泡/揉脸文案源头随小精灵批（css 余 2 处同批）。
- 验证：改前金标准 fixture 31 键（作品屏九态三语/热榜拉伸拖拽贴边全局四场景）改后逐字一致；新增 tests/e-class-batch10-regression.test.js（切片真执行两段渲染/注入路径）；全量 node tests/run-all.js 与来源门禁 tools/source-gate.js 结果见本批交付报告。

## D026 E 类切除第十一批 · workbench 创作技能/偏好屏与分身选择器 + content 动态速览面板拖拽组（2026-12-29 Stone 放行）
- 决策：只切/重写本组商店版表达段，功能/位置/悬浮/点击不变，自有段不动；巡检飞行特效未拍板不动，小精灵本体与 ai-sprite-core 不动，css 余 2 处随小精灵批，断连提示条保留（D005），通知页无深度解读胶囊保持（D018）；不升版、不 push，commit 后同步 Stone 电脑 load-this-folder 哈希回读。
- 本批已切（workbench.js 创作技能屏/写作偏好屏/分身选择器组，风险最低一组）：renderStudio 三屏组装拆 studioSkillChipsHtml/voiceRowHtml/voiceMenuHtml/studioHeadHtml（三屏导航表驱动）/studioProfileHtml/skillPreviewHtml/studioSkillsHtml/studioProfileFullHtml。渲染 HTML 三语金标准逐字一致（无自绘几何差异）。
- 本批已切（content.js 动态速览面板拖拽/拉伸/贴边悬停组）：纯判定抽 panelPointerStartOk/panelDragMoved/panelResizeDims/panelHoverExpandOk 与手柄方向键位移表 GRIP_KEY_DELTAS，installDrag/installResize/bind 改走纯判定。行为金标准逐项一致（3px 阈值、起拖收卡、第二指不抢、pointercancel 恢复、blur 收尾、四向拉伸夹取与收起守卫、悬停展开/移开收起/外点收回）。
- 注释清理：上述段落商店版出处/照搬自述已清；AGPL 署名保留。商店版提及（按行）：workbench.js 269→241、content 50→41；css 2、core 0 未动。
- 残留 E 段（下批）：workbench.js 其余 241 处按表面分布（数据/设置余段等逐段）；content 41 处（账号识别链/路由收浮层/RESERVED_X_PATHS 等）；ai-sprite-core 精灵资产本体与气泡/揉脸文案源头随小精灵批（css 余 2 处同批）。
- 验证：改前金标准 fixture 19 键（技能/偏好/预览/busy/裸态/停用包六态三语 + 面板拖拽拉伸贴边行为日志）改后逐字一致；新增 tests/e-class-batch11-regression.test.js（切片真执行两段渲染/注入路径）；全量 node tests/run-all.js 与来源门禁 tools/source-gate.js 结果见本批交付报告。

## D027 对标默认预设只放站长本人（2026-12-29 Stone 定）
- 决策：PRESET_CREATORS 只留 @lostindream 一条（名字「顽石」，赛道 growth，简介中性自有文案，不编粉丝数、头像不编造 URL 加入后拉取回填）；原 14 位预设创作者全部去掉。冷启动自动装载（addPresetTrack null）只装他自己。
- 版式：推荐抽屉只剩一张预设卡；官方精选包轮播只渲染有成员的赛道卡（空赛道不出 0/0 空卡），空赛道抽屉不显「一键加入本赛道」死按钮；赛道表 PRESET_TRACKS 保留，供存量账号分组筛选与 track 校验。
- 存量数据：已装载旧预设的账号不擅自删除，只改默认、新装生效；如需迁移清理另行请示 Stone（选项：保持不动 / 一键移除旧预设但保留有风格卡与已存帖者 / 全清旧预设），本批不执行。
- 验证：新增 tests/preset-single-creator.test.js（预设仅一人/冷启动/存量保留/抽屉与精选包渲染）；受影响断言更新（benchmarks-voice、audit-earnings-hot-bench、core-regression-update-rate-limit、text-core-workbench-core-benchmarks-core）；全量与来源门禁见交付报告；单独 commit，不升版、不 push，同步 load-this-folder 哈希回读。

## D028 对标分组自设置（2026-12-29 Stone 定）
- 决策：用户可新建/重命名/删除对标分组，可把对标账号移入/移出分组；默认兜底「全部/未分组」+ 既有赛道分组保留；删组不删账号，组内账号回未分组。
- 数据：分组表 benchState.groups[{id,name,createdAt}]（上限 30、名长 24、重名拒绝）与账号 entry.groupId 随账号域键 xam_benchmarks_v1 整包持久化，切号换仓/重启不丢；ensureState 归一脏分组与悬空归属，mergeBenchUnion 并集合并分组。存量无 groups 字段兜底空表，旧账号默认未分组。
- UI：入口在对标页签分组段（全部/赛道/未分组/自设组 chips + ＋新建分组），当前自设组下显重命名/删除管理行（删组两段确认、明示账号保留），编辑行内联输入 Enter 保存/Esc 取消；每行账号带移组下拉（未分组+各组），在自设组内添加账号自动归入该组。三语文案 L3 补齐，样式沿分组 chip 设计语言。
- 验证：新增 tests/benchmark-groups.test.js（建组/改名/删组/移账号/持久化往返/脏数据归一/UI 切片真执行）；第九批沙箱补分组桩；全量与来源门禁见交付报告；单独 commit，不升版、不 push，同步 load-this-folder 哈希回读。

## D029 一键移除旧预设、保留风格卡（2026-12-29 Stone 拍板）
- 决策：对标页工具行下方加一键入口（仅存量有旧预设时显示，无则整段隐藏不留死按钮），两段确认——第一段展开明示将移除的 handle 名单、保留的风格卡张数/已存帖条数、自加账号与 @lostindream 不动、分组本身保留；第二段执行后入口消失，闪现真实计数反馈（移除几个/保留风格卡几张/已存帖几条）。
- 范围：只认原 14 预设 handle（op7418/dotey/oran_ge/Vista8/levelsio/marc_louvion/tdinh_me/gregisenberg/benchmarkdemo/EXM7777/bentossell/karpathy/swyx/rowancheung，大小写不敏感，LEGACY_PRESET_HANDLES 单一名单）；用户自加账号与 @lostindream 永不在内。
- 保留方案（取舍）：账号行移出 list，整包快照进 benchState.archivedPresets 归档（随 xam_benchmarks_v1 账号域整包持久化、mergeBenchUnion 并集合并），风格卡与已存帖不真删。对标页归档区（details 折叠）可直接查看每张风格卡原文与已存帖条数，点「恢复账号」或手动重新添加同 handle 均自动回填风格卡/已存帖/资料并清墓碑。备选项否决：真删账号连卡带帖（违背保留要求）；账号行留库只打隐藏标记（同步/计数/分身选择全链路都要认标记，悬空面大）；风格卡单独抽成无主卡库（与帖样本脱钩，恢复时对不上账号）。代价如实记录：归档只在本机（Pro 云同步小范围口径不变，不含归档）、分享分身包不含归档（恢复后可分享）。
- 分组与防复活：被移账号分组归属随行清掉（归档条目 groupId 恒空），自设分组本身保留、自加账号归属不动；写墓碑防旧页签并集复活，候选推荐同步撤下并记 dismissed 防再推荐（显式恢复清墓碑与 dismissed）；当前分身/详情/分享勾选指向被移账号时同步收尾（分身切回自己）。归档与在库互斥：并存时 ensureState 把卡帖并回在库账号再撤归档，不丢卡不丢帖。
- 验证：新增 tests/legacy-preset-removal.test.js（名单口径/预览计数/移除范围/分组清理/卡帖保留/零副作用/恢复回填/脏归档归一/入口三语与两段确认/无预设隐藏/执行后归档区/接线样式）；三语文案走 L3（同 D028），i18n orphan 0；全量与来源门禁见交付报告；单独 commit，不升版、不 push，同步 Stone 电脑 load-this-folder 哈希回读。

## D030 断连顶部提示条自有重写恢复（2026-12-29 Stone 反馈不提醒了）
- 根因：顶部胶囊提示条原在旧版 update-peek.js（showRefreshToast），触发靠 workbench 1.2s 路由巡检 checkContextInvalidated 判定 chrome.runtime.id 消失。删减第一批整组删「更新提示」时连带删了该模块与主动判定，D005 当时只核到 content.js 底部 AI 断连卡（ctxReloadCard，仅 AI 调用失败时触发），误判提示条保留。Stone 重新加载扩展后切 X 标签不再提醒，易忘刷新。
- 修复：新增自有模块 src/context-reload-banner.js（不恢复更新提示/签名/QR），manifest 第二组内容脚本在 content.js 前接线。启动记 hadRuntimeId，1.2s 轮询 + visibilitychange 切回 + window focus 三路判定 runtime.id 消失，断连即顶部居中胶囊条（同步图标/请刷新页面，重新连接 X助手/刷新前请先保存草稿/刷新页面/×，三语、深浅底、不自动消失）。同一页面只提示一次，点关闭本页闩锁不再弹，新标签页各自提示；刷新按钮 location.reload()，合成点击不触发。底部 AI 断连卡保留不动。
- 验证：tests/context-reload-banner.test.js 补真执行用例（模拟 runtime.id 消失→切标签弹条→文案→不重复→关闭闩锁）；全量与来源门禁见交付报告；单独 commit，不升版、不 push，同步 load-this-folder 哈希回读。

## D031 E 类切除第十二批 · workbench 庆祝/新手引导组 + content 路由收浮层/发布定位组（2026-12-29 Stone 放行）
- 决策：只切/重写本组商店版表达段，功能/位置/悬浮/点击不变，自有段不动；巡检飞行特效未拍板不动，小精灵本体与 ai-sprite-core 不动，css 余 2 处随小精灵批，断连提示条（顶部胶囊 + 底部 AI 断连卡）保留，通知页无深度解读胶囊保持（D018）；预设只留 lostindream（D027）、分组自设置（D028）、一键移除旧预设（D029）保持；不升版、不 push，commit 后同步 Stone 电脑 load-this-folder 哈希回读。
- 本批已切（workbench.js 下一表面组，庆祝/新手引导渲染组）：celebAvaHtml/celebFirstHtml（首步六项清单与开通态切换）、personaChipHtml/celebTrustHtml（第二步 chips 与信任行）、onboardStepRows/onboardMissingRows 行表与 onboardStepHtml/onboardCompactHtml/onboardSyncNoteText/onboardPersonaChipsHtml（三步引导/紧凑缺失步/间隔回退）。渲染 HTML 三语金标准逐字一致（无自绘几何差异）。
- 本批已切（content.js 余组风险最低一组，路由收浮层/发布定位组）：ROUTE_LAYER_CLOSERS 表驱动、dropRouteCard 卡片收除收口、routePathChanged 纯判定、revealTargetOf 片段解析纯函数与 REVEAL_ABANDON_EVENTS 表。行为金标准逐项一致（收层顺序、带动作卡删纯复制卡留、同路径去重、伪造源/错 nonce 拒绝、定位命中滚动高亮/未命中轮询）。
- 注释清理：上述段落商店版出处/照搬自述已清；AGPL 署名保留。商店版提及（按行）：workbench.js 241→229、content 41→35；css 2、core 0 未动。
- 残留 E 段（下批）：workbench.js 其余 229 处按表面分布（数据/设置余段等逐段）；content 35 处（账号识别链/RESERVED_X_PATHS/全局守卫等）；ai-sprite-core 精灵资产本体与气泡/揉脸文案源头随小精灵批（css 余 2 处同批）。
- 验证：改前金标准 fixture 45 键（庆祝两步/引导多态三语 + 路由收层/消息/发布定位行为日志）改后逐字一致；新增 tests/e-class-batch12-regression.test.js（切片真执行两段渲染/注入路径）；全量 node tests/run-all.js 与来源门禁 tools/source-gate.js 结果见本批交付报告。

## D032 E 类切除第十三批（加大批）· 三轨并行 + 账号栏关注数补齐（2026-12-29 Stone 定「加大每批，并行推进」）
- 决策：单批三轨并行（独立 worktree 隔离、文件不重叠），只切/重写商店版表达段，功能/位置/悬浮/点击/数据口径不变，自有段不动；巡检飞行特效未拍板不动，小精灵本体与 ai-sprite-* 不动，css 余 2 处随小精灵批，断连提示条保留（D005/D030），通知页无深度解读胶囊保持（D018），预设/分组/一键移除旧预设保持（D027–D029）；不升版、不 push，commit 后同步 Stone 电脑 load-this-folder 哈希回读。
- 轨A workbench.js 数据余段三组（提及 229→181）：曝光明细弹窗组、蓝V洞察/收益资格组、数据页主屏 renderMe 组自有重组；曝光曲线 expCubicPath 控制点自绘（中点 50%→42%/58%，renderLiveCards 小曲线共用），金标准 271 键 240 逐字一致、31 键仅几何差异归一化 0 差异。
- 轨B content.js 余段（提及 35→0 清零）：账号识别链拆分、RESERVED_X_PATHS 派生 RESERVED、书签 picker/面板/热榜全局守卫纯判定抽取、boot 路由 routeSyncKind、真实点击守卫 realClickOnly 收口；金标准 15 组逐字一致。
- 轨C reply-review.js + reply-review-core.js（提及 50+38→7+0）：core 表驱动与判定收口全清，reply-review 守卫收口（syntheticEvent/escKeyOk）、AI_CALL_SPECS、ensureRoot 绑定表；金标准 170 键逐项一致。残留 7 处：飞行特效 2 处（声明/actor，Stone 未拍板冻结）+ 耳机姿态精灵 1 处随特效、renderModal 焦点保留段 1 处、单帖巡检/节点解析/丘比特舞台段头 3 处留待专批。
- 追加（Stone 截图反馈）：蓝V粉丝悬浮 vfTip 明细加第三行「关注」exactCount(following)，与总粉丝 folTip 同口径（安全整数 0..1e10 才显、无数据不显空行）。
- following 数据链根因：只有一条被动通道（inject 本人完整用户节点→content updateUsers→PROFILE_KEY 快照→hydrate），无粉丝总数那样的多环补取，且 DOM 环被粉丝缺失门控；删减版新 ID 存储为空、首页/分析页本人节点多为瘦身 viewer 无 friends_count，故长期 null（Stone 截图总粉丝/蓝V在场、关注行缺席）；另 earnings-ui saveProfile 白名单不含 following，概览同步落快照会洗掉存量值。字段名无误、采集入口未被删。
- 数据链修复（复用现有通道、无新请求面）：earnings-sync-core parseOverview 从与 followers 同一节点提取 following（防串号受限搜索、缺失/畸形返回 null 不编数）；earnings-ui 落快照与 meta、saveProfile 白名单保留 following；workbench hydrate 后仍缺时 meta（handle 校验）→本人主页/悬浮卡 DOM 精确数（缩写不认）补齐并落快照，1.5s/4s/10s 重试，粉丝在场也跑。概览同步一次后两悬浮第三行出「关注」精确数。
- 提及总数：src 801→637（单批 -164；workbench 181、content 0、reply-review 7、reply-review-core 0、css 2、core 0）。
- 验证：新增 tests/e-class-batch13a/b/c-regression.test.js 三文件；README GEN 段再生（补 batch12+13 三文件入树）；全量 node tests/run-all.js 与来源门禁 tools/source-gate.js 结果见交付报告。

## D033 E 类切除第十四批（加大批）· 四轨并行（2026-12-29 Stone 定继续加大批）
- 决策：单批四轨并行（独立 worktree 隔离、文件不重叠），只切/重写商店版表达段，功能/位置/悬浮/点击/数据口径不变，自有段不动；小精灵全部文件不动（方向待 Stone 选），reply-flight 与 reply-review 飞行特效段冻结（去留未拍板），workbench.css 余 2 处随小精灵批，断连提示条保留、通知页无深度解读胶囊保持、预设/分组/一键移除旧预设保持（D027–D029）、第十三批关注数链不回退；不升版、不 push，commit 后同步 Stone 电脑 load-this-folder 哈希回读。
- 轨A workbench.js（提及 181→121）：设置/会员/巡检组、数据气泡/提醒组、图库/诊断组自有重组；金标准 720 键 708 逐字一致。附带修复改前真 bug：巡检弹窗组装拼接符被注释吞掉致 innerHTML 截断、后半弹窗求值丢弃不可用，本批组装收口后整弹窗恢复渲染（12 键差异全由此起，新输出以旧截断输出为逐字前缀）。
- 轨B benchmarks-core/benchmarks-ui/exposure-core/tooltip-core（提及 80→0 全清）：表驱动与判定收口；金标准 198 键逐字一致；D027–D029 对标行为真执行回归保持。
- 轨C 收益簇七文件 earnings-sync-core/dashboard-core/ui/jetfuel-core/core/tap/tz（提及 55→0 全清）：解析/计算/落盘组装收口；金标准 84 键逐字一致；following 提取/落快照/白名单保留逻辑原样，不曝光收益数字口径不变。
- 轨D AI/注入/后台簇十一文件 ai-brain-core/inject/background/x-rank/tip/settings/follower-lens/grok-client/translate/options/insight-core（提及 92→0 全清）：守卫收口与表驱动；金标准 50 键逐字一致；AI 免费 BYOK、绝不自动发送、合成事件守卫、nonce 校验行为保持。
- 提及总数：src 637→350（单批 -287；workbench 121、ai-sprite-front 137+ai-sprite-core 53+ai-sprite-front.css 7+ai-sprite.js 3 随小精灵批、reply-review 7、其余散点 22）。
- 验证：新增 tests/e-class-batch14a/b/c/d-regression.test.js 四文件；README GEN 段再生；全量 node tests/run-all.js 与来源门禁 tools/source-gate.js 结果见交付报告。

## D034 E 类切除第十五批（加大批）· 两轨并行清非小精灵残留（2026-12-29 Stone 定先修其他地方、小精灵放最后）
- 决策：单批两轨并行（独立 worktree 隔离、文件不重叠），只切/重写商店版表达段，功能/位置/悬浮/点击/数据口径不变，自有段不动；小精灵全部文件不动（Stone 定放最后重设计），reply-flight 与 reply-review 飞行特效/耳机姿态精灵段冻结（去留未拍板），workbench.css 余 2 处随小精灵批，断连提示条保留、通知页无深度解读胶囊保持、预设/分组/一键移除旧预设保持（D027–D029）、第十三批关注数链与第十四批巡检弹窗截断修复不回退；不升版、不 push，commit 后同步 Stone 电脑 load-this-folder 哈希回读，传输包同步后删除（Stone 已授权）。
- 轨A workbench.js（提及 121→53）：壳层组、创作动作组、对标动作/公式组自有重组（组装收口、表驱动、纯判定抽取）；金标准 267 键逐字一致 0 差异。残留 53 处：bind() 事件分发组约 20、hotPeek 精灵 peek 组 13、分析弹窗焦点/键盘 4、热点雷达采集 5、迷你卡收益 pill 3、hero 精灵 3 与解读精灵飞行/趋势动效/精灵菜单 portal/hero 揉脸注册各 1（精灵相关随小精灵批）、账号名 title 1。
- 轨B 小文件簇（提及 26→3）：reply-review.js 非飞行 4 处、reply-review.css 5、draft-photo-core 3、archive-collect 3、popup 2、hover-intent 2、text-core/mutual/bridge-core/app-ready 各 1 全清；popup 更新说明行改自有文案，i18n en/ja 词典同步换键；金标准 78 键差异 6 键全为预期（更新说明 1 行、CSS 4 条规则数值自有化、焦点恢复键 harness 切片误取已用基线对照补验逐字一致）。残留 3 处全为冻结段：批量回复飞行动画声明、耳机姿态精灵、批量飞行 actor。
- 提及总数：src 350→259（单批 -91；ai-sprite-front 137+ai-sprite-core 53+ai-sprite-front.css 7+ai-sprite.js 3 小精灵批、workbench 53、reply-review 3 冻结、workbench.css 2、reply-flight 1）。
- 验证：新增 tests/e-class-batch15a/b-regression.test.js 两文件；README GEN 段再生；全量 node tests/run-all.js 与来源门禁 tools/source-gate.js 结果见交付报告。

## D035 E 类切除第十六批（小精灵批，加大批）· 五款皮肤系统 + 小精灵整切（2026-12-29 Stone 定小狐换 B 版后继续，追加兜帽坏笑共五款）
- 决策：三轨并行（独立 worktree 隔离、文件不重叠）。皮肤五款：灵笔小狐 B 版（默认 fox）、小机器人·原版（robot，薄荷绿备用，Stone 定后期完全满意后再去掉）、小机器人·蓝版（robot-v2）、小雪人（snowman）、兜帽坏笑（hooded，排最后）；小丑未重做完不接入不占位。设置键 aiSpriteSkin 五值白名单、存量缺失/非法回 fox，全局键不按账号分账。巡检飞行行为原样、形象跟随皮肤，reply-review 冻结 3 处与 reply-flight 1 处不动。断连提示条、通知页无深度解读胶囊、预设/分组/一键移除、关注数链、巡检弹窗完整渲染不回退；不升版、不 push，commit 后同步 Stone 电脑 load-this-folder 哈希回读，传输包同步后删除。
- 轨A ai-sprite-core.js（提及 53→0）：五款分层 SVG 内嵌注册表（加皮肤只加一条），新 API SKINS/DEFAULT_SKIN/normalizeSkin/getSkin/setSkin/skinSvg；12 变体表驱动派生（main/mini/pro/proMini/casting/proud/dizzy/thinking/scholar/velocity 三档，删层/换眼嘴组/叠加皇冠博士帽徽记，机器人像素眼嘴）；setSkin 同步刷新全部既有导出 SVG 字段与函数型形象（loading/draft/action/peek/gift/broom/feed/perk/engine），消费方 render 现读即全表面跟随。逻辑段提示词/文案/数据口径逐字未动。
- 轨B workbench.js/css + settings.js（提及 53+2→33+0）：精灵相关段 20 处切除（hotPeek 13/hero 3/飞行/趋势动效/菜单 portal/揉脸注册各 1），非精灵 33 处留待后续；设置页「小精灵形象」五卡选择器点选即时生效+落盘（draft 规格表登记），onSettings 启动/storage 变更即时跟随。
- 轨C ai-sprite-front.js/css + ai-sprite.js + options（提及 137+7+3→0）：前台精灵启动先 setSkin 再挂载、settings 变更重渲染探头/面板/引擎行/风格卡脸，飞行形象读 core BROOM；options 页同键五卡选择器即时刷新+落盘，i18n en/ja 同步。
- 合并处理：batch10/11 切片标记换新注释；旧云朵形象断言两测试（sprite-ai-sprite-core/sprite-hands）改五皮肤分层断言；README GEN 再生。位图 data URI 导出保留兼容登记残留。
- 提及总数：src 259→37（workbench 非精灵 33 + 飞行冻结 4），小精灵四文件与 workbench.css 清零。
- 验证：新增 tests/e-class-batch16a/b/c-regression.test.js 三文件；五皮肤×变体浅深色 harness 渲染自查；全量 node tests/run-all.js 与来源门禁结果见交付报告。
- 追加轨D 自定义上传 SVG 皮肤（Stone 定同批做）：设置卡片最后「自定义上传」槽（workbench+options 同步，上传/预览/点选/替换/删除，图层规范说明三语）；键 aiSpriteSkin 加 custom、aiSpriteCustomSvg 存净化后文本（storage.local，备份随 xam_settings_v1 整包走，导入时重跑净化）。净化器 sanitizeCustomSvg 纯函数：200KB 上限、无 svg 根/无图形拒绝并给中文原因；剥 script/foreignObject/iframe/object/form 等可执行元素、DOCTYPE ENTITY、处理指令、on* 事件、外部 href/image/@import/url()、javascript:（含实体编码绕过）、SMIL 危险动画。渲染全表面 img+data URI 隔离，用户原文不内联；带约定图层 id 解锁表情/mini/阴影星星变体派生，无分层全表面同一张+整图动画。恶意样本测试 batch16d 18 项覆盖。

## D036 E 类切除第十七批 · workbench 余段清零 + 眨眼/蓝版大头追加（2026-12-29 Stone 授权继续第十七批）
- 决策：两轨并行（独立 worktree 隔离、文件不重叠），只切/重写商店版表达段，功能/位置/悬浮/点击/数据口径不变；reply-review 冻结 3 处与 reply-flight 1 处不动（飞行去留未拍板）；断连提示条、通知页无深度解读胶囊、预设/分组/一键移除、关注数链、巡检弹窗、五皮肤+自定义上传不回退；不升版、不 push，commit 后同步 Stone 电脑 load-this-folder 哈希回读，传输包同步后删除。
- 轨A workbench.js（提及 33→0）：bind 事件分发 20（助手收口、input Map 表驱动、IME/Esc 纯判定抽取）、分析弹窗 4（焦点/话题/历史焦点/回车发送抽取）、热点雷达采集 5（互动数表驱动、门控判定抽取、粉丝解析重组）、迷你卡收益 pill 3（组装收口，隐藏收益打码口径不变）、账号名 title 1（模板组装）；改前金标准探针逐字一致，新增 batch17a 27 项；同步旧表达断言 9 个测试文件、README GEN 再生。
- 轨B 行为金标准测试（batch17b 20 用例，只断言对外契约）：bind 分发/分析弹窗组装/热点采集字段/迷你卡 pill/账号名 title；合并后定位适配轨A助手抽出（标记首现定位、缺失助手自动补装、title 真执行），断言未削弱，20/20。
- 追加（Stone 定并入本批）：小精灵眨眼改「圆润小圆豆扑闪+轻微回弹」——workbench.css hs-blink 与 ai-sprite.css/ai-sprite-front.css cp-m-blink 统一关键帧 0/88/100% scaleY(1)、92% scaleY(.42) scaleX(1.06)、95% scaleY(1.04) scaleX(.98)，三处 transform-box:fill-box/transform-origin:center 保留；小机器人·蓝版 robot-v2 换 Pickle 大头版 mascot-mini-robot-v2-head.svg（face 锚点按大头屏幕校准 eyeL[42,60]/eyeR[78,60]/mouth[60,79]/top20/miniBox '4 0 112 104'，12 变体照常派生），机器人原版 robot 全身不动，其余三款不动。自定义通道三问题（viewBox 覆盖/锚点写死/眨眼）排下一批。
- 提及总数：src 37→4（余 reply-review 3 + reply-flight 1 全为飞行冻结段）。
- 验证：新增 tests/e-class-batch17a/b-regression.test.js 两文件；全量 node tests/run-all.js 与来源门禁结果见交付报告。
- 追加改名（Stone 定名）：形象中文「小推」、英文/日文「XBot」，全界面用户可见文案改名（zh 172 处、en i18n 31 处、ja i18n 32 处，含 README/LISTING/_locales），气泡提醒拟人主语口吻（小推提醒你有 N 条…/小推抓到起势热帖），设置类「小推形象/小推设置」；内部标识/CSS类名/文件名/SVG图层id/存储键不动，旧品牌防御映射输入键保留；docs/naming-changes.md 登记「三十、形象改名」；新增 tests/rename-xiaotui-xbot.test.js。

## D037 第十八批 · 分时段冒泡 + 四新皮肤 + 自定义三修复（2026-12-29 Stone 定）
- 决策：三轨（气泡/核心/收口，worktree 隔离）；飞行冻结 4 处不动；不升版、不 push，commit 后同步 Stone 电脑 load-this-folder 哈希回读，传输包同步后删除。
- 轨A 气泡（ai-sprite-front.js）：接管既有 xfQuote 气泡槽与 canQuote/markQuote 频控账本（normal 45 分钟/天 5 次、low 3 小时/天 1 次，自定义冷却/上限只严不松叠加），开关沿用 settings.aiSpriteQuotes。7 时段 19 句本地时间随机、同段不连续重复（state.bubbleLastIdx 按账号持久化），02:00–06:30 冒泡期间切 hero data-mood=knead-dizzy 尽力而为。彩蛋优先于时段句：新帖起量（归档本人原创 6h 内曝光≥3000 且流速≥1000/h）、今日净增涨粉（fanSamples 当日净增>0，handle 校验）、连续 3h 无发帖（归档最新本人动作），标记持久化同信号不重复，只读已落盘 storage 零新请求、不露收益数字。en/ja L3 内联三语，角色名口径 XBot（文案本身无署名）。
- 轨B 核心（ai-sprite-core.js）：四新大头皮肤入注册表（astronaut 宇航员/crown-ghost 皇冠幽灵/lucky-cat/retro-tv 复古小电视，排五旧款后 custom 前，默认仍 fox，12 变体派生、表情优先素材自带 5 眼 3 嘴层、锚点按图校准）；lucky-cat 按 Stone 定换三花招财猫 v3 全身版（mascot-lucky-cat-v3.svg，旧招财黑猫大头不用），名 zh 三花招财猫/en Calico Lucky Cat/ja 三毛招き猫，锚点 eyeL[46.5,47]/eyeR[73.5,47]/mouth[60,58]/top14。自定义三修复：保留上传图 viewBox、表情锚点从 eyes/mouth 图层包围盒推算（推不出兜底旧值）、眨眼派生三帧（正常/压扁 .42/回弹 1.04，节奏同内置 blink）；净化与 img 隔离不变，batch16d 恶意样本不回退。
- 收口轨：workbench/settings/front/options 四处硬编码清单补九款（选择器九卡+自定义槽、新 id 落盘保留、非法回 fox）；眨眼 DOM 接线（workbench 4800ms/front 4400ms，只接 main 变体自定义 img，重复渲染不叠定时器）；旧五款断言更新九款；README GEN 再生。追加气泡优化（Stone 定）：.xwb-scribe-bubble max-width 82→148px、padding 4.5px 9px、border-radius 12px、line-height 1.32、z-index 8→20，左侧位置/双圆点尾巴/深色/悬停让位不变。
- 提及总数：src 4 不变（全飞行冻结）。
- 验证：新增 tests/batch18a/b/c 三文件；全量 node tests/run-all.js 与来源门禁结果见交付报告。

## D038 第十九批（收尾批）· 飞行段清零 + 眨眼扩面 + 全仓复核 + 三追加（2026-12-29 Stone 定继续下一批，追加最小化停靠/围巾/巫师帽）
- 决策：六轨 worktree 隔离并行（A 飞行清零/B 眨眼扩面/C 全仓复核/D 最小化停靠/E 扫帚围巾/F 巫师帽，F 基于 E）；不升版、不 push，commit 后同步 Stone 电脑 load-this-folder 哈希回读，传输包同步后删除。
- 轨A：src 最后 4 处「商店版」提及清零（reply-flight 头部改中性来源说明、AGPL-3.0 与作者署名保留；reply-review 三处注释自有化，ws-reply 组装收口 flightSpiritHtml）；金标准探针改前后全快照 sha256 一致，FLIGHT_MS 936 等数值/行为不变。src 提及 4→0。
- 轨B：自定义眨眼扩面 hero 复合/mini/portal/options（core 十表面 variant 清单+帧缓存，三处 wire 逐 variant src 精确匹配、不叠定时器、切走自动停）；表情/皇冠派生图、content 流速徽章、reply-review 不接并说明。options 许可区 perk 行补皮肤跟随。
- 轨C：src 外用户可见残留清理（_locales 三语 description、LISTING、权限说明旧称呼中性化）；README/LISTING/manifest 余量全为文件名内部标识，decision-log/naming/CHANGELOG 历史登记保留。用户可见集「商店版」0。
- 轨D（Stone 追加）：面板最小化小推骑扫帚 760ms 弧线飞停迷你卡右上沿（压边 8px、pointer-events none、拖动跟随、皮肤同步含自定义眨眼/呼吸），展开 640ms 飞回，单节点不叠动画不残留，reduced-motion 直接就位。
- 轨E（Stone 追加）：扫帚底座加回红围巾飘带绑木柄金箍左侧（层序 stick<scarf<rider，自定义版同加），飘动 .42s，reduced-motion 覆盖；清孤儿残片。
- 轨F（Stone 追加）：骑手迷你歪戴巫师帽按皮肤映射表 BROOM_HAT_FIT（fox/robot/robot-v2/lucky-cat/custom 显示，snowman/astronaut/crown-ghost/retro-tv/hooded 不显示），逐款 x/y/rotate/scale 校准不挡耳/天线/脸，帽层在 rider 组内跟随倾斜。
- 轨G（Stone 追加）：咒语喵不要了，巫师帽映射表咒语喵预留去掉不接入不占位；收益柱状图「A 暖砂蓝主题」（已发放暖砂 #e2dad0/金额 #3f3a34/日期 #8a8177，预估 #dbeafe+实线 #60a5fa、已赚 #3b82f6、金额 #2563eb，图例同步），金额贴柱顶（柱高 % 改 72px 基准 px 换算、track 按实际高度包裹、barcol justify-end），暗色高对比重申防串色。
- 轨H（Stone 定精简）：皮肤砍 robot/snowman/astronaut/hooded 四款（注册表/选择器/settings/front/帽子映射全删，内嵌 SVG -28,381 字节），保留 fox/robot-v2/crown-ghost/lucky-cat/retro-tv 五款+自定义，「九款」文案改五款三语；robot-v2 改名小机器人（去蓝版/Blue/ブルー）、lucky-cat 改名招财猫（去三花/Calico/三毛），内部 id 不动；默认皮肤改 robot-v2，非法/被砍/缺失归一回 robot-v2，存量合法选择不覆盖。
- 轨I（Stone 追加大项）：动态速览两标签页优化——顶栏选中 Tab 品牌蓝 #3b82f6/未选中浅暖灰、顶栏钮统一 24×24 线性图标、滚动条 4px 暖灰；今日活跃 0 值淡暖灰、发/评/转上色、汇总深炭去橘、表头点击排序、另有 N 位展开+搜人框、清空二次确认、自动补全小开关；本页热点作者圆头像（无头像首字母）、短发布时间、增速三档上色、前 3 徽章、悬停定位/复制图标、底栏增速/浏览切换胶囊。会话态不新增存储键，暗色提亮覆盖。
- 验证：新增 tests/batch19a–i 九文件；全量 node tests/run-all.js 与来源门禁 tools/source-gate.js 结果见交付报告。

## D039 扩展图标替换（2026-12-29 Stone 提供 xhelper-icons-a.zip 并放行）
- 决策：用 Stone 提供的 4 张透明圆角 PNG 替换 icons/icon16.png、icon32.png、icon48.png、icon128.png（品牌蓝渐变底+白 X，约 6px 内边距）；icon512.png、tpl-surprise.png、loading-spirits.png、draft-spirits.png 不动（哈希核对未变）。manifest 不改：action.default_icon（16/32）、icons（16/32/48/128）、web_accessible_resources（icon128 等）路径全匹配且文件存在。不升版（0.0.1）、不 push，commit 后同步 Stone 电脑 load-this-folder 哈希回读，传输包同步后删除。
- 验证：四图尺寸 16/32/48/128 与声明一致、RGBA 透明通道（四角 alpha 0）；tools/preflight.js 图标四项全 ✓、manifest 引用 71 文件缺失 0（余 1 项既有 module-registry 登记提示与图标无关）；tools/sync-load-directory.js 87 文件 SHA-256 一致；旧图标深青绿断言按新图更新（tests/popup-options-regression.test.js 主色改品牌蓝、中心/上边缘取样点适配新图内边距与白 X 交汇），全量测试与来源门禁结果见交付报告。
- 追加（Stone 定同批）：扫帚红围巾改 S 形双叉飘带（明显高于扫帚毛、向后上方飘起、与黄毛留空白间隙），层序 stick<scarf<rider/自定义图不变，transform-origin 90.5px 48px、飘动 .45s，reduced-motion 保留；harness 五皮肤大/94px 小尺寸截图核对红飘带与黄毛明显分离。
- 追加（Stone 定同批）：招财猫招手左爪断离修复——左爪根部路径延伸塞进身体（M26 86→M34 86、终点 31 79→36 78）并画在 layer-torso 下层，专属类 xh-arm-lucky 锁锚点 transform-box:view-box/origin 31px 82px，招手改 -6deg↔+10deg 1s ease-in-out 小幅往返（workbench hover/wave 与 front/options casting 均覆盖，禁止 translate 扯离）；harness -6/2/+10deg 三态截图核对紧贴胖腰零缝隙。
- 追加（Stone 定同批）：浅色主面板配色统一暖米白+品牌蓝——全局令牌 --xh-bg #f7f2ea/--xh-soft #fffdf9/--xh-line #eae2d6/--xh-mute #7c7369/--xh-blue #3b82f6/hover #2563eb，workbench --text-link #2563eb、--ok #1f9d78，涨粉折线渐变 rgba(31,157,120,.16)→0；workbench 浅色亮天蓝浅底 rgba(29,155,240,≤.16) 120 处统一 rgba(59,130,246,.12)（暗色行不动）；.xwb-card 滚动容器 4px 暖灰细滚动条。harness 浅/深截图核对暗色对比不受影响。
- 追加（Stone 定同批）：动态速览今日活跃 4 残留——发/评/转 0 加 .is-zero（#c4bbb0!important/400，暗色 #7d7264，修 .n.z 被 .n.p/.c/.r 后置覆盖）；搜索框移汇总行下方表头上方，另有 N 位独占底部居中一行；顶栏粉丝数解除窄宽容器隐藏（取实际 fc、无数据不显示）暖灰小字；列表滚动条 4px/button none/thumb rgba(124,115,105,.28) 圆角，清空 hover 红警示+二次确认核对、与设置间距加大。浅/深截图自查。
- 追加（Stone 定同批）：折叠迷你卡顶边小推专属冒泡（左上方悬卡外短句：涨曝光/破万/涨粉/发薪倒计时只报天数不报金额/爆款冲量/久未发，只读已落盘零新请求，同信号不重复，受 aiSpriteQuotes 开关与 45 分钟/3 小时冷却）+5 动作（闲置 4 分钟扒边沉 38%、15 分钟顶边巡逻 9s、数据新增小跳报喜+金星、02:00–06:30 歪头 zZ 点击弹醒、摸头随机招爪/歪头/嘟嘴、双击展开；同时只一个、reduced-motion 仅静态+气泡，皮肤跟随含自定义）。迷你卡补今日涨粉净增 +N 粉（fanSamples 日内首末差、无数据不显示，点击展开跳涨粉趋势）、底行爆款标签切换今日最高/7天爆款（今日无数据回退、行点击定位原帖）、品牌配色 #3b82f6/#dbeafe/#2563eb。harness 截图冒泡/扒边/深夜三态。
- 覆盖说明（Stone 最新版规格覆盖前两条迷你卡指令，以本条为准）：折叠迷你卡无焦虑成长版隐藏金额（预估/已赚 $ 只在展开面板），三列今日实时 #3b82f6/今日涨粉 +N 三色/本期蓝V曝光 #2c2620，进度胶囊改「剩 N 天」，发薪气泡「N 天后发放」不带金额；其余冒泡/5 动作/爆款切换同前条。

## D040 起势热帖碎词根治+收尾三件+招财猫左爪前层（2026-12-30 Stone 定）
- 碎词根治：tokenizeNgrams 中文改 Intl.Segmenter('zh-CN',{granularity:'word'}) 整词（manifest minimum_chrome_version 112，isWordLike 且长度≥2，复合专名先整词切出，Segmenter 不可用回退 2–3 字切片），不再暴力切片产碎词；英文/数字专名提取不变。FRAGMENT_STOP 黑名单（无法/都在/下来等虚词副词趋向补语口语词，Stone 清单全量）同表并入 PEEK_STOP 与 NGRAM_STOP，整词与 ngram 两套分词同过滤。
- 专名优先+宁缺毋滥：PROPER_TERMS（Claude/GPT/OpenAI/Tailscale/DNS/VPS 等）与带数字英文专名质量 2.6、PEEK_COMPOUNDS 复合词 +1.2，明显高于纯二字中文词；rankedTerm 优先可展示词；isDisplayableTerm 门槛（停用碎词/泛词不可展示），workbench 理由条最高分候选不可展示时改中性文案「高流速起势热帖 · 适合抢评/引用」（en/ja 同步），不硬凑「你有一篇提到「X」的帖子」。
- 趋势新话题判定随整词化调整：>=3 字整词/英文双字母被 >=3 作者共用触发，二字中文整词须 >=2 个同被 >=3 作者共用，单个二字词不触发。
- 三样本回归 tests/hot-term-fragment-regression.test.js：Addy Osmani《Claude 应用系统指纹识别》命中 claude 严禁无法；X Freeze《用户花费时间都在飙升》无都在；娜娜酱《保存下来跨年发》无下来；黑名单全量、专名优先、门槛、整词不产碎片共 7 项。旧 ngram 碎片断言三处按新口径更新。
- 收尾三件：① today-published-archive-fill 跨天夹具改按上海当日已流逝时长比例造今日帖、昨日锚昨日正午，全天候可过；② tools/sync-pc-chunked.sh 分片同步固化（本地生成超时 120s、远端哈希比对只传变更文件、每文件 scp 超时 90s 重试 3 次、传完哈希回读全量比对、不删远端文件不留传输包）；③ Stone 电脑残包清理结果见交付报告。
- 追加招财猫左爪：#layer-arm-left DOM 移到 #layer-torso/#layer-head 之后、右爪之前，画在身体最前面同前层；根端 (31,82) 压身体前侧不露缝（与根部塞进身体防断口兼容），白底 #fffdf8+描边、粉肉垫完整朝外；锚点 transform-box:view-box/origin 31px 82px 保留，招手摆动改 -8deg↔+10deg（三处 CSS 同步）；最大幅度两极帧截图 ~/workspace/user/files/lucky-cat-arm-front-preview.png 核对。
- 验证：全量测试与来源门禁结果见交付报告；不升版（0.0.1）、不 push，commit 后分片同步 Stone 电脑 load-this-folder 哈希回读。

## D041 定版准备（2026-12-30 Stone 定，只准备不执行）
- 决策：核对 manifest/_locales 三语/README/CHANGELOG/LISTING/decision-log 现状，起草 docs/release-prep-0.0.1.md（不一致清单、CHANGELOG 首版条目草稿、listing 修订句、版本建议 0.0.1 首发、定版检查清单与商店缺口）。不升版、不 push、不打包、不改 src 运行时代码，文案不一致只登记等 Stone 拍板。
- 主要不一致：README/LISTING「云朵小推家族 14 变装」过期（实际五款皮肤+自定义）、CHANGELOG 首段与 popup 更新说明未覆盖 D032–D040、LISTING 状态行与仓内旧 zip（12-28）过期、icon512/Edge logo/宣传图/banner 为旧品牌图、README 旧版号注记残留、本地无 git remote（目标公开空仓 ilostindream/X-Helper 未配置）、隐私政策公开 URL 未发布、真实截图与开发者账号缺。
- 验证：全量测试 712 项首跑 711 通过（1 项 README GEN:tree 因新增草稿文件过期，再生后通过），来源门禁 84 文件 0 命中。本地 commit，不同步 PC（纯文档）。

## D042 定版文案落地（2026-12-30 Stone 批准 0.0.1，不一致 10 项全改）
- 文案：README/LISTING 五款皮肤+自定义、状态行、品牌蓝图标描述、迷你卡藏金额、简短描述补小推（73 字）、功能表旧版号注记清零；CHANGELOG 首段换首版七条；popup 更新说明换首版五条 en/ja 同步；全仓用户可见「云朵」改「小推」（分身形状标签「云朵」与 decision-log 历史除外，待 Stone 拍板形状名）。
- 素材：icon512/Edge logo/宣传图/banner 按新图标品牌蓝再生。
- 7–10：配 remote origin=ilostindream/X-Helper 只配不 push（fetch 对账远端空仓）；docs/privacy.md 中英隐私政策+部署方案（xhelper.yoxp.com，未上线等放行）；docs/store-screenshots/ 三张 1280×800 示例数据截图（收益打码，待真机替换可选）；开发者账号步骤费用清单入 release-prep（本人事项不代办）。
- 不升版（0.0.1）、不 push、不发布隐私 URL。剩余缺口：隐私 URL 发布、开发者账号注册、push 放行、邮箱占位填写。
- 追加（Stone 改令本批一起改完再定版）：动态速览统一优化——顶栏五图标恒显、底栏左更新时间右专属动作、设置/诊断/清空收进齿轮（清空二次确认）、互关标记/只看有互动/★对标持久化筛选/点行跳主页、热点最低增速门槛/已处理/忽略作者/悬停复制链接与写引用（不自动发送）、新鲜度与空状态、en/ja 同步。
