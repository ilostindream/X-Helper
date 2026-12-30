# 定版准备 0.0.1（草稿，未执行）

> 状态：2026-12-30 准备稿。**未升版、未 push、未打包上传。** 基线 HEAD `3a9e7e5`（D040），manifest 版本 0.0.1。
> 本文所有「改」均为建议，须 Stone 拍板后才动 src/README/LISTING 原文。

## 一、现状核对与不一致清单（只登记，不改）

### 已对齐
- manifest：version 0.0.1、minimum_chrome_version 112、permissions 仅 storage/unlimitedStorage、host_permissions 三域（raw.githubusercontent.com / xbangdan.com / xhelper.pages.dev）、icons 16/32/48/128 为 2026-12-29 新图（D039）、action.default_icon 16/32、WAR 6 条。optional_host_permissions 等细节与 LISTING 权限表口径一致（定版时再逐项对账，见 release-flow 清单 3）。
- _locales 三语：appName X助手 / X Helper / Xアシスタント；appDesc 三语均含 AI 小推/XBot、联网默认开可关、按配置外发披露。en appDesc 明显短于 zh/ja（132 字限内取舍，功能项少列文章导入/对标），属已知取舍非错误。
- 收益数字曝光：README/LISTING 无具体收益金额/余额；仅 Pro 定价（月 ¥18/$3.9、季 ¥45/$9.9、年 ¥128/$29）与 Chrome 注册费 US$5，属公开定价非个人收益。折叠迷你卡已藏金额（D039 无焦虑版）。
- 已删功能未冒充在售：分享海报、微博转发、XBTI、年度报告在 README/LISTING 功能清单中均未列为现行功能（CHANGELOG 历史段提及属历史记录）。

### 不一致 / 过期（定版前须处理）
1. **小推形象文案过期**：README 功能总览与 LISTING 详细描述仍写「云朵小推家族（14 个变装/状态形象）」。实际自 D038 起为五款皮肤（灵笔小狐/小机器人默认/皇冠幽灵/招财猫/复古小电视）+自定义上传，每款 12 变体；云朵形象已不存在。→ 改为「小推五款皮肤可换（默认小机器人）+自定义上传 SVG」。
2. **CHANGELOG 首段过期**：v0.0.1 条目只写 2026-12-29 删减基底，未覆盖 D032–D040 的用户可见变化（小推改名/五款皮肤/自定义上传/分时段冒泡/最小化停靠/动态速览优化/迷你卡无焦虑版/新图标/起势热帖碎词根治）。→ 用下文首版条目草稿替换首段（旧版历史段保留）。
3. **popup 更新说明过期**：src/popup.js 内嵌 CHANGELOG 首条 v0.0.1 仍是旧版 1.9.284 内容（表情钮/去模板/八层审查），与首版定位不符。→ 定版时 prepend 首版条目（src 改动，等拍板）。
4. **LISTING 状态行过期**：写「材料对应 v0.0.1 定版（2026-12-28…）」，且称商店包 `x-helper-v0.0.1.zip` 已生成——仓内 zip 为 2026-12-28 旧包（2,868,775 字节），不含 D032–D040，定版必须重打。图标描述「自绘深绿渐变底」已过期，新图为品牌蓝渐变底+白 X（D039）。
5. **icon512 与商店素材为旧图**：icons/icon512.png、listing-assets/edge-logo-300x300.png、promo-workbench-1280x800.png、assets/banner.png 均为 12-28 前旧品牌图，与新图标不一致。→ 定版前按新图再生（tools/make-icons-from-photo.py / make-social-preview.py 是否适用新图待核）。
6. **README 版本考古残留**：功能总览多处带旧版本号注记（v1.9.32/65/106/283、「0.1.31 新增」行），首版读者无上下文。→ 建议首版 README 去掉旧版号注记（或移入 CHANGELOG）。
7. **本地仓库无 git remote**：`git remote -v` 为空。push 目标公开空仓 ilostindream/X-Helper 尚未配置为 remote，定版 push 前须添加并 fetch 对账（release-flow 清单 5；远端残留见 docs/remote-residual.md）。
8. **隐私政策公开 URL 未发布**：docs/privacy.html 已备，LISTING 建议挂官网 xhelper.yoxp.com 一页（避开 Pages 全目录公开内部文档，docs/ 内有 upstream-study.md 旧结论）。生效日期 2026-12-24，定版时更新。
9. **真实界面截图缺**：仅宣传图（非真实界面）；至少时间线情报卡、互关标记、设置页三张 1280×800 须 Stone 本人登录 x.com 补拍（截图注意不曝光具体收益数字，金额打码）。
10. **开发者账号未注册**：Edge Add-ons 免费（需身份验证）、Chrome Web Store 约 US$5，均须 Stone 本人操作。

## 二、CHANGELOG 0.0.1 首版条目草稿（用户语言）

