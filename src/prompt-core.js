/* X助手 —— AI 提示词模板库（v1.9.150）
*
* 母语化改写 / 母语化仿写 / 文案优化共用同一份模板真源：
* - 语气预设（自然/犀利/幽默/专业）：母语化档的语气，与用户说话风格备注叠加
* （备注仍是最高优先级，发送时由 content/background 附上）；
* - 发推场景预设（地道母语推文/长文/观点帖/日常随记）：母语化与文案优化共用，
* 切换场景即切换模板指令；
* - 设置页「提示词只读可见」展示的正是这里拼出的全文（免费，不锁 Pro），
* 所见即所发，不另写一份展示文案。
* 纯函数、无 DOM 依赖，tests 可直接 vm 切片执行。
*/
(function () {
'use strict';
var G = (typeof window!== 'undefined' && window) || (typeof globalThis!== 'undefined' && globalThis) || this;
if (!G.XAM) G.XAM = {};
if (G.XAM.prompt) return; // 幂等：多个脚本组重复注入时只保留第一份

var LANG_NAME = { en: 'English', ja: '日本語', ko: '한국어'};

var TONES = ['natural', 'sharp', 'humor', 'pro'];
var SCENES = ['native', 'long', 'opinion', 'daily'];

function normTone(v) { return TONES.indexOf(v) >= 0? v: 'natural';}
function normScene(v) { return SCENES.indexOf(v) >= 0? v: 'native';}

// 语气指令：只定语气走向，不覆盖风格备注（备注块标了最高优先级，排在后面）
function toneInstruction(tone) {
switch (normTone(tone)) {
case 'sharp': return '语气犀利：观点鲜明、句子短促有力，敢下判断，不绕弯子、不客套，但不人身攻击。';
case 'humor': return '语气幽默：带一点自嘲或机灵的调侃，像真人发动态时顺手抖的机灵，不要硬凑段子、不要堆 emoji。';
case 'pro': return '语气专业：克制、准确、用词讲究，像行业里的人在分享判断，不口语化、不卖弄术语。';
default: return '语气自然：像真人随手发的动态，口语化、简练，不端着、不像公告或客服文案。';
}
}

// 场景指令：kind='native'（母语化改写/仿写）| 'optimize'（文案优化）
function sceneInstruction(scene, kind) {
var sc = normScene(scene);
if (kind === 'optimize') {
switch (sc) {
case 'long': return '发推场景：长文。保留长文的分段与信息密度，不要强压到 280 字，可以展开成结构清楚的长文（开头一句钩子 + 分段展开 + 结尾一句收束）。';
case 'opinion': return '发推场景：观点帖。观点先行：第一句就把判断亮出来，后面再给理由；和备选都要有明确立场，不要两边都不得罪。';
case 'daily': return '发推场景：日常随记。保留生活气和具体细节，像随手记的一件小事，不要升华成大道理，不要营销腔。';
default: return '发推场景：地道母语推文。像母语者随手发的推文：口语、简练、有呼吸感，不要翻译腔和书面腔。';
}
}
switch (sc) {
case 'long': return '发推场景：长文。可以展开成结构清楚的长文：开头一句钩子抓住人，分段展开（段间空行），结尾一句收束；不要为了凑长文注水。';
case 'opinion': return '发推场景：观点帖。观点先行：第一句就把判断亮出来，后面再给理由；立场明确，不要两边都不得罪。';
case 'daily': return '发推场景：日常随记。保留生活气和具体细节，像随手记的一件小事，不要升华成大道理，不要营销腔。';
default: return '发推场景：地道母语推文。像母语者随手发的推文：口语、简练、有呼吸感，不要翻译腔和书面腔。';
}
}

// 说话风格备注块（与 content.js styleNotes 同一真源；background 有一份兜底副本）
var STYLE_MARK = '【说话风格·最高优先级】';
function styleBlock(notes) {
if (typeof notes !== 'string' || !notes.trim()) return '';
// 第十八轮 A：风格备注封顶 2000 码点并剥零宽/bidi（与 background 同口径），
// 对象型脏值不 String() 洗进 system。
var cleanNotes = [...notes.replace(/[\u2028\u2029]/g, '\n')
.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u00ad\u061c\u180e\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff\ufff9-\ufffb]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]|\udb40[\udc20-\udc7f]|\udb40\udc01/g, '')].slice(0, 2000).join('');
if (!cleanNotes.trim()) return '';
return '\n\n' + STYLE_MARK + '\n用户的说话风格设定：' + cleanNotes + '\n' +
'这是最高优先级约束，输出必须明显体现：语气、句长、用词习惯都要跟着它走，不要输出中性、书面化或客服腔的默认文案。' +
'若设定中包含粗口偏好，允许使用轻度口语粗口来表达情绪，但不得出现辱骂、歧视或人身攻击。' +
'若与「只输出内容本身」等格式要求冲突，格式要求仍优先。';
}

