# 第八层代码审查 · 第五段：工程脚本与测试冻结项（2026-12-28）

标尺：`docs/design-review-20261228.md` 第七层六条（定版清单脚本化、单一版本源、冻结测试清零、孤儿检测自动化、模块登记依赖方向、上架阻塞清单），兼第四层体积预算只降不升。
范围：`tools/` 全部脚本、定版/打包/push 流程、`tests/` 约 703 个测试与冻结机制、模块登记与依赖、manifest/图标/上架材料/远端残留/仓库卫生。只审不改，未动代码，未提交。
档位：**当场删改**＝下一批可直接做；**登记挂账**＝排期做；**待拍板**＝Stone 定口径后才动。

## 基线量化（静态盘点，2026-12-28 HEAD 5e79e63）

| 指标 | 数值 |
|---|---|
| tools/ | 7~8 文件：release-sync.js(293行)、preflight.js(135)、sync-load-directory.js(164)、generate-readme-sections.js(118)、Python 图标脚本 3 个(617行，含已停用 make_icons.py 316行)；无 package.json、无 .github CI、无 git hooks、无 scripts/ |
| tests/ | 约 703 个 *.js + run-all.js + budget.json + helpers/i18n.js；runner 串行 spawnSync、单文件超时 60s、无过滤/分片/并行；property 1、invariants 1、fuzz 1 |
| 冻结 | 显式 FROZEN_FILES 9 个整文件不跑（对应 v1.9.56–71，落后现行 1.9.283 约 212 个版本号）+ 动态版本冻结分类器（正则猜失败数与版本字样） |
| 写死版本号 | 70 个测试文件含 1.9.283 字面量共 80 处；全仓 301 个测试文件含 1.9.x 字面量 |
| 升版手改处 | 至少 6 处：manifest、CHANGELOG 首段、README 当前版本、STORE 三处包名+状态行、popup 更新说明首条、测试侧 70 文件；其中 STORE 状态行与 popup 首条无脚本校验 |
| 模块登记 | src/ 107 文件登记 107 行覆盖率 100%，但只有「文件\|加载方式」两列；90 JS 零 ES import/export，XAM 命名空间 95 个、文件间依赖边 223 条；真循环 1 处四节点环 |
| 双上帝模块 | content.js 12,823 行/730KB + workbench.js 12,690 行/1,061KB，合计占 JS 行数 28%，冻结规则已登记、无体积守卫 |
| 上架资产 | icon16/32/48/128 齐且像素正确；icon512 文件缺但 assets/icon-master.png 即 512 母版；listing-assets/ 只有 2 个 .md，截图/宣传图/Edge logo 均缺；preflight 现报 3 项缺失 |
| 仓库卫生 | 跟踪文件 870 个（tests 705 占 81%）；.git 293MB、松散对象 8,227 个；本地分支约 90 个；load-this-folder/ 7.2MB 过期副本（src 84 项 vs 现行 107） |

## 第七层六条核验结论

