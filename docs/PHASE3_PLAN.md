# X-Helper Phase 3 功能迭代规划（暂存）

> 记录日期：2027-01-01
> 基线分支：`feat/phase2-creator-tools`（commit `80ff7c5`）
> 硬性边界：原生 JS 零依赖 / 全本地存储 + BYO Key / 极简权限（仅 `storage`、`unlimitedStorage`、`alarms`）
> 不重复范围：0.0.1 既有能力 + Phase 2 待验收 9 模块（`schedule-core.js`、`composer-lint.js`、`cmdk.js`、`evergreen-core.js`、`ai-reply-shield.js`、`our-convo-core.js`、`search-shortcuts.js`、`spring-snap.js`、`lazy-loader.js`）

## 一、现有链路短板诊断

1. **「发布 → 黄金 60 分钟 → 复盘」断层**：现有 `archive-collect.js`（15.9 KB）、`exposure-core.js`（21.3 KB）、`reply-review.js`（213.7 KB），但缺发帖后前 1 小时增速盯盘与待回真人问句雷达。
2. **「创作配图 & 个人爆款回流」断层**：`draft-photo-core.js`（6.3 KB）仅管 4 图选中与命名；`benchmarks-core.js`（70.1 KB）已算「7/30 天爆款 Top N + 风格卡 + 特征摘要」，但未复用到本人的 `xam_post_archive_v1`。

## 二、新增功能提案（按高价值/低成本排序，全部零新权限）

### P1 · 黄金 60 分钟冷启动雷达
- **痛点**：错过发帖前 1 小时追评与首评外链，流量直接凉。
- **用法**：检测到新发原创主帖后，工作台轻提示 `T+15m / T+30m / T+60m` 曝光/赞/回复增速，并高亮未回的真人问句评论。
- **改动**：复用 `exposure-core.js` + `reply-review-core.js`，挂接 `background.js` `chrome.alarms`。
- **存储**：`xam_launch_watch_v1`（滚动留最近 10 条快照，单条 < 1 KB）。

### P2 · 零依赖 Canvas 配图工坊（暖米白 3 模板）
- **痛点**：每次发干货需临时找工具或代画「对比图 / 时间轴 / 避坑清单」。
- **用法**：发帖框/草稿区一键选模板填字，Canvas 2D 本地秒出 1200×920 PNG 直接塞草稿。
- **改动**：新建懒加载 `src/card-studio.js`，挂接 `draft-photo-core.js` 图片选中槽（上限 4 张）。
- **存储**：`xam_card_tpl_v1`（只存最近 5 次文字与配色偏好，不存图片二进制）。

### P3 · 个人爆款 DNA 复盘卡
- **痛点**：知道哪条爆了，但没沉淀成自己的选题/格式规律。
- **用法**：复用 `benchmarks-core.js` 统计核跑本人 `xam_post_archive_v1`，输出「字数段 / 带图 vs 纯文 / 星期时段 / 开头钩子」Top 对比。
- **改动**：扩展 `benchmarks-core.js` 数据源适配器 + 工作台/收益页新页签。
- **存储**：无新增持久库（纯本地实时算，结果走内存或 `session`）。

### P4 · 常用片段 / AFF 短码自动展开
- **痛点**：固定免责声明、自评外链格式、AFF/邀请链接重复手打易漏。
- **用法**：输入 `#外链`、`#免责`、`#邀请`，按 Space/Tab 原地展开（支持 `{date}` 变量）。
- **改动**：新建轻量 `src/snippets-core.js`，复用 `paste-format.js` 安全输入通道。
- **存储**：`xam_snippets_v1`（上限 50 条）。

### P5 · 评论区「一键引流成新帖」
- **痛点**：高赞评论区里的真痛点看完滑走，没进选题池。
- **用法**：`reply-review` 评论旁点「存为选题」，原话与回复直接入本地草稿/选题池。
- **改动**：挂接 `reply-review.js` + `workbench-core.js` 草稿列表。
- **存储**：复用现有草稿/收藏存储。

## 三、做减法建议

- **`ai-sprite-core.js`（488.4 KB）+ `ai-sprite-front.js`（254.2 KB）= 742.6 KB**：只留默认小推皮肤在注入包，其余皮肤 SVG 拆进 `web_accessible_resources` 按选中项懒加载（可砍 ~400 KB+）。
- **`article-import.js`（163.6 KB）**：改为仅 `/compose/articles` 路由或用户点入口时按需注入/拉起。
- **`x-rank.js` + `x-rank-parse.js`（55.2 KB）**：并入对标面板，加「加入对标」按钮并共享缓存策略。
- **`options.js` 的 3 处 `chrome.tabs.query({})` 全页签广播**：收口成单条 `xam_find_x_tab` 辅助函数。

## 四、推荐最先落地的 3 个 MVP 与风险提示

1. **个人爆款 DNA 复盘卡**：复用现成 `benchmarks-core.js`，零额外采集、几乎无 DOM 依赖，最稳。
2. **黄金 60 分钟冷启动雷达**：必须由 `chrome.alarms` 驱动 `T+15/30/60m`（禁高频 `setInterval`，防 MV3 SW 休眠断计时）。
3. **零依赖 Canvas 配图工坊**：X 编辑器插图优先走 `DataTransfer` + `input[type="file"]` 双兜底，不绑脆性 class 名。
