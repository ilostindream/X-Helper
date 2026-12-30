# 状态权威表（S2-03，2026-12-28 第八层第二段第一批）

标尺：`docs/design-review-20261228.md` 第三层「状态权威表先行：每个状态指名唯一主人，再谈弹窗同步与长会话内存治理」。
新存储键先登记本表再写代码；`tests/seg2-state-authority.test.js` 锁死：src 递归扫描到的存储键字面量（`_vN` 键/驼峰键/无后缀键常量/动态族前缀/localStorage 键）必须在本表出现。

## 口径（S2-21 / S2-22-6 / S2-22-7，Stone 已确认全按推荐）

- **账号域 40 键**：换仓事务整体进出保险库（`ACCOUNT_SCOPED_KEYS`），新身份不得读旧账号顶层键；换仓失败 workbench 中止读、options 直写过 `withSwapGate`（S2-01）。键表五份字面副本（settings / sw-core×2 / workbench-core / options 回退，background 回退另计）为已知复制，集合一致靠既有测试锁；改表须五处同步并进定版清单。
- **全局共享有意（S2-22-7）**：`xam_data_v1`（self 为身份源）、`xam_meta_v1`、`xam_rel_v1`、`xam_fl_hist`、`xam_fl_dom`、`xamAuthorNotes` 为观察数据跨账号共享，不随换仓隔离；本人数据一律账号域。
- **保险库淘汰（S2-22-7）**：最多留 5 个账号，淘汰跳过刚存入账号，淘汰名单随换仓回包给页面一次可见提示，不静默丢数据；导入侧超量 slice 仍静默，登记挂账。
- **云同步有意小范围（S2-22-6）**：只同步对标/风格卡/persona/preferences，不扩全量与本地备份重复；preferences pull 已补应用（S2-14）。
- **备份剥离**：服务端状态三键（pro_sync/pro_quota/grok_quota）、许可、桥令牌永不随备份；模板凭据导出/导入/SW 落盘三层剥离；SW 通用 sanitize 与 mute 钳制对所有导入键成立（S2-14）。未备份键逐键理由见表内「备份」列。
- **保留期 TTL（S2-12）**：daily 400 天、backfill 15 天、trace 3 天、postSnaps 14 天、hot 24h、bench 约 30 天、trend 2h、advice/formula 24h，逐键见「上限/TTL」列；数值归一收口属后续批次。
- **同步通道（S2-04）**：workbench onChanged 覆盖 update/hot/earn/archive/data/content 及本批补齐的 studio/bench/voice/ask/trend/advice/formula/voice_looks/follower_insights；uiPrefs/面板位置登记仅本页；整包写回防护：studio 写前合并、fanSave Web Locks+updatedAt、persistBench 串行+updatedAt 并集（本批），ask 删除语义与并集冲突登记不合并。

## 账号域键（40，换仓隔离）

