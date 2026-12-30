# 隐私政策 — X助手（X-helper，桌面浏览器扩展）

> 生效日期：2026-12-30（定版发布时与 `docs/privacy.html` 同步更新生效日期）
> 本文件为中英双语正本；公开页面由 `docs/privacy.html` 发布，口径与本文一致。
> English version below.

## 1. 我们是谁

本扩展由个人开发者 @lostindream 提供，非 X Corp. 或其关联方产品。
联系方式：https://x.com/lostindream ；邮箱：[待 Stone 填写发布用邮箱]

## 2. 总原则

- 没有账号体系、没有统计或崩溃上报（无遥测）、没有广告、没有第三方分析 SDK、没有开发者远程代码。
- 数据主要保存在你本机浏览器（`chrome.storage.local`）；只有你主动触发或按配置开启的功能，才会把相应内容发往外部。
- AI 生成按你选择的引擎外发：自备 Key（BYOK）发往你自选的服务商、不经过开发者；Grok 引擎经 X 页面 Grok 私密对话、内容发往 X；Pro 引擎发往 xhelper.pages.dev 服务端（尚未上线，当前选择后降级报错、不假装成功）。
- 除上述情形外，开发者无法获知你生成了什么内容，也不会收到你的账号或本机数据。

## 3. 本机存储的数据

以下数据只保存在你设备浏览器的 `chrome.storage.local`：

- 设置项、面板位置与界面偏好；
- 今日 / 昨日时间线统计（按推文 ID 去重）与跨天快照；
- 账号备注、互关关系识别结果、书签文件夹缓存；
- 账号情报的粉丝数采样（最多 3000 个账号 ×24 点，近 7 天）与自定义内容方向词典；
- AI 引擎选择、接口地址、API Key 或自建代理令牌、模型名、说话风格备注；
- 网站联动的配对令牌（仅在你完成配对后生成；只存本机，不写入日志、不发送给任何网页）；
- X 榜单的只读缓存副本（第三方公开榜单内容，10 分钟过期，可一键清空；不含任何个人信息）；
- 对标帖子与风格卡、热点池与脱敏查询模板、收益日数据与打款记录、原创归档、巡检状态/黑名单/已回复记录、关系梳理名单、翻译缓存、帖子深度解读历史（按当前账号分开保存，每账号上限 200 条）、作者底细缓存（24 小时过期、上限 200 个账号）与作者私有备注（上限 500 条）、许可密钥、多账号保险库。

你可以在设置页「数据管理」导出 / 导入 JSON（默认不含 API Key，可选含历史/布局/Key；许可与配对令牌永不导出）、清空今日统计；卸载扩展会删除 `chrome.storage.local` 数据，页面 localStorage 中的少量偏好与 queryId 缓存需另行清除站点数据。

## 4. 网络请求（联网默认开、可关）

**按默认状态分三组（与 README.md、LISTING.md、privacy.html 同一口径）：**

