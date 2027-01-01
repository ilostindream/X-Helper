# X-Helper Phase 2 模块接入说明与商业授权备忘

本分支 `feat/phase2-creator-tools` 新增 4 个零依赖纯本地核心模块（不破坏现有 `0.0.1` 逻辑，按需挂载即可生效）：

## 新增模块清单

1. **`src/schedule-core.js`**（`XAM.scheduleCore`）
   - 多任务本地定时排期队列（支持主帖 + 首评外链 + 备注 + `chrome.alarms` 到点提醒）。
   - **安全红线**：绝不模拟点击自动发帖；到点后弹通知并打开 X 填入发帖框，由用户手动点击发布（0 封号风险、符合 Chrome/Edge 商店政策）。
   - 接入：`manifest.json` 确认包含 `"alarms"` 权限；`background.js` 监听 `chrome.alarms.onAlarm` 过滤 `xh_sched_` 前缀。

2. **`src/composer-lint.js`**（`XAM.composerLint`）
   - 发帖前本地体检：检测顿号 `、`、冒号 `:`/`：`、破折号 `—`、三段式均匀长度、主帖外链降权提醒。
   - 48 小时撞题检测：`findRecentDuplicates(draftText, recentPosts, { windowHours: 48, threshold: 0.42 })`。

3. **`src/cmdk.js`**（`XAM.cmdk`）
   - 原生零依赖 `Ctrl/Cmd + K` 快捷命令面板（支持模糊过滤、方向键、回车执行、Esc 关闭、系统浅/深色自适应）。
   - 接入：在内容脚本初始化后调用 `XAM.cmdk.bindGlobalShortcut()`。

4. **`src/evergreen-core.js`**（`XAM.evergreenCore`）
   - 长尾母本排行算法：按 `收藏 ÷ 点赞`、每千次曝光收藏率、总曝光综合计算 `0–100` 长尾分，自动标记 `evergreen_top` / `evergreen` / `debate_seed`。


## ⚠️ 紧急纠正：为什么不能改闭源（AGPL-3.0 合规）

经核查，`src/` 内多处核心文件明确标注了移植/照搬自上游 `AGPL-3.0` 开源扩展（如 `hover-intent.js`、`ai-brain-core.js`、`grok-client.js`、`workbench-core.js`、`earnings-sync-core.js`、`earnings-tz.js`、`reply-flight.js`、`assets/ai-wizard.svg` 等）。

- **改完全闭源（All Rights Reserved）违反 `AGPL-3.0`，存在 DMCA / 商店下架风险！**
- **本分支已将 `LICENSE` 与 `src/options.html` 立即恢复为 `AGPL-3.0-only`。**
- **合法收费两条路**：
  1. **保留 `AGPL-3.0-only` + 照常收费**（协议明确允许卖副本/卖服务/卖官方商店便捷版、专属资产、云同步与密钥服务）。
  2. **彻底闭源**：必须先把所有带 `AGPL-3.0` 移植痕迹的文件全部独立重写（clean-room）。

## Phase 2.1 新增模块（2026-12-31 晚）
- `src/ai-reply-shield.js`：`window.XAM.AiReplyShield.scoreReply(text, meta)` / `batchScore(items)`，零依赖本地启发式标记疑似 AI 水军回复。
- `src/our-convo-core.js`：`window.XAM.OurConvo.summarize(handle, archiveItems, myHandle)`，从本地归档统计「咱俩聊过什么」。
- `src/search-shortcuts.js`：`window.XAM.SearchShortcuts.expand(input, myHandle)` / `list()`，支持 `/me`、`/hits`、`/viral`、`/media`、`/links`、`/noreply`、`/zh`。

## Phase 2.2 新增手感增强（2026-12-31 晚）
- `src/spring-snap.js`：`window.XAM.SpringSnap.snapToEdge(el, { margin, vx, stiffness, damping, onSnap })` 与 `animateValue(...)`，零依赖阻尼弹簧贴边回弹（自动尊重 `prefers-reduced-motion`）。接入时在悬浮小推或侧边挂件的 `pointerup` 回调里调用 `XAM.SpringSnap.snapToEdge(el, { margin: 12 })` 即可。
- `src/workbench.css`：末尾追加原生 CSS `color-mix()` 派生变量（`--xh-accent-soft` / `--xh-accent-hover` / `--xh-accent-border` / `--xh-accent-glow`）以及 `.xh-stagger-item` 错峰轻落入场动效（按 `style="--i:N"` 每项延迟 `35ms`，上限 `10`）。

## Phase 2.3 新增纯 CSS 微交互（2027-01-02 凌晨）
- `src/workbench.css` 末尾追加 4 个零依赖工具类（全部自动尊重 `prefers-reduced-motion`，复用 `--xh-accent*` 派生色）：
  - `.xh-ripple`：按钮点击轻水波纹；若想跟随点击位置，只需在 `pointerdown` 里写 `el.style.setProperty('--xh-rx', x+'px')` / `--xh-ry`（不写也默认从中心扩散）。
  - `.xh-glow-card`：悬停微光边框与径向跟手高光（在 `pointermove` 里写 `--xh-gx` / `--xh-gy` 即可）。
  - `.xh-ai-orb`：BYO API 等待回复时的 `10px` 呼吸小球。
  - `.xh-skeleton`：轻量骨架屏流光占位条。
