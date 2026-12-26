/* 来源原帖富卡片对齐商店版 0.1.22 回归（Stone 拍板先做） */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const front = read('src/ai-sprite-front.js');
const css = read('src/ai-sprite-front.css');
const wb = read('src/workbench.js');
const content = read('src/content.js');
const i18n = require('./helpers/i18n.js').virtualSource();

// 三种形态：借势写 compact 富卡 / 引用原帖卡 / 回复 rail（原版 view.js:4012/3965/5292）
ok(front.includes('function richSourceCard(src)') && front.includes('xf-src-card xf-src-compact'), '借势写 compact 富卡');
ok(front.includes('function quotedOriginCard(src)') && !front.includes('xf-q-tag is-origin'), '引用原帖卡（0.1.46 去标签）');
ok(front.includes('function replyRailHtml(src)') && front.includes('xf-src-with-parent') && front.includes('xf-src-dot on'), '回复父帖 rail');
ok(front.includes("activeTask === 'reply'") && front.includes('isQuoteMode()') && front.includes('hasRichSource(src)'), '形态分发');
ok(front.includes('id="xfSourceCard"') && front.includes('function syncSourceCard(fallbackText)'), '来源卡容器与同步');
ok(!front.includes("srcTxt.textContent = st"), '单行预览已替换');

// 富卡字段：头像/昵称/handle/认证/时间/长文/原帖链接/展开阈值（原版 compact 60字3行）
ok(front.includes('xf-src-ava') && front.includes('xf-src-name') && front.includes('xf-src-handle'), '作者行');
ok(front.includes('SRC_VERIFIED_SVG') && front.includes('s.verified || s.authorVerified'), '认证徽章缺字段不显');
ok(front.includes("fmtAgo(s.createdAt)") && front.includes("t('原帖 ↗')") && front.includes("t('长文')"), '时间/原帖/长文徽章');
ok(front.includes('srcExpandBtn(text, 60, 3)') && front.includes('srcExpandBtn(text, 95, 4)'), '展开阈值 compact60/引用95');
ok(front.includes('data-xf-src-expand') && front.includes('srcExpanded = !srcExpanded'), '展开收起交互');
ok(front.includes("t('已识别引用原帖，点击「生成引用贴」即可开始')"), '引用卡空态原文');

// 媒体：画廊/视频标记/时长/GIF/图文帖（原版 renderMediaBlock:3913）
ok(front.includes('xf-gallery-item') && front.includes('xf-play-btn sm') && front.includes('xf-media-badge sm'), '媒体画廊与视频标记');
ok(front.includes("m.type === 'gif' ? 'GIF'") && front.includes("t('图文帖')") && front.includes('function srcFmtDur'), 'GIF/时长/图文帖');
ok(front.includes('srcQuotedHtml(s.quoted)') && front.includes("t('引用')"), '内嵌引用卡');

// 互动数与刷新钮（任务规格补项，缺字段不造假）
ok(front.includes('function srcStatsHtml') && front.includes("t('曝光')") && front.includes("t('收藏')"), '互动数行');
ok(front.includes('xf-source-refresh') && front.includes('只重渲染富卡'), '刷新钮不清来源');

// 数据补齐：热点入口与信息流入口
ok(wb.includes('authorAvatar: tw.avatar') && wb.includes('mediaItems: tw.thumb') && wb.includes('likes: tw.likes'), '热点来源字段补齐');
ok(content.includes('profile_images') && content.includes('icon-verified') && content.includes("countOf('like')"), '信息流 DOM 字段补齐');
ok(content.includes('authorName: s.authorName, authorAvatar: s.authorAvatar'), 'threadContext 父帖字段');

// CSS 数值照搬商店版 styles.js:3032-3260
ok(css.includes('.xf-src-card.xf-src-compact{padding:8px 9px;border-radius:10px}'), 'compact 卡尺寸');
ok(css.includes('.xf-src-card.xf-src-compact .xf-src-ava{width:18px;height:18px}'), 'compact 头像18');
ok(css.includes('.xf-src-card.xf-src-compact .xf-src-body-text{font-size:11.5px;line-height:1.44;-webkit-line-clamp:3}'), 'compact 正文');
ok(css.includes('.xf-q-origin-txt{font-size:11.5px;line-height:1.45') && css.includes('-webkit-line-clamp:4'), '引用卡正文4行');
ok(css.includes('.xf-src-rail{width:8px') && css.includes('.xf-src-dot.on{background:var(--xf-blue)'), 'rail 数值');
ok(css.includes('.xf-gallery-item{display:block;position:relative;flex:0 0 min(80px,29%);aspect-ratio:3/4'), '画廊格数值');
ok(!css.includes('.xf-q-tag.is-origin') && css.includes('.xf-src-art-badge{flex:none;white-space:nowrap;'), '0.1.46 引用卡去标签/长文徽标不换行');

// 三语
ok(i18n.includes('"引用原帖": "Quoted Post"') && i18n.includes('"引用原帖": "引用元の投稿"'), '引用原帖三语');
ok(i18n.includes('"原帖 ↗": "Post ↗"') && i18n.includes('"图文帖": "Image post"'), '原帖/图文帖三语');

console.log('结果: ' + n + ' 通过, 0 失败');