- **默认开启、可关闭**：X 榜单公开只读 GET（raw.githubusercontent.com / xbangdan.com，不带 Cookie、不含账号与本机数据，对方仍能看到 IP 等常规请求信息）；热点同步（页面可见时默认每 15 分钟重放本页自己的 HomeTimeline/HomeLatestTimeline 只读查询，刷新热点池）；收益自动同步（页面可见时默认每 3 分钟重放本页 accountOverviewDailyQuery 与 contentPageQuery 只读查询）与 90 天曝光补齐；评论巡检（首页/通知页可见时按设置间隔带登录态只读 GET 通知 All+Mentions 双路接口，发现未回复评论后满足间隔/每日上限即把整批评论、原帖与你的风格设定发往你配置的 AI 接口并弹探头提醒）；作者主页洞察默认开启时，进作者主页会带登录态拉取该作者 40 条帖子样本本地计算（内存缓存 5 分钟不落盘），点「与我相关」/ AI 拆解时把相应公开资料与帖子发往你配置的 AI 接口；自动补全（打开真实 X 主页标签页并滚动，数据来自页面自身请求）。
- **手动触发**：AI 生成/测试连接（按引擎发往你填写的接口、选 Grok 时经 X 页面 Grok 私密对话并自动向 grok.com 查询周额度、选 Pro 时发往 xhelper.pages.dev 服务端——未上线当前降级报错；内容按场景含被回复推文、巡检评论、热点/对标样本、本人帖子、待译文本与草稿等）；评论巡检主动抓取；一键全部点赞（你点击后带登录态逐条点赞当前帖评论，可暂停）；对标账号拉取（添加/刷新/打开详情时带登录态读取，另有自动保鲜、无独立开关，移除对标即停止）；文章导入（GET 你确认的 Markdown 地址及文中图片/封面图，再写入 X 编辑器）；原创归档收集（打开 X 搜索页自动滚动）；网站联动取数（配对后点同步时先向 X 读取，再把三类结果发往 xhelper.pages.dev）；Pro 自动云同步与会员中心（开通 Pro 后改动约 4 秒自动 PUT 到 xhelper.pages.dev，许可密钥作 Authorization 鉴权，服务端未上线时失败降级、本地数据不受影响；未开通 Pro 不发送）；twimg 媒体加载（界面显示头像/配图/视频封面时浏览器直连 pbs.twimg.com / abs.twimg.com，对方能看到 IP 等常规请求信息，多数图片带 no-referrer、不附带本机数据）。
- **默认关闭**：书签文件夹菜单（开启后带登录态向 X 同源 GraphQL 读写文件夹）；关系梳理（手动检测后带登录态读 Following/Followers 及逐候选深检，手动取关时 POST 取关）；网站联动（未配对且未开通 Pro 时除你手动触发的 Pro 云端功能请求外零请求）。

- 发送口径：AI 草稿默认只填框；巡检审查中你点「发送此条/一键批量回复」后，扩展会代点 X 官方发布按钮逐条发送（随机间隔 2.5–4.5 秒、可停止），不点不发；「一键发布」同理需你点击。
- 会话口径：同源请求仅在内存中读取页面会话的 ct0 与请求认证头并复用页面自己的请求模板；不落盘、不发送给 X 以外任何方。不读取私信（私信项只打开 X 私信界面）。
- 自备 Key 直连的预置服务商域名：api.deepseek.com、api.openai.com、openrouter.ai、api.moonshot.cn、api.moonshot.ai、open.bigmodel.cn、api.siliconflow.cn、dashscope.aliyuncs.com、api.lkeap.cloud.tencent.com；也可自填 OpenRouter/本地 Ollama/自建代理地址。自建代理模式只发往你自己的代理。这些模式不经过开发者或任何第三方中转。
- 访问官网购买页（xhelper.yoxp.com）时仅带 plan 参数打开页面。主动使用 Pro 云端功能时，许可密钥或配对令牌作为 Authorization 鉴权发往 xhelper.pages.dev（服务端未上线，当前请求失败降级；对方仍能看到 IP 等常规请求信息）。

被动统计只读页面已加载的响应；不作「零额外请求」全局承诺。

## 5. 网站联动（可选，默认关闭）

「网站联动」把本扩展在本地算出的三类结果同步到开发者运营的工作台网站 https://xhelper.pages.dev。它默认关闭，只有你亲自在扩展设置页粘贴网站生成的配对码、完成配对后才会启用；配对本身不同步任何数据，每次同步都必须由你点击对应的「同步」按钮触发，不存在后台自动上传（与之独立的 Pro 自动云同步见第 4 节）。

同步的数据只有三类（经 HTTPS 发送，接收方只有 xhelper.pages.dev）：

- 回关检测结果：你本人的 X 账号名、关注数、粉丝数、互关数，以及未回关账号的公开账号名、昵称与头像链接；
- 限流自查结果：你本人的账号名与三项自查的状态和说明文字；
- 账号快照：你本人的账号名、日期、当天的粉丝数与关注数。

配对令牌只保存在本机 `chrome.storage.local`，只在扩展后台请求的 Authorization 头中使用，不写入日志、不发送给任何其他方。停止与删除：在扩展设置页点「断开配对」立即清除本机令牌并停止一切同步；已同步到网站的数据可在网站工作台「设置 · 插件配对」里点「断开配对」一并删除。上述数据只用于在工作台向你本人展示，不出售、不与第三方共享、不用于广告、画像或任何与该功能无关的目的。

