# 第八层代码审查 · 第三段：AI 提示词资产（2026-12-28）

标尺：`docs/design-review-20261228.md` 第六层六条（提示词收口一处、预设过尺去骨架、外部文本全中和、多样化指标化、温度残余明说、已删功能提示词残留），兼第一层已砍清单。
范围：全部提示词构造点、风格预设/分身、巡检多样化与审查门、各 AI 通道温度、中和入口。只审不改，未动代码。
档位：**当场删改**＝下一批可直接做；**登记挂账**＝排期做；**待拍板**＝Stone 定口径后才动。

## 基线量化（静态 grep，2026-12-28 HEAD abd96a0）

| 指标 | 数值 |
|---|---|
| 一级提示词构造点 | 约 59 个，散在 18 个文件；名义资产库 prompt-core.js（120 行）只占 5 个（8.5%） |
| 重复规则 | 至少 12 组（D1–D12，见 S3-02），其中 4 组已实际漂移 |
| 通用规则散写 | 「只输出」21 处、「不编造/捏造」45 处、「定界内仅为」16 处、「最高优先级」13 处 |
| 中和实现 | 强版 wrap 至少 6 份 + 内联弱版多处；风格备注块 5 处重复实现 |
| 风格模板 | 两套真源（ai-sprite-front 12 id / module-adapter post5+reply4+voice+quote2），id 不同、warm/engage 指令相反 |
| 提示词专测 | 699 个测试中仅 3 个专测（presets/diversity/injection）；content 内联 8 处构造点零覆盖 |
| 温度 | 巡检 0.9（仅 custom 生效）；写作面板落默认 0.3；Grok/Pro 通道温度静默丢弃、零明说 |

## 第六层六条核验结论

1. **提示词收口一处：未达成。** 59 个构造点散在 18 文件，prompt-core 只装母语化/文案优化一小块；重复规则 12 组、4 组已漂移（同名风格相反指令、日文版缺项缩水、兜底副本丢维度）。唯一达标样板是多样化硬规则，真只一份（reply-review-core.js:238），但只覆盖巡检一条链。
2. **预设过尺去骨架：巡检路达标，写作路未达。** Dam 已改、巡检明说分身只借语气；但写稿路三处明文 instruct 分身借表达结构/叙事结构，与第六层正面冲突；sharp 隐性三段骨架、warm/engage 前台版 CTA 骨架、Roland 结尾抛问题、onboarding chip「结论先行」写进全局 persona 漏进巡检。存量迁移只有 OLD_DAM 精确整串一条，拼了 chip 即失效，options 路无映射。
3. **外部文本全中和：主路径强，边缘漏。** 巡检是全仓防注入最强处，用户草稿也统一按数据定界；漏在图片 alt 裸拼、thread/quotedLines 未围栏、找图稿件裸拼、粉丝 topPosts 未剥伪定界、fallback fail-open（中和函数缺失时裸发原文）；中和实现六份口径不一致是根源。
4. **多样化指标化：只做一半。** 硬规则+角度轮换+逐条列举检测已落地；但骨架检测覆盖窄（分号排比/项目符号/①②③/首先其次/三点冒号实测全漏）、长短分布不查、开场重复不查、整批超标无聚合提示、升 review 不写原因。整批同喂原帖论点（12-27 根因之一）未改。
5. **温度残余明说：零明说，且写稿路同病。** Grok/Pro 温度不可控、调用方 0.9 静默丢弃，代码注释/UI/文档无一处明说；写作面板三候选没传温度落默认 0.3 低温，巡检修好的收敛病在写稿路还在。
6. **已删功能残留：干净。** XBTI/年度报告等无功能残留，仅注释、升级清理键、历史文案；帮我评价时间线入口是现行保留功能，存量摘除代码注释登记 v1.9.285 后删；AI 相关 i18n 孤儿键为零。Key 处理干净，不进提示词/日志。

## 清单

### 收口与重复