| 键 | 作用域 | 唯一写者/主人 | 读者（文件） | 真相源/内存镜像 | 同步通道 | 上限/TTL | 备份 | 迁移/到期/备注 |
|---|---|---|---|---|---|---|---|---|
| `xam_glance_v1` | 全局 | content.js 动态速览 | content.js | storage 真相源（★对标/已处理/忽略作者） | storage.onChanged 跨标签同步 | 手动标记封顶 | 本机 | D042 新增 |
| `xam_earnings_v1` | 账号域 | earnings-ui/options 手填 | earnings-ui.js,options.js,workbench.js | storage 真相源，workbench earnings 镜像 | workbench onChanged 重读 | 手填字段封长 | 随历史 |  |
| `xam_earnings_sync_v1` | 账号域 | earnings-ui 同步 | onboarding-core.js,ai-sprite-front.js,earnings-ui.js,options.js,workbench.js | storage，earnMeta 镜像 | workbench onChanged 重读 | daily 保留 400 天（S2-12） | 随历史 |  |
| `xam_earnings_backfill_v1` | 账号域 | earnings-ui | earnings-ui.js,options.js | storage | 重开/设置页读 | backfill 窗 15 天 | 随历史 |  |
| `xam_post_archive_v1` | 账号域 | background mergePostArchive 串行合并 | background.js,archive-collect.js,ai-sprite-front.js,options.js,workbench.js | storage，myPosts 镜像 | workbench onChanged 重读 | 封顶 5000 条 LRU | 随历史 | onboarding 计数现行源（S2-22-5） |
| `xam_post_snaps_v1` | 账号域 | workbench 快照 | options.js,workbench.js | storage，snaps 镜像 | 归档变更连带重读 | postSnaps 保留 14 天 | 随历史 |  |
| `xam_account_profile_v1` | 账号域 | content 本人快照 | ai-sprite-front.js,content.js,earnings-ui.js,options.js,workbench.js | storage | 收益组连带重读 | 单条快照 | 随历史 |  |
| `xam_benchmarks_v1` | 账号域 | workbench persistBench | benchmarks-ui.js,background.js,content.js,options.js,workbench.js | storage，benchState 镜像 | S2-04 onChanged 重读并集；写回 updatedAt 防护 | bench 帖保留约 30 天窗 | 随历史 | 云同步小范围含对标/风格卡 |
| `xam_workbench_bm_v1` | 账号域 | workbench 旧对标兼容 | options.js,workbench.js | storage | S2-04 onChanged 重读 | — | 随历史 | 旧键兼容，待登记退役（挂账） |
| `xam_voice_v1` | 账号域 | benchmarks-ui/workbench | benchmarks-ui.js,background.js,options.js,reply-review.js,workbench.js | storage，voiceSel 镜像 | S2-04 onChanged 重读 | — | 随历史 |  |
| `xam_voice_looks_v1` | 账号域 | workbench | options.js,workbench.js | storage，voiceLooks 镜像 | S2-04 onChanged 重读 | 逐 handle 形象名封长 | 随历史 |  |
| `xam_studio_v1` | 账号域 | workbench persistStudio 写前合并 | ai-sprite-front.js,options.js,workbench.js | storage，studioLib 镜像 | S2-04 onChanged 重读 | 条目归一封顶 | 随历史 |  |
| `xam_ask_history_v1` | 账号域 | workbench persistAsk | options.js,workbench.js | storage，askHistory 镜像 | S2-04 onChanged 重读 | 最近 10 条 | 随历史 | 整包写回无 updatedAt（删除语义与并集冲突，登记） |
| `xam_my_formula_v1` | 账号域 | workbench/benchmarks-core | options.js,workbench.js | storage，myFormula 镜像 | S2-04 onChanged 重读 | TTL 24h/冷却 6h | 随历史 |  |
| `xam_follower_insights_v1` | 账号域 | workbench fanSave（Web Locks+updatedAt） | options.js,workbench.js | storage byAccount 分账，fanData 镜像 | S2-04 onChanged 失效重读 | 每账号封顶、5 账号 LRU | 随历史 |  |
| `xam_reply_review_v1` | 账号域 | reply-review/options saveState（S2-01 过换仓门） | background.js,options.js,reply-review.js,workbench.js | storage，巡检 state 镜像 | mergePatrolState 合并；重开读 | handledIds 400；mute 导入钳 +7 天 | 随历史 |  |
| `xam_metric_alert_v1` | 账号域 | workbench | options.js,workbench.js | storage | 重开读 | — | 随历史 |  |
| `xam_hot_peek_v1` | 账号域 | workbench 探头账本 | background.js,options.js,workbench.js | storage byAccount 分账 | 读-改-写 | mute 导入钳 +7 天 | 随历史 |  |
| `xam_onboard_style_v1` | 账号域 | options onboarding | onboarding-core.js,options.js | storage | 重开读 | persona 封长 2500 | 随历史 |  |
| `xam_mutual_v1` | 账号域 | background/mutual 串行 | bridge-core.js,background.js,mutual.js,options.js | storage | options 轮询/重开 | 关系条目封顶 | 随历史 |  |
| `xam_mutual_run_v1` | 账号域 | mutual/options writeLocalRun（S2-01 过门） | mutual.js,options.js | storage 运行态 | options 读 | 90 秒无进展判中断 | 随历史 | 运行态随备份无害，登记 |
| `xam_earnings_content_v1` | 账号域 | earnings-ui | content.js,earnings-ui.js,options.js,workbench.js | storage，contentSync 镜像 | workbench onChanged 重读 | trace 保留 3 天 | 随历史 |  |
| `xam_earn_tpl_v1` | 账号域 | earnings-ui 模板捕获 | background.js,earnings-ui.js,options.js | storage（脱敏模板） | 重开读 | capturedAt TTL 7 天；连续 404/400 删该 kind 走重捕获（S2-09）；凭据剥离 | 随历史（剥凭据） | 旧模板无 capturedAt 视为新鲜、首次重捕获后带戳 |
| `xam_earn_auto_v1` | 账号域 | earnings-ui | earnings-ui.js,options.js | storage | 重开读 | at 间隔 + retryAt 429 冷却（钳 1..30 分钟，S2-07） | 随历史 |  |
| `xam_hot_cache_v1` | 账号域 | workbench 热点池 | options.js,workbench.js | storage，radarItems 镜像 | onChanged loadHotCache 合并 | hot 保留 24h；池封顶 | 随历史 |  |
| `xam_hot_tpl_v1` | 账号域 | inject/workbench 模板捕获 | background.js,options.js,workbench.js | storage（脱敏模板） | 重开读 | capturedAt TTL 7 天；连续 404/400 删存储走重发现（S2-09）；凭据剥离 | 随历史（剥凭据） | 旧模板以 at 判龄 |
| `__XAM_HOT_RES__` | 账号域 | workbench/inject 同步记录 | inject.js,options.js,workbench.js | storage，hotRec 镜像 | onChanged 比对更新 | retryAt 钳制 | 随历史 |  |
| `xam_bk_folders` | 账号域 | content 书签文件夹 | content.js,options.js | storage，bkFolders 镜像 | 重开读；owner 校验 | 硬 TTL 24h 超期弃用重拉（S2-09）；10 分钟顺手刷新 | 随历史 | 无后缀旧键，登记 |
| `xam_ai_sprite_state_v1` | 账号域 | ai-sprite-front/workbench | background.js,ai-sprite-front.js,content.js,options.js,reply-review.js,workbench.js | storage byAccount 分账 | 读-改-写 | mute 导入钳 +7 天；persona 2500 | 随历史 | 云同步 persona 源 |
| `xam_rel_v1` | 账号域 | background 串行合并 | background.js,content.js,options.js,popup.js | storage（全局观察数据，见共享口径） | content onChanged | REL_CAP 20000 | 随历史 | S2-21 全局共享有意 |
| `xam_bm_rate_gate_v1` | 账号域 | workbench 对标限流闸 | options.js,workbench.js | storage | 重开读 | 导入钳 +30 分钟 | 随历史 |  |
| `xam_trend_v1` | 账号域 | workbench 趋势解读缓存 | options.js,workbench.js | storage，trendOut 镜像 | S2-04 onChanged 重读 | TTL 2h | 随历史 |  |
| `xam_celebrate_v1` | 账号域 | workbench 庆祝防重复 | options.js,workbench.js | storage 按账号记 | 重开读 | — | 随历史 |  |
| `xam_pro_sync_v1` | 账号域 | workbench setProSync | ai-brain-core.js,background.js,options.js,workbench.js | storage，proSyncState 镜像 | 重开读 | — | 不备份：服务端状态键，crafted 备份不得伪造已同步 |  |
| `xam_pro_quota_v1` | 账号域 | background/workbench | background.js,options.js,workbench.js | storage，proQuota 镜像 | 重开读 | — | 不备份：服务端状态键 |  |
| `xam_grok_quota_v1` | 账号域 | ai-brain-core/background | ai-brain-core.js,background.js,ai-sprite-front.js,options.js | storage | 重开读 | — | 不备份：服务端状态键 |  |
| `xam_onboard_spotlight_v1` | 账号域 | workbench | options.js,workbench.js | storage 按账号 map | 重开读 | — | 随历史 |  |
| `xam_onboard_home_hint_v1` | 账号域 | workbench | options.js,workbench.js | storage 按账号 map | 重开读 | — | 随历史 |  |
| `xam_onboard_started_v1` | 账号域 | workbench | options.js,workbench.js | storage 按账号 map | 重开读 | — | 随历史 |  |
| `xam_exposure_advice_v1` | 账号域 | workbench 曝光建议缓存 | options.js,workbench.js | storage，adviceEntry 镜像 | S2-04 onChanged 重读 | TTL 24h/冷却 6h | 随历史 |  |

