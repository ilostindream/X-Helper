# 第八层代码审查 · 第一段：注入与扫描总线（2026-12-28）

标尺：`docs/design-review-20261228.md` 前七层，重点第四层五条（滚动期零装饰零布局读、装饰可关、选择器登记探针、观察总线收口、体积预算只降不升）。
范围：manifest 注入六段、MAIN world `inject.js`、观察/扫描/滚动状态总线（`settings.js` 内）、各模块装饰扫描。只审不改，未动代码。
档位：**当场删改**＝下一批可直接做；**登记挂账**＝排期做；**待拍板**＝Stone 定口径后才动。

## 基线量化（静态 grep，2026-12-28 HEAD 59b2b36）

| 指标 | 数值 |
|---|---|
| 注入总量（六段 JS+CSS） | 6,096,715 B；document_start 2,312,699 B（MAIN 310,406 + ISOLATED 2,002,293），document_end 3,293,824 B，document_idle 三段 490,192 B |
| MutationObserver 构造点 | 17 处；走总线订阅的模块 5 个（content / follower-lens / translate / archive-collect / x-rank） |
| ResizeObserver / IntersectionObserver | 4 处 / 0 处 |
| setInterval 构造点 | 28 处（常驻 tick 已合并单 800ms 分发，其余多为临时/回退） |
| scroll/wheel/touchmove 监听点 | 42 处，passive:false 仅 3 处（自有面板 wheel，见 S1-20） |
| querySelector / querySelectorAll | 807 / 357 处（content.js 占 240 / 111） |
| 布局读 | getBoundingClientRect 190、offset* 119、client* 46、getComputedStyle 28 |
| data-testid 硬编码 | 55 个不同值、257 处引用、散在 19 个文件（content.js 37 个不同值） |
| location.pathname 路由判定 | 127 处、23 个文件 |
| attachShadow | 18 处 |
| 最大文件 | content.js 12,892 行、workbench.js 12,713 行、inject.js 4,029 行、ai-sprite-front.js 3,847 行、settings.js 1,310 行（多职责，见 S1-07） |

## 第四层五条核验结论

1. **滚动期零装饰零布局读：未达成，且是主动取舍未登记。** 脏集即时装饰是为防停滚批量撑高跳动（content.js:10127 注释、follower-lens.js:520、translate.js:813），与第四层字面冲突。现有实现是「滚动期只延后次级装饰」：content 次级组（rel/note/heat/views/创作钮/书签数）延后（content.js:2782），但徽章、作者卡、广告/流速过滤、recordFromDom 仍滚动期即时跑（content.js:2662 scan 全程）。须 Stone 拍板改口径或改实现（S1-01）。
2. **装饰可关：大体达成，两处缺口。** 徽章/互关/备注/流速/浏览量/作者卡/账号情报/翻译/通知引用原帖/精灵入口/书签数/微博转发均有开关（settings.js DEFAULTS）；通知人物卡只有 cards/native 两档无关闭档，创作钮与精灵入口共用 aiSpriteTweetEntry 一开关（S1-04）。
3. **选择器登记探针：未建。** 无登记表、无失效探针报告；只有零星常量（TWEET_ARTICLE_SELECTORS content.js:1924、app-ready.js:13）。X 改版失效靠用户截图发现（S1-05）。
4. **观察总线收口：做了一半。** Mutation 总线 5 订阅者已收；自挂观察器、滚动监听、各自 lastScrollAt 仍大量存在，中央 isScrolling 仅 4 处外部调用（S1-06）。
5. **体积预算只降不升：守卫存在但口径已破。** 只有 document_start 上限且刚上调过，总注入量无上限（S1-09）。

## 清单

### 腐化 / 架构

**S1-01 脏集即时装饰与第四层总原则字面冲突**
位置：content.js:10121 scanGuard（脏集 return 0）、follower-lens.js:520、translate.js:813。
违反：第四层「滚动期零装饰」。现口径是原版 rAF 即时装饰防停滚撑高跳动，注释有实测依据，但与 Stone 刚确认的总原则不一致，属未登记偏离。
建议：二选一登记——(a) 总原则改写为「滚动期零撑高装饰、零布局读，行内徽章类可即时」并逐项列白名单；(b) 严格零装饰，接受停滚补齐跳动并用占位保高对冲。我的意见 (a)，跳动是 Stone 实测痛点，徽章行内不撑高。
档位：待拍板。

