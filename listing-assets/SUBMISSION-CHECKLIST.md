# X助手 · 商店提交清单（Edge 优先）

> 材料总览：文案 / 权限理由 / 隐私政策 / 数据披露问卷都在仓库根目录 `LISTING.md`；
> 本清单只管「点哪里、填什么」。两家商店交的是同一个包，文案可通用。
>
> **版本号一律以 `manifest.json` 的 `version` 为准**，下方出现的 `{版本}` 请替换成该值；
> 包内文件数与体积以实际打包输出为准，本文不写死具体数字（避免随版本失效）。

## 0. 提交前要备齐的文件

| 文件 | 用途 |
|---|---|
| `x-helper-v{版本}.zip` | 上传包（manifest 在 zip 根目录；文件数与体积以实际打包为准） |
| `listing-assets/edge-logo-300x300.png` | Edge 商店 logo（300×300） |
| `listing-assets/promo-workbench-1280x800.png` | 宣传图 1280×800（**不是真实界面**，只能作宣传图，别当功能截图用） |
| 真实界面截图（见第 4 节清单） | 商店截图，1280×800，需本人补拍 |
| 隐私政策公开 URL（见第 1 节） | 两家商店都要填，不能只贴文本 |

## 1. 先把隐私政策挂上公开 URL（推荐官网一页，S5-15/S5-16-4）

0. **⚠️ 前置警告（S5-15）**：`docs/` 已混入 10 份内部审查/登记文档（design-review、review-l8-seg1~5、module/panel/prompt-registry、state-authority、XHELPER-STUDY），**照旧方案把整个 `docs/` 发 GitHub Pages 会把内部文档全部公开被索引**。推荐路线（Stone 已确认）：隐私页挂官网 xhelper.yoxp.com 一页，避开 Pages 全目录；若仍走 Pages，必须先让 `docs/` 仅留 `privacy.html`（其余移出）再启用。下方 Pages 步骤仅在走后一路线时适用。
1. 打开仓库 https://github.com/ilostindream/X-Helper → **Settings** → 左侧 **Pages**。
2. **Build and deployment → Source** 选 **Deploy from a branch**。
3. **Branch** 选 `main`，文件夹选 **`/docs`** → **Save**。
4. 等 1–2 分钟刷新该页，出现 “Your site is live at …” 即成功。
5. 隐私政策地址就是：**https://ilostindream.github.io/X-Helper/privacy.html**
   （先自己打开确认能访问、内容是最新版，再往商店里填。）

## 2. Edge Add-ons（先走这家，免费）

### 2.1 注册开发者账号（一次性，本人操作）

1. 打开 https://partner.microsoft.com/dashboard → 用 Microsoft 账号登录（没有就先注册一个）。
2. 选择注册为 **个人开发者（Individual）**，按提示完成身份验证（姓名、地址、电话/邮箱验证）。
3. 进入 **Windows & Edge → Microsoft Edge Add-ons** 工作区。**发布 Edge 扩展不收注册费**（收 $19 的是 Windows 应用开发者账号，别选错类型）。

### 2.2 新建提交

1. Edge Add-ons 面板 → **Create new extension（创建新扩展）**。
2. 上传 `x-helper-v{版本}.zip`（须用 `node tools/release-sync.js --out x-helper-v{版本}.zip` 生成，包内 manifest 已剥 `key`——带 `key` 的包 Edge Add-ons / Chrome Web Store 都会拒）→ 等自动校验通过（manifest 在根目录，不会报 “manifest missing”）。
3. 按下表逐项填（文案全部从 `LISTING.md` 对应小节复制）：

| 商店字段 | 填什么 | 出处 |
|---|---|---|
| Display name / 名称 | X助手（X-helper） | LISTING.md 一 |
| Logo（300×300） | 上传 `listing-assets/edge-logo-300x300.png` | 本目录 |
| Short description / 简短描述 | 「简短描述」全文 | LISTING.md 一 |
| Description / 详细描述 | 「详细描述」全文（含功能、隐私、限制三段） | LISTING.md 一 |
| Category / 分类 | Social / 社交（或 Productivity / 生产力工具） | — |
| Language / 语言 | 简体中文（可再加 English，文案暂用中文版即可） | — |
| Screenshots / 截图 | 第 4 节的真实截图（≥1 张，建议 3–4 张）；宣传图可放最后一张并注明是宣传图 | 第 4 节 |
| Privacy policy URL | `https://ilostindream.github.io/X-Helper/privacy.html` | 第 1 节 |
| Permission justifications / 权限理由 | 按权限逐条粘贴 | LISTING.md 二（权限表） |
| Data disclosure / 数据披露问卷 | 按问卷逐项勾选填写 | LISTING.md 二（数据披露问卷） |
| Notes for certification / 审核备注 | 粘贴第 3 节全文 | 本清单第 3 节 |

4. **Submit（提交审核）**。审核通常 1–7 天；被打回先看 `LISTING.md` 第五节的拒审对策表再改。

## 3. 审核备注（Notes for certification，可直接粘贴）