## 非账号域键（全局/分账/信号/缓存）

| 键 | 作用域 | 唯一写者/主人 | 读者（文件） | 真相源/内存镜像 | 同步通道 | 上限/TTL | 备份 | 迁移/到期/备注 |
|---|---|---|---|---|---|---|---|---|
| `xam_settings_v1` | 全局 | settings saveSettings（_rev） | i18n-sw.js,i18n-core.js,background.js,ai-sprite-front.js,x-rank.js,earnings-ui.js,options.js,reply-review.js,module-adapter.js,workbench.js,store/visibility/background.js,pro/post-tracking/background.js | storage 真相源，各页 settings 镜像 | settings onChanged 热切换 | 142 键归一 | 随基础导出（剥 pro 身份字段） | 迁移标记 posV/tzV 等在值内（heatV 已随 S2-15 剥离），退役登记挂账 |
| `xam_ai_cfg_v1` | 全局 | options/content | background.js,ai-sprite-front.js,content.js,options.js,reply-review.js,workbench.js | storage | 重开读 | key 封长 500 | 基础导出，Key 仅勾选时带 |  |
| `xam_data_v1` | 全局 | background merge 串行 | text-core.js,background.js,ai-sprite-front.js,content.js,options.js,popup.js,reply-review.js,workbench.js | storage，self 为身份源 | workbench onChanged 重读 | authors 5000 | 随基础导出 | S2-21 全局共享有意，self 是身份源 |
| `xam_meta_v1` | 全局 | background meta 串行合并 | background.js,content.js,options.js,popup.js | storage（notes/heat/rel legacy） | content onChanged | notes 5000/heat 3200/rel 20000 | notes/metaExtra 随备份 | S2-21 全局共享有意（观察数据） |
| `xam_ui_v1` | 全局 | workbench uiPrefs | background.js,content.js,options.js,workbench.js | storage，uiPrefs 镜像 | 仅本页/重开刷新（S2-04 登记，不监听免页签互抢） | — | 随 UI 导出 | 旧 localStorage 同名键迁移后删 |
| `xam_popup_tab` | 全局 | popup | background.js,options.js,popup.js | storage | 重开读 | — | 随 UI 导出 | 无后缀旧键 |
| `xam_autosync_v1` | 全局 | content 自动同步 | background.js,content.js,options.js | storage | 重开读 | — | 随 UI 导出 |  |
| `xam_xrank_ui_v1` | 全局 | x-rank | background.js,x-rank.js,options.js | storage | x-rank onChanged | — | 随 UI 导出 |  |
| `xam_mut_autodeep_v1` | 全局 | options/background | background.js,options.js | storage | 重开读 | — | 随 UI 导出 |  |
| `xam_workbench_pos_v1` | 全局 | workbench 面板位置 | background.js,options.js,workbench.js | storage，panelPosCache 镜像 | 仅本页/重开 | 坐标钳制 | 随 UI 导出 | 旧 localStorage 迁移后删 |
| `xam_hot_peek_pos_v1` | 全局 | workbench 探头位置 | background.js,options.js,workbench.js | storage，hotPeekPosCache 镜像 | 仅本页/重开 | 坐标钳制 | S2-14 补入 UI 导出 |  |
| `xam_fl_hist` | 全局 | follower-lens | background.js,follower-lens.js,options.js | storage（全局观察） | 重开读 | 历史封顶 | 随历史 | S2-21 全局共享有意；无后缀旧键 |
| `xam_fl_dom` | 全局 | follower-lens | background.js,follower-lens.js,options.js | storage（全局观察） | 重开读 | — | 随历史 | S2-21 全局共享有意；无后缀旧键 |
| `xam_posts_v1` | 全局 | 无生产方（旧版遗留） | background.js,options.js | storage 存量 | 无读者（onboarding 已改读归档） | — | 暂随历史（通知期） | S2-22-5 登记到期丢弃：下一 定版周期设置页提示后移出 EXPORT_EXTRA 并入 DEAD_KEYS；本批已改计数源 |
| `xam_acct_vault_v1` | 全局 | background 换仓事务 | background.js,options.js | storage 保险库（≤5 账号） | 换仓读 | 封顶 5，淘汰回传提示（S2-21） | 随历史（剥服务端键/模板凭据） | 导入侧超量 slice 静默，登记挂账 |
| `xam_active_account_v1` | 全局 | background 换仓 | background.js,content.js,earnings-ui.js,options.js,store/visibility/background.js,pro/post-tracking/background.js | storage 活跃账号标记 | 换仓/门控读 | 合法 handle | 随历史 |  |
| `xam_onboard_v1` | 全局 | options onboarding-core | background.js,onboarding-core.js,options.js | storage | 重开读 | — | 随历史 |  |
| `xamAuthorNotes` | 全局 | creator-insight | creator-insight.js,background.js,options.js | storage，备注 map | 重开读 | 500 条/120 字 | 随历史 | S2-21 全局共享有意（观察备注）；驼峰旧键 |
| `xam_acct_copilot_v1` | 全局 | module-adapter storeUpdate | background.js,options.js,module-adapter.js | storage 逐 handle 分账 | 读-改-写 | 最近 20 账号 LRU；mute 导入钳 +7 天 | 随历史 | 全局键内分账，非换仓域 |
| `xam_unfollow_quota_v1` | 全局 | options/background 合并 | background.js,options.js | storage | 导入同日取大 | 逐账号计数 | 随本地导出 |  |
| `xam_rel_clean_v2` | 全局 | content 一次性清理标记 | background.js,content.js,options.js | storage | 读后判 | 有限正数 | 随本地导出（防换机重跑） | 迁移标记退役登记挂账 |
| `xam_earn_purge_v2` | 全局 | earnings-ui 一次性清洗标记 | background.js,earnings-ui.js,options.js | storage | 读后判 | 有限正数 | 随本地导出 | 迁移标记退役登记挂账 |
| `xam_license_v1` | 全局 | license-core | license-core.js,background.js | storage 注册码状态 | license onChanged | — | 不备份：许可凭据不随备份旅行 |  |
| `xam_bridge_v1` | 全局 | background 网站联动 | background.js | storage 配对令牌 | 仅 SW 读 | — | 不备份：配对令牌永不导出 |  |
| `xam_claim_v1` | 全局 | background claim 串行 | background.js | storage 任务认领账本 | SW 内 | 500 条/键长 200，过期清理 | 不备份：运行时账本，导入复活陈旧认领 |  |
| `xam_pending_v1` | 全局 | background AI 长任务账本 | background.js,options.js | storage | SW 内对账 | — | 不备份：运行时账本+错误串可能敏感（options round9 登记） |  |
| `xam_diag_logs_v1` | 全局 | workbench recordDiag | options.js,workbench.js | storage 事件环 | 本页 | 最近 200 条脱敏 | 不备份：有独立诊断导出通道，含路径细节 |  |
| `xam_as_lock_v1` | 全局 | content 自动同步锁 | content.js | storage | 页签间读 | 锁过期自愈 | 不备份：运行时锁 |  |
| `xam_opened_tabs_v1` | 全局 | background | background.js | storage.session 自开页签名单 | SW 内 | 封顶 50 | 不备份：会话态 |  |
| `xam_acct_swap_v1` | 全局 | background 换仓事务 | background.js,earnings-ui.js | storage 事务标记 | settings accountGate onChanged | pending/committed/failed | 不备份：事务标记 | 运行时门控只看标记，mismatch 仅纯判定函数（登记） |
| `xam_first_run_v1` | 全局 | background 首装写/options 清 | background.js,options.js | storage | 设置页读 | — | 不备份：首装标记 |  |
| `xam_update_state_v1` | 全局 | update-state-core transact | update-state-core.js,options.js | storage 版本状态机 | workbench onChanged | — | 不备份：本机版本瞬时状态 |  |
| `xam_upgrade_shown_v1` | 全局 | update-state-core | update-state-core.js | storage 已提示版本 | SW 读 | — | 不备份：版本提示状态 |  |
| `xam_update_shown_v1` | 全局 | update-state-core | update-state-core.js | storage 已提示版本 | SW 读 | — | 不备份：版本提示状态 |  |
| `xam_visibility_v1` | 全局 | store/visibility/background 本地服务 | store/visibility/background.js | storage（settings.handle+history 行） | 消息动作读写 | 历史行封顶/每日到期判定；429 不落行不消费 due（S2-07） | 不备份（S2-14 登记）：本地自查可重检，含 handle 与作息时间，换机重设成本低 | S2-02 补登记（此前漏在所有键表外） |
| `xam_xrank_cache_v1` | 全局 | background 榜单缓存 | background.js | storage | x-rank 读 | 单槽缓存 | 不备份：可重算缓存 |  |
| `xam_tr_cache_v2` | 全局 | translate | translate.js | storage 翻译缓存 | 本页 | 缓存封顶 | 不备份：可重算缓存 |  |
| `xamAuthorAboutCache` | 全局 | creator-insight | creator-insight.js | storage 作者底细缓存 | 本页 | TTL 24h、上限 200；字段消毒+handle 对键（D013 自有重写恢复） | 不备份：可重算缓存 | 驼峰旧键 |
| `xam-profile-insights-collapsed` | 全局 | creator-insight | creator-insight.js | storage 主页洞察收起偏好 | 本页 | 布尔 | 不备份：界面偏好 | D013 恢复同名键 |
| `xam_xrank_bust` | 全局 | options 写信号 | x-rank.js,options.js,popup.js | storage 时间戳信号 | x-rank onChanged 清缓存 | — | 不备份：失效信号 | 无后缀信号键 |
| `xam:audit` | 全局 | content 审计结果 | content.js | storage | content 读 | 单条 | 不备份：审计瞬时结果 | 冒号旧键 |