1. **定版清单脚本化：约六成。** 已脚本化：版本一致性校验（CHANGELOG 首段/STORE 包名）、商店 zip 构建+剥 key+引用/图标/新鲜度验证、preflight、README 三段生成、i18n 键数断言、全量测试一键跑、加载目录同步+SHA 校验。未脚本化：升版写入本身（无 bump 脚本全手改）、五命令编排顺序与参数靠人记（preflight 要求 zip 在仓库根，与 release-sync 默认输出 /tmp 冲突，顺序错就误报）、孤儿检测、模块登记校验、试用完整包/变更包打包与命名全在仓外。
2. **单一版本源：读侧达成、写侧未达成。** manifest.json 是工具唯一读源，popup 显示走 getManifest()；但升版手改 6+ 处、两处无校验（STORE 状态行、popup 更新说明首条），测试侧 70 文件写死当前版本号，升版当天批量变「版本冻结」噪声靠分类器掩盖。体积预算一处登记基本达成（tests/budget.json，5 测试共读），一处回潮写死。
3. **冻结测试清零：未达成。** 显式冻结 9 文件无理由明细、无日期、无到期，整文件不跑，连带停掉翻译/关系判定等仍在现行版本的行为回归；动态分类器靠 6 种输出格式正则+「失败行含版本字样」启发式，真失败恰好提版本会被误吞，裸 assert 崩溃又算真实失败，同种过期两种待遇。逐项判决见 S5-03：9 项全复活、无一死刑。
4. **孤儿检测自动化：未达成。** i18n 只有「用到的 ⊆ 词典」缺译方向（强），无「词典 ⊆ 用到的」孤儿方向；r9 删 323 孤儿、r52 删 678 键全靠一次性人工探针，未固化进 tools/ 或定版检查。CSS 类孤儿、死 JS 同样只有点名黑名单守卫，无通用检测。键数下限写死反过来绑架下一次孤儿清理。
5. **模块登记依赖方向：户口本满格、关系图缺席。** 登记覆盖率 100% 但只有文件+加载方式两列，无提供/依赖/层级列，无自动守卫靠人记必漂移；依赖方向存在于代码（core ← UI 大体健康）不存在于登记；真循环一处 content ⇄ workbench ⇄ ai-sprite-front ⇄ reply-review 四节点环 + text-core 软环，违反循环零容忍且无检测；mobile-ai/tools/tests 三套代码不在登记范围且无范围声明。
6. **上架阻塞清单：六项中一项伪阻塞、两项可脚本生成、三项本人事项，外加清单本身只有名字。** icon512 母版在仓当场可解；Edge logo/宣传图可由母版与 social-preview 生成；真卡住的是隐私 URL 发布路线（且 docs/ 已混入 10 份内部文档，照旧清单走 Pages 会全公开）、开发者账号、真实截图。远端残留 21 文件与二进制未入远端仓内无清单、数字与本地引用对不上（本地 origin/main 停在 2026-12-17，残留只对出 1 个、二进制 5 个，未 fetch 不可核）。

## 清单

### 定版流程与版本源

**S5-01 升版写入与编排靠人记**
位置：无 bump 脚本，升版手改 manifest.json:6、CHANGELOG 首段、README.md:11、LISTING.md:3,4,189,215、src/popup.js:585-599（首条一致性无断言）、测试 70 文件；五命令 generate-readme→run-all→release-sync --out→preflight→sync-load-directory 顺序参数靠人记，preflight 预期 zip 在仓库根与 release-sync 默认 /tmp 冲突；试用完整包/变更包打包、xhelper-*.zip 命名、SSH 同步、push 批次全在仓外，仓内零机制（无 CI/hook/批次脚本），远端十余分支无清理。
违反：第七层定版清单脚本化、单一版本源。
建议：加 tools/release.js 编排（生成→全量测试→打包→预检→汇总）+ --bump 同步写 manifest/README/STORE 包名并校验 CHANGELOG/popup 首条；试用包/push 流程先在 docs/ 登记一页，脚本入仓另议（涉 Stone 电脑路径）。
档位：待拍板（S5-16 推荐做，与下次定版同批）。

**S5-02 测试写死版本号与键数**
位置：70 文件含 1.9.283 共 80 处（如 tests/workbench-background-share-poster-regression.test.js:14、invariants.test.js:3,16 注释称查 popup/README 代码只查 manifest 属假覆盖、perf-content.test.js:12、seg1-injection.test.js:6 第八层新测试自己违反第七层）；doc-version-consistency.test.js:58-72 写死 283/282 段定位；exposure-freeze.test.js:9 字符串比较版本到 1.10.x 反转埋雷；i18n 键数 3798 写死三处（i18n-core-i18n-en-i18n-ja-regression.test.js:16、round13b.js:100、privacy-disclosure.test.js:26）且断言消息堆十余次增减流水；i18n-slim-regression.test.js 键数下限 ≥3797 绑架下一次孤儿清理。
违反：第七层单一版本源（断言读源不写死）。
建议：「未升版」守卫改读 manifest 与 CHANGELOG 首段比对或集中一处、invariants I1 补实注释承诺、doc_version 改相对定位、226 改数值比较；键数只登记一处或只断言 en==ja 键集全等删绝对数，下限降为数量级 sanity。
档位：当场删改（键数/下限/I1）+ 登记挂账（70 文件批量改与定版同批）。

