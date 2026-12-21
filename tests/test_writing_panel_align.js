/* 写作面板全量对齐商店版 0.1.22 回归（Stone 截图口径） */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const front = read('src/ai-sprite-front.js');
const css = read('src/ai-sprite-front.css');
const core = read('src/ai-sprite-core.js');
const i18n = require('./helpers/i18n.js').virtualSource();

// 标题状态机（原版 view.js:5169-5270）
ok(front.includes("主人想写什么？填个选题，小精灵来起草："), '无分身标题起草');
ok(front.includes("正在用「{n}」的风格写稿："), '生成中标题');
ok(front.includes("正在用「{n}」风格写引用贴：") && front.includes("正在用「{n}」的口吻生成回复："), '引用/回复生成标题');
ok(front.includes("小精灵就位！用「{n}」的风格写一条："), 'hero 标题');
ok(front.includes("未能生成草稿") && front.includes("生成中断，以下是已收到的内容"), '错误标题');
ok(!front.includes('小精灵来起笔') && !front.includes('临时 @账号') && !front.includes('小精灵设定'), '自创文案清零');

// 分身行：新建/参考/快速框/临时参考（原版 renderVoicePicker）
ok(front.includes('id="xfNewVoice"') && front.includes('＋ ') && front.includes("t('新建分身')"), '新建分身入口');
ok(front.includes('id="xfTempBench"') && front.includes("t('参考 @账号')"), '参考@账号入口');
ok(front.includes('id="xfQuickTemp"') && front.includes("t('仅本次参考')"), '仅本次参考');
ok(front.includes('id="xfQuickAdd"') && front.includes("t('保存为分身')"), '保存为分身');
ok(front.includes("t('保存为分身会同时加入对标库。')"), '快速框提示原文');
ok(front.includes("t('请输入有效的 @handle 或主页链接')"), '无效 handle 内联报错');
ok(front.includes('BX.fetchTweets(handle, (res) =>') && front.includes('tempVoicePack'), '临时参考直拉样本不入对标库');
ok(front.includes('id="xfEndRef"') && front.includes("t('取消参考')"), '取消参考');
ok(front.includes('function parseHandle') && front.includes('twitter\\.com'), 'handle/主页链接解析');
ok(!front.includes("'+ 对标'") && !front.includes('＋ 对标'), '无尾部+对标 chip');

// 新建分身编辑器（原版 voice-avatars editor）
ok(front.includes('id="xfVoiceEditor"') && front.includes('id="xfVeName"') && front.includes('maxlength="24"'), '编辑器名称24');
ok(front.includes("t('例如，产品测评达人')"), '名称占位原文');
ok(front.includes("const VE_SHAPES = ['cloud', 'sprout', 'scholar', 'cat', 'phones', 'bolt', 'artist', 'orbit', 'flower', 'wizard']"), '10造型');
ok(front.includes("'#8854ee'") && front.includes("'#42526b'") && front.includes("t('创建并设置偏好')"), '8色+创建文案');
ok(front.includes("t('请换一个分身名称')"), '重名报错');
ok(front.includes('customVoices().push(v)') && front.includes('togglePersona(true)'), '创建后切分身并展开偏好');

// 参考行/风格卡胶囊三态
ok(front.includes("t('提炼中…')") && front.includes("C.loadingSpirit('writer')"), '提炼中 writer 精灵');
ok(front.includes('xf-status-badge is-active') && front.includes("t('风格卡已启用')"), '已启用绿 badge');
ok(front.includes("t('提炼风格卡')"), '未提炼胶囊');
ok(css.includes('.xf-status-badge.is-active{color:#006e4a;background:#def7ee}'), 'badge 绿值');
ok(css.includes('.xf-bench-pill.on{border:0;background:transparent'), '已启用胶囊去框');

// 模式卡：有分身横滚5卡66px、跟随头像环+✦、无彩色方块底
ok(css.includes('.xf-styles-voice{display:flex;flex-wrap:nowrap;align-items:stretch;gap:6px;margin:10px 0 8px;overflow-x:auto'), '模式横滚'); // 第六轮C 原版 .cp-tpl-voice-row gap/margin
ok(css.includes('.xf-styles-voice .xf-style-card{flex:0 0 66px'), '模式卡66px');
ok(css.includes('.xf-style-ava{width:32px;height:32px;box-shadow:0 0 0 1.5px rgba(29,155,240,.35)}'), '跟随头像32环');
ok(front.includes('<i>✦</i>') && css.includes('.xf-style-ava i{width:14px;height:14px;right:-1px;bottom:-1px'), '蓝圆白✦角标');
ok(css.includes('.xf-st-sharp .xf-style-ic') && css.includes('background:transparent'), '模式图标去彩色底');
ok(front.includes("id !== 'follow' || hasVoice()"), 'follow 仅有分身（含临时/自建）');
ok(front.includes('voicePortrait(cv.look, 26)'), '自建分身 follow 肖像');

// 选题/思路：必填选填、占位原文、限长
ok(front.includes("t('创作选题')") && front.includes('xf-idea-opt req'), '选题必填标记');
ok(front.includes("'回复思路方向'") && front.includes("'引用贴思路方向'") && front.includes("'创作思路方向'"), '思路标签三态');
ok(front.includes('留空则按默认直接生成 3 个版本...'), '思路占位三点原文');
ok(front.includes("'请先填写你要写的创作选题'"), '选题空报错原文');
ok(css.includes('.xf-idea-opt.req{background:rgba(29,155,240,.1)'), '必填 badge 蓝');
ok(css.includes('.xf-idea-lbl{font-size:11.5px;font-weight:700'), '标签字号');

