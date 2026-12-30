# 定版 / 试用包 / push 全流程（S5-16-2，2026-12-28 登记）

Stone 规矩：改完先问再定版；仓库上传先请示；试用包先行，SSH 同步 Stone 电脑、他只点重新加载；定版 push 尽量大批次少弹批准卡。

## 试用包（每轮改动）

1. 本地 commit（不升版、不 push，manifest 版本不变）。
2. 全量测试：`node tests/run-all.js`，真实失败 0、冻结 0（S5-03/04 清零后口径）。
3. 打完整安装包 `x-helper-v<版本>-trial-r<N>-full-install.zip`：manifest.json + _locales/ + icons/ + src/ 运行时文件（与上一试用包清单一致），包内 manifest 回读版本、文件与仓库逐一哈希一致，记录文件数/字节/SHA-256。
4. SSH 同步改动 src 文件到 Stone 电脑双目录（源码主目录 + load-this-folder），哈希回读一致；Stone 点重新加载实测。
5. 汇报末尾弹「定版上传 / 继续修改」。

## 定版（Stone 点头后）

1. 升版写入：一键 release+bump 脚本与下次定版同批做（S5-16-1，未做前手改清单：manifest、CHANGELOG 首段、README 当前版本、STORE 包名+状态行、popup 更新说明首条；测试已清写死版本号 S5-02，不再批量改）。
2. `node tools/generate-readme-sections.js` → `node tests/run-all.js` → `node tools/orphan-report.js`（只报告，孤儿数登记）→ `node tools/release-sync.js --out x-helper-v<版本>.zip` → `node tools/preflight.js`（zip 在仓库根，顺序勿反）。
3. STORE/权限/隐私三处与 manifest 逐项对账（S5-14 挂账，定版清单项）。
4. 变更包 + 完整包交付，远端 manifest 回读版本。
5. push：先 fetch 对账更新 docs/remote-residual.md；积压提交定版时一次性 push（S5-16-8），大批次合并少弹批准卡（单批过大曾 413，实测上限分批）；远端残留随 push 清理，不单独删。
6. SSH 同步 Stone 电脑 manifest，待 reload。

## S5-16 九问结论登记（Stone 2026-12-28 全按推荐）

1. 一键 release+bump：做，与下次定版同批验证，不单独上线。
2. 试用包/push 流程入仓：本文登记一页；脚本入仓涉 Stone 电脑路径另议。
3. CI：不上，本地一条命令足够。
4. 隐私页：挂官网 xhelper.yoxp.com 一页，避开 Pages 全目录公开内部文档（警告见 listing-assets/SUBMISSION-CHECKLIST.md 第 1 节）。
5. 真实截图：Stone 本人登录 x.com 拍 3–4 张（时间线情报卡、互关标记、设置页、工作台）；logo/宣传图已脚本生成（S5-14）。
6. 开发者账号：Edge 免费先注册，Chrome US$5 后议（本人事项）。
7. unlimitedStorage 与 https://*/* 候选池：保留现口径与说明文案，被拒再降级。
8. 339 提交 push 与远端残留：定版一次性 push，见 docs/remote-residual.md。
9. 冻结清零：9 文件全复活 + 删动态分类器 + 清写死版本号同批，验收 run-all 冻结计数为零（S5-02/03/04）。
