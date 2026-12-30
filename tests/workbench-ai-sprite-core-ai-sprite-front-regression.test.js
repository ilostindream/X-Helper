'use strict';
/* 0.1.29 第四轮对齐锁定：round3 残余 + 交互接线 + 运行时健壮性。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const wb = read('src/workbench.js'), css = read('src/workbench.css');
const sprite = read('src/ai-sprite-core.js'), front = read('src/ai-sprite-front.js');
const rr = read('src/reply-review.js'), rrcss = read('src/reply-review.css');
const content = read('src/content.js');
ok(JSON.parse(read('manifest.json')).version === require('./helpers/version').EXPECTED_VERSION, '未升版');

// A1 thinker 部件动效
ok(sprite.includes('THINKING_MASCOT_SVG') && sprite.includes('class="an-head"') && sprite.includes('class="an-paw"') && sprite.includes('cx="100"'), 'thinker SVG 部件齐全');
ok(wb.includes('analysisBusy ? (Sprite.THINKING_MASCOT_SVG'), 'loading 才用 thinker');
ok(css.includes('.xwb-an-thinker svg{width:100%;height:100%;overflow:visible}'), 'thoughts 圈不裁切');

// A2 官方包轮播 mask/inert/scroll
ok(css.includes('.xwb-bm-opack-list:has(> :last-child[inert]){mask-image:linear-gradient(to right,#000 calc(100% - 16px),transparent)}'), 'opack 右渐隐');
ok(css.includes(':has(> :first-child[inert]):has(> :last-child:not([inert]))'), 'opack 左渐隐');
ok(wb.includes('function syncOpackPage') && wb.includes('data-opack-id=') && wb.includes("(tri > 0 ? ' inert' : '')"), 'opack inert 当前卡');
ok(wb.includes("closest('.xwb-bars-scroll, .xwb-bmpresetgrid, .xwb-bm-opack-list,"), 'opack 滚轮转横滚');
ok(wb.includes('members.slice(0, 4)') && wb.includes('members.slice(0, 3)'), 'opack 头像4/名字3');
ok(!wb.includes('xwb-bm-opack-desc'), 'opack 无源 desc 行撤除');

// A3 整屏 history
ok(wb.includes('histStageHtml') && wb.includes("L3('历史对话'") && wb.includes('xwb-an-history'), '整屏 history 阶段');
ok(css.includes('.xwb-an-history{scrollbar-gutter:stable;height:min(402px,calc(100dvh - 252px))'), 'history 几何自有值（scrollbar-gutter）');
ok(wb.includes("if (act === 'hist-all') { analysisHistAll = true; analysisHistOpen = false;"), 'hist-all 进阶段关菜单');

// A4 desk pack 结构
ok(wb.includes('xwb-skill-pack-wrap') && wb.includes('xwb-skill-caption'), 'desk h4 卡外+caption');
ok(css.includes('.xwb-skill-pack-wrap h4{font-size:14px;margin:0 0 7px'), 'desk h4 原版规格');

// B1 切号不继承 flat 镜像
ok(rr.includes('plainRR(savedAll.byAccount) ? (plainRR(self0 && savedAll.byAccount[self0]) ? savedAll.byAccount[self0] : {}) : savedAll'), '巡检切号空账'); // 第十七轮 C：byAccount 畸形守卫
ok(front.includes('byAccount 已存在：flat 是上一账号镜像'), '精灵切号空账');
// B2 persona/免打扰分账往返
ok(wb.includes('function spriteAcctState') && wb.includes('function spriteStateWith'), '精灵状态分账助手');
ok((wb.match(/spriteStateWith\(/g) || []).length >= 6, 'persona/muted 写同步分账');
// B3/B7 焦点
ok(wb.includes('galFocusAct') && wb.includes('rememberPortalFocus') && wb.includes('restorePortalFocus'), '灯箱/portal 焦点恢复');
ok(wb.includes('modalList[modalList.length - 1]'), 'Tab 陷阱选最上层');
// B4 Esc 分层
ok(wb.includes("e.key === 'Escape' && e.isTrusted !== false && !e.defaultPrevented"), 'exposure Esc 守卫');
ok(rr.includes('ev.stopImmediatePropagation()'), '巡检 Esc 单层');
// B5/B6
ok(wb.includes('ob-backdrop" data-act="dismiss-onboard"'), 'onboard 遮罩可关');
ok(rrcss.includes('z-index:2147483450') && !rrcss.includes('2147483646'), '巡检层级 3450');
ok(read('src/onboarding-spotlight.css').includes('2147483200'), 'spotlight 3200');
// B8 render 焦点保留
ok(wb.includes('const focusAct = ae && body.contains(ae)'), 'render 保留按钮焦点');

// C1 代际守卫
ok(wb.includes('studioLib.activeCard !== cardAtStart') && wb.includes('activeCard !== cmpCard') && wb.includes('activeCard !== conCard'), '文章/对比/对照切卡丢弃旧响应');
ok(wb.includes('materialNow !== material'), '素材改动转提案');
// C2 aiCast 超时
ok(wb.includes('setTimeout(() => aiFinish(false, \'\'), 90000)'), 'aiCast 90s 超时解锁');
// C3 分析话题捕获
ok(wb.includes('const topicAtStart = analysisTopic'), '分析话题代际捕获');
// C4 对标 owner
ok((wb.match(/ownerAtStart/g) || []).length >= 4, '对标拉取 owner 守卫');
// C5/C6/C7
ok(wb.includes("copyTextShared(txt).then((ok) => showFlash(ok ? t('已复制')"), 'article-copy 异步失败分支（第十六轮 C 统一复制通道）');
ok(wb.includes('window.__xamWbVoiceBound'), 'voice 全局监听只绑一次');
ok(content.includes("renderToast(t('上一份草稿还在插入中，请稍 1~2 秒再试'));\n      if (cb) cb(false);"), 'insertReply 拦截回调');

console.log(n + ' passed, 0 failed');