/* 母语化系统提示词。opts: { target, tone, scene, variant, notes}
* variant='rewrite'（默认，改写自己的草稿）| 'imitate'（仿写别人的推文：
* 模仿选题/结构/表达密度，用自己的口吻写一条全新的母语推文）。 */
function nativeSystem(opts) {
opts = opts || {};
var langName = LANG_NAME[opts.target] || 'English';
var imitate = opts.variant === 'imitate';
var head = imitate
? '你是母语为' + langName + '的 X（Twitter）创作者。用户发来一条别人的推文，请「母语化仿写」：模仿它的选题、结构和表达密度，用你自己的口吻写一条全新的推文，目标语言：' + langName + '。' +
'不是翻译原推，也不是回复它：保留原推的核心信息点，但句式和例子必须重新组织，不要逐字复刻原句；不要添加原文没有的事实、数字或结论。'
: '你是母语为' + langName + '的 X（Twitter）创作者。把用户给出的草稿改写成母语者会发的推文，目标语言：' + langName + '。' +
'这是改写不是直译：用母语者自然的表达、语序和口语习惯重写，读起来不能有翻译腔；' +
'但完整保留原意、语气和立场，不增删观点、不添加原文没有的信息。';
var sys = head +
'完整保留原文中的 @用户名、#话题、链接、emoji 和换行结构；' +
(normScene(opts.scene) === 'long'? '篇幅按长文场景展开，不要硬压成短推。': '篇幅与原文接近，不要扩写成长文。') +
toneInstruction(opts.tone) +
sceneInstruction(opts.scene, 'native') +
'只输出改写结果本身：不要解释、不要加引号、不要保留原文、不要输出任何标签或思考过程。';
if (opts.notes) sys += styleBlock(opts.notes);
return sys;
}

/* 文案优化系统提示词。opts: { scene, notes}。场景与母语化共用同一预设。 */
function optimizeSystem(opts) {
opts = opts || {};
var long = normScene(opts.scene) === 'long';
var sys = '你是资深推文文案优化师。用户发来一条他自己写好的 X（推特）发帖草稿，请完成：\n' +
'- 用 2~3 条要点指出主要问题（钩子是否抓人、结构、口语感、长度），直接说问题，不客套\n' +
'- 在保留原意的前提下改写成更抓人的版本，' + (long? '按长文展开、结构清楚': '280 字以内') + '，像真人随手打的口语\n' +
'- 换一个切入角度或结构的版本\n' +
'- 换一种风格的版本（更犀利或更幽默，选与内容更搭的）\n' +
'- 严格使用四个分节标记，顺序与写法一字不差：【诊断】【优化版】【备选 A】【备选 B】，每节以标记开头，节内不要再加小标题或编号\n' +
'- 不要 hashtag 堆砌，不要解释改法，不要任何前后缀\n' +
'- ' + sceneInstruction(opts.scene, 'optimize');
if (opts.notes) sys += styleBlock(opts.notes);
return sys;
}

G.XAM.prompt = {
TONES: TONES,
SCENES: SCENES,
normTone: normTone,
normScene: normScene,
toneInstruction: toneInstruction,
sceneInstruction: sceneInstruction,
styleBlock: styleBlock,
nativeSystem: nativeSystem,
optimizeSystem: optimizeSystem
};
})();
