# X助手（浏览器扩展）

<div align="center">
  <img src="assets/banner.png" alt="X助手" width="100%">
</div>

> **版权说明**：本扩展由 **@lostindream**（X：[@lostindream](https://x.com/lostindream)）基于开源扩展 **XGuru**（作者 mileson / 超级峰，AGPL-3.0）二次开发，本项目同以 **AGPL-3.0-only** 发布，源码公开，详见文末「开源与致谢」。「X助手」名称、图标与域名为作者品牌标识，不随代码协议授权。

在 X（Twitter）网页版上把「看数据、认关系、写内容、存归档」四件事装进一个扩展：时间线活跃度统计、互关标记、AI 回复草稿、爆帖灵感、推文归档与导出。数据主要保存在浏览器本地；热点/收益同步、X 榜单、评论巡检、自动补全等联网功能默认开启可关闭，版本更新检查每 6 小时只读 GET 一次版本号（无独立开关），AI 与网站联动按你的配置外发，详见「数据与隐私」。

**当前版本 v1.9.282** · Manifest V3 · Chromium 112+ · 零依赖、零构建，加载即用

## 功能总览

| 模块 | 内容 |
|---|---|
| 时间线统计 | 作者名旁徽章 `今发 N 昨发 M 评 X`（可选加「转」「粉」；关闭「昨发」后回到 `发 N 评 X`）；「今日活跃」悬浮面板（可拖动/贴边/拉伸，v1.9.32），按活跃度排行，自己置顶 |
| 互关标记 | `互关 / 未回关 / 关注我 / 无关注 / 本尊 / 部分已知 / 未识别` 七种关系标记；关系字段只回来一侧时按已知侧显示「已关注 / 关注了我」等，完全没数据时显示中性「未识别」，不推断成「无关注」。位置与配色可自定义（v1.9.65） |
| 转发到微博 | 时间线每条推文操作栏末尾加一个**微博图标按钮**（单色，与左侧 reply/retweet/like/share 图标同款，悬停变橙），一键把该推文正文（及首图）发到新浪微博（官方分享弹窗，微博端再点一次发布）；默认关闭（v1.9.68） |
| 时间线增强 | 流速热度 `🚀/🔥/🌱 N/h`（阈值/样式可调，悬停看浏览/点赞/转推/书签/爆帖指数）、本页热点排行榜（连线/拖动/贴边/列排序/可拉伸）、**只看未关注**（首页时间线只留未关注账号的推文）、账号备注、广告过滤、书签文件夹菜单、显示书签数、回车发送回复、**粘贴长文保留排版**、复制原文（保留排版）、发帖框撤销（AI 替换/清空后可恢复，v1.9.106） |
| AI 助手 | 回复草稿（8 种风格，含 14 字以内的「极简回复」，你审核后自己发送）、换一个（防雷同重生成）、一键发布、仿写、翻译、校对排版；「AI 小精灵」常驻 X 前台，云朵精灵家族（14 个变装/状态形象）伏在面板边缘；写作工作台、创作台、分析弹窗与三方向草稿轮播，按设置偶尔主动提醒；草稿默认只复制或填回输入框，巡检批量发送与一键发布需你点击确认 |
| 推文翻译 | 三处共用一套引擎：推文正文下「🌐 译」、profile bio 的「🌐 译」、输入框旁「中译英/日/韩」（回复框与发帖框，目标语言与直译/母语化模式在设置页选，默认中译英直译，原文自动进剪贴板）；双通道引擎（浏览器本地翻译优先（Chrome 138+ / Edge 148+）→ 回退已配置 AI，母语化走已配置 AI），结果本地缓存；推文目标语言简/繁/英/日/韩（v1.9.56 / v1.9.58 / v1.9.59 / v1.9.61） |
| 爆帖灵感 | 发帖窗口点 AI → 结合时间线热点出 5 条选题（方向 + 钩子句）→ 一键扩写成完整草稿填入发帖框；已写内容可「文案优化」（诊断 + 优化版 + 两个备选，一键替换） |
| 文章导入 | X 文章编辑页一键导入 Markdown 长文：标题自动回填、封面自动设置、正文图片按占位位置插入；地址与开关在设置页「发帖工具」组的文章导入卡（v1.9.108） |
| 账号情报 | 每个账号旁显示粉丝数徽标（按量级配色、可附关注比）；质量标签（互关/大V/疑似互粉号/新号/老号/高互动/低活跃）；内容方向标签（AI编程/智能体/AI视频…，每方向一色，词典可自定义）；悬停详情卡；本地记录近 7 天粉丝变化；列表淡化低质账号 |
| 分享 | 收益分享海报、一键全部点赞、作者背景卡与作者洞察 |
| 创作者工作台 | 右侧面板「数据/创作/热点/对标」：今日实时与近 7 天曝光明细、收益预估与打款、热点池与起势热帖探头、对标账号/写作分身与风格卡、创作台选题库/草稿箱/作品、多账号数据隔离 |
| 0.1.30 新增 | 通知人物卡/父帖上下文（含隐藏/屏蔽等原生菜单聚焦）为本地功能可用；帖子追踪（服务端账本/达标邮件）依赖服务端接口，未上线、诚实降级，不计入已解锁权益 |
| 0.1.31 新增 | 收益/作者卡/帖子追踪等时间口径统一到设置里的统计时区（默认 auto：中文界面 Asia/Shanghai、英文界面 America/New_York、其他系统时区；时间线活跃徽章仍按本地自然日） |
| 0.1.38 选择性对齐（v1.9.282） | 帖子深度解读（BYOK 免费生成、思维导图/长图/历史，长图与历史属 Pro）、通知升级（流速徽章/父帖摘要/四类提醒开关）、分享高光、粉丝洞察（免费、默认折叠，本地关键词分类、AI 选题 BYOK）；0.1.38 再跟 8 项：引用帖专属风格（感谢好评/走心互动）、发布后直达详情、reply/quote 新精灵图、文章阅读器排除动作按钮、通知卡粉丝在前、粉丝洞察只显时间与错误状态条、desk-nav 横滚、video stream。年度报告已完整移除，节日/合伙人邀请/作者话题/post-export/post-markdown/粉丝洞察 Pro 门控等不跟随、不接原版服务端 |
| 会员 | AI 自备 Key 免费不限量（也可切 X Grok 引擎（仅文本对话；Grok 生图待 Stone 拍板、未移植）；Pro 云端出稿服务端未上线、当前降级报错）；Pro 月 ¥18/$3.9 / 季 ¥45/$9.9 / 年 ¥128/$29（定价已定，购买通道以官网为准），许可密钥本地验签（主动用 Pro 云端功能时密钥作鉴权发往 xhelper.pages.dev，服务端未上线时降级报错），免费层限额见下方功能目录 |

<!-- GEN:features -->
<!-- 本段由 tools/gen_readme_sections.js 从 src/monetization-config.js 生成，勿手改 -->

| # | 功能 | 层级 |
|---|---|---|
| 1 | 时间线活跃徽章 | 免费 |
| 2 | 今日活跃面板 | 免费 |
| 3 | 按需同步 | 免费 |
| 4 | 自动补全 | 免费 |
| 5 | 时间线情报卡 | 免费 |
| 6 | 本页热点排行榜 | 免费 |
| 7 | X 榜单（全站热点） | 免费 |
| 8 | 互关标记 | 免费 |
| 9 | 账号情报 · 基础 | 免费 |
| 10 | 账号情报 · 高级 | Pro |
| 11 | 只看未关注 | 免费 |
| 12 | 流速过滤 | Pro |
| 13 | 内容屏蔽 | Pro |
| 14 | 广告过滤 | 免费 |
| 15 | 账号备注 | 免费 |
| 16 | 书签文件夹菜单 | 免费 |
| 17 | 附加小工具 | 免费 |
| 18 | 转发到微博 | 免费 |
| 19 | 推文翻译 | 免费 |
| 20 | AI 回复草稿 | 免费 |
| 21 | AI 仿写 / 文案优化 / 校对排版 | 免费 |
| 22 | 爆帖灵感 | 免费 |
| 23 | 推文归档 CSV 导出 | Pro |
| 24 | 关系梳理 · 检测与结果 | 免费（有限）（检测不限次，结果每类显示计数 + 前 10 条；Pro 全量列表 + 筛选/星标） |
| 25 | 批量取关 | 免费（有限）（10 个/天；Pro 不限量） |
| 26 | 文章导入 | Pro |
| 27 | 网站联动同步 | Pro |
| 28 | 收益 RPM 校准与预估 | Pro |
| 29 | Top 帖子洞察 | Pro |
| 30 | 限流自查 | 免费（有限）（自查免费；结果同步随「网站联动同步」属 Pro） |
| 31 | 数据管理 | 免费 |
| 32 | 帖子深度解读 | 免费（有限）（AI 解读与草稿免费（BYOK）；长图导出与解读历史属 Pro） |
| 33 | 粉丝洞察 | 免费 |
<!-- /GEN:features -->

- 每条推文作者名旁有一个小徽章：`今发 N 昨发 M 评 X`（灰色 `今发– 昨发– 评–` 表示今天还没在时间线捕获到该用户的内容）
- **图标与配色（v1.9.41）**：徽章开头有一枚 📝 小图标，与流速热度的 `🌱 / 🚀 / 🔥 N/h` emoji 前缀保持同一套视觉语言；「今发」蓝色、「昨发」紫色加粗，两个数字不用读字就能分开，深色 / Dim 主题下紫色会自动提亮以保证对比度。关闭「昨发」时图标仍保留，文案回到 `发 N 评 X`
- **分段间距（v1.9.43）**：徽章根节点是 `inline-flex`，段与段之间的空格在 flex 布局里不会渲染，所以「今发」「昨发」看起来是直接贴在一起的；现给「昨发」及「评 / 转 / 粉」各段加 7px 左间距，设置页预览同步。显示文字、颜色与统计口径都没变
- **悬停提示改卡片（v1.9.55）**：鼠标悬停徽标时的提示从原生 `title`（平铺纯文本、夹带冗余的粉丝数）改为自定义悬停卡，排版对齐账号情报详情卡——加粗标题 `@handle` + 标签左 / 数值右对齐的行，只保留今日原创 / 回复 / 转推、昨日原创，统计口径降为卡片底部灰字脚注；粉丝数不重复出现（账号情报已有）
- **输入框「中译英」（v1.9.59，v1.9.61 起发帖框也支持）**：回复框与发帖框的工具栏里、紧贴「✨ AI」左侧多一个同款实心胶囊按钮「中译英」，点一下把框里的中文整段译成英文并原地替换——**不另建引擎**，直接调 `translate.js` 导出的 `window.XAM.translateText()`，与推文 / bio 翻译共用同一份「本地优先 → AI 回退」链路和语言包实例池，设置里换引擎三处同时生效。替换前原文自动复制到剪贴板（可粘回还原），写回沿用 AI 草稿那条单通道 paste 替换；输入框为空或没有中文时不发请求。双账号运营（中文 / 英文）时常需要中文草稿转英文再发布，故发帖框同样挂载；设置页「推文翻译」组可一键关掉
- **bio 翻译（v1.9.58）**：个人 profile 页的 bio 下方也有「🌐 译」按钮，点一下翻译该用户的简介，双语对照插在 bio 下方，样式与推文译文块一致；缓存 key 为 `bio:用户名`，同一用户的 bio 结果本机复用，切换用户自动重建，不与推文翻译互相干扰；v1.9.63 起命中缓存会先校验原文，简介改内容后旧译文自动作废并收起
- **v1.9.71 关系梳理改为纯后台**：按反馈移除 X 页面上漂浮的「关系」按钮与浮窗——这功能只在后台检测，和前台无关。入口、开关、检测操作与结果全部收进设置页侧栏独立分组「关系梳理」；弹窗「设置」按钮直达。X 页面零 UI、零注入样式，仍默认关、仅手动检测发请求、数据只存本地。新增「X 页面零 UI」硬断言防止回退，全量测试 0 失败
- **v1.9.70 重做「关系梳理」**：按反馈改为一次扫描同时读关注 + 粉丝，**立刻列出**互关 / 对方未回关我 / 我未回关对方 / 曾互关现已取关 / 特别关注 6 类，去掉「首次建基线、隔几天再测」；补查询时段（1/3/7天/全部/自定义）与蓝V等认证筛选、48小时保护。与时间线抓取彻底解耦、不依赖刷时间线。默认关、仅手动检测发请求、数据只存本地不变；全量测试 0 失败
- **v1.9.69 新增「关系梳理」（默认关）**：互关检测 /「谁取关了我」/ 批量取关。开启后需手动点「开始检测」才会带登录态读取 X 的关注列表翻页（只读、可能限流、可停止），数据只存本地；自动区分「账号受限 / 关注数0」不算真取关。批量取关为写操作，二次确认 + 限速 + 随时停。「统计零额外请求」仍成立，但不再是全局承诺——详见「关系梳理」与「数据与隐私」章节。零新增权限与依赖，全量测试 0 失败
- **v1.9.68 修订 3 · 修复日文推文无法翻译（未升版本号）**：此前点日文推文的「🌐 译」会提示「原文看起来已是简体中文，无需翻译」——语言判定只查汉字区间，而日文汉字与中文汉字共用 `\u3400-\u9fff`。现在把假名 / 谚文 / 汉字特征收成一份真源，桌面与手机两份 `translate.js` 统一复用 `detectLang()`；中文推文仍照常早退、不重复消耗额度，韩文也不再被当作中文。零新增权限与依赖，四类网络请求披露不变；新增 26 项行为级回归断言。极短且完全不含假名的纯汉字日文（如「本日休業」）仍属启发式边界，可能跳过。
- **v1.9.68 修订 2 · 低风险加固（未升版本号）**：① 切深浅色主题**即时跟随**全部增强元素配色，无需刷新页面（颜色改为 CSS 变量，切主题只改 `<html data-xam-theme>`）；② 书签菜单（默认关）的请求加 12s 超时、429/5xx 退避重试 ≤2、POST 幂等键与连点去重，403 / 业务错误不重试；③ 补键盘焦点环、`aria-label` 与热区（微博按钮保持 X 原生尺寸，不侵占相邻图标）；④ 观察器忽略规则由硬编码 class 名单升级为「`data-xam-owned` + `xam` 前缀」通用判定；⑤ 设置页 meta 写入改走后台串行链，消除多页签写竞争且保留删除备注语义。零新增权限与依赖，四类网络请求披露不变；新增 23 项行为级回归断言。
- **v1.9.68 修订 · 隐私口径校准与安全加固**：把对外文档里「不向 X 发任何额外请求」的绝对表述改为按功能如实披露——书签文件夹菜单开启后会调用 X 自己的接口（含写入、带登录态），并把该项**默认改为关闭**；修复时间线过滤面板一处未转义的动态 HTML 拼接；书签菜单报错文案区分「X 接口变更」；补记微博按钮图标化。（此处保留当时记录：该条曾写「切主题需刷新页面、完整跟随机制另排期」，**均已在上方「修订 2」完成**。）
- **v1.9.68「转发到微博」支持带首图**：点微博图标按钮除正文外，自动带上该推文第一张图片（通过分享弹窗 `pic=` 传 `pbs.twimg.com` 公开直链，微博服务端抓取并重托管）。多图只带首图、其余手动补；视频仍不支持（官方弹窗无视频参数）。零新增权限，转发本身不向 X 发任何请求。按钮渲染为单色图标，与操作栏左侧图标同款、悬停变微博橙，不再是橙色文字胶囊。
- **v1.9.67 新增「转发到微博」**：时间线每条推文操作栏加橙色「微博」按钮，一键把该推文正文发到新浪微博（官方分享弹窗，再点一次发布）。仅正文、默认关闭；走官方分享通道，零新增权限、不碰微博登录态、不向 X 发额外请求。
- **v1.9.66 修复「翻译失败：Extension context invalidated.」**：扩展更新后旧页面的翻译 / 中译英提示改为明确的中文刷新指引，与 AI 路径既有口径一致（桌面 + 手机同修）
- **v1.9.65 修复「刷时间线总有一两个头像上没有任何关系标记」**：`users` 消息由注入层立即投递、`items` 走 300ms 缓冲，而 `updateUsers()` 旧逻辑要求作者先进入当日统计，于是首次到达的关系整条被丢弃；`items` 里的作者对象又常是精简版（不带关系字段）补不回来。加上 v1.9.62 收紧判定后，X 省略 false 布尔造成的「半边关系」被四格全等判定直接判为不渲染，两类叠加导致各种关系的账号随机留白。现在：① `walk()` 在 `pickUser` 命中时同步投递一条无门槛的 `rels`；② `updateUsers()` 把 `meta.rel` 写入与作者统计解耦；③ 判定分三档——两侧显式照旧，只有一侧显式时按已知侧显示「已关注 / 关注了我 / 未关注 / 未关注我」，两侧都缺显示灰色「未识别」。**全程不把 `null` 推断成 `false`**，因此不会重演 v1.9.62 修掉的误标。虚拟列表复用节点的标记 key 也加上 handle 与文案，避免旧 `title` 串号
- **v1.9.64 修复「下拉评论时左侧堆出几十行粉丝徽标」**：账号情报在「单独一行」模式下把徽标行插到推文 `article` 之外，而 X 虚拟列表回收推文节点时带不走它；旧的清理记录以 `User-Name` 元素为键，节点被回收后失效，于是每滚动一批就多留一行，逐渐在页面左边缘堆成一列。现在插入点被限制在 `article` 内部（找不到就退回行内展示），并且每轮扫描前清除不在推文 / 用户行内的孤儿徽标。仅影响桌面版，刷新页面可清空升级前的残留
- **v1.9.63 修复「旧译文一直挂着」**：译文缓存 key 只有「推文ID / `bio:用户名` + 目标语言」，不含原文，且缓存写进了 `chrome.storage.local` —— bio 改内容或推文被编辑后，扫描仍自动回显旧译文，强制刷新也没用。现在命中前先比对缓存里已存的原文 `src`：扫描阶段用 `textContent` 廉价判定（失效就不回显），点击阶段用精确 `innerText` 判定（失效即删缓存、重新翻译并覆盖写盘）；已显示的译文块在原文变化时自动收起，「重译」也改为删除并写盘。有效缓存行为不变，原文没变时仍自动回显、不重复消耗额度。手机版 v1.2.1 同步修复
- **翻译提速（v1.9.57）**：修掉「点『译』等很久」——Chrome 内置翻译在语言包未下载时会阻塞几十 MB 下载，旧逻辑卡满 20 秒超时才回退 AI；现在 `auto` 模式先探测 `availability()`，只有 `available` 才走本地，未就绪立即用 AI。同时复用本地翻译实例（不再每次 `create`+`destroy`）、输出预算按原文长度估算（不再固定 1500）、中转站转发 DeepSeek 也关闭思考模式；扫描循环改用 `textContent` 判断正文，滚动不再触发强制布局。译文脚注会显示实际耗时
- **推文内联翻译（v1.9.56）**：时间线每条有正文的推文下方出现「🌐 译」小按钮，点一下才翻译（按需、省 token），译文以双语对照插在原文下方，原文不动；译文块可复制 / 重译 / 收起。引擎双通道——优先浏览器内置 Translator API（本地免费，Chrome 138+ / Edge 148+），不支持或失败时回退到「AI 助手」里配置的接口；结果按「推文ID|目标语言」缓存到本机，已是目标语言的推文不重复翻译。设置页「推文翻译」可切引擎与目标语言（简/繁/英/日/韩）
- **「昨发」（v1.9.40）**：位于今日发帖数旁边，显示该账号**昨天**在你时间线里刷到的原创帖数，方便和「今发」对比发帖频率。口径与今日完全一致（见下方「统计口径」），零额外请求；数据来自扩展跨天时自动保存的本地快照，昨天没开过扩展会显示 `–`，不会猜 0。设置页「时间线 → 时间线情报卡」里可单独关掉，关掉后徽章回到 `发 N 评 X` 的旧样式
- 「今日活跃」与「本页热点」已整合为一个面板（工作台式选项卡切换，记住上次页签；两开关各管一个页签，关一个只剩另一个）：默认右上，标题栏可拖动、拖到屏幕边缘贴边收起（悬停滑入展开，› 按钮可手动贴边/展开）、四边拉伸（右/底可见手柄，左/上隐形热区，宽度 260~560px、高度可调且跨页记忆）、头部 ⋮⋮ + › + ▾ 收起（最小化）+ ✕ 关闭，热点页签头部带返回/热榜设置按钮，设置页有「贴边隐藏」开关
- **AI 报错提示（v1.9.44）**：失败时按 HTTP 状态码给出对症建议 —— 500 / 502 / 503 / 504 / 529 是服务端或网关临时故障，与 Key、余额、模型名无关，扩展会自动退避重试最多 2 次；401 是 Key、402 是余额、429 是限流、400 / 404 / 422 才是模型名或参数问题。注意设置页「测试连接」只校验 `/models`，聊天接口报 500 时它仍可能显示正常；报错里的 `request_id` 可提供给服务商排查
- 完整设置页：扩展管理页 → 「详细信息」→「扩展选项」（或点面板底部的「设置」）

## 安装（Edge / Chrome 通用，需要 Chromium 112+）

仅支持 Chromium 内核浏览器（Chrome / Edge 112+）；**Firefox、Safari 不支持**（后台为 MV3 service worker 且依赖 MAIN world 内容脚本，未做 Firefox 适配），X 官方 App 内也无法使用。

1. 打开扩展管理页：
   - Edge 地址栏输入 `edge://extensions`
   - Chrome 地址栏输入 `chrome://extensions`
2. 打开左下角（Chrome 为右上角）的**开发人员模式 / 开发者模式**开关
3. 点击**加载解压缩的扩展**，选择本仓库根目录（`manifest.json` 所在目录）
4. 打开或刷新 `x.com`，开始滚动时间线即可

## 设置页（v1.5.0 起，v1.6.0 改为工作台风格）

面板底栏点「设置」或扩展管理页 → 详细信息 → 扩展选项打开。左侧分组导航 + 右侧分组卡片（一次展开一个），所有设置即时保存、仅存本机，修改后无需刷新 x.com 立即生效：

| 分组 | 可自定义项 |
|---|---|
| 时间线 | 时间线情报卡（作者动态/流速热度）；互关标记（七种关系独立开关与配色、位置、已识别计数）；账号情报（粉丝徽标/悬停卡/质量与方向标签/自定义词典）；只看未关注；流速过滤；内容屏蔽；广告过滤；账号备注 |
| 排行榜 | 今日活跃面板（开/关、位置、宽度、主题、条数、排序）；本页热门榜；X 全站榜单（来源/海外榜/缓存） |
| 关系梳理 | 启用开关（默认关）；开始检测与六页签结果、筛选、批量取关；同步回关结果到网站 |
| 发帖工具 | 文章导入（地址/图片/封面）；粘贴保留排版、撤销按钮、复制原文、转发到微博、回车发送回复 |
| 推文归档 | 原创推文收集与 HTML / Markdown / CSV 导出（日期/handle 筛选、滚动节奏、敏感内容显示） |
| AI 助手 | 接口地址 / API Key / 模型名 / 说话风格备注 / 测试连接（填自建代理、OpenRouter 或本地 Ollama 时，点「保存」会申请一次该域名权限）；AI 小精灵（常驻/自动弹出/回复风格/搭话频率）。引擎切换（自备 Key / X Grok / Pro 云端，Pro 服务端未上线）与热点自动刷新开关在工作台面板内，不在本设置页 |
| 评论巡检 | 自动巡检开关、间隔与每日上限、时间窗与单次条数、不再回复名单 |
| 推文翻译 | 内联翻译引擎与目标语言；输入框翻译模式/语气/场景与提示词预览 |
| 数据管理 | 导出 / 导入 JSON（可选含历史数据与布局、可选含 API Key）、清空今日统计；也支持手机精简版的 `_xam:1` 配置文本 |
| 其他设置 | 界面语言；本人账号识别；自动补全（开/关、启动间隔、并行数、冷却、单会话上限）；书签小功能；网站联动配对与同步 |
| 创作者收益 | 收益总览与自动同步间隔、资格进度、RPM 校准与本期预估 |
| 注册许可 | Pro 密钥激活/清除与权益说明 |
| 关于 | 版权说明、工作原理、权限说明、故障排查、调试日志 |

<!-- GEN:settings -->
<!-- 本段由 tools/gen_readme_sections.js 从 src/options.js 与 src/settings.js 生成，勿手改 -->

- 设置页分组（13 组，与侧栏同序）：时间线 / 排行榜 / 关系梳理 / 发帖工具 / 推文归档 / AI 助手 / 评论巡检 / 推文翻译 / 数据管理 / 其他设置 / 创作者收益 / 注册许可 / 关于
- 设置项共 127 个顶层键，默认值与归一化规则以 `src/settings.js` 的 `DEFAULTS` / `normSettings` 为准。
<!-- /GEN:settings -->

## 时间线增强（v1.6.0 起）

- **流速热度**（v1.9.19 起，v1.9.25 阈值与样式可调）：推文右上角 `N/h` = 发布以来平均每小时浏览量，三档图标（v1.9.28）：`🔥`（≥ 爆款阈值，默认 10k，红）`🚀`（≥ 飙升阈值，默认 1k，橙）`🌱`（正常，灰）。两个阈值与**徽章样式**（胶囊实底 / 经典文字）都在弹窗「流速榜」页签的「徽章阈值与样式」卡片或设置页里改，即时生效。**鼠标悬停**弹出详情卡：浏览量、点赞、转推、回复、书签、速度、**爆帖指数**（0~100 = 速度 40 + 互动率 25 + 转赞比 20 + 收藏赞比 15）、发布时间。数据全部来自页面自己的响应（`views.count` 与 `counts`），零额外请求
- **本页热门排行榜**（v1.9.20 大幅增强，**v1.9.29 数据管道全量重写，v1.9.31 面板 UI 全面重做**）：浮动小面板（标题「🔥 本页热点」）按「每小时浏览量」列出**当前页面**增长最快的推文，`🔥/🚀/🌱` 分档、带正文预览与速度值。速度 = 浏览量 ÷ 存在时长（**0.1h 下限**，新帖不再被砍速）；数据主通道为 API 截获（**v1.9.31 修复：引用推文/转推原文也会入库、浏览量更新不再被去重拦截**，长下拉后榜上条数完整）、辅以 DOM 兜底（analytics 链接 aria-label 读精确浏览量 + `time[datetime]` 读时间），推文 id 以 analytics 链接为准（修复引用卡串号）；刷新节奏（滚动 250ms 节流 + 每 2s 兜底）；数字格式（`16.3k/h`）。**点任意一行滚动到该推文并画一条橙色连线**（infinite-canvas 风格，跟随滚动实时重算；再点一次、点空白处或按 Esc 取消），标题栏出现 **↺ 返回之前的滚动位置** 按钮（只记跳转前第一个位置，点按平滑滚回并清连线）；推文被虚拟列表回收时按采集时记忆的页面坐标滚回并最多等 12s 重新连线。**标题栏可按住自由拖动**（⋮⋮ 握把 + › 贴边开关 + 标题 + ↺ 返回 + ⚙ 设置 + ✕ 关闭），拖到屏幕边缘（面板距边 ≤14px 或指针贴边 8px）才贴边收起成 34px 小条（悬停时沿该边滑入展开、位置必然盖住指针，点过面板转为固定展开，点面板外收回），位置与贴边状态跨页记忆。标题栏 **⚙ 设置面板**：显示条数（3~20）、生效范围（首页/列表/个人主页/推文详情页）、贴边隐藏开关、显示列（排名/等级图标/用户名/推文预览/浏览量/流速，弹窗里可拖拽排序），改动自动保存立即生效。**面板可拉伸**（v1.9.31：右缘 3×28 竖条 + 底缘 28×3 横条手柄在面板内，悬停浮橙；左/上保留隐形热区），列表高度恒定（条目少时面板不缩水），尺寸跨页记忆。**面板视觉**：暖沙奶油底 `#fffcf6`、14px 圆角、暖棕描边与字色、24px 密排行高（v1.9.25）。设置页四角位置仍在（拖动后以拖动位置为准，重新选四角会清除拖动记忆）。回复/发帖弹窗打开时 X 会临时把地址改成 `/compose/post` 等浮层路由，面板沿用底层页面类型继续显示（v1.9.27）。列表滚动条 5px 常显。只统计已加载到当前页面的推文，不发额外请求
- **X 榜单（全站热点，v1.9.52）**：在 X **右栏**加一个独立的「📊 X 榜单」组件，三个页签 —— **话题榜**（AI 聚类出的中文热门话题，点 `+` 展开可看代表推文与标签）、**增速榜**（按 `浏览/h` 排）、**热贴榜**（按总浏览量排）。后两榜支持 **分类**（全部 / AI / 财经 / 创作者）与 **时间窗**（3/6/12/24 小时）筛选，点任意一行在新标签打开原帖；顶部显示更新时间与模型，可一键刷新或收起，配色自动跟随 X 明暗主题。**与上面的「本页热门排行榜」是两个东西**：那个只排当前页面已加载的推文、纯本地零请求；这个是全站热点，数据来自第三方公开只读榜单 —— 默认取 GitHub 上 `ai-catcher/ai-data-server` 的 `feed_complete.json`（AI 汇总），可切到 `xbangdan.com` 的 `words/` 页面 + `hot.json`（官网原始榜）。扩展只发 **GET 拉取**，不带 Cookie、不上传任何本机数据、**不向 X 多发一个请求、不接 X API**；后台 10 分钟缓存，失败自动回退本地副本并显示「缓存」。设置页「排行榜 → X 榜单」可开关、切来源、清空缓存，弹窗「流速榜」页签顶部也有快捷开关。**榜单内容由第三方维护，可能延迟或临时不可用；关闭开关后组件立即移除且不再发起任何请求。** 实现上用独立的 `x-rank-parse.js`（纯函数归一化 + 链接白名单）与 `x-rank.js`（Shadow DOM 组件），不改动 `content.js` 的已验证链路
- **🌍 海外英文榜（v1.9.53）**：X 榜单新增第四页签「🌍 海外榜」，数据取自 `xbangdan.com/global/`（与官网原始榜同域名，**不新增站点授权**）。该页内嵌海外热推（v1.9.53 时实测 755 条、其中约 377 条英文，第三方页面内容会随时间变化），每条带英文原文 + 中文机翻、浏览量、点赞与分类；支持 12 类筛选和浏览 / 点赞 / 最新排序。默认只显示英文，设置页可关闭「仅显示英文推文」看日语、西语等其他语种，也可关闭中文机翻。页面约 1 MB，**只在切到该页签时才拉取**（10 分钟缓存 + 失败回退），中文三榜完全不受影响。切换「启用 X 榜单」后会立刻刷新已打开的 X 页面，开关旁直接显示当前生效状态。
- **页签图标统一（v1.9.54）**：四个页签统一为「图标 + 名称」——💬 话题榜 / 📈 增速榜 / 🔥 热贴榜 / 🌍 海外榜。图标用独立 span 控制字号与字重，页签字号与左右内边距同步收窄，窄右栏不换行；第四页签由「海外」改名为「海外榜」。纯 UI 改动，数据源、缓存策略与站点权限均不变。
- **快捷弹窗**（v1.9.24 起，v1.9.28 并为四个页签，**v1.9.47 把「过滤」调到首位、与「互关标记」互换位置，v1.9.48 把「只看未关注」提到「过滤」页签最顶部，v1.9.49 把「全部设置」入口移到弹窗右上角（「关于」页签上方），v1.9.50 页脚版权可点击跳转 X 主页，v1.9.51 起「更新说明」只展开最近 3 版、完整历史见 `CHANGELOG.md`**）：点工具栏图标即弹，页签通过 `data-tab` 关联面板、顺序可调，上次打开的页签会被记住——
  - **过滤**：**只看未关注** 一键开关（v1.9.48 起置于本页签最顶部）+ 流速过滤完整设置（**短推 / 长文** 子页签 × 速率阈值 + 总浏览量阈值、四个作用域、恢复默认）+ 内容屏蔽（宽松/标准/严格、我关注的人豁免、白名单/黑名单、自定义规则增删，正则先校验）+ 广告过滤
  - **流速榜**：**v1.9.52 起顶部新增「X 榜单 · 全站热点」快捷卡片**（右栏组件开关 + 榜单来源切换）+「徽章阈值与样式」卡片（档位图例框、飙升/爆款阈值、徽章样式、重置/保存）+「流速榜详情」卡片（开关、显示前 N 条、**显示列拖拽排序 + 勾选**、贴边隐藏、重置流速榜位置）
  - **互关标记**：标记位置、七种关系的开关与配色
  - **关于**：弹窗主题（浅色 / 深色）、附加功能开关（关系梳理 / 书签文件夹菜单 / 粘贴长文保留排版 / 显示书签数 / 回车发送回复 / 转发到微博）、更新说明、版本号

  改动即时保存并作用到已打开的 X 页面，页脚闪「已保存 ✓」；设置页各分组里的完整配置照旧全部保留
- **流速过滤**（v1.9.22 起）：在设置页开启后，**不满足任一阈值条件的推文整格隐藏**——`keep = (views/分钟 > 速率阈值) OR (总浏览量 > 绝对阈值)`。短推与长文（X Article）各一组阈值；首页/列表/博主主页/帖子详情四个作用域独立开关；详情页主帖永不隐藏；无浏览量数据的推文不参与判定（更保守，不误杀）。数据与流速热度同源（GraphQL 截获），零额外请求、无需网络钩子（层级见上方功能目录）
- **只看未关注**（v1.9.39）：开启后**首页时间线只保留我未关注的账号**的推文，已关注账号（含互关、未回关）的推文整格隐藏，用来从推荐流里发现新账号。判定复用本扩展已积累的关注关系库 `meta.rel`（与互关标记同源，**零额外请求**）；采取保守口径——只隐藏明确判定为「我已关注」的推文，**关系未知、探测不到作者、你自己发的推文一律保留**，避免误杀和刚开启时整屏变空。仅首页（`/`、`/home`）生效，列表 / 博主主页 / 帖子详情页不受影响；回复框、发帖抽屉（`#layers`）里的推文也不参与过滤；X 把地址临时改成 `/compose/post` 等浮层路由时会沿用上一次判定，不会闪烁。与流速过滤同时开启时两套隐藏标记互相协同，关掉任一个都能正确还原。适用于「为你推荐」流；若正在看「正在关注」时间线，开启后大部分推文被隐藏属正常现象
- **内容屏蔽**（v1.9.22 起）：**仅作用于推文详情页评论区**，按规则隐藏黄推 / 广告 / 引流评论。内置规则包：电报引流（必屏蔽，双正则同时命中才判，防误伤正常转帖者）+ 成人服务、博彩、钓鱼空投（高），宽松/标准/严格三级放行不同严重度；支持自定义规则（关键词/正则/域名/短符号 × 内容/昵称/用户名/链接 × 中/高/必屏蔽，与弹窗/设置页下拉一致；导入备份另可带简介字段与低强度）；白名单（我关注的人默认豁免，关注关系复用本扩展互关数据，比 DOM 兜底更准）+ 指定账号白名单/黑名单。被过滤的评论在详情页底部显示「🧹 已过滤 N 条」计数条，点开可逐条恢复（本次浏览内不再隐藏）
- **评论巡检**（v1.9.155 起）：首页/通知页按设置间隔自动只读抓取通知 All+Mentions 双路接口发现未回复评论并弹探头提醒，任意页点召唤/现在巡检立即抓取；默认开启自动 AI 起草（满足间隔/每日上限即把整批评论发往你配置的 AI 接口），页面内逐条审查、编辑、重写。草稿默认只填框；你点「发送此条/一键批量回复」后扩展代点 X 官方发布按钮逐条发送（随机间隔 2.5–4.5 秒、可停止），不点不发。支持今日免打扰、时间范围、每批条数、回复风格分身与不再回复黑名单。
- **账号备注**：设置页给任意账号加备注 + 颜色标签，时间线名字旁显示 `📝 备注`，悬停看全文。v1.9.165 修复个人主页/右栏备注重复平铺问题，备注只紧贴对应账号显示，不再撑成大片紫色背景
- **书签文件夹菜单**（v1.9.26 起，**默认关**）：**悬停推文的书签按钮**即弹出菜单——顶部显示这条推文**已保存到哪些文件夹**（或「不在任何文件夹 / 还没收藏」），中部列出全部书签文件夹并勾选当前所在，点一下即在「加入」与「移出」之间切换，底部输入名字回车**新建文件夹并立即保存**。首次加入会自动先收藏（优先点原生按钮让 X 自身状态同步，2 秒未生效再走 API 兜底）。菜单跟随 X 深浅色，文件夹列表缓存在扩展存储里所以秒开；书签文件夹是 X Premium 功能，无权限或 X 接口变更会明确提示而不是静默失败。**网络行为**：开启后，悬停推文书签按钮时扩展会带你的页面登录态向 X 自己的同源 GraphQL 接口发 GET/POST（读取文件夹列表、新建、加入、移出，含写入）；不开启则完全不发生。设置页可随时开关
- **附加功能**（v1.9.25 起，默认全关）：**显示书签数**（书签按钮旁显示收藏次数，数据来自页面响应）、**回车发送回复**（回复框里单独 Enter 发送，Shift+Enter 仍换行）。与既有 AI 回复互不干扰，只做新增不接管原有按钮（分享菜单的「复制原文（保留排版）」见下条；帖子 Markdown 复制不做）
- **粘贴长文保留排版**（v1.9.46，**默认开**，零额外请求）：在 X 时间线复制一篇长文后照常 `Ctrl/⌘ + V` 进发布框 / 回复框，扩展把被压平的换行补回来。原理：X 是 Lexical 受控编辑器，纯文本里的 `\n` 直接进 TextNode 不会渲染成新行；`inject.js`（MAIN world）在 paste 的 capture 阶段检测到「纯文本含换行、无图片/文件、且剪贴板自带的 HTML 块级标签不足以表达这些换行」时，按行生成 `<div>…</div>`（空行 `<div><br></div>`）的 `text/html`，保留原 `text/plain` 后重派发一次 paste，让编辑器按块级节点重建段落。**触发条件刻意收窄**：只作用于 X 的 `role="textbox"` / `tweetTextarea_` 编辑框，搜索框、备注框不碰；富文本与图片粘贴一律放行；超长文本（>20000 字）放行；重派发后若编辑器内容完全没变化，会补派一次纯文本 paste，行为退回未装扩展时，绝不会出现「一个字也粘不进去」。设置页「发帖工具」或弹窗「关于」可一键关闭。**2026-11-08 已由用户在桌面版真机确认生效**，不再是「未验证」状态
- **复制原文（保留排版）**（v1.9.46，默认关）：分享菜单（⋯ → 分享）底部可加「📄 复制原文（保留排版）」，从推文 DOM 用 `innerText` 提取正文原文，剪贴板同时写入带分段的 `text/html` 与 `text/plain`，不附加图片 / 作者 / 时间 / 链接。用在上一条自动修复不生效、或复制端本身就把换行丢了的情况；浏览器不支持双 MIME 时自动降级为纯文本复制
- **弹窗主题**：关于页可切浅色 / 深色，只影响弹窗本身。
- **广告过滤**（默认关）：隐藏带 X 官方推广标记的推文，误伤时关闭即还原
- **AI 工具**（复用已配的 AI 接口）：AI 菜单新增「✍️ 仿写此推」（模仿该推文写法生成你的草稿）、「🌐 翻译此推」（弹卡显示可复制）、「🧹 校对排版」（对草稿框文字断句分段，确认后替换）

## 关系梳理（v1.9.69 起，v1.9.71 改为纯后台，默认关）

**入口与结果只在扩展设置页侧栏「关系梳理」，X 页面上不显示任何按钮或浮窗。** 检测必须在 X 页面上下文借登录态发请求，所以需保持至少一个已登录的 x.com 标签页；点设置页「开始检测」后 X 页面在后台静默读取，不弹窗、不干扰浏览。与时间线统计完全独立、不需要刷时间线。一次扫描同时读取你的关注列表和粉丝列表，**立刻出结果、无需基线等待**：

- **6 个页签**：关注 / 粉丝 / 互相关注 / **对方未回关我**（我关注了 TA、TA 没关注我）/ **我未回关对方**（TA 关注我、我没关注 TA）/ 曾互关现已取关我。顶部显示账号总数与已选人数。
- **查询时段**：1 天 / 3 天 / 7 天 / 30 天 / 全部 / 自定义天数；**筛选**：只看蓝 V / 只看其他认证 / 只看未认证 / 粉丝数 / 注册年限 / 疑似封号受限 / 超过 1 年未更新 / 互动次数 / 保护近 48 小时记录（排除 48 小时内新出现的账号）。
- **区分真假取关**：X 标记账号受限（`fake_account` / `timeout` / `suspended`）或关注数为 0 的，显示「账号受限 / 关注数0」，不并入「真取关」；`followed_by` 读不到时为「未识别」，不臆测。
- **数据只存本地** `xam_mutual_v1`，可搜索、分页、忽略。检测会带登录态调用 X 自己的 Following 与 Followers 接口翻页，可能触发限流（自动退避、可随时停止）。「曾互关现已取关」依据本地历史快照。
- **批量取关**是写操作：二次确认、每次间隔 5–15 秒随机（温和模式 8–20 秒）、执行顺序打乱、随时停止、连续失败 3 次自动停。关闭开关后相关请求全部停止。
- **v1.9.71 纯后台化**：按反馈移除 X 页面上的「关系」悬浮按钮与浮窗面板，入口、操作、结果全部收进设置页侧栏「关系梳理」。弹窗「关系梳理 → 设置」直接跳到该分组；检测进度实时回显到设置页。

## 互关标记（v1.5.0 起）

在时间线上标注你与每位作者的关注关系，共七种标记：`互关`（绿）`未回关`（红）`关注我`（橙）`无关注`（灰）`本尊`（金，自己的推文）`部分已知`（蓝，只回来一侧关系）`未识别`（灰，两侧都缺），每种关系的显示与颜色均可自定义，位置默认**头像上方**，也可改**名字后面**。

- 数据同样来自页面已加载的响应（`following` / `followed_by` 字段），零额外请求、不上传任何信息
- **关系字段不全时不猜**：只回来一侧时按已知侧显示「已关注 / 关注了我 / 未关注 / 未关注我」（部分已知），两侧都缺时显示灰色「未识别」，绝不推断成「无关注」；点行同步 / 打开过其主页后字段更全
- **v1.9.62 修复误标「无关注」**：旧版把「响应里没带关系字段」当成「明确没关注」，会把已关注 / 互关的人标成 `无关注` 并写进跨天关系库。现在只采信 X 显式给出的布尔，缺失字段不推断；升级时一次性清理历史脏数据（保留所有 `true`）。因此部分 `无关注 / 未回关 / 关注我` 标记可能暂时不显示，等 X 重新返回显式 `false` 后自动恢复。
- 设置页显示已识别计数（互关 / 未回关 / 关注我 / 无关注四类计数；部分已知与未识别不计入已识别）

## 自动补全（v1.3.0 起，v1.4.0 提速为 3 路并行）

面板底部新增「自动补全」开关（默认开）：

- 对**视口内、今天有动静**的用户，后台补拉其主页第一页（约 20 条），**同时最多 3 个页签并行**、启动间隔 5 秒、15 分钟 TTL、单会话上限 60 次——比串行版快约 6 倍
- 自动补全取的是第一页，适合大多数用户；某人今天发了很多条时，**点该行**做前台全量同步（自动翻到今天边界）
- 设计上，**「自动补全」这一功能**刻意**不直接调用 X 内部 GraphQL**：那需要动态维护 queryId、伪造 `x-client-transaction-id`（混淆 JS 动态生成），易 404 也易触发风控；打开真实页面复用 X 自己的请求则天然免疫这些。（此处只描述自动补全；默认关闭的书签文件夹菜单会调用 X 自己的接口，见「数据与隐私」）
- 所有同步页的数据统一经后台服务**串行合并**入库，多页签并行也不会互相覆盖

## 爆帖灵感（v1.9.0 起）

主页顶部「有什么新鲜事？」发帖窗口的工具栏同样有「AI」按钮，但它不写回复——它帮你**找选题**：

1. 点击选择方向：🔥 热点借势（抓当前时间线可见推文作话题参考）/ 💎 干货清单 / 🙋 提问互动 / 💡 观点金句 / 📖 真诚分享 / 😄 轻松段子
2. AI 输出 5 条选题，每条含「方向 + 可直接用的钩子句」，右下角弹卡展示
3. 看中哪条点它的 **✍️ 草稿**：AI 把选题扩写成 280 字内的完整推文，自动填入发帖框
4. **你自己审核**——不点不发；你点击发布/一键后，扩展代点 X 官方发布按钮

已在发帖框打了字？选题会顺着你的方向出。发帖框与回复框的 AI 按钮自动区分场景（回复框出回复菜单，发帖框出灵感菜单）。

### 文案优化（v1.9.5 起）

菜单第一组「文案打磨 → ✨ 文案优化」：针对你**已经写好**的发帖草稿，AI 给出——

- **诊断**：2~3 条要点直接指出问题（钩子、结构、口语感、长度）
- **优化版**：保留原意改写成更抓人的版本（推荐）
- **备选 A / 备选 B**：分别换切入角度、换风格

每个版本都带「填入发帖框」按钮（填入即替换原内容，仍由你审核后发布）。与「校对排版」的区别：校对只纠错别字和排版，不动写法；文案优化会重写。

## AI 草稿回复（v1.4.0 起）

推文详情页/回复弹窗的工具栏会出现「AI」按钮：

1. 点击选择风格：智能匹配 / 极简回复 / 补充观点 / 友好提问 / 专业分析 / 幽默轻松 / 礼貌反驳 / 赞同共鸣（左上角第 1 格为「智能匹配」，第 2 格为「极简回复」）
2. 扩展读取被回复的推文内容，按所选风格起草一条 1~3 句的中文回复，**自动填入回复框**
3. **你自己审核**——不点不发；你点击发送/一键发布后，扩展代点 X 官方发布按钮
4. 不满意可点右下角「🔄 换一个」重新生成并整段替换旧草稿，或直接「🚀 一键发布」。填入/替换后回复框仍可正常手动删改（v1.9.15 起：由页面侧脚本直接调用 X 编辑器框架自己的 API 清空旧草稿，空框后**只粘贴一次**；万一两级清空都不可用，会全选回复框、复制新草稿并把**新草稿直接显示在卡片里**，按 `Ctrl/⌘ + V` 或点卡片「再试一次」完成替换，绝不会叠加多份）

**极简回复**（v1.9.14 起，取代原「简短支持」）：整条回复**不超过 14 个字**（按字符计，含标点；v1.9.17 起由 10 字放宽到 14 字），适合快速刷时间线时点到即止。它是字数硬约束，优先级高于个人风格备注里的长句偏好；模型偶尔超限，前端还会兜底裁剪。v1.9.18 起位于风格网格**左上角第 2 格**（第 1 格为「智能匹配」），菜单仍保持 8 项 / 4 行双栏对称。

配置（首次点击会引导，4 步）：接口地址、API Key、模型名、个人风格备注。全部只存浏览器本地，密钥仅用于向该接口发请求。

**个人风格备注**（v1.9.7 起加强）：作为最高优先级约束注入所有创作类任务的提示词（回复、换一条、仿写、爆帖灵感、扩写草稿、文案优化），翻译与校对不套用以免污染结果。每次 AI 调用都由后台从本地存储读取最新备注，并设置页保存后实时同步到已打开的 X 页面——**改完备注无需刷新页面**。备注中若包含轻度粗口偏好，模型可在表达情绪时使用，但不输出辱骂、歧视或人身攻击。

### DeepSeek 配置要点（v1.4.1 已核对官方文档）

| 项 | 值 |
|---|---|
| 接口地址 | `https://api.deepseek.com` |
| 模型名 | `deepseek-flash`（便宜快）或 `deepseek-v4-pro`（更强更贵） |
| Key 获取 | platform.deepseek.com → API keys → 创建 |

- **模型名注意**：`deepseek-chat` / `deepseek-reasoner` 已于 2026-07-24 停用。填旧名会报模型不存在；扩展会尝试自动降级到 `deepseek-flash`，设置保存后也会校验 Key 并自动校准模型名
- **思考模式已关闭**：DeepSeek-V4 默认开启思考模式，思维链会吃掉输出预算导致回复为空，扩展在请求里显式传 `thinking:{type:"disabled"}`
- 计费：按 token 计费，需先充值（个人轻度用充 10–50 元可用很久）；高峰时段为北京时间工作日 9:00–12:00、14:00–18:00，其余时段半价


## 按需同步（v1.2.1）

时间线只会刷到别人的原创贴，别人的评论基本不出现——所以「评 0」不代表他没评论。要真实数据，**点击面板里任意一行**：

- 扩展在**前台**打开该用户主页的「帖子+回复」标签，自动滚动翻页直到翻过今天边界（最末一条早于今天 0 点），然后自动关闭（约 5–40 秒，取决于该用户今天的量）
- 为什么必须前台：Chrome 会节流后台标签页（不渲染、观察器不触发），X 的无限滚动永远不加载第二页——v1.2.0 及之前「只统计到第一页约 20 条」的根因就在这里
- 为什么不用 X 搜索 `from:用户 since:今天`：与 Analytics 同口径没错，但 X 搜索有质量过滤，会漏掉部分回复；主页「帖子+回复」是完整的时间序列
- 同步结束后 toast 会显示「页面今日共 M 条」审计值：**新增 N 条 ≪ M** 说明抓取有漏（发我即可）；**M 本身就少**说明该内容没被页面渲染
- 正在同步时再点其他行会提示排队；一次只同步一人

> 时区提示：官方 Analytics 按 UTC 日切（北京时间早 8 点），本扩展按你本地日期切，0–8 点发布的内容归属会差一天，属口径差异。

## 粉丝数

面板新增「粉丝」列，显示每位用户的**精确**粉丝数（千分位分隔），来源是 X 推文/用户响应里自带的 `followers_count`，同样零额外请求。悬停行可看完整数字。

## 账号情报（v1.9.33 起）

统一走本扩展自己的 GraphQL 截获通道（不依赖 class 名、零额外请求），后台设置页新增「账号情报」分组，每个功能都能单独开关：

- **粉丝数徽标**：信息流、关注列表、粉丝列表里每个账号旁边直接显示粉丝数。可按粉丝量级自动配色（万 / 十万 / 百万 / 千万 / 亿 五档底色），也可附带 `粉丝/关注比`。位置可选 `单独一行`（默认，最稳不打扰头部）/ `自动换行`（头部太挤时自动换行）/ `行内`
- **质量标签**：`互关 / 关注了你 / 大V / 高互动 / 低活跃 / 疑似互粉号 / 新号 / 老号`，八项各自独立开关。判定阈值（如大V = 粉丝≥1万 且 比≥10；疑似互粉号 = 关注≥1000 且 比 0.8~1.25 且 粉丝<5000；新号 = 注册 <90 天）集中在纯逻辑层，方便调
- **内容方向标签**：按账号**简介 + 刷到的推文**判断博主主要做什么（AI编程 / 智能体 / AI视频 / AI设计 / 大模型 / 出海变现 / AI工具 / 自媒体 / 投资 / Web3 / 产品 / 成长 / 泛AI 等），每个方向一种固定颜色。内置 13 个方向词典，**可在设置页自定义**（`名称=关键词1,关键词2`，每行一个，你的词排在内置之前、权重更高）。简介命中 1 词 = 3 分、推文命中 1 条 = 1 分，够阈值才显示；兜底方向（AI工具/成长/泛AI）只在没更具体方向时才作数
- **悬停详情卡**：鼠标悬停账号，弹出卡片显示精确粉丝数、关注数、粉丝/关注比、推文数、注册时间、互动率，以及**近 7 天粉丝变化**。卡片跟随 X 当前明暗主题
- **粉丝数变化**：浏览器本地（`chrome.storage.local`）记录你刷到过的账号的粉丝数历史，**显示「近 7 天涨了多少」**，不上传、仅存本机。默认保留每位账号最多 24 个采样点、最多记录 3000 个账号
- **自适应与淡化**：徽标不遮挡时间、订阅按钮；头部太挤时自动换行。在关注 / 粉丝列表里可把**疑似互粉号、低活跃号**调淡（`flDimLowQuality`），一眼区分真人

> 未纳入的部分（本扩展已有同类或更优实现，或属生成图片类）：推文流速标（本扩展「流速热度」已覆盖）、头像速度环、生成账号名片（Canvas card）。

## 统计口径（重要）

- **统计功能**只统计你在时间线上刷到的内容，**被动统计本身**不会向 X 发送任何额外请求；但自动补全（默认开，会打开真实主页标签页）、热点/收益同步、评论巡检等主动功能会按设置联网，频率与开关见「数据与隐私」三组口径，不作「零风险」承诺
- 含义是「他今天在你时间线里出现了几条」，**不是**「他今天全站一共发了几条」——后者需要对每位作者额外请求其主页，本扩展刻意不做
- 按推文 ID 去重：来回滚动、重复加载不会重复计数
- 按推文发布时间的**本地日期**归入「今天」：跨天后自动清零重新统计
- 时间线活跃徽章的「今天/昨天」按**本地自然日**；收益、作者卡、帖子追踪等创作者数据的时间口径按设置里的**统计时区**（默认 auto：中文界面 Asia/Shanghai、英文界面 America/New_York、其他系统时区，可在设置页改选 IANA 时区），两处口径不同属设计如此
- 「昨发」同理按**本地自然日**的昨天统计，来源是一份 `{ 日期, 各账号原创帖数 }` 本地快照：扩展在跨天清空今日计数前自动冻结，随当日数据一起存进 `chrome.storage.local`，并在读取时校验日期必须是昨天（隔了几天没开扩展就显示 `–`，不会拿过期数字冒充昨天）。跨天时页面没开也不要紧——存储里留着的昨日完整统计会在下次启动时自动转成快照
- 因此：「昨发」是**你昨天刷到的**，不是该账号昨天全站发了多少；如果昨天没刷 X 或没开扩展，数字会偏低或显示 `–`。v1.9.42 起徽章悬停提示也直接写明这层口径，避免误读
- **偶尔想看某账号全站真实发帖数**：不接任何 API 也能手动查，在 X 搜索框输入 `from:用户名 -filter:replies since:2026-11-05 until:2026-11-07`（排除回复；`since/until` 用 `YYYY-MM-DD`），或直接打开 `https://x.com/search?q=from%3A用户名%20-filter%3Areplies%20since%3A2026-11-05%20until%3A2026-11-07&f=live`。X 的日期边界按自己的时区切，建议前后各放宽一天再人工核对；搜索结果也可能不全，仅适合低频手动查，不适合做自动统计
- 快照在**跨天那一刻冻结**：今天才补刷到的「昨天发布」的老推文不会追加进「昨发」。两个数字分别代表「你当天实际刷到的量」，横向可比，但都不是该账号的发帖总量
- **从旧版本升级到 v1.9.40 当天**：旧版本跨天时会直接覆盖当日数据、不保留昨日统计，所以如果你今天已经刷过 X，昨发会先显示 `–`；从下一次跨天（次日）起自动正常，无需任何操作
- 因此：必须**刷新页面后从头刷**，统计才完整；扩展装好之前已经刷过的内容不计入

## 深度解读 / 粉丝洞察 / 分享高光 / 通知升级（v1.9.282）

- **帖子深度解读**：帖子「X助手帮我」菜单里的「深度解读」入口，AI 由你自备接口（BYOK）免费生成解读与思维导图；长图导出与解读历史属 Pro。解读时原帖与引用评论发往你配置的 AI 接口，不经开发者服务器。
- **粉丝洞察**：创作者工作台数据区的「粉丝洞察」卡，**免费、默认折叠**，点开才读取近 30 天关注通知；分类按公开简介关键词在本地计算，名单与简介只存本机。点「用 AI 基于新粉数据生成选题」时，新粉分类计数与公开简介样本发往你自备的 AI 接口（BYOK），不经开发者服务器；不设 Pro 门控。
- **分享高光**：收益分享海报与文案里自动带高光句，按本地日数据算近 7/14/30/3 天曝光或认证曝光增长；无完整窗口不编数。海报模板现保留 shock + flex 两套。
- **通知升级**：通知页的通知流速徽章、父帖摘要、通知人物卡（粉丝在前）与四类提醒开关（数据变化/回复守护/版本更新等，工作台提醒设置里逐项开关）；人物卡的隐藏/屏蔽等菜单只聚焦 X 原生菜单对应项，最终确认由你在 X 界面完成，不读取私信。帖子追踪的服务端账本与达标邮件未上线、诚实降级，不计入已解锁权益。

## 数据与隐私

- 数据主要保存在浏览器本地（`chrome.storage.local`，另有少量页面 localStorage 偏好与 queryId 缓存，卸载扩展不一定清除后者）。**网络请求按默认状态分三组（与 STORE.md、docs/privacy.html 同一口径）**：
- **默认开启、可关闭**：X 榜单公开只读 GET（raw.githubusercontent.com / xbangdan.com，不带 Cookie、不含账号与本机数据，对方仍能看到 IP 等常规请求信息）；热点同步（页面可见时默认每 15 分钟重放本页自己的 HomeTimeline/HomeLatestTimeline 只读查询，刷新热点池）；收益自动同步（页面可见时默认每 3 分钟重放本页 accountOverviewDailyQuery 与 contentPageQuery 只读查询）与 90 天曝光补齐；评论巡检（首页/通知页可见时按设置间隔带登录态只读 GET 通知 All+Mentions 双路接口，发现未回复评论后满足间隔/每日上限即把整批评论、原帖与你的风格设定发往你配置的 AI 接口并弹探头提醒）；自动补全（打开真实 X 主页标签页并滚动，数据来自页面自身请求）；版本更新检查（每 6 小时向 xhelper.pages.dev/version.json 只读 GET 最新版本号，不带 Cookie、不含账号与本机数据，无独立开关）。
- **手动触发**：AI 生成/测试连接（按引擎发往你填写的接口、选 Grok 时经 X 页面 Grok 私密对话并向 grok.com 查询额度、选 Pro 时发往 xhelper.pages.dev 服务端——服务端尚未上线，当前会降级报错不假装成功；含被回复推文、巡检评论、热点/对标样本、本人帖子、待译文本与草稿、深度解读的原帖与引用评论、粉丝洞察选题的新粉分类计数与公开简介样本等相应场景内容）；评论巡检主动抓取（点召唤/现在巡检时带登录态 GET 通知 All+Mentions 双路接口）；对标账号拉取（添加/刷新/打开详情时带登录态读 users/show、UserByScreenName、UserTweets 或 user_timeline，另有自动保鲜：过期对标账号会被定期自动拉取、无独立开关，移除对标即停止）；文章导入（GET 你确认的 Markdown 地址及文中图片/封面图，再写入 X 编辑器）；转发到微博（打开 service.weibo.com 官方分享弹窗，正文发往微博、首图以 pbs.twimg.com 公开直链经 pic= 传递，你再点发布）；原创归档收集（打开 X 搜索页自动滚动）；网站联动取数（配对后点同步时先向 X 读 verify_credentials/users/show 与搜索接口，再把三类结果发往 xhelper.pages.dev）；帖子追踪（Pro 功能，手动打开追踪页签/保存/停止时向 xhelper.pages.dev 的 /api/pro/post-tracking 发起请求，含本人账号名、帖子 id、提醒目标与通知开关，达标采样含计数与帖子预览——服务端尚未上线，当前请求失败降级、邮件通知不可用；无服务端成功记录时自动轮询不发请求）；通知人物卡的隐藏/屏蔽/举报等菜单（你点击后打开对方主页并聚焦 X 原生菜单对应项，最终确认由你在 X 界面完成；私信项只打开 X 私信界面，不读取私信）；通知父帖上下文为本地渲染，不发请求。
- **默认关闭**：书签文件夹菜单（开启后带登录态向 X 同源 GraphQL GET/POST 读写文件夹）；关系梳理（手动检测后带登录态读 Following/Followers 及 v1.1 兜底、逐候选账号 UserTweets 深检，queryId 失效时可能下载 X 前端 JS 找编号；手动取关时 POST friendships/destroy.json）；网站联动（未配对时除版本检查 GET、以及你手动触发的帖子追踪/Pro 云端功能请求外零请求）。
- 发送口径：AI 草稿默认只填框；巡检审查中你点「发送此条/一键批量回复」后，扩展会代点 X 官方发布按钮逐条发送（随机间隔 2.5–4.5 秒、可停止），不点不发；「一键发布」同理需你点击。
- 会话口径：上述同源请求仅在内存中读取页面会话的 ct0 与请求认证头并复用页面自己的请求模板；不落盘、不发送给 X 以外任何方。无遥测、无第三方 SDK、无开发者远程代码（签名需在页面 MAIN world 加载 X 自身第一方模块 abs.twimg.com/x-web/*startup-dynamic-*.js 计算 x-client-transaction-id，与页面自身加载同源，不加载开发者托管代码）。
- 官网购买页：点购买时打开 xhelper.yoxp.com（仅带 plan 参数打开页面），购买通道以官网为准；扩展不向该页发送账号或本机数据。
- 时间线统计、互关标记、账号情报等被动统计只读页面自身已加载的响应；热点同步、收益同步、巡检、对标、关系梳理等主动请求按上三组口径披露，不再作「零额外请求」全局承诺。
- 四列数据：粉丝（精确数）/ 发（原创）/ 评（回复）/ 转（转推）；徽章显示「今发 / 昨发 / 评」，可选加「转」「粉」
- 多个 X 标签页同时刷会自动合并（按推文 ID 取并集）
- 想清零：面板底部「清空今日」

## 技术实现

- `src/inject.js`（页面上下文，document_start 注入）：劫持 `fetch` / `XMLHttpRequest`，通配所有 `/graphql/` 响应，按「响应体含 `full_text`」判定推文数据并抽取作者、时间与类型；同时抽取用户对象里的 `followers_count`（粉丝数）。不依赖 operation 名、queryId 与 class 名。v1.9.33 起 `pickUser` 额外抽取 `following`（关注数）/`tweets`（推文数）/`createdAt`（注册时间）/`bio`（简介），供账号情报使用
- `src/follower-lens-parse.js`（隔离世界，纯逻辑层）：从 GraphQL 结构与文本里提取用户画像——质量标签、内容方向（内置 13 词典 + 自定义）、粉丝量分级、粉丝/关注比、互动率、近 7 天粉丝变化。与 DOM/渲染解耦，挂在 `window.XAM.FLParse`，X 改版只改这一层
- `src/follower-lens.js`（隔离世界，渲染层）：独立监听同一条推文消息、自建 userStore，渲染粉丝数徽标（分级配色 + 关注比）、质量/方向标签、悬停详情卡，并把刷到过的账号写入本地历史（近 7 天变化），关注/粉丝列表支持淡化低质账号。类名统一 `xamfl-` 前缀，避免与既有徽章混淆
- `src/content.js`（隔离世界）：按推文 ID 唯一去重（接口通道判定优先于 DOM 兜底）、徽章渲染（MutationObserver + 虚拟列表复用节点时的归属复核）、Shadow DOM 面板（自动跟随 X 的明暗主题）与内置「诊断」区
- 图标（v1.9.120 起）：程序化绘制的扁平图标——深青绿渐变圆角底（与扩展 UI 主色 #0c5b4d 同系）、白色粗体几何 X、右上角琥珀四角火花，512×512 母版存 `assets/icon-master.png`，再缩放生成 `icons/icon16|32|48|128.png`（16px 档温和锐化）。旧的火星纹理图标（v1.9.45 起用）已退役：纹理在小尺寸下糊成一团，且看不出「助手」属性。配图脚本 `tools/make_social_preview.py`（PIL）以 `icon-master.png` 为唯一图标源生成 `assets/banner.png` 与 `assets/social-preview.png`；`assets/banner.svg` 内嵌同一母版的 data URI。
- DOM 兜底：读取已渲染推文的 `time[datetime]`，接口通道失效时仍可工作；回复识别基于「正在回复 / Replying to / 返信」等文案，精度略低
- 判断本人账号：读取左侧导航个人主页链接（`AppTabBar_Profile_Link`）

## 面板「诊断」区怎么看

| 显示 | 含义 |
|---|---|
| 接口通道正常（命中 N 批） | 主通道工作，数据最准 |
| 接口通道未命中 · 正在用 DOM 兜底 | 主通道失效（多半是 X 改版），数据会偏少、回复可能误判，把截图发我即可 |

## 排查

- 控制台（F12）过滤 `[XAM]`：默认静默；在 x.com 控制台执行 `localStorage.setItem('xam:debug','1')` 后刷新可开启调试日志
- 面板一直为空且徽章全灰：说明接口截取和 DOM 兜底都没生效，多半是 X 改版，把控制台报错发我即可
- **功能出现得慢**：打开任一 X 页面后按 F12 过滤 `[XAM]`，会看到一行启动耗时汇总（v1.9.18 起，无需开调试），例如「注入后 12ms 读到本地数据，15ms 完成启动，之后 1830ms 扫到首批 20 条推文（页面打开后总计 1860ms）」——**「之后 N ms」大**是 X 自己还没把推文渲染出来（正常等待）；**「注入后」数字大**说明扩展脚本注入就晚（浏览器扩展多/磁盘忙，与本扩展代码无关）；数值都不大却没功能，把这一行发我
- 改了代码后：扩展管理页点刷新按钮，再刷新 x.com
- **长文复制后粘贴仍挤成一坨**（v1.9.46 功能已于 2026-11-08 真机验证生效，此条仅供日后 X 改版时排查）：先确认扩展已重载（`chrome://extensions` 点刷新 + 刷新 x.com）。该修复依赖 X 前端优先解析剪贴板 `text/html`；若 X 改版成只读 `text/plain`，这条路会失效但**不会更糟**（会自动补派纯文本 paste 退回原行为）。此时打开设置页「发帖工具 → 复制原文（保留排版）」，改用分享菜单里的新入口复制；仍不行就告诉我，我再扩 `inject.js` 里现成的 `__lexicalEditor` 通道逐段插入段落节点
- 「换一个」之后回复框像只读（光标能前后移动，但删不掉字、也打不进字）：v1.9.11 及更早版本替换旧草稿时用 `execCommand` 直接删 DOM，导致 X 的受控编辑器内部状态与 DOM 脱节。升级到 v1.9.12 后不会再出现；**当前已卡住的那一条**，在回复框按 `Ctrl / ⌘ + A` 全选后重新粘贴一次内容即可恢复编辑
- 「换一个」后新评论出现两次（再点一次又多两份）：v1.9.12 的判定失败分支会再粘贴一次。v1.9.13 起全流程只允许一次 `paste`
- 「换一个」后旧评论一直保留、新草稿逐次往末尾追加（每次 +1 段）：根因是 **X 的受控编辑器不采纳外部设置的 DOM 选区**，「全选 + 粘贴」总是退化成在光标处追加，补派 `selectionchange`、等一帧都无效。现在的原则是：**只有编辑器真的空了才允许粘贴**，否则一律不插入，绝不叠加内容。已经堆了多段内容的回复框，点一次「换一个」即可自愈
- 提示「自动替换未完成 / 无法自动清空」：说明当前 X 前端版本既不响应合成退格，也没暴露可直接调用的编辑器实例，扩展已降级到安全路径。此时**新草稿会显示在一张结果卡片里**（可复制），回复框也已被全选 —— 按一次 `Ctrl/⌘ + V` 即可整段替换，或点卡片上的「🔄 再试一次」重新自动替换。v1.9.15 起改为由页面侧脚本（`inject.js`，MAIN world）直接调用 X 编辑器框架自己的清空 API，绝大多数情况下不会再走到这个提示
- 提示 `Extension context invalidated` / 「扩展刚更新，请刷新本页」：**扩展被刷新或更新过，但当前 x.com 标签页没跟着刷新**，页面里跑的还是旧一代内容脚本，它与扩展后台的连接已断开，所有 AI 请求都发不出去。这不是 Key、模型或网络问题。按提示点「🔄 刷新本页」或按 `Ctrl / ⌘ + R` 即可恢复；其它已打开的 X 标签页也要各自刷新。刷新会清掉尚未发出的草稿，先手动复制需要保留的内容

## 文件结构
<!-- GEN:tree -->
<!-- 本段由 tools/gen_readme_sections.js 按实际目录生成，勿手改 -->

```
manifest.json
_locales/
  en/
  ja/
  zh_CN/
src/
  assets/
  pro/
  store/
  ai-brain-core.js
  ai-sprite-core.js
  ai-sprite-front.css
  ai-sprite-front.js
  ai-sprite.css
  ai-sprite.js
  analytics-range.js
  app-ready.js
  archive-collect.js
  article-import.js
  author-card-format.js
  author-card.js
  author-insights.js
  background.js
  benchmarks-core.js
  benchmarks-ui.js
  bridge-core.js
  bridge.js
  content.js
  draft-photo-core.js
  earnings-core.js
  earnings-dashboard-core.js
  earnings-jetfuel-core.js
  earnings-sync-core.js
  earnings-tap.js
  earnings-tz.js
  earnings-ui.js
  exposure-core.js
  follower-lens-parse.js
  follower-lens.js
  follower-trend-core.js
  grok-client.js
  hover-intent.js
  i18n-core.js
  i18n-en.json
  i18n-ja.json
  i18n-sw.js
  inject.js
  insight-core.js
  license-core.js
  monetization-config.js
  mutual-core.js
  mutual.js
  onboarding-core.js
  onboarding-spotlight.css
  options.css
  options.html
  options.js
  paste-format.js
  payout-history.js
  popup.css
  popup.html
  popup.js
  post-export.js
  prompt-core.js
  qr-core.js
  reply-flight.js
  reply-review-core.js
  reply-review.css
  reply-review.js
  settings.js
  share-poster.css
  share-poster.js
  store-adapter.js
  sw-core.js
  text-core.js
  tip.css
  tip.js
  tooltip-core.js
  translate.css
  translate.js
  update-check-background.js
  update-peek.js
  update-state-core.js
  workbench-core.js
  workbench.css
  workbench.js
  x-rank-parse.js
  x-rank.css
  x-rank.js
  xct-signer.js
tests/
  helpers/
  run_all.js
  smoke_desktop.js
  test_align_0129_round10.js
  test_align_0129_round11.js
  test_align_0129_round12.js
  test_align_0129_round3.js
  test_align_0129_round4.js
  test_align_0129_round5.js
  test_align_0129_round6.js
  test_align_0129_round7.js
  test_align_0129_round8.js
  test_align_0129_round9a.js
  test_align_0129_round9b.js
  test_align_0129_round9c.js
  test_align_0130_changed_host.js
  test_align_0130_en_render.js
  test_align_0130_new_modules.js
  test_align_0130_round10_perf.js
  test_align_0130_round11a.js
  test_align_0130_round11b.js
  test_align_0130_round11c.js
  test_align_0130_round12a.js
  test_align_0130_round12b.js
  test_align_0130_round13a.js
  test_align_0130_round13b.js
  test_align_0130_round2_a.js
  test_align_0130_round2_b.js
  test_align_0130_round2_c.js
  test_align_0130_round2_d.js
  test_align_0130_round3.js
  test_align_0130_round4.js
  test_align_0130_round5.js
  test_align_0130_round6_keyboard_redirect.js
  test_align_0130_round6_nonce_echo.js
  test_align_0130_round7_leaks.js
  test_align_0130_round7b.js
  test_align_0130_round8.js
  test_align_0131_a.js
  test_align_0131_b.js
  test_align_0131_c.js
  test_align_0131_round2_a.js
  test_align_0131_round2_b.js
  test_align_0131_round2_c.js
  test_align_0131_round3.js
  test_align_0131_round4_a.js
  test_align_0131_round4_b.js
  test_align_0131_round4_c.js
  test_align_0131_round5_b.js
  test_align_0131_round5_c.js
  test_align_0136_deep_read.js
  test_align_0136_deep_read_share_hardening.js
  test_align_0136_follower_insights.js
  test_align_0136_incidental_a.js
  test_align_0136_incidental_b.js
  test_align_0136_notification.js
  test_align_0136_notification_follower_hardening.js
  test_align_0136_share_highlights.js
  test_align_0138_quote.js
  test_align_0138_round10_b.js
  test_align_0140_assessment.js
  test_article_image_caption.js
  test_article_import_code_block.js
  test_article_import_panel_collapse.js
  test_article_import_rev9_completeness.js
  test_articles_route_freeze.js
  test_audit_align_round.js
  test_audit_c_engine_pro_share.js
  test_audit_e_entry_align.js
  test_audit_earnings_hot_bench_align.js
  test_audit_fix_writing_patrol.js
  test_audit_round2.js
  test_audit_round2_a11y_i18n_docs.js
  test_audit_round4.js
  test_audit_round5_b_startup.js
  test_audit_round5_c_error_recovery.js
  test_audit_round5_d_keyboard_poster.js
  test_bench_fetch_chain.js
  test_bench_hot_composer_b.js
  test_bm_drawer_align.js
  test_broom_flight_align.js
  test_c_reference_recent_wiring.js
  test_cbatch_core.js
  test_cbatch_studio_share.js
  test_cbatch_ui.js
  test_composer_icons_row.js
  test_copilot_blue_quote_align.js
  test_creator_card_removed.js
  test_delta_arrow_colors.js
  test_doc_version_consistency.js
  test_e2e_core_chains.js
  test_e_since_payout_align.js
  test_earnings_eye_toggle.js
  test_expo_card_align.js
  test_exposure_poster_followers_align.js
  test_followers_head_trend_merge.js
  test_formula_stats_line.js
  test_fuzz_round3.js
  test_gallery_lightbox_patrol_high.js
  test_hero_mood_system.js
  test_hit_list_align.js
  test_hot_high_match.js
  test_hot_peek_align.js
  test_hot_radar_visible_fallback.js
  test_hot_row_btn_align.js
  test_hot_velocity_pool.js
  test_i18n_coverage_audit.js
  test_inline_reply_align.js
  test_layout_tip_src_hidden.js
  test_like_all_cupid_align.js
  test_monetization_config.js
  test_notif_reply_scroll_overlap.js
  test_options_esc_scope.js
  test_options_group_nesting.js
  test_panel_consistency_r11c.js
  test_panel_merge.js
  test_panel_route_align.js
  test_panel_section_separation.js
  test_panel_settings.js
  test_patrol_auto_peek.js
  test_patrol_dual_send_limit_round2.js
  test_patrol_peek_icon_align.js
  test_patrol_scan_abort_empty.js
  test_patrol_settings_align.js
  test_patrol_single_reply.js
  test_peek_position_align.js
  test_perf_budget_round8.js
  test_perf_longrun_install_round2.js
  test_privacy_consistency.js
  test_r10_e_clock_tz.js
  test_r10_f_ai_menu_first_click.js
  test_r11_d_panel_leaks.js
  test_r8_c_malformed_data.js
  test_race_quota_round3.js
  test_rel_pos_default_avatar.js
  test_release_sync.js
  test_rename_audit.js
  test_render_round3.js
  test_reply_flight_metric_alerts.js
  test_reply_style_setting.js
  test_review_sprite_inline.js
  test_round10_c_edge_firefox.js
  test_round10_d_quota_degrade.js
  test_round17_content.js
  test_round17_core.js
  test_round17_css.js
  test_round17_settings.js
  test_round17_workbench.js
  test_round18_closeout.js
  test_round18_content.js
  test_round18_core.js
  test_round18_css.js
  test_round18_d_workbench.js
  test_round18_settings.js
  test_round19_content.js
  test_round19_core.js
  test_round19_d_workbench.js
  test_round19_settings.js
  test_round20_a_css.js
  test_round20_b_core.js
  test_round20_c_content.js
  test_round20_d_panel.js
  test_round20_e_settings.js
  test_round21_align.js
  test_round21_e_settings.js
  test_round22_b_core.js
  test_round22_c_content.js
  test_round22_d_panel.js
  test_round22_e_settings.js
  test_round23_a_css.js
  test_round23_b_core.js
  test_round23_c_native_grok.js
  test_round23_d_panel.js
  test_round23_e_settings.js
  test_round24_align.js
  test_round25_b_core.js
  test_round25_c_content.js
  test_round25_d_panel.js
  test_round25_e_manifest_bg_settings_i18n_docs.js
  test_round26_a_css.js
  test_round26_b_core.js
  test_round26_c_content.js
  test_round26_d_panel.js
  test_round27_a_css.js
  test_round27_b_core.js
  test_round27_c_content.js
  test_round27_d_panel.js
  test_round27_e_docs.js
  test_round28_b_core.js
  test_round28_c_content.js
  test_round28_d_panel.js
  test_round28_e_settings.js
  test_round29_a_css.js
  test_round29_b_core.js
  test_round29_c_content.js
  test_round29_d_panel.js
  test_round29_e_settings.js
  test_round30_a_css.js
  test_round30_b_core.js
  test_round30_c_content.js
  test_round30_d_panel.js
  test_round30_e_settings.js
  test_round31_a_css.js
  test_round31_b_core.js
  test_round31_c_content.js
  test_round31_d_panel.js
  test_round31_e_settings.js
  test_round32_deep_align.js
  test_round33_b_core.js
  test_round33_c_content.js
  test_round33_d_panel.js
  test_round34_a_css.js
  test_round34_b_core.js
  test_round34_c_content.js
  test_round34_d_panel.js
  test_round34_e_settings.js
  test_round35_a_css.js
  test_round35_b_core.js
  test_round35_c_content.js
  test_round35_d_panel.js
  test_round35_e_settings.js
  test_round35_f_integration.js
  test_round36_a_css.js
  test_round36_b_core.js
  test_round36_c_content.js
  test_round36_d_panel.js
  test_round36_e_settings.js
  test_round37_a_css.js
  test_round37_b_core.js
  test_round37_c_content.js
  test_round37_d_panel.js
  test_round37_e_settings.js
  test_round38_a_css.js
  test_round38_b_core.js
  test_round38_c_content.js
  test_round38_d_panel.js
  test_round38_e_settings.js
  test_round39_a_css.js
  test_round39_b_core.js
  test_round39_c_content.js
  test_round39_d_panel.js
  test_round39_e_settings.js
  test_round40_a_css.js
  test_round40_b_core.js
  test_round40_c_content.js
  test_round40_d_panel.js
  test_round40_e_settings.js
  test_round7_a_quote_native.js
  test_round7_b_backup_toggles.js
  test_round7_c_i18n_dynamic_tables.js
  test_round9_a_security.js
  test_round9_d_release_userpath.js
  test_screenshot_align_counts.js
  test_security_audit_round2.js
  test_settings_store_align.js
  test_source_rich_card.js
  test_spirit_menu_analysis.js
  test_sprite_entry_position.js
  test_sprite_flight_sections.js
  test_sprite_follow_settle.js
  test_sprite_hands_align.js
  test_sprite_panel_align.js
  test_sprite_panel_overflow.js
  test_store_0_1_22_align.js
  test_store_0_1_24_align_batch1.js
  test_store_0_1_24_align_batch2.js
  test_store_0_1_24_align_batch3.js
  test_store_0_1_26_align_a_title_exposure.js
  test_store_0_1_26_align_g3.js
  test_store_0_1_26_align_round10_a_topic_hover_share.js
  test_store_0_1_26_align_round10_b_css.js
  test_store_0_1_26_align_round10_c_core.js
  test_store_0_1_26_align_round10_d_content.js
  test_store_0_1_26_align_round10_e_manifest_bg_settings_i18n.js
  test_store_0_1_26_align_round11_a_material_media.js
  test_store_0_1_26_align_round11_b_css.js
  test_store_0_1_26_align_round11_c_core.js
  test_store_0_1_26_align_round11_d_content.js
  test_store_0_1_26_align_round11_e_manifest_bg_settings_i18n.js
  test_store_0_1_26_align_round12_a_copilot_media.js
  test_store_0_1_26_align_round12_b_css.js
  test_store_0_1_26_align_round12_c_core.js
  test_store_0_1_26_align_round12_d_content.js
  test_store_0_1_26_align_round12_e_manifest_bg_settings_i18n.js
  test_store_0_1_26_align_round13_a_css.js
  test_store_0_1_26_align_round13_b_core.js
  test_store_0_1_26_align_round13_c_content.js
  test_store_0_1_26_align_round13_d_workbench.js
  test_store_0_1_26_align_round13_e_manifest_bg_settings_i18n.js
  test_store_0_1_26_align_round14_a_css.js
  test_store_0_1_26_align_round14_b_core.js
  test_store_0_1_26_align_round14_c_content.js
  test_store_0_1_26_align_round14_d_workbench.js
  test_store_0_1_26_align_round14_e_manifest_bg_settings_i18n.js
  test_store_0_1_26_align_round15_a_css.js
  test_store_0_1_26_align_round15_b_core.js
  test_store_0_1_26_align_round15_c_content.js
  test_store_0_1_26_align_round15_d_workbench.js
  test_store_0_1_26_align_round15_e_manifest_bg_settings_i18n.js
  test_store_0_1_26_align_round16_d_workbench.js
  test_store_0_1_26_align_round3.js
  test_store_0_1_26_align_round4.js
  test_store_0_1_26_align_round5_c.js
  test_store_0_1_26_align_round5_e_studio.js
  test_store_0_1_26_align_round5a.js
  test_store_0_1_26_align_round5d.js
  test_store_0_1_26_align_round6_c_css.js
  test_store_0_1_26_align_round6a.js
  test_store_0_1_26_align_round6b_studio_card.js
  test_store_0_1_26_align_round6d.js
  test_store_0_1_26_align_round6e_entry.js
  test_store_0_1_26_align_round7_c_css.js
  test_store_0_1_26_align_round7a_hot_less_per_account.js
  test_store_0_1_26_align_round7d.js
  test_store_0_1_26_align_round7e.js
  test_store_0_1_26_align_round8_c_css.js
  test_store_0_1_26_align_round8a_studio_mediaitems.js
  test_store_0_1_26_align_round8d.js
  test_store_0_1_26_align_round8e.js
  test_store_0_1_26_align_round9_a_topic_gallery_article.js
  test_store_0_1_26_align_round9_b_css.js
  test_store_0_1_26_align_round9_c_core.js
  test_store_0_1_26_align_round9_d_content.js
  test_store_0_1_26_align_round9_e_manifest_bg_settings_i18n.js
  test_store_0_1_29_align.js
  test_store_0_1_29_round2_part2.js
  test_timeline_pingpong_partial_scan.js
  test_timeline_scroll_jump.js
  test_tooltip_black_bubble.js
  test_trend_insight_motion.js
  test_unpushed_refs_audit.js
  test_update_peek_align.js
  test_v1_9_100_idbadge.js
  test_v1_9_101_new.js
  test_v1_9_102_tagcolor_period.js
  test_v1_9_103_notice.js
  test_v1_9_104_bulkzombie.js
  test_v1_9_105_runkey.js
  test_v1_9_106_undo.js
  test_v1_9_108_article_import.js
  test_v1_9_109_article_title_media.js
  test_v1_9_110_fixes.js
  test_v1_9_111_fixes.js
  test_v1_9_112_article_sync.js
  test_v1_9_113_segments.js
  test_v1_9_114_imgsettle.js
  test_v1_9_115_panel_toggle.js
  test_v1_9_116_default_url.js
  test_v1_9_117_art_group.js
  test_v1_9_118_arturl_migrate.js
  test_v1_9_119_ia_reorg.js
  test_v1_9_120_icon_para.js
  test_v1_9_121_caret_order.js
  test_v1_9_122_group_names.js
  test_v1_9_123_lens_rename.js
  test_v1_9_124_other_settings.js
  test_v1_9_125_caret_pin.js
  test_v1_9_126_bridge.js
  test_v1_9_127_global_search.js
  test_v1_9_127_i18n.js
  test_v1_9_127_ignore_wiring.js
  test_v1_9_127_lang_switch.js
  test_v1_9_127_mutual_guard.js
  test_v1_9_127_options_polish.js
  test_v1_9_127_popup_polish.js
  test_v1_9_128_snapshot_counts.js
  test_v1_9_129_license.js
  test_v1_9_130_tooltip.js
  test_v1_9_131_tooltip_wrap.js
  test_v1_9_132_tooltip_cursor.js
  test_v1_9_133_tooltip_shadow.js
  test_v1_9_134_article_import_format.js
  test_v1_9_135_intel_card.js
  test_v1_9_136_intel_sub_style.js
  test_v1_9_137_account_intel_rename.js
  test_v1_9_138_relationship_cleanup_rename.js
  test_v1_9_139_settings_regroup.js
  test_v1_9_141_account_intel_tabs.js
  test_v1_9_143_registration_license_rename.js
  test_v1_9_146_tag_criteria.js
  test_v1_9_147_front_i18n.js
  test_v1_9_148_account_notes.js
  test_v1_9_149_native_rewrite.js
  test_v1_9_150_prompt_presets.js
  test_v1_9_151_stray_overlay.js
  test_v1_9_153_earnings_core.js
  test_v1_9_154_earnings_sync.js
  test_v1_9_155_earnings_enhance.js
  test_v1_9_155_insight.js
  test_v1_9_155_onboarding.js
  test_v1_9_155_pricing_tiers.js
  test_v1_9_155_reply_review.js
  test_v1_9_156_earnings_dashboard.js
  test_v1_9_158_jetfuel.js
  test_v1_9_160_estimate_detail.js
  test_v1_9_161.js
  test_v1_9_162.js
  test_v1_9_163.js
  test_v1_9_164.js
  test_v1_9_165_note_host.js
  test_v1_9_166_patrol_cadence.js
  test_v1_9_167_patrol_controls.js
  test_v1_9_169_ai_sprite.js
  test_v1_9_171_front_sprite.js
  test_v1_9_173_front_panel.js
  test_v1_9_174_manual_scan.js
  test_v1_9_175_workbench.js
  test_v1_9_176_workbench_parity.js
  test_v1_9_177_regressions.js
  test_v1_9_178_light_sprite.js
  test_v1_9_179_review_intro.js
  test_v1_9_180_sprite_bubble.js
  test_v1_9_181_reference_bubbles.js
  test_v1_9_182_reference_panel.js
  test_v1_9_183_reply_human_tone.js
  test_v1_9_184_badge_icons.js
  test_v1_9_185_inline_reply.js
  test_v1_9_186_fixed_id.js
  test_v1_9_187_share_curve.js
  test_v1_9_188_tab_render.js
  test_v1_9_189_chart_window.js
  test_v1_9_190_hit_filters.js
  test_v1_9_191_live_archive.js
  test_v1_9_192_share_layout.js
  test_v1_9_193_exposure_core.js
  test_v1_9_193_exposure_modal.js
  test_v1_9_194_cards_badge.js
  test_v1_9_195_polish.js
  test_v1_9_196_reply_dot.js
  test_v1_9_197_tooltips.js
  test_v1_9_198_live_css_avatar.js
  test_v1_9_199_app_ready.js
  test_v1_9_199_reply_patrol.js
  test_v1_9_199_sync.js
  test_v1_9_20.js
  test_v1_9_200_payout_bars.js
  test_v1_9_201_benchmarks_voice.js
  test_v1_9_202_auto_sync.js
  test_v1_9_202_calc_tip.js
  test_v1_9_202_hot_sync.js
  test_v1_9_202_profile_fallback.js
  test_v1_9_203_today_and_window.js
  test_v1_9_203_tooltip.js
  test_v1_9_205_review_modal.js
  test_v1_9_206_header_parity.js
  test_v1_9_218_sprite.js
  test_v1_9_219_sprite.js
  test_v1_9_22.js
  test_v1_9_220_hot_radar.js
  test_v1_9_221_hot_align.js
  test_v1_9_222_bench_align.js
  test_v1_9_223_bench_real.js
  test_v1_9_224_sprite_full.js
  test_v1_9_225_bench_candidates.js
  test_v1_9_226_exposure_freeze.js
  test_v1_9_227_exposure_pager.js
  test_v1_9_228_chart_tip_close.js
  test_v1_9_229_bench_detail_store.js
  test_v1_9_23.js
  test_v1_9_230_bench_insight.js
  test_v1_9_231_sprite_workbench.js
  test_v1_9_24.js
  test_v1_9_25.js
  test_v1_9_256_sprite_port.js
  test_v1_9_258_dock_embed.js
  test_v1_9_259_expo_align.js
  test_v1_9_26.js
  test_v1_9_260_hover_align.js
  test_v1_9_261_hot_followers_sprite.js
  test_v1_9_27.js
  test_v1_9_28.js
  test_v1_9_29.js
  test_v1_9_31.js
  test_v1_9_32.js
  test_v1_9_33.js
  test_v1_9_34.js
  test_v1_9_35.js
  test_v1_9_36.js
  test_v1_9_37.js
  test_v1_9_38.js
  test_v1_9_39.js
  test_v1_9_40.js
  test_v1_9_41.js
  test_v1_9_42.js
  test_v1_9_43.js
  test_v1_9_44.js
  test_v1_9_45.js
  test_v1_9_46.js
  test_v1_9_47.js
  test_v1_9_48.js
  test_v1_9_49.js
  test_v1_9_50.js
  test_v1_9_51.js
  test_v1_9_52.js
  test_v1_9_53.js
  test_v1_9_54.js
  test_v1_9_55.js
  test_v1_9_56.js
  test_v1_9_57.js
  test_v1_9_58.js
  test_v1_9_59.js
  test_v1_9_62.js
  test_v1_9_63.js
  test_v1_9_64.js
  test_v1_9_65.js
  test_v1_9_66.js
  test_v1_9_67.js
  test_v1_9_68_hardening.js
  test_v1_9_68_lang_detect.js
  test_v1_9_69_mutual.js
  test_v1_9_72_tab_probe.js
  test_v1_9_73_speed.js
  test_v1_9_74_speed.js
  test_v1_9_75_stop.js
  test_v1_9_76_qid.js
  test_v1_9_77_fanfilter.js
  test_v1_9_78_acctage.js
  test_v1_9_79_suspect.js
  test_v1_9_80_old.js
  test_v1_9_81_idle.js
  test_v1_9_82_reply.js
  test_v1_9_83_lastupdate.js
  test_v1_9_84_pgjump.js
  test_v1_9_85_trunc.js
  test_v1_9_86_profile.js
  test_v1_9_87_fanonly.js
  test_v1_9_88_qid.js
  test_v1_9_90_gentle_tabs.js
  test_v1_9_91_bulkgap.js
  test_v1_9_92_reltag.js
  test_v1_9_93_blue.js
  test_v1_9_93_deep.js
  test_v1_9_94_bluedeep.js
  test_v1_9_95_tip.js
  test_v1_9_96_postexport.js
  test_v1_9_97_archive_backend.js
  test_v1_9_99_arc_section.js
  test_writing_panel_align.js
  test_xguru021_align.js
  test_xguru021_gapfill.js
  test_xguru021_gapfill10.js
  test_xguru021_gapfill11.js
  test_xguru021_gapfill12.js
  test_xguru021_gapfill13.js
  test_xguru021_gapfill14.js
  test_xguru021_gapfill15.js
  test_xguru021_gapfill16.js
  test_xguru021_gapfill17.js
  test_xguru021_gapfill18.js
  test_xguru021_gapfill19.js
  test_xguru021_gapfill2.js
  test_xguru021_gapfill20.js
  test_xguru021_gapfill21.js
  test_xguru021_gapfill22.js
  test_xguru021_gapfill23.js
  test_xguru021_gapfill24.js
  test_xguru021_gapfill25.js
  test_xguru021_gapfill26.js
  test_xguru021_gapfill27.js
  test_xguru021_gapfill28.js
  test_xguru021_gapfill29.js
  test_xguru021_gapfill3.js
  test_xguru021_gapfill30.js
  test_xguru021_gapfill31.js
  test_xguru021_gapfill32.js
  test_xguru021_gapfill33.js
  test_xguru021_gapfill34.js
  test_xguru021_gapfill35.js
  test_xguru021_gapfill36.js
  test_xguru021_gapfill37.js
  test_xguru021_gapfill38.js
  test_xguru021_gapfill39.js
  test_xguru021_gapfill4.js
  test_xguru021_gapfill40.js
  test_xguru021_gapfill41.js
  test_xguru021_gapfill42.js
  test_xguru021_gapfill43.js
  test_xguru021_gapfill44.js
  test_xguru021_gapfill45.js
  test_xguru021_gapfill46.js
  test_xguru021_gapfill47.js
  test_xguru021_gapfill48.js
  test_xguru021_gapfill49.js
  test_xguru021_gapfill5.js
  test_xguru021_gapfill50.js
  test_xguru021_gapfill51.js
  test_xguru021_gapfill52.js
  test_xguru021_gapfill53.js
  test_xguru021_gapfill54.js
  test_xguru021_gapfill55.js
  test_xguru021_gapfill56.js
  test_xguru021_gapfill57.js
  test_xguru021_gapfill58.js
  test_xguru021_gapfill59.js
  test_xguru021_gapfill6.js
  test_xguru021_gapfill60.js
  test_xguru021_gapfill61.js
  test_xguru021_gapfill62.js
  test_xguru021_gapfill63.js
  test_xguru021_gapfill64.js
  test_xguru021_gapfill65.js
  test_xguru021_gapfill66.js
  test_xguru021_gapfill67.js
  test_xguru021_gapfill68.js
  test_xguru021_gapfill69.js
  test_xguru021_gapfill7.js
  test_xguru021_gapfill70.js
  test_xguru021_gapfill71.js
  test_xguru021_gapfill8.js
  test_xguru021_gapfill9.js
  test_xguru022_align.js
tools/
  gen_readme_sections.js
  icon-preview.png
  make_icons.py
  make_icons_from_photo.py
  make_social_preview.py
  preflight.js
  release-sync.js
  sync-load-dir.js
docs/
  XGURU-STUDY.md
  privacy.html
icons/
  draft-spirits.png
  icon128.png
  icon16.png
  icon32.png
  icon48.png
  loading-spirits.png
  mood-flex.png
  mood-shock.png
  tpl-surprise.png
assets/
  banner.png
  banner.svg
  icon-master.png
  social-preview.png
store-assets/
  PERMISSION-JUSTIFICATIONS.md
  SUBMISSION-CHECKLIST.md
mobile-ai/
  icons/
  probe/
  proxy/
  src/
  tests/
  STORE.md
  manifest.json
```
<!-- /GEN:tree -->


```
x-helper-plugin/
├── manifest.json            # MV3 清单
├── README.md                # 功能与使用说明
├── CHANGELOG.md             # 完整更新历史（弹窗「更新说明」只展开最近 3 版）
├── STORE.md                 # 商店上架材料（文案 / 逐权限说明 / 隐私政策 / 拒审点）
├── src/inject.js            # 页面上下文：截获时间线响应
├── src/follower-lens-parse.js # 纯逻辑层：质量标签/内容方向/分级/关注比/互动率/近7天变化
├── src/follower-lens.js     # 隔离世界：粉丝数徽标/标签/悬停卡/本地历史 渲染
├── src/content.js           # 隔离世界：计数 / 徽章 / 面板 / AI / 爆帖灵感
├── src/archive-collect.js   # 原创推文归档收集
├── src/options.html|css|js  # 设置页（工作台风格）
├── src/popup.html|css|js    # 快捷弹窗（四页签：过滤 / 流速榜 / 互关标记 / 关于）
├── src/settings.js          # 设置读写与归一化
├── src/background.js        # Service Worker：AI 代理
├── assets/banner.png        # README 顶图（1280x420）
├── assets/banner.svg        # 矢量横幅（内嵌新图标 data URI）
├── assets/social-preview.png# 社交预览图（1280x640）
├── assets/icon-master.png   # 扩展图标主图（512×512 RGBA，四角透明）
├── icons/                   # 16 / 32 / 48 / 128 图标（由主图缩放生成）
└── tools/                   # make_icons_from_photo.py 为图标源；make_social_preview.py 同时生成两张配图
```

## 开源与致谢

本项目以 **AGPL-3.0-only** 发布，协议全文见根目录 `LICENSE`。

本扩展基于开源扩展 **XGuru（蓝V大神）**（https://github.com/mileson/xguru，作者 mileson / 超级峰，AGPL-3.0-only）二次开发：多项功能实现、AI 小精灵形象与动效、风格模板图标、铃铛图标等移植或对齐自 XGuru，在此致谢，移植部分保留原版权与协议声明。「X助手」名称、图标与 xhelper.yoxp.com 域名为 @lostindream 的品牌标识，不随 AGPL 协议授权；二次分发请更换品牌名称与图标，避免混淆来源。
