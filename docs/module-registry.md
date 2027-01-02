# 模块清单（S1-08/S1-19，2026-12-28 生成）

规则：新模块先登记再写；content.js/workbench.js 双上帝模块冻结整块新增，只许加挂接点（S1-08）。
加载方式：注入段（manifest）/ 页面（options/popup）/ SW（background）/ 懒加载或引用（i18n JSON 等）/ WAR 资源。
范围声明（S5-11）：本表只登记主扩展 `src/` 全部文件（preflight 校验文件集一致，S5-11）；`mobile-ai/` 为独立嵌套扩展（自有 manifest，见文末小节）、`tools/` 工程脚本、`tests/` 测试不在本表范围。
双上帝模块字节基线（S5-13，只降不升，preflight 校验）：content.js 736,805B、workbench.js 1,060,517B（2026-12-28 登记）；超基线须在提交说明指名对冲并更新基线。

| 文件 | 加载方式 |
|---|---|
| src/ai-brain-core.js | 注入段2 document_start ISOLATED |
| src/ai-reply-shield.js | Phase 2 待接入（零依赖，AI 水军回复轻标记） |
| src/ai-sprite-core.js | 注入段3 document_end ISOLATED |
| src/ai-sprite-front.css | 注入段3 document_end ISOLATED |
| src/ai-sprite-front.js | 注入段3 document_end ISOLATED |
| src/ai-sprite.css | 引用/懒加载（非注入，见引用方） |
| src/ai-sprite.js | 引用/懒加载（非注入，见引用方） |
| src/app-ready.js | 注入段2 document_start ISOLATED |
| src/archive-collect.js | 注入段5 document_idle ISOLATED |
| src/article-import.js | WAR 资源（Phase 3 减法：文章编辑页路由懒加载） |
| src/assets/ai-wizard.svg | WAR 资源 |
| src/background.js | SW |
| src/benchmarks-core.js | 注入段2 document_start ISOLATED |
| src/benchmarks-ui.js | 注入段2 document_start ISOLATED |
| src/bridge-core.js | 注入段2 document_start ISOLATED |
| src/bridge.js | 注入段2 document_start ISOLATED |
| src/cmdk.js | Phase 2 待接入（零依赖，原生命令面板） |
| src/composer-lint.js | Phase 2 待接入（零依赖，发帖前检查） |
| src/context-reload-banner.js | 注入段（断连提示条，D042 登记） |
| src/content.js | 注入段2 document_start ISOLATED |
| src/creator-insight.css | 注入段5 document_idle ISOLATED |
| src/creator-insight.js | WAR 资源（Phase 3 减法：idle 空闲懒加载） |
| src/draft-photo-core.js | 注入段3 document_end ISOLATED |
| src/earnings-core.js | 注入段2 document_start ISOLATED |
| src/earnings-dashboard-core.js | 注入段2 document_start ISOLATED |
| src/earnings-jetfuel-core.js | 注入段2 document_start ISOLATED |
| src/earnings-sync-core.js | 注入段2 document_start ISOLATED |
| src/earnings-tap.js | 注入段1 document_start MAIN |
| src/earnings-tz.js | 注入段2 document_start ISOLATED |
| src/earnings-ui.js | 注入段3 document_end ISOLATED |
| src/evergreen-core.js | Phase 2 待接入（零依赖，常青帖轮转） |
| src/exposure-core.js | 注入段3 document_end ISOLATED |
| src/follower-lens-parse.js | 注入段2 document_start ISOLATED |
| src/follower-lens.js | 注入段5 document_idle ISOLATED |
| src/grok-client.js | 注入段1 document_start MAIN |
| src/hover-intent.js | 注入段2 document_start ISOLATED |
| src/i18n-core.js | 注入段2 document_start ISOLATED |
| src/i18n-en.json | 懒加载（i18n 词典） |
| src/i18n-ja.json | 懒加载（i18n 词典） |
| src/i18n-sw.js | 引用/懒加载（非注入，见引用方） |
| src/inject.js | 注入段1 document_start MAIN |
| src/insight-core.js | 注入段2 document_start ISOLATED |
| src/license-core.js | 注入段2 document_start ISOLATED |
| src/monetization-config.js | 注入段2 document_start ISOLATED |
| src/mutual-core.js | 注入段2 document_start ISOLATED |
| src/mutual.js | 注入段2 document_start ISOLATED |
| src/onboarding-core.js | 注入段3 document_end ISOLATED |
| src/onboarding-spotlight.css | 注入段2 document_start ISOLATED |
| src/options.css | 页面 |
| src/options.html | 页面 |
| src/options.js | 页面 |
| src/parse-core.js | 注入段1 document_start MAIN; 注入段2 document_start ISOLATED |
| src/paste-format.js | 注入段1 document_start MAIN; 注入段2 document_start ISOLATED |
| src/popup.css | 页面 |
| src/popup.html | 页面 |
| src/popup.js | 页面 |
| src/post-deep-read.css | 注入段5 document_idle ISOLATED |
| src/post-deep-read.js | WAR 资源（Phase 3 减法：idle 空闲懒加载） |
| src/post-export.js | 注入段2 document_start ISOLATED |
| src/prompt-core.js | 注入段2 document_start ISOLATED |
| src/reply-flight.js | 注入段2 document_start ISOLATED |
| src/reply-review-core.js | 注入段2 document_start ISOLATED |
| src/reply-review.css | 注入段2 document_start ISOLATED |
| src/reply-review.js | WAR 资源（Phase 3 减法：空闲懒加载，inlineReply 仍随 content.js） |
| src/settings.js | 注入段2 document_start ISOLATED |
| src/module-adapter.js | 注入段3 document_end ISOLATED |
| src/sw-core.js | 引用/懒加载（非注入，见引用方） |
| src/text-core.js | 注入段2 document_start ISOLATED |
| src/tip.css | 引用/懒加载（非注入，见引用方） |
| src/tip.js | 引用/懒加载（非注入，见引用方） |
| src/tooltip-core.js | 注入段2 document_start ISOLATED |
| src/translate.css | 注入段5 document_idle ISOLATED |
| src/translate.js | 注入段5 document_idle ISOLATED |
| src/launch-watch-core.js | 注入段3 document_end ISOLATED（Phase 3，黄金60分钟雷达核心） |
| src/card-studio.js | 注入段3 document_end ISOLATED（Phase 3，零依赖 Canvas 配图工坊） |
| src/workbench-core.js | 注入段3 document_end ISOLATED |
| src/workbench.css | 注入段3 document_end ISOLATED |
| src/workbench.js | 注入段3 document_end ISOLATED |
| src/x-rank-parse.js | WAR 资源（Phase 3 减法：空闲懒加载，先 parse） |
| src/x-rank.css | WAR 资源 |
| src/x-rank.js | WAR 资源（Phase 3 减法：空闲懒加载，依赖 x-rank-parse） |

