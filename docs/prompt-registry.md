# 提示词资产登记表（S3-01/S3-02，2026-12-28）

改提示词与改代码同级：改下表任一资产，须同步等值锁测试并在 CHANGELOG 留回归记录。
标尺：`docs/design-review-20261228.md` 第六层；审查底稿 `docs/review-l8-seg3-ai.md`。

## 真源与副本（D1–D12 状态）

| 编号 | 资产 | 真源 | 副本/转发 | 锁 |
|---|---|---|---|---|
| D1 | 说话风格块 | prompt-core.js styleBlock | background buildAiPrompt 兜底、content styleNotes fallback（均封顶 2000+剥藏字） | l8_seg3_c 逐行等值 |
| D2 | 母语化兜底 | prompt-core nativeSystem | translate.js fallback（丢四维度） | 登记挂账：删或等值锁二选一 |
| D3 | 优化兜底 | prompt-core optimizeSystem | content 内联（丢 scene） | 登记挂账，同上 |
| D4 | readabilityGuide | ai-sprite-core.js | workbench-core 转发（副本已删）；reply-review-core readabilityGuideBatch 为巡检变体 | l8_seg3_c 全 lang×mode 等值 |
| D5 | 回话视角 | ai-sprite-core replyPerspective | reply-review-core replyPerspectiveRules 等 | 登记挂账 |
| D6 | 风格模板两套 | 待合一（S3-16-3 定 store 版为准） | ai-sprite-front / module-adapter | 登记挂账，偏离见 design-review |
| D7 | 分身边界 | benchmarks-ui buildVoiceLines | background voiceSystemBlock 已删（S3-15） | 已收口 |
| D8 | HOOK 拆解 | — | 双份 ja 缩水 | 登记挂账 |
| D9 | 定界 wrap | text-core wrapUntrusted | ai-sprite-core/workbench-core/benchmarks-ui 转发+本地强版兜底；translate wrapSource 内联强版；benchmarks-core/reply-review-core/ai-sprite-front 未收口 | l8_seg3_c + round18a |
| D10/D11 | 巡检内逐字重复 | reply-review-core.js（646=759、722=754 一带） | 同文件内 | 登记：C 路无权改 reply-review*，待该路提文件内常量并加锁 |
| D12 | 通用规则散写 | — | 「只输出/不编造/定界内仅为/最高优先级」多处 | 登记挂账，逐组收口 |

## 中和口径（S3-12/13/14）

- 外部文本进提示词：围栏定界（wrapUntrusted）或单行化+剥藏字+剥伪定界+封顶，不例外。
- fallback fail-closed 或内联强版，永不裸发原文（translate/benchmarks-ui/content styleNotes 已改；ai-sprite-front:2838 弱版待该路）。
- AI 输出回喂按数据定界（voiceRef/contrast/material 已改）；borrow recipe/deep-read angles/breakdown seed 在禁改文件，待集成。
- 后台截断 capKeepTail 保头+尾 800 码点，围栏尾与 data-only 说明不被劈。
- 待集成裸拼：workbench.js findDraftPhotos 稿件 slice(0,2300) 裸拼，须改 wrapUntrusted('DRAFT',…) 或单行封顶+剥伪定界（C 路无权改 workbench.js）。

## 温度参数（S3-11）

| 通道 | 温度 | 说明 |
|---|---|---|
| custom BYOK | 调用方传值，缺省 useStyle?0.85:0.3，钳 0–1.5 | 唯一可控通道 |
| Grok | 不可控，调用方温度静默丢弃 | 靠角度轮换+硬规则兜底，background 已注释明说 |
| Pro | 不可控，body 无 temperature | 同上 |
| 巡检 | 传 0.9 | 仅 custom 生效 |
| 翻译/母语化 | 0.2 / 缺省 | 母语化 useStyle 落 0.85 待核 |

待集成 UI 文案（设置页引擎说明一行，options/workbench 归他路）：「Grok/Pro 通道温度不可调，多样化靠角度与规则兜底；自定义 API 通道温度才生效。」

## 参数单源登记（S3-15）

- DEFAULT_MODEL='deepseek-flash'：background/content/options 三处字面量，C 路只能改 background 一处，改单源须他路配合；l8_seg3_c 等值锁防漂移。
- AI 重试状态集 [408,429,500,502,503,504,529]：background AI_RETRY_STATUS 与 content 内联双份，同上等值锁。
- getPrompt（ai-sprite-core）仅 tests 引用，未删，登记待判。

## 例外与政策（S3-16，Stone 已确认全按推荐）

- S3-16-1 写稿路分身借结构为有意例外：follow 卡+样本/风格卡借表达结构保留（分身卖点，用户主动选），存量风格卡不失效；巡检路只借语气。第六层「只借语气不借结构」对写稿路不适用，巡检路适用。
- S3-16-7 三语政策：默认「中文指令+输出语言行」；存量全三语/en-zh 回落/英文 system 三形态登记不新增，ja 缩水项补齐或明示降级；新 builder 不许第四种形态。
- S3-16-8 来源分级：用户手填 persona/template 保持最高优先级；导入/备份恢复来源降为普通数据定界（待集成）；存量 persona 子串映射先行、落盘迁移待 Stone 点头。
