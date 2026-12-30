'use strict';
/* 第二十五轮 C 区：content/注入/悬浮/路由
 * 出处：商店版 0.1.26 page/net-tap.js:11 ALLOWED_X_HOSTS、:137-148
 * parseXUrl、:531-532 captureAuthFromHeaders、:627 FavoriteTweet 模板
 * host 门、:721-724 XHR authorization 缓存；content/main.js:3710-3727
 * isDark、:7093-7097 showTip 同触发器早退。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
const inj = read('inject.js');
const tip = read('tooltip-core.js');
let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

/* ---- inject host 白名单（行为） ---- */
const hostSrc = inj.slice(inj.indexOf('const API_RE'), inj.indexOf('const MAX_DEPTH'));
const worth = new Function('location', hostSrc + '; return worth;')({ origin: 'https://x.com' });
ok(worth('/i/api/graphql/abc/HomeTimeline') === true, '相对 X graphql 放行');
ok(worth('https://api.x.com/graphql/abc/HomeTimeline') === true, 'api.x.com 放行');
ok(worth('https://mobile.twitter.com/i/api/graphql/abc/HomeTimeline') === true, 'twitter 子域放行');
ok(worth('https://evil.example/i/api/graphql/abc/HomeTimeline') === false, '第三方同路径拦截');
ok(worth('https://x.com.evil.example/i/api/graphql/abc/HomeTimeline') === false, '后缀伪装拦截');
ok(worth('https://evilx.com/i/api/graphql/abc/HomeTimeline') === false, '近似域拦截');
ok(worth('/i/api/1.1/badge_count.json') === false, 'SKIP_RE 仍生效');
ok(worth('') === false && worth(null) === false, '空 URL 不放行');

/* ---- FavoriteTweet 模板 host 门（结构） ---- */
ok(inj.includes('const u = parseXUrl(url);\n      if (!u) return;'), 'captureFavoriteTweetOp host 门');
ok(inj.includes('const u = parseXUrl(name);'), 'findResourceFavoriteTweetOp host 门');
ok(!inj.includes("const u = new URL(String(url), location.origin);\n      const qm"), '旧无门解析已除');

/* ---- mutAuth 接线（行为：抽 mutAuth+mutObserve 头） ---- */
ok(inj.includes('mutAuth(init && init.headers ? init.headers : init);'), 'headers 本体直传 mutAuth');
ok(!inj.includes('mutAuth(init && init.headers);'), '旧 .headers 误取已除');
ok(inj.includes("String(name || '').toLowerCase() === 'authorization' && value && worth(this.__xamUrl)"),
  'XHR setRequestHeader authorization 缓存带 host 门');
const authSrc = inj.slice(inj.indexOf('function mutAuth(h)'), inj.indexOf('function mutObserve'));
let mutBearer = null;
const mutAuth = new Function('setBearer', authSrc.replace('mutBearer = v', 'setBearer(v)') + '; return mutAuth;')((v) => { mutBearer = v; });
mutAuth({ authorization: 'Bearer AAAA' });
ok(mutBearer === 'Bearer AAAA', 'plain object headers 抓到 bearer');
mutAuth([['Authorization', 'Bearer BBBB']]);
ok(mutBearer === 'Bearer BBBB', 'array headers 抓到 bearer');
mutAuth({ authorization: 'Basic xxxx' });
ok(mutBearer === 'Bearer BBBB', '非 Bearer 不覆盖');

/* ---- tooltip theme 对齐 isDark（结构） ---- */
ok(tip.includes("if (!document.getElementById('placeholder'))"), 'theme placeholder 守卫');
ok(tip.includes('(m[4] != null && Number(m[4]) <= 0)'), 'theme alpha 守卫');
ok(tip.includes('0.299 * +m[1] + 0.587 * +m[2] + 0.114 * +m[3]'), 'theme 亮度权重原版');
ok(tip.includes("if (cs === 'dark') return 'dark';"), 'theme colorScheme 兜底');
ok(!tip.includes("backgroundColor.match(/\\d+/g)"), '旧裸数字 match 已除');

/* ---- tooltip 同锚点同内容早退 ---- */
ok(tip.includes("const alreadyShown = anchor === a && tip.style.display !== 'none' && tip.__xamHtml === html;") && tip.includes('if (alreadyShown) return;'),
  'showTip 同触发器早退（内容变仍刷新）');

console.log('round25_c_content: ' + n + ' assertions passed');
