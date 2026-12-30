# 第八层代码审查 · 第二段：数据解析与状态（2026-12-28）

标尺：`docs/design-review-20261228.md` 第三层八条（本地权威多账号隔离、接口编号候选链推广、缓存可丢自愈、备份剥服务端键、解析归一收口、指标单源、旧键到期清理、状态权威表）。
范围：存储键与换仓（settings/sw-core/background/options/workbench）、接口编号与缓存（inject/content/grok-client/earnings-tap/bridge/visibility）、解析与指标（*-core/module-adapter/earnings-ui）。只审不改，未动代码。
档位：**当场删改**＝下一批可直接做；**登记挂账**＝排期做；**待拍板**＝Stone 定口径后才动。

## 基线量化（静态 grep，2026-12-28 HEAD cdadb98）

| 指标 | 数值 |
|---|---|
| 存储调用 | chrome.storage.local get 159 处 / set 124 处（set 分布 15 文件，workbench.js 独占 47）；onChanged 仅 18 处 / 11 文件；storage.session 1 键，sync/IndexedDB 为零 |
| 存储键 | 静态 `_vN` 键 74 个（账号域表 40 + 非账号域 36，另无后缀 2 个）；动态键族 8 族；键名字面量含消息类型共 149 个，settings 键表只登记 62 个 |
| 账号域表副本 | 5 份字面副本（settings / sw-core×2 / workbench-core / options 回退，background 回退另计），集合一致靠测试锁 |
| 主动调用 GraphQL 操作 | 21 个；完整候选链（捕获>资源计时>缓存>现行>旧、404 换号淘汰、成功入缓存、429 停）仅 1 个（AboutAccountQuery）；单一写死编号 6 个（书签 5 + Grok JWT 兜底） |
| 双形解析 | 同行 snake+camel 回退约 360 行 / 11 文件（inject 145、module-adapter 94、earnings-sync-core 65）；用户对象解析至少 9 处、推文对象至少 6 处 |
| 指标副本 | 势能分公式 4 份、分档阈值 1000/10000 至少 7 处、流速格式化 7 份、收益预估组装 3 份、时区解析 7 份 |
| 内存状态 | 顶层 let 672 处（workbench 143、content 138）；window.__xam* 103 处；「同口径/逐字同」类人肉同步注释 356 处 |
| core 导出面 | 17 个 *-core.js 共导出 531 个符号，134 个（25%）生产零引用 |

## 第三层八条核验结论

1. **本地权威、多账号隔离：大体达成，一条真串号通道。** 40 键账号域表完整全活、换仓事务+保险库封顶 5 账号+门控判定成立；但换仓失败时 workbench 无条件继续读账号域键（S2-01），options 三处直写不过门。
2. **接口编号候选链推广：未推广。** 样板链只长在底细接口一处；书签（唯一对外写入通道）与 Grok JWT 单编号无自愈，X 轮换即整功能死（S2-05/06）。
3. **缓存可丢自愈：可丢合格，自丢缺失。** 缓存删掉都能重算、无一处是唯一数据源；但 qid 缓存无校验可被页面毒化且不淘汰（S2-08），模板缓存 404 不自淘汰（S2-09）。
4. **备份剥服务端键：达成。** 导出/导入/云同步三处对服务端 3 键与模板凭据口径一致，crafted 备份伪造 Pro 主通道已封；次级面 SW 通用 sanitize 不齐（S2-14）。
5. **解析归一收口：未达成。** 360 行双形回退散在 11 文件，用户解析 9 份、推文解析 6 份（S2-11）。
6. **指标单源：未达成。** 势能分四份公式、收益组装三份且已漂移、界面重算均值/涨跌幅；heatRise/heatHot 可调设置无消费方，改了图例变徽章不变（S2-15~18）。
7. **旧键到期清理：半达成。** DEAD_KEYS 有但无到期机制，迁移标记只增不减，死键/死监听/只写不读键各有残留（S2-20）。
8. **状态权威表：未建。** 现有键表只答账号域/导出分类，不答主人/写者/同步/上限/到期；表外至少 15 个存储键无登记（S2-03）。第三层明说权威表先行，这是本段第一优先级。

## 清单

### 腐化 / 架构