### 测试冻结

**S5-03 显式冻结 9 文件逐项判决：全复活**
位置：tests/run-all.js:18-19,60 FROZEN_FILES 9 个整文件不跑，汇总与动态冻结混同一计数（:85-91）；文件对应 v1.9.56–71。
判决：v1_9_56（内联翻译/双通道/settings 归一，过期点 :48-49 段数恰 4 现 6、:58-59 权限含 downloads 现已无、标题 v1.9.71）、57（翻译提速）、58（bio 翻译）、59（中译英）、62（关系判定收紧/脏数据清理，价值最高优先）、63（译文缓存一致性）、64（孤儿徽标行清理）、65（关系标记三档，打印标题 v1.9.67 与文件名不符）、69_mutual（关系梳理 classify/取关护栏，尾部段数断言）——守的都是现行功能，过期只在段数/权限/版本同步个别断言，删过期断言留行为断言，整文件删除会丢真回归。
违反：第七层冻结逐项判死刑或复活、不许永久冻结。
建议：逐项复活移出 FROZEN_FILES；冻结机制保留但必须带理由+到期版本，到期自动转真实失败；锚点已消失且有替代覆盖的删该断言并在提交说明指名替代。
档位：当场删改。

**S5-04 动态版本冻结分类器掩盖真失败**
位置：tests/run-all.js:3-11,38-54,66-70，failCount 靠 6 种输出格式正则猜，失败行全匹配 /版本|version|包名|v?1\.9\.\d+/i 即归冻结退出码仍 0；裸 assert 无汇总行算真实失败，口径不一致；新测试用第七种汇总格式分类即失真。
违反：第七层冻结不许永久化（分类器使冻结无限续命）。
建议：清写死版本号（S5-02）后删动态分类器，冻结只留显式清单+到期；过渡至少加 --strict 定版前冻结=失败。
档位：当场删改（与 S5-02/03 同批，推荐直接删）。

**S5-05 孤儿/死代码检测未进定版检查**
位置：tools/ 无此工具；tests/i18n-slim-regression.test.js 与 i18n-coverage-audit.test.js 只查缺译方向不查孤儿方向，en/ja 键集全等反而给双份孤儿背书；CSS 类孤儿只有点名黑名单（seg4-panel.test.js:22-26），死代码只有已删清单守卫（invariants I7、rename_audit）；preflight/release-sync 定版路径都不查孤儿，预算也只在测试里查不跑全量即无守卫。
违反：第七层孤儿/死代码进定版前自动报。
建议：固化 tools/orphan-report.js（词典键−引用集、CSS 类−JS/HTML 类名、src 文件−manifest/页面/WAR/登记表引用，先只报告不拦截，跑一轮核动态拼接误报再定拦截口径）；预算计算抽 tools/ 一处测试与 preflight 共用。
档位：登记挂账（i18n 反向报告可先行，扫描逻辑 r37b 已趟过）。