## 动态键族（8 族：6 活族 + 死族见下节；`xam_deep_read_v1:` 为族前缀常量，2026-12-29 深度解读自有重写恢复后为活族，D012）

| 键族 | 作用域 | 唯一写者/主人 | 读者（文件） | 真相源/内存镜像 | 同步通道 | 上限/TTL | 备份 | 迁移/到期/备注 |
|---|---|---|---|---|---|---|---|---|
| `xam_deep_read_v1:*` | 动态族 | post-deep-read.js | post-deep-read.js | storage 逐当前账号 | Web Locks 串行（无 Locks 退同页串行） | 200 条/账号 + 2MB 字节预算淘汰最旧 | 不随备份导出（本机历史，可重新解读） | 2026-12-29 自有重写恢复（D012），已移出 DEAD_KEY_PREFIXES；账号数无 LRU 上限，登记挂账 |
| `xam_spirit_pause_v1:*` | 动态族 | module-adapter saveSpiritPause | content.js,module-adapter.js | storage 逐 handle | 读时判 until | 2h/当日午夜，超 48h 作废 | 不备份：暂停瞬时态 | 过期键不删，登记挂账 |
| `xam_post_tracking:*` | 动态族 | pro/post-tracking/background | pro/post-tracking/background.js | storage owner+hash 键 | 消息读写 | 趋势键无封顶（登记挂账） | 不备份（S2-14 登记）：hash 键导出需 getKeys 枚举+导入校验，评估挂账；趋势不可重算，扩备份待排期 |  |
| `xam:resurface:*` | 动态族 | store/notification-parent/resurface transact | store/notification-parent/resurface.js | storage 逐 owner 账本 | onChanged 监听本族 | 事件封顶 | 不备份（S2-14 登记）：互动账本可由通知重建 |  |
| `xam:card-tab:*` | 动态族 | store/notification-people/actions | store/notification-people/actions.js | storage.local 一次性交接（sessionStorage 存 nonce，键名 `xam:card-tab`） | open/claim | TTL 25 秒，S2-20 getKeys 清扫 | 不备份：一次性交接 |  |
| `xam_mut_qid_188_*` | 动态族 | inject（页面 localStorage） | inject.js | localStorage qid 缓存 | 本页 | 正则校验、404 删、成功写（S2-07/08） | 不备份：接口编号缓存 | 旧键族 `xam_mut_qid_`（新族前缀 `xam_mut_qid_188_`）读后即删（S2-08 已做） |
| `xam_bk_qid_*`（前缀 `xam_bk_qid_`） | 动态族 | content（页面 localStorage） | content.js | 书签 5 操作成功编号缓存 | 本页 | 正则校验、404 淘汰（S2-05） | 不备份：接口编号缓存 | 候选链资源计时>此缓存>内置表，脚本扫描兜底 |

