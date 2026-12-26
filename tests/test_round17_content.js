'use strict';
/* 第十七轮 C 区：content/悬浮/点击/路由/菜单/拖拽遗漏对原版（商店版 0.1.26 出处见各注释） */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const content = read('content.js');
const fl = read('follower-lens.js');
const arc = read('archive-collect.js');
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

// AI 菜单 toggle：studio-actions.js:99-107 togglePicker + 137-140 outside 同查 trigger
ok(content.includes("!(aiMenuBtn && aiMenuBtn.contains && aiMenuBtn.contains(e.target))"), 'aiDocDown 豁免触发钮');
ok(content.includes('if (aiMenuEl && aiMenuBtn === btnEl)'), 'AI 菜单同钮 toggle 关');
ok(content.includes("btn.setAttribute('aria-controls', m.id)"), 'AI 菜单 aria-controls');
ok(content.includes("aiMenuBtn.removeAttribute('aria-controls')"), '关菜单清 aria-controls');
ok(content.includes("btn.setAttribute('aria-haspopup', 'menu'); // 商店版 studio-actions.js picker trigger"), 'AI 钮初始 aria-haspopup');
// 窄窗宽 studio-actions.js:121 width min(...,vw-16)
ok((content.match(/width:min\(216px,calc\(100vw - 16px\)\)/g) || []).length === 2, 'AI/选题菜单窄窗宽');
// 方向键焦点滚入视 studio-actions.js:98
ok((content.match(/scrollIntoView\(\{ block: 'nearest' \}\)/g) || []).length >= 2, 'AI/bk 方向键 scrollIntoView nearest');

// Esc 回焦：studio-actions.js:90 closePicker(true) / main.js:7047 tip Esc
ok(content.includes('const bkAnchorEl = bkAnchor, bkTweetId = bkTweet;'), 'bk Esc 回焦锚点'); // 第三十五轮 B：回焦前核对本体 id
ok(content.includes('const wmFocused = document.activeElement === writeMenuHost;'), 'writeMenu Esc 焦点内回焦');

// 热榜设置 picker 口径：aria-expanded/开聚焦/Esc 回焦⚙
ok(content.includes('function hideRankSettings(refocus)'), 'rank 设置 refocus 参数');
ok(content.includes('hideRankSettings(true); return; }'), 'rank 设置 Esc 回焦');
ok(content.includes("sb.setAttribute('aria-expanded', 'true')"), 'rank⚙ aria-expanded 开');
ok(content.includes("rankSetEl.querySelector('[data-setact=\"close\"]')"), 'rank 设置开聚焦✕');
// 面板折叠 aria-expanded
ok(content.includes("btn.setAttribute('aria-expanded', String(!state.ui.collapsed))"), '面板 toggle aria-expanded');

// 拖拽/拉伸：main.js:4505 pointerId 校验 + 9329 blur finish 口径（buttons=0 收尾）
ok(content.includes('id: e.pointerId, // 商店版 main.js:4505 拖拽 move/up 校验 pointerId'), 'rank 拉伸存 pointerId');
ok(content.includes('if (!st || e.pointerId !== st.id) return; // 第二指 move 不抢拉伸'), 'rank 拉伸 move 校验');
ok((content.match(/e\.buttons === 0/g) || []).length >= 4, '拖拽/拉伸 buttons=0 收尾 x4');
ok(content.includes('placeRank(clampRankX(st.rect.right - w)'), 'rank l 拉伸左缘停 right-w');
ok(content.includes('const nl = clampX(stR.rect.right - wd)'), '面板 l 拉伸左缘停 right-wd');
ok(content.includes("st.dir === 'l' ? st.rect.right - 8 : 560"), 'rank l 拉伸上限固定边到屏边');

// reduced-motion 滚动 main.js:4214/5757
ok(content.includes("const scrollBehavior = () =>"), 'scrollBehavior helper');
ok(!content.includes("behavior: 'smooth'"), '无硬编码 smooth 滚动');
ok(content.includes('@media (prefers-reduced-motion:reduce){.xam-rank-link circle.st{animation:none}}'), '连线脉冲 reduced-motion');

// 路由收浮层 main.js:3643-3647 / 3759
ok(content.includes('if (regenBarEl) { regenBarEl.remove(); regenBarEl = null; }') && content.includes('if (ideaCardEl) { ideaCardEl.remove(); ideaCardEl = null; }') && content.includes('if (cfBarEl)'), '路由收 regen 条 + 选题/优化卡 + cfBar（29轮）');

// 徽章 click toggle main.js:9909-9918 vel 徽章
ok(content.includes("badge.addEventListener('click', badgeToggle)"), '今发徽章 click toggle');
ok(content.includes("el.setAttribute('aria-label', flat)"), '今发徽章 aria-label');
ok(fl.includes("wrap.addEventListener('click', badgeToggle)"), '粉丝徽章 click toggle');
ok(fl.includes("wrap.setAttribute('role', 'button')"), '粉丝徽章 role=button');

// render 焦点保留 main.js:4559
ok(content.includes('listEl.__xamSig !== listHtml'), '面板 render 签名守卫');
ok(content.includes('const rankFocusId ='), '热榜 render 焦点恢复');
ok(content.includes('cfBarEl.__xamSig !== html'), 'cfBar 签名守卫');
ok(content.includes('aria-expanded="\' + String(!!cfBarOpen)'), 'cfBar toggle aria-expanded');

// AI 卡片 dialog/Esc/关闭钮 main.js:7564
ok((content.match(/c\.setAttribute\('role', 'dialog'\)/g) || []).length === 3, '三卡 role=dialog');
ok(!content.includes("hd.querySelector('i')"), '卡片关闭不再是 <i>');
ok(content.includes("close.setAttribute('aria-label', L3('关闭', 'Close', '閉じる'))"), 'regen 关闭钮 aria-label');

// 归档收集路由/用户中断 main.js:3643 + 5746
ok(arc.includes("e.data.source !== '__XAM_ROUTE__'"), '归档路由停');
ok(arc.includes("stopArcCollect('route')"), '归档 route reason');
ok(arc.includes("stopArcCollect('user')"), '归档用户滚动让路');

console.log('round17 content: ' + n + ' passed, 0 failed');