**S3-01 提示词未收口：59 构造点散 18 文件**
位置：prompt-core.js 只占 5/59；最大堆 ai-sprite-core structured 约 360 行三语内联、workbench-core 11 个 builder、content 内联 8 处（content.js:8425-9562）。润色四套并存、单条回复三套并存、选题四套、HOOK 拆解两套。
违反：第六层提示词收口一处、模块只组装变量。
建议：分批收口——readabilityGuide/replyPerspective/定界 wrap 先进 prompt-core（或 text-core），content 内联 8 处迁入 core 并补测；建提示词资产登记表，改动须在登记表+CHANGELOG 留回归记录。
档位：登记挂账（登记表与等值锁当场，见 S3-02）。

**S3-02 重复规则 12 组、4 组已漂移**
位置：D1 说话风格块×3 逐字（prompt-core.js:57/background.js:1981/content.js:7504，无等值锁）；D2 母语化兜底丢四维度（translate.js:856）；D3 优化兜底丢 scene（content.js:9553）；D4 readabilityGuide 双份各 38 行；D5 回话视角三份；D6 风格模板两套冲突（见 S3-04）；D7 分身边界双路径口径不同（benchmarks-ui.js:195 vs background.js:1890）；D8 HOOK 双份 ja 缩水；D9 定界包装约 9 份；D10/D11 同文件逐字重复（reply-review-core.js:759=646、722=754）；D12 通用规则 20+ 处散写。
违反：第六层规则只写一份；提示词改动要回归记录（CHANGELOG 仅 10 处提提示词）。
建议：当场——D1/D4/D11 加双跑等值测试先锁死、D11 提文件内常量、建资产登记表。挂账——逐组收口合并，兜底副本删或等值锁二选一登记。
档位：当场删改（等值锁/登记表）+ 登记挂账（合并）。

**S3-03 三语政策四种形态并存**
位置：全三语 / en-zh 且 ja 回落中文 / 中文指令+输出语言行 / 英文 system+语言变量，四种并存；ja 缩水：STYLE_RULES_JA 缺 surprise 回落中文（ai-sprite-front.js:74,89）、concise 固定 3 条、story 丢亲历护栏；公式 ja 丢统计事实（benchmarks-core.js:891）；巡检 ja 模板头仍中文；写作技能 14 法仅中文拼进 en/ja 长文。
违反：第六层规则只写一份（三语是同一规则的三份拷贝，无齐全断言）。
建议：当场补 ja surprise 并加三语键集齐全断言覆盖所有三语资产表；三语政策定版待拍板（S3-16）。
档位：当场删改（补项+断言）+ 待拍板（政策）。

### 预设与分身

**S3-04 风格模板两套真源、warm/engage 指令相反**
位置：ai-sprite-front.js:45-86 vs module-adapter.js:1253-1392；warm 前台要「欢迎继续提意见」收尾（:53）、store 明说不要客服腔（:1333）；engage 前台明确抛问题（:54）、store 明说别硬凑（:1343）。同一风格名、入口不同结果相反。front 注释自承为对齐原版改回。
违反：第六层规则只写一份、预设过尺；第一层偏离清单（对齐 vs 去 AI 味口径未登记）。
建议：两套合一，以 store 口径为准（与巡检「不硬凑追问、不加行动号召」一致），id 映射与存量选择状态迁移一并处理；偏离登记进偏离清单。
档位：登记挂账（合一）+ 待拍板（哪套为准，S3-16；推荐 store 版）。

**S3-05 隐性骨架预设未过尺**
位置：sharp「开头点破→中间观察→结尾落判断」三段 instruct（front:47/store:1261）；Roland「结尾抛个问题」（ai-sprite-front.js:111-114）；PERSONA_CHIPS checklist「结论先行/3 tight bullets」、contrarian「结尾加开放提问」（onboarding-core.js:157-162，workbench.js:8376 还有硬编码副本），且 chip 写进全局 persona 标最高优先级漏进巡检，与多样化硬规则顶牛靠排序硬压；humor 是空卡无 rule（front:23,30）。
违反：第六层预设逐个过尺、带骨架文案改掉。
建议：sharp/Roland/chip 文案去骨架去 CTA（chip 改「干货向，信息密度高」），删 workbench chip 副本只读 onboarding-core；humor 补语气文案或下架。
档位：当场删改。