**S5-06 测试形态与运行方式**
位置：property 1（property-core.test.js，固定种子可复现为全仓标杆，但只覆盖 8 纯函数模块）、invariants 1（I2-I8 真不变量，I1 写死版本、裸 assert 首挂即停）、fuzz 1（万次全量不在仓不可复跑）；其余多为字符串包含式静态断言与轮次考古命名，找某功能守卫靠记忆；run-all 串行无过滤/分片/并行，无 package.json scripts、无 CI；tests/helpers/i18n.js virtualSource 为旧断言形态续命，漂移则测试绿运行时红。
违反：第七层定版清单脚本化（单项有脚本、清单靠人记顺序）；冻结清零后守卫强度靠此类测试补位。
建议：property 扩 settings.normSettings/monetization/license-core/parse-core，invariants 改逐条报；run-all 加文件名过滤参数；virtualSource 新测试禁用、存量随复活批次迁 dicts() 后删；CI 推荐先不上，本地一条命令足够。
档位：登记挂账 + 待拍板（CI，S5-16 推荐不上）。

### 工程脚本脏死

**S5-07 预算数字回潮写死**
位置：tests/budget.json 唯一登记（documentStartMax 2330000/totalInjectMax 6100000，只降不升注释约定无机器检查），唯 tests/seg1-injection.test.js:27-32 把两数字重新写死等值断言，改预算须改两处且与只降不升冲突（下调也挂）；另 4 测试断言文案写死「<2.33MB/<6.10MB」预算变更后消息撒谎；预算计算逻辑 perf-soft-scan.test.js:144-152 与 perf-content.test.js:15-18 两份。
违反：第七层预算一处登记。
建议：删数字等值断言改断言字段存在为正，计算收口一处，消息模板拼实际值。
档位：当场删改。

**S5-08 manifest 引用收集两份实现**
位置：tools/release-sync.js:38 collectManifestRefs 与 tools/sync-load-directory.js:68 manifestRefs 各一份，后者缺 options_ui/side_panel/devtools/sandbox 等字段，漂移时同步校验漏文件；preflight 已 require 前者。
违反：脏代码；第七层脚本化可靠性。
建议：sync-load-directory 改 require release-sync 的 collectManifestRefs。
档位：当场删改。

**S5-09 死工具被测试守活**
位置：tools/make_icons.py 316 行已停用（文件头明说不要运行、运行覆盖现行图标），被 tests/workbench-inject-content-regression.test.js:76 断言含「已停用」字样无法删除；tools/icon-preview.png 为其产物。
违反：死代码。
建议：删脚本+预览图+对应断言，历史在 git。
档位：当场删改。

**S5-10 generate-readme 本地清单手维护**
位置：tools/generate-readme-sections.js:39 LOCAL_ONLY 写死 docs/MONETIZATION.md 一项，与 .gitignore 两处维护同一口径，漏登记则 tree 段在远端克隆永远过期（注释自承连坑两版）。
违反：硬编码；第七层不靠人记。
建议：改读 git ls-files 或由 .gitignore 推导。
档位：登记挂账。

### 模块登记与依赖

**S5-11 登记表无依赖列、无守卫、范围未声明**
位置：docs/module-registry.md:7-113 登记 107 行覆盖率 100%，只有文件+加载方式两列，无提供/依赖/层级；tests/tools 零引用，preflight.js:74-93 不查登记表与 src/ 一致，新模块不登记/表过期无人报；mobile-ai/ 独立包 16 文件（自有 manifest v1.2.2）、tools/、tests/ 不在范围且无声明，读者无从知 mobile-ai 是独立包还是遗漏。
违反：第七层模块清单+依赖方向登记、新模块先登记再写、定版不靠人记。
建议：加提供（XAM.*）/依赖/层级三列（静态扫描半自动生成人工校，先补被依赖最多 20 个）；preflight 加 src/ 文件集==登记行集断言；头部加范围声明一行、mobile-ai 单独小节。
档位：当场删改（文件集断言+范围声明）+ 登记挂账（三列补表）。