```
关于本扩展的测试说明（X助手 / X-helper，v{版本}）：

1. 生效范围：本扩展只在 x.com / twitter.com 网页版生效，X 官方 App 内无任何功能。
   安装后请先登录 x.com 并刷新已打开的标签页，再滚动时间线：
   作者名旁的「今发/昨发」徽章、互关标记、流速勋章与「今日活跃」面板即可见，
   无需任何 Key 或额外配置。统计口径是「当前账号在时间线里实际刷到的推文」，
   刚装好时数据为空属正常，滚动一会儿即开始累计。

2. AI 功能为 BYOK（自备密钥）：回复草稿、仿写、翻译、校对等 AI 功能需要
   测试者自备任意 OpenAI 兼容接口的 API Key（设置页「AI」里填接口地址与 Key，
   预置 DeepSeek 等 5 个服务商预设，另有 9 个 AI 服务商域名在可选权限内）。扩展本身不含免费额度、不内置任何 Key；
   没有 Key 时 AI 按钮会明确报错，其余全部功能不受影响。

3. 默认关闭的功能（审核时请勿以「默认状态下找不到入口」判缺失）：
   - 「书签文件夹菜单」「关系梳理」默认关闭，在设置页开启；
     关系梳理的回关检测需开启后手动点「开始检测」。
   - 「网站联动」默认关闭且默认未配对：需先在 https://xhelper.pages.dev 的
     「设置 · 插件配对」生成一次性配对码，再到扩展设置页「网站联动」卡粘贴
     配对。未配对时扩展对该域名零请求；配对后也只有点「同步」按钮时才发送
     数据（配对本身不同步任何数据，每次同步均手动触发）。同步内容、用途与删除方式见
     隐私政策第 5 节。扩展设置页「断开配对」清本机令牌；已同步数据在网站
     工作台「设置 · 插件配对」里断开即可删除。

4. 权限说明：storage/unlimitedStorage 仅用于本机数据配额；optional 的 https://*/* 默认不授予，仅在用户
   填自建 AI 代理并保存时按其填写的那一个域名申请。本扩展无开发者远程代码，
   全部扩展脚本随包分发，不加载任何远程代码（详见远程代码声明）。

5. 功能入口与降级（v0.0.1 删减基底）：创作者工作台数据/创作/热点/对标四页签、
   时间线情报卡与互关标记、评论巡检、文章导入、帖子深度解读（正文下
   胶囊，AI 走 BYOK，长图/历史 Pro）、作者洞察含主页洞察（作者名旁悬停
   图标+主页资料下方面板，底细/时段/分布 Pro，AI 拆解与与我相关 BYOK
   免费）。分享海报/帖子追踪/限流检测/粉丝洞察外壳/通知人物卡与父帖/
   老帖升温/微博转发/更新提示与
   签名 QR 已整删，审核时勿以找不到入口判缺失。
   Pro 服务端接口（云端出稿/云同步/官方分身包等）未上线，
   选择后明确降级报错、不假装成功，不计入已解锁权益；无 Key 时 AI 入口明确报错，
   其余本地功能不受影响。年度报告/XBTI 已移除，审核时勿以找不到入口判缺失。
```

## 4. 真实界面截图清单（本人补拍，1280×800）

> 拍法统一：Chrome/Edge 窗口拉到 1280×800 或更大，登录 x.com 后按 F11 或用
> 浏览器自带截图（Edge：菜单 → 截图；Chrome：开发者工具 → Capture screenshot），
> 或系统截图后裁成 1280×800。**不要**把 `promo-workbench-1280x800.png` 当功能截图交。

1. **时间线统计与流速勋章**：打开主页时间线，滚动到能同时看到多条带
   `今发 N 昨发 M` 徽章和 🌱/🚀/🔥 流速勋章的推文；把「今日活跃」排行面板
   也留在画面里（点工具栏图标或面板按钮唤出后截图）。
2. **互关标记**：打开任意一条推文的评论区或某账号主页的时间线，让
   「互关 / 未回关 / 关注我」彩色标记入镜；最好同屏有两种以上标记。
3. **关系梳理 / 回关检测结果**：设置页打开「关系梳理」卡（或先跑一次检测），
   截有统计数字（关注/粉丝/未回关数）的状态；没跑过检测就截卡片本体也可以。
4. **设置页 · 网站联动卡**：设置页滚到「网站联动」卡，截配对码输入框与
   「同步回关结果 / 同步账号快照 / 同步限流自查」三个按钮（未配对状态即可，
   正好证明默认关闭）。
5. **创作者工作台（可选）**：截数据页今日实时与涨粉趋势卡（收益数字按本人意愿遮挡）。
6. **整合面板（可选）**：截「今日活跃 + 本页热点」整合面板（页签徽章入镜）。

## 5. Chrome Web Store（材料相同，暂被付款卡住）

- **状态：BLOCKED** — Chrome 开发者注册需一次性 **US$5**，只能刷卡支付；
  目前无可用银行卡，先跳过，等有卡后按下面流程补交即可，材料不用重做。
- 流程（备查）：https://chrome.google.com/webstore/devconsole 注册开发者（付 $5）
  → New item 上传同一个 `x-helper-v{版本}.zip` → 商店文案同 `LISTING.md` 一
  → 「隐私权做法」按 `LISTING.md` 二的数据披露问卷逐项填 + 隐私政策 URL 同第 1 节
  → 权限理由逐条粘贴 → 截图用同一批 1280×800 → 提交。
- 注意：Chrome 还要填「单一用途（single purpose）」说明，可用详细描述第一段改写；
  其审核对 `optional_host_permissions: https://*/*` 更敏感，被问就贴 `LISTING.md` 二的说明。

## 6. 提交后

- 审核结果回注册邮箱；通过后把商店链接补进 README 与 `LISTING.md` 头部状态行。
- 以后发新版：升版本号 → 重打商店包（保持 manifest 在 zip 根目录）→ 两家控制台
  各传一次新包；隐私政策有实质变更时同步改 `docs/privacy.html` 并更新生效日期。
