/* 第十一轮 A区：素材链接配图接线（商店版 0.1.26 view.js:3199-3284
 * renderMediaTools/renderPhotoRail/renderDraftMedia、main.js:2462-2628
 * readDraftPhoto/findDraftPhotos/draftMediaAction、styles.js:3356-3380/
 * 3569-3651）。上轮 core 已备 draft-photo-core，本轮接 UI：创作台文章
 * 草稿 cp-media 区 + findDraftPhotos 服务暴露。生图分支按禁令不接。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const R = path.join(__dirname, '..');
const wb = fs.readFileSync(path.join(R, 'src/workbench.js'), 'utf8');
const css = fs.readFileSync(path.join(R, 'src/workbench.css'), 'utf8');
const has = (s, k) => assert.ok(s.includes(k), k);
// core 接线：parseMaterialLinks/materialPhotos/imageOptions/changeDraftPhoto
has(wb, 'core.parseMaterialLinks(result.ok ? result.text : \'\')');
has(wb, 'core.materialPhotos(source, graph)');
has(wb, 'core.imageOptions(mapped, grokQuota, 0, Date.now())');
has(wb, "aiProvider: engine === 'grok' ? 'x-grok' : 'custom'");
has(wb, 'core.changeDraftPhoto(media, action, Number(value))');
has(wb, 'core.selectedDraftPhotos(media)');
has(wb, 'core.nextDraftPhotoName(ext)');
// find 流程：原版 prompt/格式行/截断 2300/上限 3/splice 头插/去重
has(wb, '搜索 X 上与稿件最相关的 3 条公开原帖');
has(wb, "wrapUntrusted('DRAFT', String(text || '').slice(0, 2300))"); // S3-12 找图稿件定界
has(wb, 'if (!current() || added === 3) break;');
has(wb, 'media.photos.splice(added++, 0,');
has(wb, 'const seen = new Set(media.photos.map((p) => p.remote));');
// Grok searchX 直达（grok-client 已支持，ai-brain 未透传）
has(wb, "window.postMessage({ source: 'xam:grok-req', id, nonce: gn, prompt: String(prompt || ''), temporaryChat: true, searchX: true }, location.origin)"); // round5 Grok nonce
has(wb, "ev.data.source === 'xam:grok-progress'");
has(wb, ', 90000); };');
// readDraftPhoto 原版数值：6500ms/9MB/jpeg|png|webp/decode
has(wb, "signal: AbortSignal.timeout(6500)");
has(wb, "Number(response.headers.get('content-length')) > 9000000");
has(wb, '/^image\\/(jpeg|png|webp)$/.test(blob.type)');
has(wb, 'await img.decode();');
// 失败分型文案原样（main.js:2505-2512）
has(wb, '图片暂时无法加载，请稍后重试。');
has(wb, '这些图片已在候选中。');
has(wb, '没找到相关图片，试试换个关键词。');
has(wb, '先写点内容再试。');
has(wb, '一条 X 帖子最多附 ');
// UI 结构：cp-media/cp-magic-tool seek/cp-spell seek/cp-choices 轨/已选行
has(wb, "renderArticleMedia()");
has(wb, 'class="cp-media-tools"');
has(wb, 'class="cp-magic-tool seek"');
has(wb, '找图片素材');
has(wb, '在 X 原帖中查找相关图片');
has(wb, 'class="cp-spell seek" role="status"');
has(wb, '正在找图…');
has(wb, 'class="cp-gallery cp-choices"');
has(wb, 'class="cp-candidate"');
has(wb, 'class="cp-photo-pick" data-act="media-select"');
has(wb, 'class="cp-photo-actions"');
has(wb, '查看原帖 ↗');
has(wb, '取消全选');
has(wb, 'class="cp-image-limit" role="status"');
has(wb, 'Grok 额度不足，可等待额度重置。');
// dispatch 原版 data-act 名 + 灯箱/hover choices 分支
has(wb, "else if (a === 'media-find') draftMediaAction('find');");
has(wb, "else if (a === 'media-select') draftMediaAction('select', v);");
has(wb, "else if (a === 'media-clear') draftMediaAction('clear');");
has(wb, "else if (a === 'media-remove') draftMediaAction('remove', v);");
has(wb, "else if (a === 'media-preview') openArticleMediaGallery(v);");
has(wb, "closest(GALLERY_TILE_SEL)"); has(wb, "'.xwb-rowmedia, .xwb-topic-gallery-item, .cp-candidate .cp-gallery-item'");
// 服务暴露供写作面板区复用 + 切卡清候选 revoke
has(wb, 'G.XAM.workbench.findDraftPhotos =');
has(wb, 'clearArticleMedia(); // 切卡清配图候选');
// 生图不接：无 media-grok/media-generate 入口
assert.ok(!wb.includes("data-act=\"media-grok\""), 'Grok 生图入口不接');
assert.ok(!wb.includes("data-act=\"media-generate\""), 'Pro 生图入口不接');
// CSS 自有数值
has(css, '.xwb-root .cp-media{font-size:12.5px;color:var(--mute);margin-bottom:9px}');
has(css, '.xwb-root .cp-media .seek{--ink:#1265a2;--tint:#eaf6ff;--glow:#48b3ff}');
has(css, 'html[data-xam-theme="dark"] .xwb-root .cp-media .seek{--ink:#91d3ff;--tint:#182e41}');
has(css, 'height:56px;border-radius:var(--xh-radius-panel)');
has(css, '.xwb-root .cp-spell-scene{position:relative;width:116px;height:56px;flex:none}');
has(css, 'animation:xp-spirit-seek 3s ease-in-out infinite');
has(css, '@keyframes xp-spirit-seek{0%,100%{transform:translate(-30px,2px) rotate(-18deg)}');
has(css, '.xwb-root .cp-choices .cp-rail:has(> :nth-child(4)){--photo-peek:32px}');
has(css, 'flex:0 0 calc((100% - 18px - var(--photo-peek,0px))/3)');
has(css, '.xwb-root .cp-photo-pick{position:absolute;top:6px;right:6px;width:23px;height:23px');
has(css, '.xwb-root .cp-candidate:has([aria-pressed=true]) .cp-gallery-item{outline:2px solid var(--blue);outline-offset:-2px}');
has(css, '.xwb-root .cp-choices .cp-spell-scene{transform:scale(.78);margin:-5px 0}');
// 比例条去灰保留
has(css, '.xwb-rbar-track{position:relative;height:18px;background:transparent');
console.log('round11 A ok');
