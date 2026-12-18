'use strict';
/* gapfill62：曲线悬浮当日排行数据源修复 + 创作台写前合并防丢 */
const fs = require('fs'); const assert = require('assert');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
const css = fs.readFileSync('src/workbench.css', 'utf8');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
// 排行数据源：不再把 authors[].post 的 ID 数组当帖子对象
ok(wb.includes('myPosts = mergedMyPosts();'), 'myPosts 走合并源');
ok(!wb.includes("const mine = (meKey && authors[meKey] && authors[meKey].post)"), '旧 ID 数组赋值已去');
const at = wb.indexOf('function mergedMyPosts');
const seg = wb.slice(at, at + 1400);
ok(seg.includes('contentSync.posts') && seg.includes('archiveHitPosts()'), '内容库+归档合并');
ok(seg.includes('syncHandle === me'), '内容库 handle 校验');
ok(seg.includes('byId.set(String(p.id)'), '按 id 去重');
// postsOfDay 按设置时区归日
const pd = wb.slice(wb.indexOf('function postsOfDay'), wb.indexOf('function postsOfDay') + 700);
ok(pd.includes('EX.keyOf(ts, tzOffsetMin) === dayKey'), '设置时区归日');
ok(!pd.includes('getFullYear'), '本地时区拼日已去');
// 内容同步落库触发刷新
ok(wb.includes("const keys = [EARN_KEY, EARN_META, DATA_KEY, POST_ARCHIVE_KEY, 'xam_earnings_content_v1'];"), '监听内容键');
// 重绘不打掉悬浮（HTML 未变不 hideTip）
ok(wb.includes("if (html !== lastBodyHtml) { hideSpiritMenu(); hideTip();"), '仅 HTML 变化藏浮层');
// 热区居中对位
ok(css.includes('.xwb-chart-hit{position:absolute;top:0;bottom:0;transform:translateX(-50%)'), '热区 translateX 居中');
// 创作台写前合并
const ps = wb.slice(wb.indexOf('function persistStudio'), wb.indexOf('function persistStudio') + 1600);
ok(ps.includes('chrome.storage.local.get([STUDIO_KEY]'), '写前回读');
ok(ps.includes('C.mergeStudioDisk(local, r && r[STUDIO_KEY], studioSnapIds)'), '快照尊重删除（第六轮 B 区抽 core mergeStudioDisk，per-card 合并）');
ok(ps.includes('chrome.runtime.lastError'), '保存失败透出');
ok(wb.includes('studioSnapIds = studioIdSets(studioLib)'), '加载时记快照');
// 日文赛道名走 t()
ok(wb.includes('label: t(tr.zh)'), '赛道名三语');
console.log('gapfill62 ok', n);
