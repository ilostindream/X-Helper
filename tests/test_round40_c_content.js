'use strict';
/* 第四十轮 C 区：content 悬浮/点击/合成事件/路由遗漏
 * 出处：商店版 0.1.26 main.js:7652-7657 onClick 拖拽后 detail>0 click
 * 不执行面板动作（键盘 detail=0 放行）；main.js:7044-7045 tip
 * focusin 保活/focusout 排关；main.js:4531/9329 window blur 收尾 +
 * studio-actions.js:137-140 picker outside；net-tap.js:798-801/
 * main.js:3627 路由只认 pathname（query-only 换页不发路由消息，
 * 锚定旧 DOM 的浮层须自收）；main.js:9502 hashchange。
 * 文章导入主流程不动（文章页 query/hash 变化不收层），
 * 媒体备份/post-markdown 不做。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const content = fs.readFileSync(path.join(__dirname, '..', 'src', 'content.js'), 'utf8');
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };
const count = (s, sub) => s.split(sub).length - 1;

/* 拖拽/拉伸松手尾随 click 抑制：四处置位（热榜拉伸/拖榜/拖面板/面板拉伸）
 * + 两处检查（rankWrap/wrap），detail>0 才吞、键盘 detail=0 放行 */
ok(count(content, 'dragClickSuppressUntil = Date.now() + 350') === 4,
  '拖拽/拉伸四处松手置抑制窗');
ok(count(content, 'e.detail > 0 && Date.now() < dragClickSuppressUntil') === 2 &&
  content.includes('拖拽/拉伸松手尾随 click 不置 pinned（键盘 detail=0 放行）') &&
  content.includes('拖拽/拉伸松手尾随 click 不执行面板动作（键盘 detail=0 放行）'),
  'rankWrap/wrap 尾随 click 抑制且键盘放行');

/* 创作菜单焦点保活/排关，合成焦点事件不保活不排关 */
ok(content.includes("writeMenuHost.addEventListener('focusin'") &&
  content.includes('合成 focusin 不保活创作菜单') &&
  content.includes("writeMenuHost.addEventListener('focusout'") &&
  content.includes('合成 focusout 不排关创作菜单') &&
  content.includes('writeMenuHover.scheduleClose()'),
  '创作菜单 focusin 保活/focusout 排关');

/* 合成 click 守卫先于副作用：微博钮 + AI 菜单两处 mk，合成事件不吞传播 */
ok(count(content, '守卫先于') === 3 &&
  content.includes('合成 click 不开微博分享弹窗（守卫先于 preventDefault/stopPropagation'),
  '微博/AI菜单合成 click 守卫前置');

/* window blur 收悬停菜单：合成 blur 不收，书签焦点在菜单内不收（防丢输入），
 * 点击打开的 AI 菜单不在此收 */
ok(content.includes("window.addEventListener('blur'") &&
  content.includes('合成 blur 不关悬停菜单') &&
  content.includes('hideWriteMenu(true);') &&
  content.includes('bkWrap.contains(bkAe)'),
  'blur 收创作/书签悬停菜单且书签输入中例外');

/* query-only 路由：跟踪值声明+三处同步+两处比较，文章页不动 */
ok(count(content, 'lastRouteSearch') === 8 &&
  content.includes('query-only 换页（搜索改词/筛选参数）不发路由消息') &&
  content.includes('if (!isArticlesRoute()) { closeRouteFloatingLayers(); scheduleScan(0); }') &&
  content.includes('后台 query-only 换页同 800ms 轮询口径收层'),
  'query-only 换页收层+重扫，文章页只更新跟踪值');

/* hash-only 跳转收层：合成不收，文章页与自家 #xam- 片段不动 */
ok(content.includes("window.addEventListener('hashchange'") &&
  content.includes('合成 hashchange 不关悬浮层') &&
  content.includes('/^#xam-/.test(location.hash'),
  'hashchange 收悬浮层且文章页/自家片段例外');

console.log('test_round40_c_content: ' + n + ' ok');