## S1-06 观察器分类登记

- 临时观察器（用完 disconnect，可留）：app-ready、notification-people/actions 三处、content 定位等待、ai-sprite-front 跟随两处。
- 属性观察（总线只订 childList 覆盖不了，待总线加 attributes 通道后迁移，登记到期 v1.9.286）：content 主题观察、workbench 属性观察。
- 常驻自挂（迁总线，登记到期 v1.9.286）：x-rank、tip（options 页内，非 X 页面可留）。
- MAIN world 合理自挂：xct-signer。
- 回退观察器（S1-16，生产不可达、测试切片专用，登记到期 v1.9.286 删或改假总线）：follower-lens、translate、archive-collect、content scanTask 回退。
- 滚动监听：中央一份（settings），follower/translate 已改查 isScrolling（S1-03）；其余面板内 scroll 监听为自有根局部监听，保留。

## 依赖登记（S5-11/S5-12，2026-12-28 静态扫描半自动生成，人工校）

提供/依赖以 `window.XAM.*`/`globalThis.XAM.*` 命名空间计（90 JS 零 ES import/export，95 命名空间、223 依赖边）。先补被依赖最多者，其余文件三列补表登记到期 v1.9.286。层级：core（纯逻辑/数据）← UI（面板/装饰）；跨段向后依赖靠懒取守卫，标注「懒取」。

