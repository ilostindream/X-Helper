# 面板登记表（第八层第四段，2026-12-28，Stone 确认 S4-17 十问全按推荐）

标尺：`docs/design-review-20261228.md` 第五层。等值令牌化零视觉变化；近似值合并本轮不做，另开一轮逐项对照原版。

## 入口登记（S4-01，S4-17-6）
新功能只能进工作台、整合面板、回复框工具栏三处之一。存量例外五类登记如下，**新功能不得援引存量类别**：
1. 右栏嵌入：X 全站榜单（冻结，三榜并存只登记不新增）。
2. 页面专属工具：文章导入按钮+面板、主页洞察、Grok 页签注入。
3. 写作面板：AI 写作面板 .xf-panel + 语录气泡（存量保留）。
4. 自动通知浮层（配额：同一时刻至多一类自动浮层抢注意力）：巡检探头卡、更新挂件、旧帖复活卡、指标通知、限流/追踪提醒。
5. 上下文行内入口：推文头创作钮、流速徽章、书签菜单、作者悬停卡、翻译钮、通知内联/人物卡、一键全部回复操作条、内容屏蔽计数条。
死残留登记退役：精灵探头 .xf-peek（动画锚点）、旧热榜死宿主 rankHost+RANK_CSS，到期 v1.9.286 核销。

## 设计令牌（S4-04/05/07，S4-17-1/2/5）
- 真源：`src/settings.js` TOKEN_CSS 一份表，命名 --xh-*，随滚动样式注入 html；CSS/JS/shadow 共用（shadow 靠继承），`XAM.tokensCss` 供 JS 拼入。裸名六件套作别名过渡，逐模块退役（工作台根、options、popup、tooltip、整合面板、文章导入已接）。
- 类别：颜色（含暖色套）、圆角（control/card/panel/pill）、阴影（panel/pop）、字号（xs/sm/base/lg）、间距（space-1..4）、时长/缓动、密度乘数、面板透明度、z 层级。
- alpha 阶梯：color-mix 六档 --xh-blue-a08/a12/a16/a24/a36/a56，新代码只用阶梯，不写 rgba 主蓝字面；存量 59 档机械替换登记到期 v1.9.286。
- 新增禁字面检查：`tests/seg4-panel.test.js` 棘轮锁定 workbench/popup/options 主蓝与面板圆角字面计数只降不升。
- 近似值合并（圆角 12/14/16、时长 120/140/150ms、半像素字号等）本轮不做，另开一轮对照原版，偏离登记偏离清单。

## 主题整套（S4-06，S4-17-3/7）
- 全局明暗：panelTheme 作用全部模块，设置文案已改「全局明暗」；明暗判定单源 data-xam-theme（content syncXamTheme）。
- 三键全局：panelSkin/panelOpacity/panelCompact 经 applyPanelAppearance 写 html data-xam-skin/data-xam-density/--xh-panel-opacity/--xh-density，工作台与整合面板同接；密度乘数只作用间距类 padding。
- 整合面板补深色暖/蓝白两套（.wrap[data-theme=dark]），不再恒浅色。
- popup/options 接令牌表（S4-17-10）：popup 深色走 body[data-theme=dark] 令牌换值，options 走系统深色媒体。

## z-index 层级（S4-02）
五档语义令牌：--xh-z-panel 2147483000（面板）＜ --xh-z-popover 2147483450（浮层卡）＜ --xh-z-toast 2147483500（通知浮层）＜ --xh-z-menu 2147483600（菜单）＜ --xh-z-tooltip 2147483647（tooltip）。
存量 162 处逐个实测收敛登记到期 v1.9.286；新代码只用五档令牌，不许「比对方大一点」加码。

## 信息层级（S4-03，S4-17-9）
- 工作台：页签 数据/创作/热点/对标，默认数据（2026-12-25 定版维持）；概览双卡+涨粉置顶。
- popup：页签顺序与默认选中对齐（互关标记居首且默认选中）。
- options：导航按频率排序（时间线/AI/巡检/收益前移），组 DOM 顺序不变、锚点不变。
- 设置双入口单一登记表（键/文案/分组两入口同渲染）登记到期 v1.9.286；工作台底栏低频 chip 折叠与同步钮二选一同批（涉原版对齐数值，单独实测）。

## 两面板形态差异（S4-11，S4-17-8）
登记保留：收起形态（摘要卡 vs 只剩头部）、缩放（不可 vs 四边拉伸）、贴边（嵌入右栏 embed vs 贴边 peek edge-peek，内部命名区分）。第五层统一收窄为头部/页签/状态栏/拖动/手柄/令牌。

## 组件抽共用（S4-09/10）
已做：hotpeek 手柄并入工作台手柄合写规则；重复 keyframes xwb-spin/xf-spin 各删一份；结果卡三份抽 makeResultCard 共用容器+头部。
排期顺序（到期 v1.9.286）：开关定 DOM 结构→手柄+缩放+拖逻辑工厂→选项卡含 roving→空态推广 emptySpirit→按钮基础类→chip 基础胶囊；.setp 整块合并防 shadow 作用域差异同批。

## 动效滚动期（S4-12/13）
- --xam-scroll-shadow 僵尸变量 18 处已解包为原值，阴影不降级口径不变。
- shadow 装饰动画接 --xam-scroll-anim：notification-people 精灵、post-tracking 道具/星光；入场动画（resurface enter、pt-slide、文章导入/AI 结果卡 xp-pop）登记豁免，冻住不可见不暂停。
- 豁免分功能/装饰：spinner/入场/同步指示保留，装饰项（celeb-badge 等）已回暂停。

## 死代码（S4-14）
已删：死变量 --xgac-surface-2/--xgac-blue-bd/--xp-scroll-*、孤儿选择器 lg-avg/lg-pending/xwb-hitgo/xexp-shareprev、options.css 圆角绕令牌。
孤儿 CSS 类剩余候选逐个验动态拼接后核销，孤儿检测（CSS 类+keyframes+i18n）进定版前检查，登记到期 v1.9.286。
