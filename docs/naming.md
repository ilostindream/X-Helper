# 命名规范（2026-12-29 删减路线第一步）

## 原则
- 文件与目录：kebab-case 全小写、语义化；同功能同前缀聚拢，多文件功能用子目录（`src/modules/<功能>/`、`src/premium/<功能>/`），单文件功能平铺 `src/` 并以功能名为前缀。
- 入口命名统一：`background.js` 后台、`content.js` 内容脚本、`inject.js` 页面注入、`options.html/js/css` 设置页、`popup.html/js/css` 弹窗、`manifest.json` 清单。
- 竞品留痕清零：文件名、目录名、变量/函数/类名、CSS 类名、存储键、消息类型、注释称呼中不得出现借鉴扩展的名称（上游项目名、其作者名、蓝标竞品 等）；统一改自有命名（`xh-` 前缀类名、`premium` 付费档、`modules` 功能模块）或中性称呼（上游）。唯一例外：README 版权说明与开源致谢中的 AGPL 署名（法律义务）。
- 测试命名：`<被测模块>-<行为>.test.js`，按被测模块与行为命名；清掉 test_ 前缀、版本号、round/batch/gapfill/trial 等流水式命名。运行器 `tests/run-all.js` 收集 `*.test.js`。
- 工具命名：动词-对象 kebab-case（`sync-load-directory.js`、`generate-readme-sections.js`）。
- 上架材料：`LISTING.md` + `listing-assets/`，不用 store 作目录名。

## 本次改名摘要
- 共改名 768 个文件（含测试 708 个）。典型对照：`src/store/` → `src/modules/`、`src/pro/` → `src/premium/`、`src/module-adapter.js` → `src/module-adapter.js`、`STORE.md` → `LISTING.md`、`listing-assets/` → `listing-assets/`、`docs/上游研究旧文件` → `docs/upstream-study.md`、`tests/run_all.js` → `tests/run-all.js`、`tests/test_about_qid_rotation.js` → `tests/about-qid-rotation.test.js`、`tests/test_align_0129_round10.js` → `tests/content-inject-archive-collect-regression.test.js`（按被测模块命名）。
- 代码内标识符：CSS 类上游前缀 → `xh-*`、providerId 上游付费档旧值 → `premium-cloud`、上游付费接口旧函数名 → `callPremiumApi`、蓝标旧标识符 → `isVerifiedAccount`、预设对标账号改占位 `benchmarkdemo`（下一步删减时处理预设名单）。
- 版本号降至 0.0.1：manifest、弹窗界面、README 当前版本、LISTING 状态行、CHANGELOG 新增 v0.0.1 首段（旧版历史保留）。

## 下一步删减入口（审计 B 类 39 个 / E 类 22 个，新路径）

### B 类（整删或重写）
- `src/draft-photo-core.js`
- `src/modules/share-highlights.js`
- `src/author-insights.js`
- `src/author-profile-insights.js`
- `icons/draft-spirits.png`
- `icons/loading-spirits.png`
- `icons/tpl-surprise.png`
- `src/premium/post-tracking/goal-spirits.webp`
- `src/reply-flight.js`
- `src/premium/post-deep-read/index.js`
- `src/premium/post-deep-read/share.js`
- `src/premium/post-deep-read/styles.js`
- `src/premium/post-tracking/background.js`
- `src/premium/post-tracking/dialog.js`
- `src/premium/post-tracking/index.js`
- `src/premium/post-tracking/media.js`
- `src/premium/post-tracking/notice.js`
- `src/premium/post-tracking/panel.js`
- `src/analytics-range.js`
- `src/follower-trend-core.js`
- `src/payout-history.js`
- `src/update-check-background.js`
- `src/update-peek.js`
- `src/update-state-core.js`
- `src/hover-intent.js`
- `src/modules/follower-insights/index.js`
- `src/author-card-format.js`
- `src/author-card.js`
- `src/modules/notification-parent/index.js`
- `src/modules/notification-parent/resurface-rules.js`
- `src/modules/notification-parent/resurface.js`
- `src/modules/notification-parent/velocity.js`
- `src/modules/notification-people/actions.js`
- `src/modules/notification-people/index.js`
- `src/premium/visibility/settings.js`
- `src/modules/visibility/background.js`
- `src/modules/visibility/index.js`
- `src/modules/visibility/panel.js`
- `src/modules/visibility/text.js`

### E 类高风险（逐段切除增量）
- `src/workbench.js`
- `src/content.js`
- `src/ai-sprite-core.js`
- `src/workbench.css`
- `src/workbench-core.js`
- `src/i18n-en.json`
- `src/ai-sprite-front.js`
- `src/reply-review.js`
- `src/inject.js`
- `src/share-poster.js`
- `src/background.js`
- `src/module-adapter.js`
- `src/reply-review-core.js`
- `src/ai-sprite-front.css`
- `src/reply-review.css`
- `src/earnings-sync-core.js`
- `src/grok-client.js`
- `src/qr-core.js`
- `src/share-poster.css`
- `src/xct-signer.js`
- `src/onboarding-spotlight.css`
- `src/assets/ai-wizard.svg`