```markdown
## v0.0.1 — 首版（日期定版日填）

X助手首个公开版本：在 X 网页版把看数据、认关系、写内容、存归档装进一个扩展。非 X Corp. 官方产品，基于开源扩展 XGuru（AGPL-3.0）二次开发，同以 AGPL-3.0-only 发布。

- 小推：AI 伙伴常驻前台，五款皮肤可换（灵笔小狐、小机器人、皇冠幽灵、招财猫、复古小电视，默认小机器人），也可上传自己的 SVG；分时段冒泡提醒、最小化骑扫帚停靠卡顶、折叠迷你卡只看成长不看金额。
- 数据：创作者工作台（今日实时、曝光明细、收益预估与打款周期、涨粉趋势）、动态速览（今日活跃+本页热点）、起势热帖探头。
- 关系：互关七种标记、账号情报与悬停卡、作者洞察、深度解读。
- 写作：AI 回复草稿八种风格、仿写、翻译、校对、爆帖灵感、文章 Markdown 一键导入、评论巡检批量起草（发送恒需你点击，绝不自动发送）。
- 对标与归档：对标账号与写作分身、热点池、原创归档、多账号隔离。
- AI 全免费：自备 OpenAI 兼容接口 Key（BYOK）不限量，也可切 X Grok 引擎；Pro 卖非 AI 功能，云端服务未上线时诚实降级。
- 隐私：数据主要存本机；联网功能默认开启可关闭，AI 与网站联动按配置外发，无遥测无第三方 SDK。
```

## 三、listing 文案修订稿（只列改动句，其余沿用 LISTING.md）

- 状态行改为：「材料对应 v0.0.1 首版（基线 D040），尚未提交商店。」
- AI 助手行「云朵小推家族 14 个变装/状态形象」→「AI 小推常驻 X 前台，五款皮肤可换（灵笔小狐/小机器人/皇冠幽灵/招财猫/复古小电视，默认小机器人）+自定义上传 SVG，分时段冒泡提醒、最小化停靠」。
- 创作者收益行补：「折叠迷你卡隐藏金额，只显示今日实时/今日涨粉/本期蓝V曝光与剩 N 天」。
- 商标对策行图标描述「深绿渐变底 + 白色 X + 金色星芒」→「品牌蓝渐变底 + 白色 X 圆角图标」。
- 简短描述建议补小推卖点（≤120 字内）：「X 网页版的时间线活跃统计、互关标记、流速热度、账号情报、AI 小推回复草稿与推文归档。数据主要存本机；联网功能默认开启可关闭，AI 按配置外发。」

## 四、版本号建议

| 方案 | 利 | 弊 |
|---|---|---|
| **0.0.1 首发（推荐）** | 与现 manifest/CHANGELOG/LISTING/包名全一致，零改动；商店首版低版本号常见，后续 0.0.2/0.1.0 递增空间大；「删减基底」定位诚实，不给用户 1.0 完成度预期 | 部分用户观感「太早期」；与旧版 1.9.x 并存时版本号倒挂（独立 ID/独立商店条目，无升级冲突） |
| 1.0.0 首发 | 观感成熟、营销好讲 | 须改 manifest/README/CHANGELOG/popup/LISTING/包名六处并重跑全量；Pro 服务端未上线、真实截图与隐私 URL 未齐，1.0 预期与现状有落差；后续大改只能 1.1/2.0 |

建议：0.0.1 首发，Pro 服务端上线或商店过审稳定后再跳 1.0.0。

## 五、定版检查清单（Stone 点头后执行）

1. 文案落地：按上文改 README（云朵→五款皮肤、去旧版号注记）、LISTING（状态行/图标描述/迷你卡）、CHANGELOG 首段、popup 内嵌更新说明；`node tools/generate-readme-sections.js` 再生 GEN 段。
2. 素材再生：icon512、Edge logo、宣传图、banner 按新图标重做并目检。
3. 升版文件（若改版本号）：manifest.json version、CHANGELOG 首段、README 当前版本、LISTING 包名+状态行、popup 更新说明首条（release-flow 手改清单；tools/release-bump.js 一键脚本与定版同批验证）。
4. 验证：`node tests/run-all.js` 全过 → `node tools/orphan-report.js` 登记 → `node tools/release-sync.js --out x-helper-v<版本>.zip`（包内剥 key）→ `node tools/preflight.js`；STORE/权限/隐私三处与 manifest 逐项对账。
5. 同步 Stone 电脑：tools/sync-pc-chunked.sh 分片同步 load-this-folder，哈希回读，他点重新加载实测。
6. push：添加 remote ilostindream/X-Helper（公开空仓）→ fetch 对账 docs/remote-residual.md → 大批次一次性 push（单批过大曾 413，实测上限分批）→ 远端 manifest 回读版本。
7. 商店提交材料缺口：隐私政策公开 URL（挂 xhelper.yoxp.com）、真实截图 3–4 张（收益数字打码）、Edge/Chrome 开发者账号、权限理由与数据披露问卷照 LISTING 填、测试说明（AI 需自备 Key、登录 x.com 滚动可见）。

## 六、基线验证