**S5-12 真循环与隐藏枢纽未登记**
位置：90 JS 零 import/export，window.XAM 664 处+globalThis.XAM 100 处，95 命名空间 223 依赖边；真环 content ⇄ workbench ⇄ ai-sprite-front ⇄ reply-review（content.js:2126 等取 XAM.workbench、workbench 反向依赖 content、ai-sprite-front.js:3812 与 workbench.js:12635 共写 XAM.workbench、content.js:12804 与 reply-review.js:3267 共写 XAM.replyReview）；软环 text-core.js:293 委托 ReplyReviewCore 而 reply-review-core.js:142,929 反用 XAM.Text；假环 i18n 双供（页面/SW 各一份合理）、XAM.storageKeys 由 settings.js:1070 与 sw-core.js:96 双份逐字副本改一漏一即漂移；跨段向后依赖靠懒取守卫（content 段2 依赖段3 workbench/段5 translate，workbench 段3 依赖段6 qr/share-poster 经 module-adapter waitIdleModule 兜底）；module-adapter.js 供给 X.* 适配层映射只写文件头 :1-3，登记表无记录，对齐原版最易误判。
违反：第七层循环依赖零容忍、依赖方向登记。
建议：四节点环登记存量例外+解环路径（content→workbench 改事件/挂接点单向）+到期版本，text-core 委托下沉或反转，storageKeys 双份加等值锁测试（若缺当场补），依赖列标注懒取（后段），登记表加 adapter 专节；不建议现在上打包器。
档位：登记挂账（storageKeys 等值锁当场核）。

**S5-13 双上帝模块无体积守卫**
位置：content.js 12,823 行/730KB、workbench.js 12,690 行/1,061KB 合计占 JS 28%，第三名 4,239 行断层明显；冻结规则 docs/module-registry.md:3 只许加挂接点，但无脚本守行数/字节只降不升，试用期挂接点是否净增无从自动核。
违反：第四层体积预算只降不升（工程侧无守卫）。
建议：preflight/定版检查记录两文件字节基线，超基线须说明对冲。
档位：登记挂账。

### 上架阻塞与仓库卫生

**S5-14 上架材料漂移与伪阻塞**
位置：权限面干净（manifest.json:20-45 仅 storage/unlimitedStorage/alarms+host 3 域+optional 14 条，PERMISSION-JUSTIFICATIONS 逐条说明齐），但 S1-10 子域收窄后 LISTING.md:60,64,165 仍写「及子域」、PERMISSION-JUSTIFICATIONS.md:26,40 仍写「+subdomains/子域通配待拍板」，照贴与包内 manifest 不符正是 LISTING.md:206 自警的披露不一致；icon512 文件缺但 assets/icon-master.png 即 512 母版，LISTING.md:3 与 PERMISSION-JUSTIFICATIONS.md:3 仍写缺失待拍板，preflight.js:45-60 只验已声明图标不查 512；listing-assets/ 只有 2 个 .md，Edge logo/宣传图/真实截图确缺，preflight 必报 3 项；上架材料标注对应 v1.9.283，本地 main 领先远端引用 339 提交含试用改动，材料版本与代码版本无自动对账。
违反：第七层上架阻塞清单准确性、定版清单脚本化。
建议：子域文案三处改 apex 口径删待拍板残句；母版生成 icons/icon512.png+preflight 加 512 检查+文档改口径（执行项误挂待拍板）；Edge logo 由母版缩放、宣传图由 social-preview 拼画布脚本生成；定版清单加 STORE/权限/隐私三处与 manifest 逐项对账。
档位：当场删改（文案/icon512/logo/宣传图）+ 登记挂账（定版对账）+ 待拍板（真实截图本人补拍，推荐清单所列 3-4 张）。