## 6. 页面内容读取范围

内容脚本只在 x.com / twitter.com 及其子域运行，读取当前已渲染的推文正文、作者、发布时间、互动数、关注关系与粉丝数，用于统计、标记与生成回复草稿；读取回复框内容用于粘贴排版修复与草稿填入。选择 Grok 引擎时，会在 X 的 Grok 页面开启私密对话、发送提示词并读取回复文本。仅在内存中读取页面会话 ct0 与请求认证头用于同源请求，不落盘、不发送给 X 以外任何方；不读取私信。

## 7. 权限用途（与 manifest.json 对应）

| 权限 | 用途 |
|---|---|
| `storage` / `unlimitedStorage` | 本机保存设置、统计、归档与缓存（第 3 节）；数据量大（归档/采样）故需 unlimitedStorage |
| host：`raw.githubusercontent.com`、`xbangdan.com` | X 榜单公开只读 GET（默认开、可关，不带 Cookie） |
| host：`xhelper.pages.dev` | 网站联动同步、Pro 云同步/会员中心（默认关/未开通不发，见第 4、5 节） |
| optional host：各 AI 服务商域名 | 自备 Key（BYOK）直连你选择的服务商；仅在你配置并授权后请求 |
| optional host：`https://*/*` | 你自填的任意 OpenAI 兼容接口地址 / 自建代理；仅在你填写并授权后请求 |
| optional host：`localhost` / `127.0.0.1` / `[::1]` | 本地模型（如 Ollama）；仅在你配置后请求 |
| optional host：`xarticle.pages.dev` | 文章导入默认 Markdown 地址抓取（你确认后 GET） |
| content scripts：`x.com` / `twitter.com` | 在 X 页面内注入面板与标记（第 6 节）；不注入其他站点 |

## 8. 第三方

自备 Key 直连时，AI 服务商按其自身隐私政策处理请求内容；Grok 引擎的提示词与回复经 X 页面私密对话，由 X 按其隐私政策处理；Pro 引擎接收方为 xhelper.pages.dev 服务端（尚未上线，当前降级报错）。「X 榜单」公开榜单由第三方维护（ai-catcher/ai-data-server 的 GitHub 仓库、xbangdan.com），只提供只读内容，本扩展不向其发送任何你的数据。本扩展不内置任何广告、追踪或第三方 SDK。

## 9. 儿童

本扩展不面向 13 岁以下儿童，也不会有意收集儿童数据。

## 10. 变更

隐私政策如有实质变更，会随版本更新修改本页生效日期并在更新说明中提示。

---

# Privacy Policy — X Helper (X-helper, desktop browser extension)

> Effective date: 2026-12-30 (updated together with `docs/privacy.html` at release)
> This bilingual file is the source text; the public page is published from `docs/privacy.html` with the same substance.

## 1. Who we are

This extension is provided by independent developer @lostindream. It is not a product of X Corp. or its affiliates.
Contact: https://x.com/lostindream ; email: [to be filled in by Stone before publishing]

## 2. Principles

- No account system, no analytics or crash reporting (no telemetry), no ads, no third-party analytics SDKs, no developer remote code.
- Data is stored mainly in your local browser (`chrome.storage.local`). Content leaves your device only for features you trigger or enable by configuration.
- AI generation is sent according to the engine you choose: bring-your-own-key (BYOK) requests go directly to the provider you selected and never pass through the developer; the Grok engine sends prompts through a private Grok conversation on X, so content goes to X; the Pro engine targets the xhelper.pages.dev server (not yet launched — selecting it currently fails gracefully with an error, never faking success).
- Beyond the cases above, the developer cannot see what you generate and receives neither your account nor your local data.

## 3. Data stored locally

The following stays in `chrome.storage.local` on your device only:

- Settings, panel positions and UI preferences;
- Today/yesterday timeline statistics (deduplicated by post ID) and cross-day snapshots;
- Account notes, mutual-follow detection results, bookmark-folder cache;
- Follower-count samples for account intel (up to 3,000 accounts × 24 points, last 7 days) and custom topic dictionaries;
- AI engine choice, endpoint URL, API key or self-hosted proxy token, model name, speaking-style notes;
- Website-link pairing token (created only after you pair; stored locally, never logged, never sent to any web page);
- Read-only cache of the X leaderboard (third-party public content, 10-minute expiry, one-click clear; contains no personal data);
- Benchmark posts and style cards, hot-topic pool and redacted query templates, daily earnings data and payout records, original-post archive, patrol state/blacklist/replied records, relationship-cleanup lists, translation cache, deep-read history (per account, up to 200 entries), author-background cache (24-hour expiry, up to 200 accounts) and private author notes (up to 500), license key, multi-account vault.

You can export/import JSON in Settings → Data management (API keys excluded by default; history/layout/keys optional; license and pairing tokens are never exported) and clear today's statistics. Uninstalling the extension deletes `chrome.storage.local` data; a small amount of page localStorage preferences and queryId cache must be cleared via site-data settings.

## 4. Network requests (online features on by default, can be turned off)

**Grouped by default state (same wording as README.md, LISTING.md and privacy.html):**