| 文件 | 提供 XAM.* | 主要依赖 | 层级 |
|---|---|---|---|
| src/i18n-core.js | I18n, t | settings（懒取） | core |
| src/lazy-loader.js | Phase 2 待接入（零依赖，按需懒加载器） |
| src/our-convo-core.js | Phase 2 待接入（零依赖，互回历史统计） |
| src/schedule-core.js | Phase 2 待接入（零依赖，多任务定时提醒） |
| src/snippets-core.js | 注入段5 document_idle ISOLATED（Phase 3，常用片段/短码） |
| src/search-shortcuts.js | Phase 2 待接入（零依赖，搜索快捷语法） |
| src/spring-snap.js | Phase 2 待接入（零依赖，阻尼弹簧贴边） |
| src/i18n-sw.js | I18n, t | —（SW 侧双供，假环合理） | core |
| src/settings.js | settings, SELECTORS, THRESHOLDS, OWNED_CLASSES, storageKeys, accountGate, claim, scanTask, observeMutations, isScrolling, onTick800 | —（总线/枢纽） | core |
| src/license-core.js | License | Monetization, t | core |
| src/monetization-config.js | Monetization | — | core |
| src/post-deep-read.js | postDeepRead, postDeepReadCore | settings（扫描总线，懒取）, License, I18n/t, Text（复制，懒取）, replyReview.fetchPostComments（懒取） | UI |
| src/creator-insight.js | creatorInsight, creatorInsightCore | settings（扫描总线，懒取）, License, I18n/t, benchmarks.fetchCreatorPage（懒取）, workbench.hasBenchmark/addBenchmark/openWriting/openMembership（懒取）, tz.postingCell（懒取） | UI |
| src/context-reload-banner.js | 注入段（断连提示条，D042 登记） |
| src/content.js | ensureFeedTools, ingestNonce, replyReview（与 reply-review 共写） | workbench（懒取，后段）, AiBrain, InsightCore, License, Parse, PasteFormat, ReplyReviewCore, Text | UI 枢纽 |
| src/sw-core.js | AccountSwitch, storageKeys（与 settings 双份逐字副本，等值锁测试守） | — | core |
| src/tooltip-core.js | tooltip, scrollLock | Text, hoverIntent | UI |
| src/paste-format.js | PasteFormat | — | core |
| src/parse-core.js | Parse | — | core |
| src/text-core.js | Text | ReplyReviewCore（软环，见下） | core |
| src/reply-review-core.js | ReplyReviewCore | Text（软环） | core |
| src/reply-review.js | replyReview（共写） | I18n, ReplyReviewCore, Text, WorkbenchCore, aiSpriteCore | UI |
| src/ai-sprite-front.js | workbench（共写） | aiSpriteCore, settings | UI |
| src/prompt-core.js | prompt | — | core |
| src/bridge-core.js | BridgeCore | Text, t | core |
| src/app-ready.js | appReady | — | core |
| src/mutual-core.js | MutualCore | Text | core |
| src/benchmarks-ui.js | benchmarks | BenchmarksCore, Text | UI |
| src/module-adapter.js | X.* 适配层（原版 store 形态映射，见下 adapter 专节） | settings, waitIdleModule 懒取后段模块 | core |

### 循环登记（S5-12，存量例外，到期 v1.9.286）

- **真环四节点**：content ⇄ workbench ⇄ ai-sprite-front ⇄ reply-review（content 取 XAM.workbench、workbench 反向依赖 content、ai-sprite-front 与 workbench 共写 XAM.workbench、content 与 reply-review 共写 XAM.replyReview）。解环路径：content→workbench 改事件/挂接点单向，共写命名空间收归单一主人。登记到期 v1.9.286，未解环须续登记说明。
- **软环**：text-core 委托 ReplyReviewCore，reply-review-core 反用 XAM.Text。路径：委托下沉或反转，到期 v1.9.286。
- **假环**：i18n 页面/SW 双供（两 world 各一份，合理保留）；XAM.storageKeys settings/sw-core 双份逐字副本，等值锁测试守（S5-12），改一处须同步另一处。

### adapter 专节（S5-12）

`src/module-adapter.js` 是原版 上游 store 形态到本地实现的适配层：供给 `X.*` 映射、waitIdleModule 懒加载兜底。对齐原版时最易误判为原版模块——它是我们自创的接缝，原版无此文件；改它先查偏离清单（docs/design-review-20261228.md）。

## mobile-ai 独立包（S5-11 范围声明）

`mobile-ai/` 为独立嵌套扩展（自有 manifest.json v1.2.2、自有 src/icons/tests/proxy/probe），不进主扩展商店包、不在本表登记范围；其测试由 tests/run-all.js 一并跑。
