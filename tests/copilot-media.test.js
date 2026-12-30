/* 第十二轮 A区：配图 copilot 面板入口接线（商店版 0.1.26 view.js:
 * 3197-3284 renderMediaTools/renderPhotoRail/renderDraftMedia、
 * 5532 foot-stack data-media-slot、main.js:2515-2628 draftMediaAction
 * find 分支、5418-5443 selectCopilotDraft、2452 clearDraftMedia）。
 * 服务复用创作台 G.XAM.workbench.findDraftPhotos（第十一轮 A 区暴露），
 * 生图 grok/generate/paint 按禁令不接。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const R = path.join(__dirname, '..');
const front = fs.readFileSync(path.join(R, 'src/ai-sprite-front.js'), 'utf8');
const css = fs.readFileSync(path.join(R, 'src/ai-sprite-front.css'), 'utf8');
const has = (s, k) => assert.ok(s.includes(k), k);

// 位置：原版 foot-stack 内 data-media-slot 在 foot-pri 上方，rail 不再在 xf-main
has(front, "'<div data-media-slot><div id=\"xfPhotoRail\" hidden></div></div>' +");
assert.ok(front.indexOf('data-media-slot') < front.indexOf('xf-foot-pri'), 'media slot 在填入/发布上方');
assert.ok(!front.includes('xf-main"><div id="xfPhotoRail"'), 'rail 已移出 xf-main');
// 门控：非回复/非生成/已有草稿 + Grok 引擎 + 服务就绪（renderDraftMedia）
has(front, "const showTools = !isReplyMediaMode() && opts.grok && !!mediaFindService();");
has(front, 'if (busy || !drafts.length || (!photos.length && !showTools && !media.busy))');
has(front, "aiProvider: engine === 'grok' ? 'x-grok' : 'custom'");
has(front, 'core.imageOptions(mapped, aiBarQuota, 0, Date.now())');
has(front, "return W && typeof W.findDraftPhotos === 'function' ? W.findDraftPhotos : null;");
// 入口 UI：cp-magic-tool seek/找图片素材/Grok/title 原样，busy cp-spell seek
has(front, "'<div class=\"cp-media-tools\"><button type=\"button\" class=\"cp-magic-tool seek\" title=\"'");
has(front, '在 X 原帖中查找相关图片');
has(front, '找图片素材');
has(front, 'data-act="media-find"');
has(front, "'<div class=\"cp-spell seek\" role=\"status\"><span class=\"cp-spell-scene\"");
has(front, '正在找图…');
has(front, "'<section class=\"cp-media\">' + rail +");
has(front, 'class="cp-image-limit" role="status"');
has(front, 'Grok 额度不足，可等待额度重置。');
// find 动作：守卫/空稿/busy/current 守卫/失败文案/完成滚动（main.js:2515-2628）
has(front, 'if (media.busy || busy || publishing || isReplyMediaMode()) return;');
has(front, "media.note = L3('先写点内容再试。'");
has(front, "media.busy = 'find';");
has(front, 'await svc(text, media, () => media._findSeq === token &&');
has(front, 'draftMediaList[idx] === media &&');
has(front, "media.note = L3('暂时无法查找，请稍后重试。'");
has(front, "el.scrollIntoView({ block: 'nearest' })");
// per-idx 分账 + 切稿换槽 + 清理时机（cp.media[idx]/selectCopilotDraft/clearDraftMedia）
has(front, 'let draftMediaList = [];');
has(front, 'draftMediaList[draftIndex] = { photos: sourcePhotoSeed()');
has(front, 'renderPhotoRail(); // 原版 selectCopilotDraft');
has(front, 'resetDraftMedia(); // 原版 generateCopilotDraft clearDraftMedia');
has(front, 'if (hasNewCtx) resetDraftMedia(); // 原版 openCopilotForSource clearDraftMedia');
has(front, "String(ph.url || '').indexOf('blob:') === 0");
// found 照片形状 {file,url:blob,remote,source:{url,summary}} 适配 rail/灯箱/已选行
has(front, 'const postUrl = p.sourceUrl || (p.source && p.source.url) || \'\';');
has(front, 'String(p.remote || p.url || \'\')');
has(front, 'const lastPost = srcSafeUrl(last && (last.sourceUrl || (last.source && last.source.url)));'); // 第九轮 A：href 只认 https
has(front, '(media.busy ? \' disabled\' : \'\')');
// 生图不接：无 media-grok/media-generate 入口、无 paint 工具
assert.ok(!front.includes('data-act="media-grok"'), 'Grok 生图入口不接');
assert.ok(!front.includes('data-act="media-generate"'), 'Pro 生图入口不接');
assert.ok(!front.includes('cp-magic-tool paint'), 'paint 工具不渲染');
// CSS 数值照 styles.js:3569-3651，作用域 .xf-panel
has(css, '.xf-panel .cp-media{font-size:12px;color:var(--mute);margin-bottom:8px}');
has(css, '.xf-panel .cp-media .seek{--ink:#1265a2;--tint:#eaf6ff;--glow:#48b3ff}');
has(css, 'html[data-xam-theme="dark"] .xf-panel .cp-media .seek{--ink:#91d3ff;--tint:#182e41}');
has(css, 'height:54px;border-radius:16px');
has(css, '.xf-panel .cp-spirit{width:42px;height:42px');
has(css, '.xf-panel .cp-spell-scene{position:relative;width:112px;height:54px;flex:none}');
has(css, 'animation:xp-spirit-seek 3s ease-in-out infinite');
has(css, '@keyframes xp-spirit-seek{0%,100%{transform:translate(-30px,2px) rotate(-18deg)}');
has(css, '.xf-panel .cp-choices .cp-rail:has(> :nth-child(4)){--photo-peek:32px}');
has(css, '.xf-panel .cp-choices .cp-spell{flex:0 0 calc((100% - 16px - var(--photo-peek,0px))/3)');
has(css, '.xf-panel .cp-choices .cp-spell-scene{transform:scale(.78);margin:-5px 0}');
has(css, '.xf-foot-pri:has(.xf-btn-pri[hidden]){grid-template-columns:1fr}');
console.log('round12 A ok');