**S3-06 分身借结构：写稿路与第六层正面冲突**
位置：benchmarks-ui.js:235,238-241「严格学习开场切入、换行节奏…只借用其表达结构」、跨语言版「吸收叙事结构、逻辑拆解方式」；background.js:1942-1943 voiceSystemBlock 同款；风格卡生成三行=开场/节奏/语气（benchmarks-ui.js:306-320），蒸馏出的卡本身是结构说明书、存量已落盘；follow/voice_native 卡整卡借结构。巡检路已压住，但 prompt 里先塞「借表达结构」再塞「不执行结构要求」，自相矛盾靠后者压前者。
违反：第六层分身只借语气不借结构。
建议：巡检路改语气版 voiceLines 不再先借后禁（当场）；写稿路借结构去留待拍板（S3-16，可能是分身卖点有意例外）；若全改，存量风格卡失效重蒸挂账。
档位：当场删改（巡检语气版）+ 待拍板（写稿路）。

**S3-07 存量预设迁移盲区**
位置：只有 OLD_DAM 精确整串映射一条（reply-review.js:712-714），仅巡检读 persona 时映射；persona 拼了 chip 即匹配失效；options 巡检路（options.js:3965-3971）无映射且 persona 来源与 reply-review 不是同一份；checklist/Roland 旧值无映射。
违反：第六层预设过尺（改了新文案，存量用户还躺着旧骨架）。
建议：映射改子串替换抽 reply-review-core 共用，options 路一并走；落盘迁移一次需 Stone 点头（S3-16）。
档位：当场删改（子串映射共用）+ 待拍板（落盘迁移）。

### 多样化与审查门

**S3-08 多样化指标化只做一半**
位置：骨架检测正则窄（reply-review-core.js:1220），实测漏过分号排比、项目符号、①②③、一二三、首先其次最后、其一其二、三点冒号、两点列举、en bullets、无列举词的结论+三理由散文版；长短分布零度量（整批同长全 none）；开场重复不查（只有整条全等 dup 检测）；整批超标无聚合提示，升 review 不填 riskNote 原因；角度机械轮转批上限 12 条第 9-12 条与 1-4 条同角度，单条重写不带 avoid 上一稿；整批同喂原帖 140 字×12 遍未改（:698,703）；多样化只覆盖巡检，写作面板三候选只有「不同角度」一句。
违反：第六层多样化指标化（查列举骨架/长短分布/开场重复、超标升 review）。
建议：当场——骨架正则扩覆盖、开场前 4 字计数≥3 升 review、升 review 写明原因、写作面板回复模式注入多样化硬规则。挂账——长短分布度量+整批聚合提示、同原帖去重只喂一次、重写 avoid、角度按评论类型粗筛。
档位：当场删改 + 登记挂账。

**S3-09 审查门盲区：risk 缺失默认 none、承诺正则窄**
位置：risk 缺失/未知默认 none 进预选（reply-review-core.js:1201-1202），与 DRAFT_SYSTEM「拿不准标 review」及函数头注释矛盾，注释自承对齐原版口径；承诺正则（:1214）实测漏过「明天一定发货/包退包换/下周就上线/私信我内部价/加微信详聊/I will refund」。
违反：第六层 AI 只出草稿、自动回复过审查不替人承诺。
建议：承诺正则扩覆盖当场改；risk 默认口径待拍板（S3-16，推荐未知值→review、缺失→none 分开）。
档位：当场删改（承诺正则）+ 待拍板（risk 默认）。

**S3-10 结构例外口子偏大**
位置：templateWantsStructure（reply-review-core.js:232-237）用户模板含「结论先行」四字即整批放行列举检测+硬规则例外。「结论先行」≠「要列举」。
违反：第六层多样化指标化（用户显式设置压过通用规则是既定口径，但放行条件过宽）。
建议：收窄到列举类词才放行检测。
档位：待拍板（S3-16，推荐收窄）。

### 温度