// 写作偏好：按分身存、2500、抽屉文案
ok(front.includes("t('写作偏好')") && front.includes("t('保存并重写')") && front.includes("t('仅保存')"), '偏好栏文案');
ok(front.includes('state.personaByVoice') && front.includes('function currentPersona()'), '偏好按分身');
ok(core.includes('const MAX_PERSONA_LEN = 2500;'), '偏好上限2500');
ok(front.includes('maxlength="2500"') && front.includes("t('写给谁看？喜欢什么口吻？有哪些表达要避免？')"), '偏好框占位原文');
ok(front.includes('只修改「{n}」的写作偏好。'), '偏好 hint 按分身');
ok(front.includes("t('已清空这个分身的写作偏好')") && front.includes('function clearPersona()'), '清空立即保存');
ok(css.includes('.xf-persona-bar{margin:0 0 8px;padding:5px 9px'), '偏好栏尺寸');
ok(css.includes('.xf-persona-badge.is-active{color:#006e4a;background:#def7ee}'), '已生效 badge');

// 生成舞台：点阵 canvas+彩虹描边+黑胶囊+精灵/分身卡飞入
ok(front.includes('id="xfLdWaves"') && front.includes('function startWaves()') && front.includes('function stopWaves()'), '点阵 canvas');
ok(front.includes('xf-ld-edge-blur') && front.includes('xf-ld-edge-crisp'), '彩虹描边双层');
ok(css.includes('linear-gradient(115deg,#bc82f3,#f5b9ea,#8d9fff,#ff6778,#ffba71,#c686ff,#bc82f3)'), '彩虹渐变原值');
ok(css.includes('animation:xf-ld-glow 4.5s linear infinite alternate'), '描边流动4.5s');
ok(css.includes('.xf-ld-copy{position:relative;z-index:2;display:inline-flex') && css.includes('background:rgba(22,24,28,.88)'), '黑胶囊');
ok(css.includes('justify-content:flex-end;padding-bottom:42px'), '胶囊贴底42');
ok(front.includes('function castToStage()') && front.includes("loadingPhase === 'fetch' ? 'scout' : 'writer'"), '精灵进舞台 scout/writer');
ok(front.includes("activeTask === 'reply' ? 'reply'"), '回复精灵');
ok(front.includes('rotate(-9deg)') && front.includes('id="xfCastName"') && front.includes('xf-cc-ava-ring'), '分身卡倾斜+名+头像环');
ok(css.includes('transition:transform .62s cubic-bezier(.34,1.28,.64,1)'), '飞入弹性.62s');
ok(front.includes('正在用「{n}」风格起草…') && front.includes("t('正在生成草稿…')"), '胶囊文案');
ok(!front.includes('小精灵正在施法'), '自创舞台文案清零');

// 底栏两态：开始写稿 / 填入到X+一键X发布 / 换个角度
ok(front.includes('id="xfFootPre"') && front.includes('id="xfFootStack"'), '底栏两态');
ok(front.includes("'填入到 X'") && front.includes("'一键 X 发布'") && front.includes("'一键填入'") && front.includes("'一键发布 X'"), '填入/发布文案');
ok(front.includes("'正在发布…'") && front.includes('publishing'), '发布中态');
ok(css.includes('.xf-foot-pri{display:grid;grid-template-columns:1fr 1fr;gap:8px}'), '双按钮等宽');
ok(css.includes('.xf-foot-pri button{width:100%;height:32px'), '按钮高32');
ok(css.includes('.xf-btn-pri{background:var(--xf-blue);color:#fff}'), '发布蓝底');
ok(css.includes('.xf-foot button.xf-primary::before{content:none'), '开始写稿无残留伪元素');
ok(!front.includes('id="xfRead"') && !front.includes('xfReason'), '读取链接/WHY行已删');

// 草稿卡：方向N、字数 pill、选中 pill
ok(front.includes("t('方向')") && front.includes('xf-dc-count') && front.includes('--draft-fill:'), '方向+字数填充 pill');
ok(front.includes("t('已选中')") && front.includes("t('点击选中')"), '选中 pill');
ok(front.includes("'可在这里直接微调草稿…'") && front.includes("'可在这里直接微调回复…'"), '草稿占位');
ok(css.includes('.xf-dc-count{--fill-color:rgba(29,155,240,.28);min-width:62px'), '字数 pill 宽62');
ok(css.includes('.xf-carousel-stack{flex-direction:column'), '回复竖排');

// 面板骨架：标题/底固定、内容滚、关闭✕
ok(css.includes('.xf-card{display:flex;flex-direction:column;max-height:calc(100vh - 74px);overflow:hidden}'), '面板 flex 骨架');
ok(css.includes('.xf-content{flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden'), '内容独立滚');
ok(css.includes('.xf-slot-foot{position:relative;flex:none}'), '底槽固定');
ok(front.includes('>✕</button>') || front.includes("'✕'") || front.includes('✕'), '关闭✕');
ok(css.includes('.xf-mascot{pointer-events:none'), '精灵不挡点击');

// 三语新词条齐全（en+ja 各一份）
for (const k of ['新建分身', '仅本次参考', '写作偏好', '填入到 X', '一键 X 发布', '正在生成草稿…', '请换一个分身名称']) {
  ok(i18n.split('"' + k + '":').length >= 3, '三语 ' + k);
}

console.log('writing-panel-align: ' + n + ' passed, 0 failed');