## 页面 localStorage 键（非扩展存储）

- `xam_about_qid`：inject 页面 localStorage 底细 qid 缓存，404 淘汰。
- `xam_grok_jwt_qid`：grok-client 页面 localStorage Grok JWT 成功编号缓存，正则校验、404 淘汰（S2-06）；JWT 本体只在内存并绑 ct0/twid 指纹。
- `xam:debug`：content/inject 页面 localStorage 调试开关，只读。
- `xam_ui_v1` / `xam_workbench_pos_v1` 旧 localStorage 值首次迁移到 chrome.storage 后删除（同名键见非账号域表）。

## 死键与到期登记（S2-20）

| 键/族 | 处置 |
|---|---|
| `xam_hot_auto_v1` | DEAD_KEYS onInstalled 清 |
| `xam_pro_trial_v1` | 分享得试用已删遗留，DEAD_KEYS 清 |
| `xam_bk_history_v1` | S2-20 无生产消费，入 DEAD_KEYS 清存量 |
| `xam_bk_tweets_v1` | S2-20 无生产消费，入 DEAD_KEYS 清存量 |
| `xam_schema_v1` | S2-20 只写不读，删写入并入 DEAD_KEYS 清存量 |
| `xam_xbti_prefs_v1:*` | XBTI 已删，DEAD_KEY_PREFIXES 清 |
| `xam-xbti-public-feed:*` | XBTI 已删，DEAD_KEY_PREFIXES 清 |
| `xam_annual_report` | 年度报告已删，DEAD_KEY_PREFIXES 前缀清 |
| `xam-annual-report` | 年度报告已删，DEAD_KEY_PREFIXES 前缀清 |
| `annualPeekDismiss:*` | 年度报告 dismiss 真实键，DEAD_KEY_PREFIXES 清 |
| `xam_share_poster_tpl_v1` | 分享海报已删，DEAD_KEYS 清（2026-12-29） |
| `xam_follower_insights_v1` | 粉丝洞察外壳已删，DEAD_KEYS 清（2026-12-29） |
| `xam_visibility_v1` | 限流检测已删，DEAD_KEYS 清（2026-12-29） |
| `xam_update_state_v1` / `xam_update_shown_v1` / `xam_upgrade_shown_v1` | 更新提示已删，DEAD_KEYS 清（2026-12-29） |
| `xam_deep_read_v1:*` | 深度解读曾删并入 DEAD_KEY_PREFIXES，2026-12-29 自有重写恢复后移出（活键，D012） |
| `xam_post_tracking:*` | 帖子追踪已删，DEAD_KEY_PREFIXES 清（2026-12-29） |
| `xam_posts_v1` | S2-22-5 到期丢弃登记：本批 onboarding 计数已改读 `xam_post_archive_v1`；下一 定版周期在设置页提示一个周期后，移出 EXPORT_EXTRA_KEYS 并入 DEAD_KEYS 清存量（设置页提示本批登记未做） |
| 一次性迁移标记（rel_clean/earn_purge/settings 内 posV/heatV/tzV/relPosV/panelMergeV 等） | 只增不减无清单，权威表登记挂账：后续批次逐个定退役版本 |
| showViews/feedViewsCount 双名 | 旧名退役无登记，挂账 |

