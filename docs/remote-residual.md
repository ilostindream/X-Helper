# 远端残留清单（S5-15，2026-12-28 建档）

基准：本地 `origin/main` 引用停在 2026-12-17（e51d987，v1.9.276），本地 main 领先约 339 提交未 push。
**未 fetch，下列数字不可核**；定版 push 前先 fetch 重新对账并更新本表（S5-16-8：定版时一次性 push，残留随 push 自然清理，不单独删远端）。

## 已删文件远端残留（连接器推不了删除，历史口径 21 个）

本地对账仅对出 1 个（其余在未 fetch 的远端引用之外，待 fetch 后逐个列名）：

| 文件 | 基准 | 处置 | 批准 |
|---|---|---|---|
| src/payout-celebration.js | 本地已删、origin/main 引用仍在 | 定版 push 时随全量同步清理 | Stone 2026-12-28 确认 S5-16-8 |
| 其余约 20 个（含 xbti 残留 src/modules/xbti/index.js、posts.js、recommend.js、view.js、tests/align_0131_round5_a.js） | 历史记录，未 fetch 不可核 | fetch 后逐个列名再处置，不引用不影响运行 | 同上 |

## 二进制未入远端（连接器推不了二进制，zip 包内资产齐全）

| 文件 | 状态 | 处置 |
|---|---|---|
| icons/icon32.png | 本地在仓、远端缺（历史口径） | 定版 push 时核，缺则 Stone 网页上传 |
| icons/draft-spirits.png | 同上 | 同上 |
| icons/loading-spirits.png | 同上 | 同上 |
| icons/tpl-surprise.png | 同上 | 同上 |
| src/premium/post-tracking/goal-spirits.webp | 同上 | 同上 |
| icons/icon512.png | S5-14 新生成在仓 | 随定版 push 入远端 |

## 仓库卫生挂账（到期 v1.9.286）

- load-this-folder/ 过期副本：2026-12-28 已用 tools/sync-load-directory.js 同步至现行（118 文件 SHA 一致）；或删副本只留脚本，二选一登记。
- .git 约 293MB、松散对象 8,227：定版后 `git gc`。
- 本地分支约 90 个：定版后批量清理轮次分支，保留 backup。
- .gitignore 密钥模式已补（S5-15 当场做）。

## v1.9.284 定版 push 后更新（2026-12-28）
- 远端 main HEAD `22f382a18fae59f53522f6f4b72419d1a75b728b`（release v1.9.284 5/5），远端 manifest 回读 1.9.284。文本 397 文件分 5 批 push（单批 9.6MB 曾 413，约 2.4MB/批可过）。
- 二进制未入远端新增 3：icons/icon512.png、listing-assets/edge-logo-300x300.png、listing-assets/promo-workbench-1280x800.png（连接器推不了二进制，zip 包内齐全，待 Stone 网页上传或登记）。
- 本地已删远端残留新增 2：tools/make_icons.py、tools/icon-preview.png（连接器推不了删除，不引用不影响运行）；连同历史 21 个残留待 Stone 批准续删。
- i18n 确定孤儿 18（orphan-report 只报告，待核后清理）。

## 续删完成（2026-12-28，Stone 批准）
- 候选 30 个逐个核远端存在后删除：v1.9.282 变更包 DELETED 21 个 + mood-flex/mood-shock 2 个 + tools/make_icons.py、tools/icon-preview.png 2 个 + xbti 残留 5 个（src/modules/xbti/index.js、posts.js、recommend.js、view.js、tests/align_0131_round5_a.js）。
- 文本 19 个 delete_file 成功；二进制 11 个 delete_file 返回 GitRPC::BadObjectState，但回读 get_file_contents 逐个确认已不存在（对照 icons/icon128.png 可正常读，排除二进制读失败误判）。30 个全部回读 absent。
- 远端已删残留清零。剩余仅二进制未入远端（icon512 等 3 个新图 + 历史 icon32 等，待 Stone 网页上传）与 i18n 孤儿 18 待核。

## i18n 孤儿核删（2026-12-28，Stone 批准，v1.9.284 后 r1）
- 18 键逐个核实：9 条真孤儿已删（旧更新说明 4、旧预设文案 2、带首尾空格碎片键 3），en/ja 同步删，键数 3802→3793 键集全等。
- 9 条为 orphan-report 误报活引用保留：HTML 实体（&lt;/&gt;/&#10;/&nbsp;）解码形 8 条（标签判定说明、流速规则、方向/评论 placeholder、流速图例）+ JS 单引号转义形 1 条（第 4/4 步提示），运行时文本正是词典键。
- tools/orphan-report.js 补 decodedVariants 还原（HTML 实体/空白折叠/JS 转义，只增命中保守保留），i18n 确定孤儿归 0；回归 tests/i18n-orphan-report.test.js 锁定。