**S5-15 隐私发布路线、远端残留、仓库卫生**
位置：隐私正文三份齐（docs/privacy.html、LISTING.md:76-185、README.md:300-307）目标 URL 已写明但未发布；发布方案 GitHub Pages 发 docs/（SUBMISSION-CHECKLIST.md:19-26），而 docs/ 已混入 10 份内部审查/登记文档，前置警告只提移出 XHELPER-STUDY 未覆盖其余 9 份，照清单执行全公开被索引；远端残留 21 文件/二进制未入远端仓内仅 design-review:66 一句命名无清单无基准，本地 origin/main 停 2026-12-17（e51d987 v1.9.276）领先 339 提交、残留只对出 src/payout-celebration.js 1 个、二进制 5 个（icon32/draft-spirits/loading-spirits/tpl-surprise/goal-spirits.webp），未 fetch 数字不可核，339 提交未 push 本身未登记状态；.gitignore:1-12 缺 .env*/*.key/*.pem/.wrangler//编辑器目录/*.crx（现无此类被跟踪，预防性缺口，本项目有注册码私钥背景误入仓代价高）；load-this-folder/ 过期副本误装即测旧版、.git 293MB 松散对象 8,227、本地分支约 90 个；大文件有据（ai-sprite-core 内嵌 data URI 为避二进制入仓取舍）商店包排除 tests/docs/mobile-ai 不影响包体积。
违反：第七层上架阻塞单独清单（只有名字没有内容）。
建议：隐私页推荐挂官网 xhelper.yoxp.com 一页避开 Pages 全目录，或清单前置改 docs/ 仅留 privacy.html（警告更新当场做）；建 docs/remote-residual.md 逐文件列名/基准/处置/批准，push 前 fetch 重新对账；.gitignore 补密钥模式；load-this-folder 同步或删副本只留脚本、.git gc、轮次分支定版后批量清理保留 backup。
档位：当场删改（清单警告/.gitignore）+ 登记挂账（残留建档/卫生）+ 待拍板（隐私路线/开发者账号/push 时机，S5-16）。

**S5-16 待拍板汇总**
1. 一键 release+bump 脚本。推荐：做，与下次定版同批，编排五命令+升版写入+首条校验，把六成推到九成。
2. 试用包/push 流程入仓。推荐：先 docs/ 登记一页全流程，脚本入仓涉 Stone 电脑路径另议。
3. CI 是否上。推荐：不上，本地 release-check 一条命令足够，与上架阻塞一并议。
4. 隐私页发布路线。推荐：官网 xhelper.yoxp.com 挂一页，避开 Pages 全目录公开内部文档；或 docs/ 仅留 privacy.html 再发 Pages。
5. 真实截图补拍。推荐：Stone 本人登录 x.com 拍清单所列 3-4 张（时间线情报卡、互关标记、设置页、工作台），logo/宣传图脚本生成不占本人时间。
6. 开发者账号。推荐：Edge 免费先注册，Chrome US$5 后议（付款卡点已知）。
7. unlimitedStorage 与 https://*/* 候选池。推荐：保留现口径与说明文案，被拒再降级，退路文案已备（LISTING.md:201）。
8. 339 提交 push 与远端残留。推荐：定版时一次性 push，残留随 push 自然清理，不单独删远端；push 前 fetch 对账更新残留清单数字。
9. 冻结清零批次。推荐：9 文件全复活+删动态分类器+清写死版本号同批做，验收以 run-all 冻结计数为零为准。
档位：待拍板。

## 汇总

共 16 项：当场删改为主 6（S5-02 键数/I1、S5-03 冻结复活、S5-04 删分类器、S5-07 预算回潮、S5-08 引用收集合一、S5-09 死工具、及 S5-11 文件集断言/范围声明、S5-14 文案/icon512/logo、S5-15 警告/.gitignore 子项）、登记挂账为主 7（S5-02 批量、S5-05 孤儿报告、S5-06 测试形态、S5-10、S5-11 三列、S5-12 解环、S5-13、S5-14 对账、S5-15 残留/卫生）、待拍板 1 项汇总 9 问（S5-16，含 S5-01/06/14/15 拍板子项）。
最重三项：S5-03/S5-04 冻结机制本身（9 文件整停+分类器掩盖真失败，第七层明文未落地且有吞真问题风险）；S5-01/S5-02 升版写侧靠人记（6+ 处手改两处无校验、70 文件写死版本号，定版当天噪声与漏改风险集中爆发）；S5-15 上架阻塞清单只有名字（远端残留数字不可核、隐私发布照旧清单会公开 10 份内部文档）。反过来说 icon512 是伪阻塞、logo/宣传图可脚本生成，上架真卡点只剩隐私路线、开发者账号、真实截图三件本人事项。
本段未改代码、未提交；Stone 确认清单后按档位分批改，每批全量测试 + 试用包实测。约束提醒：冻结复活与删分类器须与清写死版本号同批，单做任一都会红一片；一键 release 脚本与下次定版同批验证，不单独上线。