## 未做完登记项（本批边界外）

- 第二批（S2-05~10）登记：书签脚本扫描只在候选全 404/403 后做（不在悬停时下载脚本）；FavoriteTweet 404 换号重发一次已随 S2-22-1 做。模板 TTL 7 天/书签文件夹 24h 为本批定值，实测后可调。

- 动态族账号数 LRU（deep_read/resurface/spirit_pause）与 post_tracking trend 键封顶清扫：挂账。
- post_tracking 趋势扩备份评估、导入侧保险库淘汰提示、xam_posts_v1 设置页提示与最终丢弃：挂账/下一周期。
- 清空数据只清 storage.local，session/localStorage 残留：挂账。


## 第八层第二段第三批登记（S2-11~19，2026-12-28）

- 解析核 `src/parse-core.js`（XAM.Parse，纯函数）：用户/推文/计数/关系四件套，
  MAIN+ISOLATED 双世界装配（同 paste-format 先例）；inject 与 module-adapter
  两大头已迁。未迁登记：reply-review、earnings-sync-core、follower-lens-parse、
  benchmarks-ui、bridge-core 仍有双形字段直读（各自域内口径特殊，下一批评估）；
  inject/module-adapter 残留为记录组装与特殊口径（rawText 优先级、mutNorm）。