**S3-11 温度不可控零明说、写作面板落 0.3 低温**
位置：Grok 通道只发 prompt（background.js:2214,2234）、Pro body 无 temperature（:2261-2268），调用方 0.9 静默丢弃，代码注释/UI/文档零明说；写作面板 payload 无 temperature 且 useStyle:false（ai-sprite-front.js:2848-2850），落默认 0.3，三候选在最低温跑；母语化改写落 0.85 偏高待核；buildBody 双分支除 thinking 外完全相同（background.js:2351,2353）。
违反：第六层温度不可控靠角度与硬规则兜底并明说。
建议：当场——写作面板显式传温度约 0.85、Grok/Pro 通道加注释明说不可控靠硬规则兜底。挂账——温度/max_tokens/超时登记提示词资产参数表、buildBody 合并。UI 明说文案待拍板（S3-16）。
档位：当场删改 + 登记挂账 + 待拍板（UI 明说）。

### 中和

**S3-12 裸拼缺口四处**
位置：图片 alt 裸拼（ai-sprite-core.js:1924-1955、workbench-core.js:2846-2855，未 strip 未压换行）；thread/quotedLines 未围栏（ai-sprite-core.js:1281-1318）；找图稿件 slice 2300 裸拼（workbench.js:10204-10208）；粉丝 topPosts 未剥伪定界可提前闭合围栏（store/follower-insights/index.js:254-255）；巡检 voiceBlock 只剥半角伪定界未剥全角未 strip（reply-review-core.js:653,657）；文章 material 弱版围栏（workbench-core.js:2628-2645）。
违反：第六层一切外部文本先中和不例外。
建议：逐处统一围栏/单行化+strip，material 改用同文件 wrapPromptData。
档位：当场删改。

**S3-13 fallback fail-open**
位置：translate.js:479,867 中和函数缺失时裸发原文；benchmarks-ui.js:304 风格卡 fallback 裸拼样本；ai-sprite-front.js:2838 fallback 弱版（只剥半角、无 data-only）；content.js:7505-7512 styleNotes fallback 无封顶无 strip。
违反：第六层中和不例外（缺失时应 fail-closed 不是裸发）。
建议：改 fail-closed 报错或内联强版 wrap。
档位：当场删改。

**S3-14 中和实现六份、回喂分级不一致**
位置：强版 wrap 六份（text-core.js:380-388 为正本，另 ai-sprite-core/benchmarks-core/workbench-core/benchmarks-ui/background 各一份）+ JSON 编码型并存；AI 输出回喂 avoid/topic 已定界，borrow recipe/deep-read angles/breakdown seed 未定界进指令位；background user 截 30000 可能切围栏尾与 data-only 说明（background.js:1978-1979）；builder 契约不自守（voiceLines/tplRule/recipe/related/profileText 靠上游兜底）；显示名进指令句低危；本人帖 contrast 无围栏（workbench-core.js:2838-2850）。
违反：第六层规则只写一份、中和不例外。
建议：中和收口 text-core 一份其余转发；回喂统一按数据定界或单行封顶+来源标记；截断保留尾部说明；builder 内自守封顶/strip。
档位：登记挂账。

### 死代码与硬编码

**S3-15 死代码与参数硬编码**
位置：voiceSystemBlock 无 useVoice:true 调用方现行死代码（background.js:1889-1948）；picturePrompt/studioContext 仅 tests 引用（draft-photo-core.js:107、workbench-core.js:3862）；getPrompt 仅 tests；DEFAULT_MODEL 两处重复（background.js:1807、content.js:7494）；重试状态集双份靠注释同步；i18n 死键「对比参考」一键；xam-eval-btn 存量摘除登记 v1.9.285 后删（content.js:7961,8063，未到期）。
违反：死代码；硬编码单一来源。
建议：死键顺手删、DEFAULT_MODEL/重试集收口一份；voiceSystemBlock/picturePrompt/studioContext 去留待拍板（S3-16）。
档位：当场删改（死键）+ 登记挂账（收口）+ 待拍板（死代码去留）。