- **On by default, can be turned off**: public read-only leaderboard GETs (raw.githubusercontent.com / xbangdan.com, no cookies, no account or local data — the server still sees your IP and other standard request info); hot-topic sync (while the page is visible, replays the page's own HomeTimeline/HomeLatestTimeline read-only queries every 15 minutes by default); earnings auto-sync (while visible, replays the page's accountOverviewDailyQuery and contentPageQuery read-only queries every 3 minutes by default) plus 90-day impression backfill; comment patrol (on Home/Notifications while visible, signed-in read-only GETs to the All+Mentions notification endpoints at your configured interval; when unreplied comments are found and interval/daily caps allow, the batch of comments, the original post and your style settings are sent to your configured AI endpoint and a reminder pops up); author-profile insight (on by default: visiting an author profile fetches a 40-post sample with your session for local computation, in-memory cache 5 minutes, not persisted; "related to me" / AI breakdown sends the relevant public profile data and posts to your configured AI endpoint); auto-complete (opens a real X profile tab and scrolls; data comes from the page's own requests).
- **Manually triggered**: AI generation / connection test (sent per engine to the endpoint you entered; Grok via a private Grok conversation on X plus automatic weekly-quota checks to grok.com; Pro to the xhelper.pages.dev server — not launched, currently fails gracefully; content depends on the scenario: the post being replied to, patrol comments, hot-topic/benchmark samples, your own posts, text to translate, drafts, etc.); manual patrol fetch; like-all (after your click, likes the current post's comments one by one with your session; pausable); benchmark account fetching (signed-in reads on add/refresh/open, plus automatic refresh with no separate switch — removing the benchmark stops it); article import (GETs the Markdown URL you confirm plus its images/cover, then writes into the X editor); original-archive collection (opens an X search page and auto-scrolls); website-link sync fetch (after pairing, reads from X first, then sends the three result types to xhelper.pages.dev); Pro cloud sync and member centre (with Pro active, changes auto-PUT to xhelper.pages.dev after ~4 seconds, license key as Authorization; server not launched yet, so requests fail gracefully and local data is unaffected; nothing is sent without Pro); twimg media loading (avatars/post images/video covers load directly from pbs.twimg.com / abs.twimg.com; the server sees your IP and standard request info; most images use no-referrer and carry no local data).
- **Off by default**: bookmark-folder menu (when enabled, signed-in same-origin GraphQL reads/writes of folders on X); relationship cleanup (after manual detection, signed-in reads of Following/Followers and per-candidate deep checks; manual unfollow POSTs the unfollow); website link (when unpaired and without Pro, zero requests except Pro cloud features you trigger manually).

- Sending: AI drafts only fill the reply box by default. In patrol review, after you click "send this" / "batch reply", the extension clicks X's official post button for each item (random 2.5–4.5s intervals, stoppable); nothing is sent without your click. "One-click publish" likewise requires your click.
- Session handling: same-origin requests read the page session's ct0 and request auth header in memory only and reuse the page's own request templates; nothing is persisted or sent anywhere other than X. Direct messages are never read (the DM item only opens X's DM UI).
- Preset BYOK provider domains: api.deepseek.com, api.openai.com, openrouter.ai, api.moonshot.cn, api.moonshot.ai, open.bigmodel.cn, api.siliconflow.cn, dashscope.aliyuncs.com, api.lkeap.cloud.tencent.com. You may also enter your own OpenRouter / local Ollama / self-hosted proxy endpoint. Self-hosted proxy mode sends only to your proxy. None of these modes pass through the developer or any third-party relay.
- Opening the purchase page (xhelper.yoxp.com) passes only a plan parameter. When you actively use Pro cloud features, your license key or pairing token is sent as Authorization to xhelper.pages.dev (server not launched; requests currently fail gracefully; the server still sees your IP and standard request info).

Passive statistics only read responses the page has already loaded; we make no blanket "zero extra requests" promise.

## 5. Website link (optional, off by default)

The website link syncs three locally computed result types to the developer-operated dashboard at https://xhelper.pages.dev. It is off by default and activates only after you paste a pairing code generated by the website into the extension settings and complete pairing. Pairing itself syncs nothing; every sync requires you to click the corresponding Sync button — there is no background auto-upload (the separate Pro cloud sync is covered in Section 4).

Only three data types are synced (over HTTPS, recipient: xhelper.pages.dev only):

- Follow-back results: your own X handle, following/follower/mutual counts, and the public handles, display names and avatar URLs of accounts that don't follow you back;
- Rate-limit self-check results: your handle plus the status and description text of the three checks;
- Account snapshots: your handle, date, and that day's follower/following counts.

The pairing token is stored only in local `chrome.storage.local`, used only in the Authorization header of extension background requests, never logged and never sent anywhere else. To stop and delete: click "Unpair" in extension settings to clear the local token and stop all syncing immediately; data already synced to the website can be deleted via "Settings · Extension pairing → Unpair" in the dashboard. This data is used only to display back to you in the dashboard; it is never sold, shared with third parties, or used for ads, profiling, or any unrelated purpose.

## 6. Page content access

Content scripts run only on x.com / twitter.com and their subdomains. They read currently rendered post text, authors, timestamps, engagement counts, follow relationships and follower counts for statistics, markers and reply-draft generation, and read reply-box content for paste-format fixes and draft insertion. With the Grok engine, they open a private Grok conversation on X, send the prompt and read the reply text. The page session's ct0 and request auth header are read in memory only for same-origin requests, never persisted and never sent anywhere other than X. Direct messages are not read.

## 7. Permission purposes (matching manifest.json)

| Permission | Purpose |
|---|---|
| `storage` / `unlimitedStorage` | Local settings, statistics, archive and caches (Section 3); unlimitedStorage because archives/samples can be large |
| Host: `raw.githubusercontent.com`, `xbangdan.com` | Public read-only leaderboard GETs (on by default, can be turned off, no cookies) |
| Host: `xhelper.pages.dev` | Website-link sync, Pro cloud sync / member centre (off by default / nothing sent without Pro; Sections 4–5) |
| Optional host: AI provider domains | BYOK direct connection to the provider you choose; requested only after you configure and grant it |
| Optional host: `https://*/*` | Any OpenAI-compatible endpoint / self-hosted proxy you enter yourself; requested only after you enter and grant it |
| Optional host: `localhost` / `127.0.0.1` / `[::1]` | Local models (e.g. Ollama); requested only after you configure one |
| Optional host: `xarticle.pages.dev` | Fetching the default Markdown URL for article import (GET after your confirmation) |
| Content scripts: `x.com` / `twitter.com` | Injecting panels and markers into X pages (Section 6); no other sites |

## 8. Third parties

With BYOK, your AI provider processes request content under its own privacy policy. With the Grok engine, prompts and replies pass through a private Grok conversation on X and are handled by X under its privacy policy. The Pro engine's recipient is the xhelper.pages.dev server (not yet launched; currently fails gracefully). The public leaderboard is maintained by third parties (the ai-catcher/ai-data-server GitHub repo and xbangdan.com) as read-only content; the extension sends them none of your data. The extension contains no ads, tracking, or third-party SDKs.

## 9. Children

This extension is not directed at children under 13 and does not knowingly collect children's data.

## 10. Changes

Material changes to this policy will update the effective date on this page with the corresponding release and be noted in the release notes.
