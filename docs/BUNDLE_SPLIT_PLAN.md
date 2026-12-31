# X-Helper 拆巨石与懒加载拆分方案

当前单标签页注入体量约 **5.13 MB**（含 `document_start` MAIN/ISOLATED、`document_end`、`document_idle`）。在没有 `node --test` 实机回归测试的环境下不直接盲拆巨石文件，先交付 **`src/lazy-loader.js`** 并列出精确可切模块：

## 可安全改为按需懒加载的重模块（合计 > 1.7 MB）

| 模块 | 当前大小 | 建议加载时机 |
| --- | ---: | --- |
| `src/ai-sprite-core.js` | 500 KB | 用户启用小推皮肤/切换皮肤时 |
| `src/ai-sprite-front.js` | 260 KB | 小推挂件首次渲染时 |
| `src/article-import.js` | 167 KB | 打开文章导入按钮时 |
| `src/reply-review.js` | 219 KB | 点击回复复盘/评语时 |
| `src/reply-review-core.js` | 110 KB | 同上 |
| `src/earnings-dashboard-core.js` | 63 KB | 打开收益仪表盘 tab 时 |
| `src/earnings-ui.js` | 67 KB | 同上 |
| `src/post-deep-read.js` | 75 KB | 点击帖子深度解读时 |
| `src/mutual.js` | 45 KB | 后台 `options.html#mutual` 专属 |

## 重复注入待去重

- `src/parse-core.js`（9.6 KB）与 `src/paste-format.js`（6.8 KB）在 `manifest.json` 的 `MAIN` 与 `ISOLATED` 双世界重复注入，拆分时按调用世界只留一份即可。

## 巨石文件拆分顺序（回电脑跑 `node --test` 时按序切）

1. **`src/workbench.js`（973 KB）**：按「数据面板 / 收益拆解 / 选题参考 / 设置」拆为 4 个文件，主入口只保留壳与路由（通过 `XAM.lazyLoader.loadScript` 按需拉取）。
2. **`src/content.js`（713 KB）**：将热度标、书签文件夹、广告/流速过滤拆成独立轻模块。
3. 每次拆分后跑 `node --test` 与 `git diff --stat` 确认零回归。