**S1-02 滚动期仍跑的装饰与布局读未清单化**
位置：content.js:2662 scan（徽章 2760 前后、adFilter/rateFilter 2802、scanAuthorCards 2820 前后尾巴前）、scanTail 滚动期 1600ms 节流仍跑 decorateToolbars 等（content.js:2814）；长滚 2.5s 强制补齐次级装饰（content.js:2591 deferDecor）；tick 长滚 3s 放行一轮（settings.js:1280）。
违反：第四层零装饰零布局读。2.5s/3s 防饿死是合理取舍，但没有一张「滚动期允许跑什么」的清单，每轮靠补丁收紧。
建议：建滚动期白名单表（任务名/为什么必须跑/布局读有无），不在表内的默认延后；2.5s/3s 上限登记为已知例外。
档位：登记挂账。

**S1-03 follower/translate 脏集不查中央滚动状态**
位置：follower-lens.js:518-520、translate.js:914/813，各自维护 lastScrollAt 且只抑制全量、脏集即时。
违反：第四层总线收口 + 零装饰。两模块的滚动判定与中央 isScrolling（settings.js:1230）三套口径并存。
建议：统一改查 XAM.isScrolling()，删各自 scroll 监听与 lastScrollAt；脏集是否即时随 S1-01 口径走。
档位：当场删改（口径随 S1-01 结果）。

**S1-04 装饰开关两处缺口**
位置：settings.js notificationPeopleStyle 只有 cards/native 无 off；content.js:3781 feedWriteBtn 与精灵入口共用 aiSpriteTweetEntry。
违反：第四层装饰可关。通知人物卡撑高与引用原帖同类，Stone 刚为后者要了开关，前者关不掉。
建议：notificationPeopleStyle 加 off 档；创作钮是否独立开关由 Stone 定（共用也合理，但须登记）。
档位：待拍板。

**S1-05 选择器无登记表、无失效探针**
位置：全仓 55 个 data-testid 值散在 19 文件；路由正则 127 处 pathname 判定散在 23 文件；「无侧栏路由」正则 content.js:2793 与 translate.js:811 各写一份；推文 article 选择器有常量 TWEET_ARTICLE_SELECTORS（content.js:1924）但另有至少 6 处手写变体（content.js:3375/6148/6434/6512/8405/9363/9436）。
违反：第四层选择器集中登记 + 失效探针；第七层模块登记。
建议：建 selectors 登记模块（testid/路由/owned 三类），存量引用分批迁移；探针在 appReady 后自检关键选择器命中数，失效写诊断日志并在工作台状态栏提示，不崩。
档位：登记挂账（探针先行、迁移分批）。

**S1-06 总线只收了一半：自挂观察器与滚动监听**
位置：自挂 MutationObserver 仍有 app-ready.js:40、xct-signer.js:379（MAIN world，合理）、notification-people/actions.js:140/253/330、ai-sprite-front.js:1599/1616、content.js:6307/12705（主题属性，总线只订 childList 覆盖不了）、workbench.js:643；scroll/wheel/touchmove 监听 42 处，中央滚动状态在 settings.js:1236，外部 isScrolling 调用仅 reply-review.js:1244、workbench.js:858/9885 等 4 处。
违反：第四层观察总线收口。
建议：分三类登记——临时观察器（用完 disconnect，可留）、属性观察（总线加 attributes 通道后迁移）、常驻自挂（迁总线）；滚动监听只留中央一份，模块改订滚动状态变化或查 isScrolling。
档位：登记挂账。

**S1-07 settings.js 是上帝文件**
位置：settings.js 1,310 行内含设置读写、Mutation 总线、scanTask 调度、存储键表、换仓门控、滚动状态与降级 CSS、800ms tick、claim 续租。
违反：第七层模块清单与依赖方向；第四层总线应独立成模块。改设置的人要读总线，改总线怕碰设置。
建议：拆 inject-bus.js（总线+scanTask+滚动+tick），manifest 顺序 settings 后、content 前；体积零增（纯搬家），拆完跑全量测试。
档位：登记挂账。

**S1-08 content.js / workbench.js 双上帝模块**
位置：各约 12,800 行，注入、装饰、面板、菜单、数据记录混居；querySelector 两文件占全仓近半。
违反：第七层模块登记、循环依赖零容忍（现靠全局 XAM 隐式耦合，无依赖方向可查）。
建议：不做大拆（风险大于收益），先建模块清单登记每文件职责与对外 XAM 接口，新功能不许再往两文件里加整块，只许加挂接点。
档位：登记挂账。