**S3-16 待拍板汇总**
1. 写稿路分身借结构去留（follow 卡+样本/风格卡结构）。推荐：写稿路保留借结构登记为有意例外（分身卖点，用户主动选），巡检路语气版当场改；存量风格卡不失效。
2. 显式格式卡（干货清单/实操对比/震惊体/WRITING_SKILLS 结构类）保留确认。推荐：保留，用户主动选、非默认、不漏巡检；隐性骨架必改。
3. warm/engage 哪套为准。推荐：store 版（去 AI 味口径），偏离原版登记偏离清单。
4. risk 缺失/未知默认。推荐：未知值→review、缺失→none 分开。
5. 温度不可控 UI 明说与位置。推荐：设置页引擎说明一行，文案过目后上；代码注释先当场加。
6. templateWantsStructure 放行收窄。推荐：收窄到列举类词。
7. 三语政策定版。推荐：中文指令+输出语言行作为默认（现覆盖最广），ja 缩水项补齐或明示降级登记；新 builder 不许第四种。
8. persona/template/导入技能原文最高优先级与来源分级。推荐：用户手填保持最高优先级，导入/备份恢复来源降为普通数据定界；存量 persona 落盘迁移一次（子串映射先行）。
9. 多样化硬规则推广到结构化三稿/通用三版本/content 重生成。推荐：推广禁列举骨架一条，长短/开场指标先巡检补全再推广。
10. voiceSystemBlock/picturePrompt/studioContext 删除还是保留待功能。推荐：voiceSystemBlock 删（分身走前台路径）、picturePrompt 删（生图不接已定）、studioContext 删。
档位：待拍板。

## 汇总

共 16 项：当场删改为主 7（S3-05/08 部分/09 部分/11 部分/12/13，及 S3-02/03/06/07 的当场子项）、登记挂账为主 5（S3-01/04/14，及各挂账子项）、待拍板 1 项汇总 10 问（S3-16，含 S3-03/04/06/07/09/10/11/15 的拍板子项）。
最重三项：S3-04/S3-06 风格两套相反指令与分身借结构冲突，是「AI 味儿」的结构性来源；S3-08 多样化指标化只做一半，骨架检测实测大面积漏过；S3-11 写作面板落 0.3 低温+温度不可控零明说，巡检修好的病写稿路还在。
本段未改代码、未提交；Stone 确认清单后按档位分批改，每批全量测试 + 试用包实测。

## 落地状态（2026-12-28，Stone 确认 S3-16 十问全按推荐，r13）
- S3-01/02：docs/prompt-registry.md 建成，D1/D4 等值锁、D4 副本删；D2/D3/D5/D8/D10/D11/D12 收口登记挂账到期 v1.9.286。
- S3-03：ja surprise 补齐、三语键集断言；三语政策登记（中文指令+输出语言行默认）。
- S3-04：warm/engage/sharp front 副本删、读 store 单源，偏离原版登记。
- S3-05：sharp/Roland/chip 去骨架去 CTA，humor 补语气，workbench chip 副本删。
- S3-06：巡检语气版落地；写稿借结构登记有意例外。
- S3-07：子串映射共用、两路落盘迁移一次。
- S3-08：骨架正则扩、开场重复、长短分布、riskNote 原因、diversity 聚合、禁列举推广三稿；整批同喂原帖去重/重写 avoid/角度粗筛/UI 聚合条登记挂账 v1.9.286。
- S3-09：承诺正则扩、risk 未知→review 缺失→none。
- S3-10：放行收窄列举类词。
- S3-11：写作三稿温度 0.85、Grok/Pro 注释+设置页 UI 明说。
- S3-12/13：裸拼与 fallback 全改强版定界（含找图稿件、front fallback 集成补）。
- S3-14：中和转发 text-core、回喂定界、截断保尾；benchmarks-core/reply-review/front 副本收口登记 v1.9.286。
- S3-15：voiceSystemBlock/picturePrompt/studioContext/i18n 死键删；DEFAULT_MODEL/重试集等值锁登记。
- S3-16-8：导入 persona 降级机制就绪，来源标记待导入路落标登记 v1.9.286。
