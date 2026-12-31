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

## ⚠️ 商业化与协议变更待办（重要）

已确认 `X-Helper` 后续计划 **商业收费（非纯开源吸粉）**。当前仓库根目录 `LICENSE` 仍为 **`AGPL-3.0-only`**，与 `src/license-core.js` / `src/monetization-config.js` 的 `XH1.` 收费体系存在直接法律冲突。

上线收费前请拍板并替换 `LICENSE` 为：
- **闭源商业许可（All Rights Reserved）**，或
- **双协议（免费版公开、Pro 模块闭源私有仓）**

## 电脑前验证命令

```bash
node --check src/schedule-core.js src/composer-lint.js src/cmdk.js src/evergreen-core.js
node --test
```