- bearer 单源 `XAM.Parse.BEARER`（S2-19）：bridge/content/grok-client/inject/
  store-visibility 五消费方只读单源，无字面量副本。
- 数值归一两档进 text-core（S2-12）：numLoose（内部/展示，缺失→0）、
  numStrict（原始字段，缺失→null）、numCount（计数钳 [0,1e12]）。
  未迁登记：earnings-core count 只认 number（资格口径）、settings
  strictNum/clampInt（设置钳制带默认值）。
- 时区单源 `settings.resolveTimezone`（S2-13）：options/earnings-tz/workbench/
  earnings-ui/module-adapter 均委托；earnings-tz 只留换算。content.feedZone、
  author-profile-insights 等 'Asia/Shanghai' 为无设置时的安全兜底，登记保留。
- 流速/势能单源 insight-core（S2-15，S2-22-3）：公式/分档/归因收口；
  格式化两登记口径——text-core.velocity（信息流，去 .0）与 workbench
  panelVelocityText（面板，恒一位小数）。DISPLAY_RATIO=0.2 为相关性条展示
  口径，与归因阈值 0.35/0.28 不同勿混。heatRise/heatHot 改固定 1000/10000
  （S2-22-2）：设置项与弹窗/设置页入口已删，存量键 norm 剥离，图例写死三档。
- 收益组装单源 `earnings-dashboard-core.assembleEstimate`（S2-16）：
  workbench/earnings-ui/options 三处只传参；total 口径 meta.total ??
  data.earnTotal。
- 常量单源（S2-17）：资格门槛 earnings-core.THRESHOLDS；REFERENCE_RPM=0.8、
  INDUSTRY_VERIFIED_SHARE=0.1、周期窗口偏移在 dashboard-core；热点门槛
  HOT_MIN_VIEWS=500/HOT_MAX_AGE_MS 在 workbench-core，渲染只读。用户文案
  「近 24 小时/浏览量达到 500」与常量同步，改常量须同步文案。
- 粉丝/均值（S2-18）：FOLLOWER_SOURCES 登记表 + pickFollowers（精确源优先
  近似源、毒值上限 1e10）；shareStats/changePct 下沉 workbench-core；
  last7 为正源，trend7 退役（S2-22-8）。
- 死代码（S2-19）：topInsights/estimateBands/snapshotDiff/projectCycle/
  estimateNext 已删（生产零入口）及专用测试；其余零引用导出
  （sumDailyRange/lastDayKey/payoutRows 等）本批不扩大删除面，登记保留。