**S2-01 换仓失败仍读账号域键（真串号通道）**
位置：workbench.js:3596 发 xam_account_swap 后回调无条件 done() 继续 loadData，不看响应 blocked、不看 lastError、不查 accountGate；options.js:3537/3882/2853 三处直写账号域键不过 withSwapGate（只护导出/导入）；settings.js:1099-1101 运行时门控只看标记不看 mismatch。
违反：第三层多账号隔离不串号。SW 回 failed（如配额拒写）时新身份直接读旧账号收益/对标/草稿并可能写回。
建议：换仓响应 blocked/lastError 时中止读账号域键或过 accountGate；options 三处直写加 withSwapGate。
档位：当场删改（本段最优先）。

**S2-02 守卫测试盲区：新键漏登记**
位置：tests/extension-regression-mutual.test.js:58-66 只扫顶层 src/*.js、只认单引号 'xam_..._v[12]'；子目录 22 文件、动态族、无后缀键全漏。xam_visibility_v1（store/visibility/background.js:11）即由此漏登记，不在任何键表/导出表；GLOBAL_OK 含已无生产方的 xam_bk_history_v1/xam_bk_tweets_v1 与重复的 xam_celebrate_v1。
违反：第三层旧键登记、第七层模块登记。测试全绿但绿得不全。
建议：守卫扩到递归+动态族+无后缀键；GLOBAL_OK 删死键与重复；visibility 强制登记（备份去留见 S2-14）。
档位：当场删改。

**S2-03 状态权威表未建**
位置：settings.js:1033 storageKeys 只登记分类；表外至少 15 键无登记（xam_license_v1/xam_claim_v1/xam_pending_v1/xam_diag_logs_v1/xam_hot_peek_pos_v1/xam_xrank_cache_v1/xam_tr_cache_v2/xam_visibility_v1/xamAuthorAboutCache/xam_as_lock_v1/xam_bridge_v1/xam_opened_tabs_v1/xam_schema_v1/xam_first_run_v1/update-state 三键）；键表 5 份副本靠测试锁集合，options/background 回退副本不在锁内。
违反：第三层状态权威表先行（每状态指名唯一主人）；第七层登记机制。
建议：建权威表（键/状态、唯一写者、读者、作用域、真相源、内存镜像、同步通道、上限/TTL、迁移到期），40+36+8 族全入表，新键先登记再写；加测试：src 存储键字面量必须在表中。5 副本登记为已知复制，改表五处同步进定版清单。
档位：登记挂账（本段第一优先级，先于弹窗同步/长会话治理）。

**S2-04 同步覆盖不全：内存镜像陈旧、整包写回盖新值**
位置：workbench.js:1831 唯一 storage 监听只覆盖 update/hot/earn/archive/data/content 六组；studio/bench/voice/ask/trend/advice/uiPrefs/followerInsights 等内存态（workbench.js:270-342）跨页签/弹窗/设置页改了本页不刷新，persist 整包写回可能盖掉新值；fanSave 的 Web Locks+updatedAt 防护（workbench.js:8920）是样板但仅一处。长会话容器大体有封顶（heat 3200/pageTweets 800/tweetDataStore 6000 等），风险在陈旧不在泄漏。
违反：第三层状态权威（同步通道未登记）。
建议：随 S2-03 逐键标注同步通道，未覆盖键加监听或登记「仅本页/重开刷新」；整包写回统一走 fanSave 式 updatedAt 防护。
档位：登记挂账。

### 接口编号与缓存

**S2-05 书签 5 操作单编号、无自愈，403 误报无 Premium**
位置：content.js:4528-4534 BK_OPS 五操作各一写死编号；bkGqlOnce:4612 无候选/发现/成功缓存，404 不在 BK_RETRY_STATUS:4602 内直接永久失效；403 一律映射 NO_PREMIUM（content.js:4657/5191），编号轮换回 403 会误报没权限。429 处理本身是全仓最好（退避+retry-after+写 POST 只重试 429+幂等 id）。
违反：第三层不写死单一编号、候选链推广。
建议：候选链推广到书签：发现（资源计时/脚本扫描）>成功缓存>内置候选表，404 换号；写操作自动重发口径待拍板（见 S2-22）。
档位：登记挂账（口径随 S2-22）。

**S2-06 Grok JWT 单选不换号、缓存不绑账号**
位置：grok-client.js:258/562 捕获>发现>写死默认只取第一个，404 直接抛 jwt_http_404 不试下一个、不淘汰 window.__xamGrokJwtQueryId，同会话每次额度查询重复撞死编号；JWT 缓存只按 exp 复用（554-592），同页切号后查的是上一账号 token，401 才淘汰（622）切号不触发。
违反：第三层候选链、多账号隔离。
建议：404 换候选并淘汰缓存编号；JWT/捕获 auth 绑 ct0/账号指纹。
档位：登记挂账。

**S2-07 关系三接口与通知双路：成功不入缓存、429 不停**
位置：Following/Followers/UserTweets 半链（inject.js:1784-1791/2265-2324/3144-3160）内置候选成功不写缓存、404 不删缓存，候选[0] 轮换后每次扫描先白撞一次 404 永不自愈；深检 mutDeepRun:3018-3021 只重发现一次丢弃返回值、从不试候选[1]，与列表/对标路径行为不一致；通知 rvFetchMentions:3648-3655 首路 429 仍走第二路、模板失败补打硬编码兜底且结果覆盖原结果，原 429 被 404 掩盖巡检限流落账拿不到（TweetDetail 同款但只成功覆盖，口径不一致）；bridge.js:133-149 typeahead 429 后仍发 adaptive；visibility 429 写 unknown 行消费当日 due（store/visibility/index.js:155-160、background.js:158-172）；收益重放 earnings-tap.js:469-500 非 ok 一律 false、自动同步无 429 冷却落账。
违反：第三层候选链（404 换号/成功入缓存/429 立停样板口径）。
建议：当场项——404 换候选时删缓存、候选成功写缓存；通知 429 不走第二路不补打兜底、兜底失败不覆盖原结果。挂账项——深检试候选表三路径统一、visibility 429 不消费 due、收益自动同步加 429 冷却对齐热点侧。
档位：当场删改 + 登记挂账。

**S2-08 qid 缓存可被页面毒化**
位置：inject.js:2278 读 localStorage xam_mut_qid_188_* 任意字符串直接拼 URL（2567/2801/3891 未 encodeURIComponent）；页面脚本可写 localStorage，轻则每次扫描白撞 404，重则 ../ 改路径把带 ct0 的 GET 打到别的 v1.1 端点。About 侧有正则校验（3520）作样板此处没跟。旧键 xam_mut_qid_UserByScreenName 仍在读（2333）从不清理。
违反：第三层缓存可丢自愈、旧键到期删；安全面。
建议：qid 缓存读入加 About 同款正则校验，拼 URL 处 encodeURIComponent；旧键读后即删。
档位：当场删改。

**S2-09 模板/数据缓存坏了不自丢**
位置：热点恢复模板 404 时因 !(hotTpl&&hotTpl.url) 不走重发现（inject.js:3997），死模板每轮自动同步重复撞；收益模板同理不进分析页永不刷新；作者底细缓存 author-insights.js:136-148/164-175 载入只验 fetchedAt 不验字段与 handle 对键，crafted 记录可在键 A 下展示 B 属地达 24h 并整包回写毒化；书签文件夹缓存无 TTL（content.js:4743-4777），列表 op 编号若死旧文件夹永久展示可点写，bkSaveCache:4767 在 owner 校验前已刷新时间戳白压 10 分钟刷新。
违反：第三层缓存可丢自愈（可丢合格、自丢缺失）。
建议：模板连续 404/400 删存储模板走重发现，落盘加 capturedAt+TTL；底细缓存字段级消毒+handle 对键+schema 版本；bkSaveCache 时间戳移到 owner 校验之后（当场）。
档位：当场删改（bk 时间戳）+ 登记挂账。

**S2-10 UserByScreenName 死分支与 429 重发现**
位置：inject.js:2331 用 mutTpl（Following 模板）正则提取 UserByScreenName 编号恒为空，真模板 mutUserTpl:1879 对标路径用对了；lookup 失败不分状态（2348/2358-2360），429 也触发 12 秒脚本扫描+重试。
违反：死代码；第三层 429 立停。
建议：mutTpl 改 mutUserTpl；lookup 回传 status，429/403 不重发现。
档位：当场删改。

### 解析与指标

**S2-11 解析归一未收口：用户 9 份、推文 6 份**
位置：双形回退约 360 行/11 文件（inject 145、module-adapter 94、earnings-sync-core 65、reply-review 26）；用户解析 inject 六处（probeUserNode:98/pickUser:1103/extractAuthorRecordFromNode:713/xamUserResult:2006/mutNorm:2378/mutNormV11:2473）+ follower-lens-parse.js:41-61 + module-adapter.js:739-775 + reply-review.js:1835-1873 + bridge-core.js:130-149，earnings-sync-core 同文件 host 提取 4 份；推文解析 inject/module-adapter/reply-review/earnings-sync/benchmarks/x-rank 六处，归一后字段名 views/impressions/imp、likes/l 并存。content.js 只吃归一数据是对的。MAIN/ISOLATED 双世界不能共享运行时对象，但 paste-format.js 已有双世界同文件装配先例。
违反：第三层解析归一收口一处。X 改字段名要改 9 处，漏一处恒空（relationship_perspectives 漏扫先例 inject.js:661-685）。
建议：新建纯函数解析核（用户/推文/计数/关系四件套）双世界装配，先迁 inject 与 module-adapter 两大头（239/360 行），其余随对齐轮次迁；迁移期双形 fixture 测试锁口径。体积对冲待拍板（S2-22）。
档位：登记挂账。

**S2-12 数值归一 helper 语义各异**
位置：num/finite/count 每 core 一份语义不同：earnings-core.js:28 只认 number，dashboard/sync 认数值字符串拒 null/''/true，exposure-core.js:17/workbench-core.js:9/text-core.js:51 Number() 全认（null→0），insight-core.js:18 认字符串封顶 1e12。同一字段过不同模块缺失可能变 0、字符串可能变 NaN。保留期常量（daily 400 天/backfill 15 天/trace 3 天/postSnaps 14 天/hot 24h/bench 30 天）散落无表。
违反：第三层解析归一、算不出诚实标（缺失变 0 即编数风险）。
建议：数值归一收进 text-core 两档（strict/loose）登记语义；保留期进 S2-03 权威表 TTL 列。
档位：登记挂账。

**S2-13 时区解析七份、ja 回退不一致**
位置：settings.js:640 resolveTimezone（正源）、earnings-tz.js:85+72 第二份正源、workbench.js:381/earnings-ui.js:128 回退副本、module-adapter.js:96/content.js:2199 回退写死上海、options.js:3665 auto 走系统时区。ja 界面 auto 时各模块落点不同（系统/上海），同一时刻切日不同，粉丝桶/曝光桶/今日实时跨日错位；日键计算多份，toISOString().slice(0,10) 手写 52 处。
违反：第三层指标单源（日界即指标口径）；硬编码。
建议：options 改走 settings.resolveTimezone（当场，同 S2-16）；删回退副本只留解析一份+换算一份（挂账，manifest 顺序已保证 settings 先行）。
档位：当场删改 + 登记挂账。

**S2-14 备份次级面不一致**
位置：主通道已封（见核验 4）。次级：SW planImportApply（background.js:952-1090）只兜服务端/模板/保险库等，其余键 patch[k]=extra[k] 原样落盘（1020），注释宣称「不变量须在写入层成立」（870-871）只对服务端键成立；导出侧其余账号域键原样进文件（options.js:1236），键内混入 token 形字段会带出（本地毒化才成立，风险低）；copilot/hot_peek mutedUntil 导入不钳制，crafted 备份可远期静默；未进备份用户数据无登记理由：xam_visibility_v1、post_tracking 趋势、resurface 账本、xam_hot_peek_pos_v1（workbench_pos 却导出了）；云同步只同步对标/persona 且 preferences pull 后丢弃不应用（workbench.js:4358-4372），偏好推上去拉不回来。
违反：第三层备份剥键口径完整性、旧键/新键登记。
建议：visibility/resurface/post_tracking 趋势备份去留逐键登记；hot_peek_pos 入 EXPORT_UI（当场）；SW 通用 sanitize 补齐或改注释口径；mute 钳制。云同步定位待拍板（S2-22）。
档位：当场删改（hot_peek_pos）+ 登记挂账。

**S2-15 流速/势能分四份公式、heat 阈值死设置**
位置：势能分公式（流速40+互动率25+转赞比20+藏赞比15）四处逐字重复：insight-core.js:31、workbench-core.js:339/3743、content.js:3072；归因阈值三处且 workbench.js:9753 展示阈值 0.2 与归因 0.35 不一致未登记；分档 1000/10000 至少七处；格式化七份（text-core.js:107 正源，面板版恒一位小数是明示双口径，其余五份纯副本）。更重：settings.js:103 heatRise/heatHot 可调设置弹窗/设置页都能改（popup.js:129、options.js:426），但无任何消费方读它，content.js:3005 明说已改固定阈值——用户改阈值图例变徽章不变，死状态误导。
违反：第三层指标单源；死代码/死状态。
建议：公式/分档/归因收进一个 core（insight-core 现成但零消费，见 S2-19），格式化只留 text-core+面板版两登记口径；heatRise/heatHot 可调还是固定待拍板（S2-22）。
档位：登记挂账（收口）+ 待拍板（可调 vs 固定）。

**S2-16 收益预估组装三份且已漂移**
位置：rpmBands+historyFallbackEst+dashboard+earningsEstimate 组装三遍：workbench.js:3005、earnings-ui.js:135、options.js:3663，注释都写「同工作台口径」人肉对齐。已漂移：总收益来源工作台 meta.total ?? data.earnTotal（3032）另两处只认 meta.total；时区 options auto 走系统时区另两处按语言（同 S2-13）。同一账号面板能出预估、设置页可能出不来或日界不同数字对不上。
违反：第三层指标单源、界面只展示不计算。
建议：earnings-dashboard-core 加组装函数（入参 meta+data+zone），三处只传参；options 时区改走正源。
档位：当场删改。

**S2-17 资格门槛/RPM/行业均值常量多源**
位置：500/500000 至少四源（earnings-core.js:14、workbench-core.js:2949 整份复制、workbench.js:5533 字面量、options.js:3540+3822 文案）；参考单价 $0.8/千次正源 earnings-dashboard-core.js:943，渲染层 workbench.js:9454 又写兜底；蓝V占比 0.1 六处字面量；CYCLE_DAYS 与 CAL_CYCLE 同文件重复定义，窗口 [P-16,P-2) 两处各算。热点门槛「近24h 且 views≥500」写死至少七处（workbench.js 四处、workbench-core.js 三处），sanitizeHotCache 毒值判定依赖此门槛漏改误删缓存。
违反：硬编码；第三层指标单源。X 改门槛漏改一处面板与设置页进度不一致。
建议：门槛只留 earnings-core 一份；0.8/0.1/热点门槛提为 core 导出常量，渲染层只读。
档位：当场删改。

**S2-18 粉丝总数六路拼界面、界面重算均值**
位置：粉丝总数六路来源优先级拼在 workbench.js:3705-3760（authors.fc→profile 快照→earnings meta→涨粉快照→DOM 刮取→接口→概览重放），另有 followerAcct():8877 三路兜底，profile 键三个写者，无登记表；界面重算 prevShare/avgShare（workbench.js:5673，与 workbench-core 两份均值逻辑三份并存，均值口径未写明）、涨跌幅（6302）、内联金额估算（2559）；近7天 dashboard last7 与 earnings-core.js:436 trend7 两套同名指标。好的部分：涨粉趋势/今日实时/帖子归因已单源，是全仓最接近第三层口径的三块。
违反：第三层指标单源、界面只展示不计算、状态权威（多写者）。
建议：粉丝总数优先级抽 core 函数并登记；均值/涨跌幅下沉 core；trend7 与 last7 二选一或登记差异（口径待拍板 S2-22）。
档位：登记挂账。

### 硬编码 / 死代码

**S2-19 死代码：整文件注入零消费 + 测试专用函数**
位置：insight-core.js 210 行在 manifest 注入段（manifest.json:127）生产零引用（XAM.InsightCore 只出现在本文件），仅两测试在用，其 scoreTweet/formatVelocity 正是 S2-15 该收口的正源；测试专用生产零调用函数 earnings-core.js:217/621/634、earnings-dashboard-core.js:986/586（与 earningsEstimate 重叠）；ai-brain-core.js ENGINES/PRICING_URL/SYNC_STATE_KEY 整组未接线常量（Pro 服务端未上线半成品）；core 导出 134/531 生产未用，API 面无主次。公开 bearer 硬编码 5 文件各一份（bridge/content/grok/inject/visibility）。
违反：死代码；第四层体积预算（注入零消费文件白占体积）。
建议：insight-core 接为流速单源或摘注入（待拍板 S2-22）；确认无入口的测试专用函数删函数+测试；bearer 收口一处登记轮换只改一处。
档位：当场删改（测试专用函数/bearer 登记）+ 待拍板（insight-core）。

**S2-20 旧键无到期机制、残留清单**
位置：DEAD_KEYS 2 键+5 前缀仅 onInstalled 删（background.js:22-35），无引入/到期版本永久执行；xam_schema_v1 只写不读（background.js:21/35 全仓仅两处）；xam_posts_v1 无生产方，只剩导出表+onboarding 计数读（options.js:4038-4045），旧数据随备份永久旅行；xam_bk_history_v1/xam_bk_tweets_v1 无生产消费不在 DEAD_KEYS 存量永久残留；resurface.js:275 监听原版 acct:<owner> 键本仓从不写，死监听；一次性标记 xam_rel_clean_v2/xam_earn_purge_v2 与 settings 内 8 处迁移（posV/heatV/tzV/relPosV/panelMergeV 等）只增不减无清单；showViews/feedViewsCount 双名同步写三处双判，旧名退役无登记；清空数据只清 storage.local（workbench.js:4092），session/localStorage 残留。动态族总量缺口：deep_read/resurface/spirit_pause 账号数无上限（spirit_pause 过期永不删），post_tracking trend 键数无封顶无过期清扫；card-tab 清扫 storage.get(null) 读整库（actions.js:163）。
违反：第三层旧键登记到期删、缓存封顶。
建议：当场——bk 两键入 DEAD_KEYS、schema 删或真用、acct: 死监听删、card-tab 清扫改 getKeys。挂账——权威表加迁移到期列、showViews 定退役版本、动态族账号数 LRU 与 trend 键封顶清扫。xam_posts_v1 去留待拍板（S2-22）。
档位：当场删改 + 登记挂账。

**S2-21 账号域表五副本与全局共享口径未登记**
位置：40 键表五份字面副本集合一致靠测试锁（S2-03）；data/meta/fl_hist/fl_dom/AuthorNotes 全局跨账号共享（观察数据，xam_data_v1.self 是身份源）口径未成文登记；保险库满 5 账号静默淘汰最旧（sw-core.js:88）用户无感知。
违反：第三层多账号隔离口径登记；第七层单一来源（副本靠测试锁可维持，但须登记）。
建议：全局共享与淘汰口径登记进权威表；淘汰是否给用户可见提示待拍板（S2-22）。
档位：登记挂账 + 待拍板。

**S2-22 待拍板汇总**
1. 书签写操作（建文件夹/加入/移除/CreateBookmark）与 FavoriteTweet 404 时是否允许自动换候选编号重发——404 理论未受理但属写通道；或只对读操作推广候选链、写操作失败明示。我的推荐：读操作全推广；写操作允许换号重发一次（404 未受理语义明确，且已有幂等 id 防重复），失败明示不静默。
2. heatRise/heatHot 可调还是固定对齐原版。推荐：固定（与 content 现行口径一致），删设置项与弹窗/设置页入口，图例写死三档；可调的价值低于口径漂移成本。
3. insight-core 接为流速/势能单源还是摘注入。推荐：接为单源（S2-15 收口正好用它），摘注入只是省 210 行，收口收益更大。
4. 解析核收口体积对冲：新文件双世界装配增体积，按第四层预算须指名砍什么。推荐：以删五份格式化副本+双形回退净减对冲，先迁两大头实测净值再定，不预先上调预算。
5. xam_posts_v1 旧数据继续随备份旅行还是到期丢弃。推荐：登记到期版本后丢弃（无生产方多年，onboarding 计数改读现行键），丢弃前一个定版周期在设置页提示。
6. 云同步定位：只同步对标/persona 是有意小范围还是扩全量；preferences 拉不回是 bug 还是未做完。推荐：登记为有意小范围，preferences pull 应用补上（推了拉不回是 bug 口径），不扩全量与本地备份重复。
7. data/meta/fl/AuthorNotes 全局跨账号共享是否确认有意；保险库满 5 账号静默淘汰是否提示。推荐：共享确认有意并登记（观察数据非本人数据）；淘汰加一次可见提示，不静默丢账号数据。
8. trend7/last7 与粉丝总数优先级口径。推荐：last7 为正源 trend7 退役，粉丝优先级抽 core 后登记成表。
档位：待拍板。

## 汇总

共 22 项：当场删改 8（S2-01/02/07 部分/08/10/13 部分/16/17，及 S2-09/14/19/20 的当场子项）、登记挂账 12（S2-03/04/05/06/11/12/15/18/21 等）、待拍板 1 项汇总 8 问（S2-22，含 S2-15/19/20/21 的拍板子项）。
最重三项：S2-01 换仓失败串号通道须先堵；S2-03 状态权威表未建是第三层欠账且为后续同步治理地基；S2-05/06 书签与 Grok 单编号无自愈，X 轮换即死。
本段未改代码、未提交；Stone 确认清单后按档位分批改，每批全量测试 + 试用包实测。
