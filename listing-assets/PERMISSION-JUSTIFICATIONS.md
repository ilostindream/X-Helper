# 商店审核说明草稿（第八轮上架前审计，2026-12-20；第七轮 D 路文档对齐更新 2026-12-22）

> 草稿，未提交。对应 v0.0.1 删减基底（2026-12-29 残留清理后：分享海报/帖子追踪/限流检测/粉丝洞察外壳/通知人物卡与父帖/老帖升温/微博转发/更新提示与签名 QR 已整删；帖子深度解读（D012，正文下胶囊、AI 走 BYOK、长图/历史 Pro）与作者洞察含主页洞察（D013，悬浮入口+主页面板、底细/时段/分布 Pro、AI 拆解与与我相关 BYOK 免费）已自有重写恢复，权限仅 storage/unlimitedStorage + 榜单与 xhelper.pages.dev host）；提交前复核再用。icon32/icon512 已在仓（icons/icon32.png、icons/icon512.png，S5-14 由母版生成）。
> 待 Stone 拍板项不在此预设结论：unlimitedStorage 去留、BYOK redirect、空态构成、mood 单份化、内嵌图改 WAR。（icon512 与 WAR/matches 子域通配已定：S5-14 生成、S1-10 收窄 apex。）Pro 定价已定（月 ¥18/$3.9、季 ¥45/$9.9、年 ¥128/$29，购买通道以官网为准），不在待拍板之列。

## Single purpose（单一用途，Chrome 必填）

EN: X Helper enhances the X (Twitter) web app for creators: it shows local timeline/activity statistics, follow-relationship markers, creator earnings and exposure panels, trending topics and benchmark accounts, and provides optional AI writing/reply drafting and Markdown article import. All features operate inside x.com / twitter.com pages; data is stored locally by default, some sync features are on by default and can be turned off, and AI/site-link traffic only goes to endpoints the user configures or explicitly triggers.

中文：X助手为 X（Twitter）网页版创作者提供时间线活跃统计、互关标记、创作者收益与曝光面板、热点与对标账号，并提供可选的 AI 写作/回复草稿与 Markdown 文章导入。全部功能在 x.com / twitter.com 页面内运行；数据主要存本机，部分联网同步默认开启可关闭，AI 与网站联动只发往用户配置或手动触发的端点。

## Permission justifications（逐条英文草稿）

| Permission | Justification |
|---|---|
| `storage` | Stores user settings, local analytics history, archives and the user's own API key locally in chrome.storage.local. |
| `unlimitedStorage` | The local post archive (up to 5,000 posts) plus relationship and earnings history can exceed the default 10 MB storage.local quota, so unlimitedStorage prevents silent truncation of the user's own local data.（去留待拍板；若移除须先砍大键上限） |
| host `https://raw.githubusercontent.com/*` | Fetches a public read-only JSON chart of trending X topics from a fixed GitHub raw URL; no cookies or user data are sent. |
| host `https://xbangdan.com/*` | Fetches public read-only trending-chart pages/JSON from xbangdan.com; no cookies or user data are sent. |
| host `https://xhelper.pages.dev/*` | Only when the user clicks Pair/Sync or uses Pro features, for the developer's own bridge/Pro API on this domain; no request otherwise. |
| optional AI provider domains (DeepSeek/OpenAI/OpenRouter/Moonshot CN+global/Zhipu BigModel/SiliconFlow/Alibaba DashScope/Tencent LKEAP) | Optional: only requested when the user configures that provider as their BYOK AI endpoint. |
| optional `https://xarticle.pages.dev/*` | Optional: only requested to fetch the user-specified Markdown article for import into the X article editor. |
| optional `https://*/*` | Optional candidate pool so the user can grant access to exactly one self-chosen HTTPS origin at a time — their own BYOK AI proxy or article source; the wildcard itself is never requested. |
| optional `http://localhost/*`, `http://127.0.0.1/*`, `http://[::1]/*` | Optional: only for a user-run local Ollama endpoint or local article testing; never granted by default. |
| content scripts on x.com/twitter.com (apex only) | Renders the in-page panels/markers and reads page responses the user already loaded; MAIN-world scripts reuse the page session in memory only.（子域通配已收窄 apex，S1-10） |
| web_accessible_resources (6 entries, static images/CSS/SVG only) | Lets x.com pages load the extension's own panel icon, character/template images and chart stylesheet; no code, no user data. |

无 `nativeMessaging`（原版有、我方已移除）、无 tabs/cookies/scripting/webRequest/downloads/notifications 权限；无 x.com/twitter.com host_permissions（靠 content_scripts matches + 同源请求）。

## Remote code disclosure（远程代码声明）

- All extension code ships in the package. No `eval`, no `Function` constructor, no remotely hosted scripts, no dynamic external `<script>`, no WASM, no `chrome.scripting`. `importScripts` loads only local packaged files. Manifest declares no CSP override, so MV3 defaults apply (`script-src 'self'; object-src 'self'`).
- Remote responses (trending charts, BYOK AI replies, Pro API, article Markdown) are treated as data only (JSON/text parsing with field whitelists and size caps), never executed.

## 与原版 上游 权限差异清册（对齐口径更新至 0.1.45 选择性跟进；0.1.38/0.1.42/0.1.45 三次跟进权限面均零扩大，我方 manifest 权限为 storage/unlimitedStorage（alarms 已随更新提示整删移除），提交前再对一次原版商店包）

- 我方少：`nativeMessaging` optional（原版 local-ai 原生宿主）、host `x.com/*`+`twitter.com/*`+`上游域名/*`、上游域名 account 内容脚本组。
- 我方多：`unlimitedStorage`（待拍板）、host 榜单双域（raw.githubusercontent.com、xbangdan.com，原版无榜单功能）、host xhelper.pages.dev（对应原版 上游域名 位）、optional `https://*/*` 候选池、optional bigmodel/lkeap 两域、optional xarticle.pages.dev、content/WAR matches 已收窄 apex（S1-10，与原版一致）。
- 相同：storage、optional AI 域主体、localhost/127.0.0.1、WAR 静态资源形态、无 CSP 字段。

## 上架硬阻塞（执行项，非拍板）

1. 隐私政策公开 URL 未发布（`docs/privacy.html` 正文已备；启用 GitHub Pages 前先移出 `docs/upstream-study.md`）。
2. 真实截图 4 张（1280×800）、宣传图、Edge logo 300×300 文件不在仓。
3. LISTING.md 状态行与 zip 名已随 v1.9.283 定版同步（2026-12-26）。
4. Pro 定价已定（月 ¥18/$3.9、季 ¥45/$9.9、年 ¥128/$29），购买通道以官网为准（见 LISTING.md / README 现行文案）；Pro 服务端六接口未上线，文案不得宣称可用。版权/AGPL 口径已定（2026-12-20）：基于 上游（AGPL-3.0）二次开发、本项目同以 AGPL-3.0-only 发布，品牌名称与图标不随代码协议授权。