## 落地状态（2026-12-28，Stone 确认 S5-16 九问全按推荐）

- S5-02：写死当前版本号清零（tests 内 1.9.283 字面量 80 处→0），断言改读 tests/helpers/version.js 单一版本源（manifest/CHANGELOG 首段/数值比较）；i18n 键数改 en==ja 键集全等，键数下限降数量级 sanity；invariants I1 补实、doc_version 相对定位、226 数值比较。
- S5-03：冻结 9 文件全复活（删过期段数/权限/版本断言，留行为断言）；S5-04：动态分类器删除，冻结只留显式清单（理由+到期版本，到期转真实失败），清单现为空。验收：全量 704 通过、冻结 0、真实失败 0。
- S5-05：tools/orphan-report.js 新建（只报告不拦截，进定版清单 docs/release-flow.md）。首跑：i18n 键 3798 确定孤儿 16、疑似动态 0；CSS 类 2275 确定无引用 70、疑似前缀拼接 264；src 无引用文件见报告。拦截口径待误报核完，登记到期 v1.9.286。
- S5-06：run-all 加文件名过滤参数；property 扩覆盖/invariants 逐条报/virtualSource 迁移登记到期 v1.9.286；CI 不上（S5-16-3）。
- S5-07：预算数字等值断言删，计算收口 tests/helpers/budget.js，文案模板拼实际值；预算未上调。
- S5-08：sync-load-directory 改 require release-sync collectManifestRefs。S5-09：make_icons.py+icon-preview.png+守活断言删。S5-10：generate-readme tree 改 git ls-files 推导。
- S5-11：module-registry 范围声明+mobile-ai 小节+依赖登记（被依赖最多 20+，余登记到期 v1.9.286）；preflight 加 src 文件集==登记行集断言。
- S5-12：四节点环/软环/storageKeys 双份/懒取/adapter 专节登记 module-registry，到期 v1.9.286；storageKeys 等值锁核。S5-13：双上帝模块字节基线进 preflight，只降不升。
- S5-14：子域文案改 apex；icon512/Edge logo 300×300/宣传图 1280×800 已生成在仓，preflight 加 512 检查；真实截图本人补拍挂账。preflight 报告型仅剩商店 zip 缺失（定版生成，gitignore）。
- S5-15：SUBMISSION-CHECKLIST 隐私警告更新（官网一页推荐）；.gitignore 补密钥模式；docs/remote-residual.md 建档（未 fetch 数字标注不可核）；docs/release-flow.md 登记全流程+九问结论。
- S5-01 一键 release+bump 与下次定版同批（未做，登记）；S5-16 其余本人事项（隐私挂页、截图、Edge 账号）挂账，定版一次性 push。
- S5-06 续：invariants 改逐条报；property 扩第 9 组（parse-core/settings/monetization/license-core，33 property/19,331 组）；virtualSource 存量 116 文件迁移挂账到期 v1.9.286。property 新发现 parse-core count 超长数字串溢出 Infinity，已当场钳制（非安全整数归 null）。
- 分类器曾掩盖的陈旧断言 3 处（sprite 写死旧版本、round17 披露文案、v1_9_45 make_icons）复活批次一并修。