**S1-09 体积预算口径破防**
位置：tests/audit-b-startup.test.js:73 与 tests/perf-content.test.js:19 同一上限 2,330,000 重复写死两处，注释明说 2026-12-27「上调 10KB」；document_end 只有下限 >2.8MB（防挪回）无上限；总注入 6,096,715 B 无任何预算断言；start 现 2,312,699 B 距上限仅 17,301 B。
违反：第四层预算只降不升、升须指名对冲；第七层预算数字一处登记。
建议：预算收口一处（单一常量文件两测试共读）；加总注入上限（现值取整 6.10MB 起，只降不升）；再上调必须在提交信息指名砍了什么对冲。
档位：当场删改。

**S1-10 注入面过宽**
位置：manifest.json 六段 matches 均为 x.com/*.x.com/twitter.com/*.twitter.com 全路径；document_idle 的 article-import+share-poster（378,697 B）、x-rank、translate 在设置/私信等无用页面照样解析执行（靠内部路由门早退）。
违反：第四层注入与页面共存最小化；子域通配收窄是既有待拍板项。
建议：子域通配去留 Stone 拍板；idle 三段评估按路由拆 matches（文章导入只挂 compose/articles 等），省每页解析。
档位：待拍板。

**S1-11 MAIN world inject.js 无背压**
位置：inject.js:1488 fetch 劫持 + 1540 XHR 劫持，worth 响应全克隆解析（4029 行），滚动拉流期与 X 抢主线程；features 标志大表两份手抄（inject.js:2039 与 2631 前后）。
违反：第四层滚动期零打扰（MAIN world 不在滚动降级覆盖内）；硬编码。
建议：克隆解析走 idle/分片队列，滚动期只存原文停滚再解析；features 表抽一份共用。
档位：登记挂账。

### 硬编码

**S1-12 滚动/扫描阈值散写无登记**
位置：engage 70ms/restore 180ms（settings.js:1093）、isScrolling 400ms 窗（settings.js:1231）、scanGuard 300/350/400ms（content.js:10136）、尾巴 700/1600ms（content.js:2814）、延后补齐 220ms/2.5s/封顶 200（content.js:2591）、脏集封顶 600（settings.js:937）、软全量 30s 上限（settings.js:954）、tick 放行 3s。
违反：第四层（阈值即设计，未登记）；第七层单一来源。
建议：阈值表登记进总线模块一处，注释写每值的实测依据；不改数值只收口。
档位：当场删改（纯收口）。

**S1-13 owned 选择器三份手抄已漂移**
位置：settings.js:853 OWNED_SEL/OWNED_CLASS_SEL、content.js:12638 XAM_OWNED_SELECTOR（缺 .xam-tr-wrap、.xam-reply-all-bar）、settings.js:1105 SCROLL_PAUSE_ROOTS（用途不同但同族）。
违反：硬编码/脏代码；漂移后果是自激扫描或动画漏暂停（r54c 补漏即先例）。
建议：owned 类名单一登记表派生三处选择器，新装饰类名登记后自动进表。
档位：当场删改。

**S1-14 滚动降级 CSS 类名清单手维护**
位置：settings.js:1105-1129 SCROLL_PAUSE_ROOTS + 豁免清单两长串类名，含 .xwb-celeb-modal/.celeb-badge 等。
违反：硬编码；新面板/新动画忘了登记就漏暂停，靠实测闪烁才发现。
建议：暂停根改认 data 属性标记（自有根统一打标），类名清单只留豁免；celeb 相关类名核实是否仍有对应 DOM，无则删。
档位：登记挂账。

### 脏代码

**S1-15 同一垫片四份拷贝**
位置：onTick800 一行垫片在 content.js:13、workbench.js:7、ai-sprite-front.js:9、earnings-ui.js:11 各一份；ahReveal 滚动条露出逻辑在 ai-sprite-front/x-rank/reply-review/workbench 四份。
违反：脏代码；第五层组件抽共用（同理适用工具函数）。
建议：垫片与 ahReveal 进总线/工具模块一份，模块引用。
档位：当场删改。

**S1-16 回退路径在扩展环境不可达**
位置：follower-lens.js:534、translate.js:930、archive-collect.js:322 的自建观察器回退，content.js:10146 scanTask 回退——manifest 顺序保证 settings.js 先于这些模块加载，总线恒在；回退只服务测试切片。
违反：死代码（生产不可达）；保留理由未登记。
建议：登记为测试专用或删回退、测试改注入假总线；删前确认切片测试覆盖。
档位：登记挂账。

**S1-17 可见性靠布局读、无 IntersectionObserver**
位置：全仓 IntersectionObserver 0 处；徽章/作者卡/peek 定位靠 getBoundingClientRect 190 处 + 250ms interval 轮询（reply-review.js:1244、workbench.js:9885，滚动期跳过但仍每 250ms 唤醒）。
违反：第四层零布局读。
建议：peek/hotpeek 定位改 ResizeObserver+滚动状态订阅，删 250ms 轮询；新可见性需求默认 IntersectionObserver。
档位：登记挂账。

### 死代码

**S1-18 已删功能残留清理代码**
位置：content.js:7999/8101 两处 .xam-eval-btn 存量摘除（帮我评价已删）；i18n-core.js:52 与 i18n-sw.js:97 ZH_BRAND 含「用蓝V小精灵帮我评价」映射。
违反：第一层已砍勿恢复的收尾；死代码。
建议：存量摘除保留一个定版周期后删（登记到期版本）；品牌映射词条随词典清理段一并核。
档位：当场删改（登记到期，不立即删摘除代码）。

**S1-19 未注入文件无清单**
位置：src 下 18 个文件不在 manifest 注入表（options/popup/tip/ai-sprite 旧版/i18n JSON/SW 件等），各自用途靠引用关系猜。
违反：第七层模块登记。
建议：模块清单（S1-08）一并登记每文件加载方式（注入段/页面/SW/懒加载），无引用者删。
档位：登记挂账。

**S1-20 passive:false 三处须登记理由**
位置：ai-sprite-front.js:3521、share-poster.js:2265、workbench.js:11907，均为自有面板 wheel（推定需 preventDefault 防穿透）。
违反：第四层滚动不阻塞的例外未登记。
建议：逐处注释登记为什么必须非 passive；能改 passive+overscroll-behavior 的改掉。
档位：当场删改。

## 汇总

共 20 项：当场删改 7（S1-03/09/12/13/15/18/20）、登记挂账 10（S1-02/05/06/07/08/11/14/16/17/19）、待拍板 3（S1-01/04/10）。
最重三项：S1-01 总原则与实现口径冲突须 Stone 先定；S1-05 选择器登记探针未建；S1-09 体积预算无总上限且已上调过。
本段未改代码、未提交；Stone 确认清单后按档位分批改，每批全量测试 + 试用包实测。

## 落地状态（r11，2026-12-28，Stone 确认后）

- S1-01 已登记：总原则改「零撑高装饰+零布局读、行内白名单」，设计评审第四层与 settings.js THRESHOLDS 处同步。
- S1-02 已做：白名单表登记 settings.js THRESHOLDS 注释处，白名单外默认延后，2.5s/3s/30s 例外登记。
- S1-03 已做：follower/translate 改查中央 isScrolling，删自挂 scroll 监听与 lastScrollAt。
- S1-04 已做：notificationPeopleStyle 加 off 档（工作台三档、关掉清卡）；创作钮拆独立开关 feedWriteEntry（默认开、存量继承 aiSpriteTweetEntry，工作台+完整设置页，i18n +2 键 3803）。
- S1-05 已做探针先行：settings.js SELECTORS 登记表 + selectorProbe（失效只写诊断）；存量 55 testid 引用分批迁移，登记到期 v1.9.286。
- S1-06 已分类登记：见 docs/module-registry.md 观察器分类；属性通道与常驻自挂迁移登记到期 v1.9.286。
- S1-07 未做登记到期 v1.9.286：settings.js 拆 inject-bus.js（纯搬家，须单独一批全量回归）。
- S1-08/S1-19 已做：docs/module-registry.md 模块清单 + 双上帝模块冻结整块新增。
- S1-09 已做：tests/budget.json 唯一登记（start 2.33MB、总注入 6.10MB 只降不升），四测试共读，总量断言新增。
- S1-10 已做：manifest 六段 + WAR matches 子域通配收窄为 x.com/twitter.com 两条。
- S1-11 部分：features 两表核实为不同操作集已注释澄清；克隆解析背压（idle/分片队列）登记到期 v1.9.286。
- S1-12 已做：THRESHOLDS 登记表收口，content/settings 引用（数值不变）。
- S1-13 已做：OWNED_CLASSES 单一登记表派生 settings/content 选择器。
- S1-14 未做登记到期 v1.9.286：暂停根改 data 属性标记；celeb 类名核实仍有对应 DOM（workbench），保留。
- S1-15 已做：onTick800/ahReveal 收口 settings 一份，四处引用。
- S1-16 已登记：回退观察器注释标测试专用，登记到期 v1.9.286。
- S1-17 未做登记到期 v1.9.286：peek 250ms 轮询改 ResizeObserver+滚动状态订阅。
- S1-18 已登记：存量摘除保留至 v1.9.285 定版后删（代码注释登记）；品牌映射词条随词典清理段核。
- S1-20 已做：三处 passive:false 逐处注释登记必须非 passive 理由（横滚 preventDefault 防穿透）。