- 全量测试 712 项：首跑 711 通过、1 项 README GEN:tree 因新增本文过期，跑 generate-readme-sections.js 再生后该文件 9/9 通过；来源门禁扫描 84 文件 0 命中。

## 七、git remote 配置结果（2026-12-30，不一致第 7 项）

- 执行前 `git remote -v` 为空，已添加：`origin https://github.com/ilostindream/X-Helper.git`（fetch/push 同址）。
- 已 `git fetch origin` 只读对账：fetch 成功，`git branch -r` 无远程分支、`git ls-remote origin` 无任何引用——远端确为空仓（无 main、无 HEAD），与「公开空仓」预期一致。
- 未 push、未覆盖任何东西。定版 push 时为首次推送全量历史；大批次单批过大曾 413，沿用分批策略（release-flow 清单 5）。旧仓 ilostindream/i-Helper 的残留口径见 docs/remote-residual.md，与本仓无关、互不影响。

## 八、隐私政策与部署方案（2026-12-30，不一致第 8 项，未上线）

- 双语正本已起草：`docs/privacy.md`（中英完整版：数据本机存储、联网默认开可关三组口径、AI BYOK 按配置外发、无遥测无第三方 SDK、权限用途表对 manifest、联系方式 x.com/lostindream + 邮箱占位待 Stone 填），与现有 `docs/privacy.html` 口径一致；生效日期写 2026-12-30，发布时 html 同步改日期并补英文段（或中英同页）。
- 部署方案（xhelper.yoxp.com 单页，**等 Stone 放行后执行，不擅自上线**）：
  1. Cloudflare 建独立 Pages 项目（只放隐私页，不挂整个 docs/，避免 upstream-study.md 等内部文档公开）；yoxp.com DNS 已在 Cloudflare。
  2. 上传单文件：`privacy.html` 改名为 `index.html`（或保留 privacy.html 并加 `_redirects` 把 / 指向它），中英同页。
  3. Pages 项目绑定自定义域 `xhelper.yoxp.com`，DNS 自动加 CNAME，等待证书签发。
  4. 验证 `https://xhelper.yoxp.com/` 可达、内容与 docs/privacy.md 一致、生效日期正确。
  5. 把该 URL 填入 Chrome Web Store / Edge Add-ons 后台「隐私政策 URL」，并回填 LISTING.md。
  6. 后续政策实质变更：改 docs/privacy.md + privacy.html → 重新部署单页 → 更新生效日期并在更新说明提示。
- 注意：manifest `homepage_url` 已是 https://xhelper.yoxp.com/，单页上线后与之一致；Pro 服务端 xhelper.pages.dev 与官网域是两个不同站点，勿混。

## 九、开发者账号注册清单（2026-12-30，不一致第 10 项，本人事项不代办）

> 注册、付费、身份验证均须 Stone 本人操作，Muse 不代办、不经手密码/验证码/卡信息。下列步骤与费用以官方页面当时显示为准。

### Chrome Web Store（约 US$5 一次性）

1. 准备一个 Google 账号（建议用长期持有、已开两步验证的账号；开发者账号与该 Google 账号绑定，换绑麻烦）。
2. 打开 Chrome Web Store 开发者控制台（chrome.google.com/webstore/devconsole），用该账号登录。
3. 阅读并接受开发者协议，填写开发者名称（公开显示名，定版前由 Stone 拍板）与联系邮箱并完成邮箱验证。
4. 支付一次性注册费约 US$5（信用卡/借记卡，支持的卡种与地区以付款页为准；付款后账号开通发布权限）。
5. 可能触发身份验证（Google 账号安全检查/证件），按页面提示本人完成。
6. 开通后即可新建条目：上传 zip、填商店文案/截图/隐私政策 URL（见第八节）、权限理由与数据披露问卷（照 LISTING.md）、提交审核。

### Edge Add-ons（免费，需身份验证）

1. 准备一个 Microsoft 账号（个人账号即可）。
2. 打开 Microsoft Partner Center 的 Edge 扩展计划注册页（partner.microsoft.com → Microsoft Edge 扩展），用该账号登录。
3. 选择开发者账号类型（个人），填写发布者显示名与联系信息，接受协议。
4. 完成身份验证（按页面要求提交证件/验证流程，本人操作）；无注册费。
5. 验证通过后在 Partner Center 新建扩展：上传 zip（Edge 与 Chrome 同包，manifest 已含 minimum_edge_version 112）、填文案/截图（Edge logo 300×300 在 listing-assets/，待按新图标再生，见不一致第 5 项）/隐私政策 URL、提交审核。

### 费用清单

| 项目 | 费用 | 频次 | 备注 |
|---|---|---|---|
| Chrome Web Store 开发者注册 | 约 US$5 | 一次性 | 本人付费，卡种以付款页为准 |
| Edge Add-ons 开发者注册 | 免费 | — | 需身份验证 |
| 隐私页托管（Cloudflare Pages + xhelper.yoxp.com） | 免费额度内 | — | 域名 yoxp.com 已有（2028-09-06 到期） |
