/* 第十三轮 D：多账号切换与 SPA 路由面板存续（headless 真加载实证后锁定）
 * 实证问题：① communities/grok 等保留段误判 profile，关主页生效范围连带藏；
 * ② 手动 selfHandle 在导航重渲染瞬间覆盖已识别账号串号；
 * ③ 面板宿主被页面摘掉后永不恢复；④ 热点「返回位置」跨 SPA 路由残留；
 * ⑤ storage 回调晚于 detectSelf 时存量旧账号覆盖当前账号。 */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
function ok(cond, name) { if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); } }
const content = fs.readFileSync('src/content.js', 'utf8');

// 1. 页面类型分类行为实测：真跑 rankPageType（抽函数+RESERVED，stub location）
{
  const vm = require('vm');
  const resPaths = /const RESERVED_X_PATHS = new Set\(\[[\s\S]*?\]\);/.exec(content);
  const res = /const RESERVED = \{\};[\s\S]*?RESERVED\.hashtag = 1;/.exec(content);
  const fn = /let rankLastRealType = 'home';[\s\S]*?\n  \}\n  function rankScopeOn/.exec(content);
  ok(!!resPaths && !!res && !!fn, '分类: RESERVED 与 rankPageType 可抽取');
  const ctx = { location: { pathname: '/home' }, console };
  ctx.isArticlesRoute = () => /^\/(compose\/articles|articles)(\/|$)/.test(ctx.location.pathname);
  vm.createContext(ctx);
  vm.runInContext(resPaths[0] + '\n' + res[0] + '\n' + fn[0].replace(/\n  function rankScopeOn$/, '') +
    '\nglobalThis.__t = rankPageType;', ctx);
  const t = (p) => { ctx.location.pathname = p; return ctx.__t(); };
  ok(t('/home') === 'home' && t('/explore') === 'home' && t('/') === 'home', '分类: 首页/推荐流 home');
  ok(t('/search') === 'list' && t('/i/bookmarks') === 'list' && t('/i/lists/123') === 'list', '分类: 搜索/书签/列表 list');
  ok(t('/bob') === 'profile' && t('/bob/with_replies') === 'profile' && t('/bob/lists') === 'profile', '分类: 真主页 profile');
  ok(t('/bob/status/123') === 'detail' && t('/bob/status/123/photo/1') === 'detail', '分类: 推文详情 detail');
  ok(t('/notifications') === null && t('/settings/profile') === null && t('/messages') === null, '分类: 通知/设置/私信无类型');
  ok(t('/communities') === null && t('/grok') === null && t('/jobs') === null &&
     t('/bookmarks') === null && t('/lists') === null && t('/chat') === null &&
     t('/premium') === null && t('/verified') === null,
     '分类: 保留段无类型不误判 profile（第十三轮 D）');
  ok(t('/compose/articles') === null && t('/articles') === null, '分类: 文章页无类型退场');
  // 浮层路由沿用底层真实类型；无类型页上的浮层不沿用更早页面
  t('/bob'); ok(t('/compose/post') === 'profile', '分类: 主页上发帖浮层沿用 profile');
  t('/home'); ok(t('/i/web/status/123') === 'home', '分类: 首页详情浮层沿用 home');
  t('/communities'); ok(t('/compose/post') === null, '分类: 无类型页浮层不沿用旧页类型');
  t('/notifications'); ok(t('/compose/post') === null, '分类: 通知页浮层不沿用旧页类型');
  ok(content.includes('if (RESERVED[seg0]) { rankLastRealType = null; return null; }'), '分类: 保留段判定接线');
}

// 2. 切号不串号
ok(content.includes('let selfFromManual = false;'), '切号: 手动兜底来源标记');
ok(content.includes('if (!h && (!state.self || selfFromManual)) h = (S.selfHandle || \'\').toLowerCase();'),
   '切号: DOM 已识别后手动值不覆盖（导航重渲染不串号）');
ok(content.includes('selfFromManual = !domH;'), '切号: 识别来源随账号更新');
ok(content.includes('if (domH && domH.toLowerCase() === (state.self || \'\').toLowerCase()) selfFromManual = false;'),
   '切号: DOM 确认同账号后来源转 DOM');
ok(!content.includes("if (!h) h = (S.selfHandle || '').toLowerCase();"), '切号: 无条件退手动值旧写法已删');
ok(content.includes('if (!state.self) { state.self = (typeof d.self === \'string\''), // 第十七轮 C：盘上 self 合法 handle 才认
   '切号: storage 晚到不覆盖已识别当前账号');
ok(content.includes('rankSavedScrollY = null;') && content.includes('bkSyncOwner();') && content.includes('rankBackVisible(false);\n      scheduleRank(true);'), // 第三十三轮 C 切号另清书签分账
   '切号: 清旧账号返回位置并立即重采热点');

// 3. SPA 路由面板存续
ok(content.includes("if (host && !host.isConnected && document.documentElement && !document.getElementById('xam-host'))"),
   '路由: 面板宿主被摘后巡检重挂原宿主');
ok(content.includes("if (rankHost && !rankHost.isConnected && document.documentElement && !document.getElementById('xam-rank-host'))"),
   '路由: 热点宿主被摘后巡检重挂');
ok(content.includes("if (document.getElementById('xam-host')) return;"), '路由: 重复注入不建第二个面板');
ok(content.includes("if (document.getElementById('xam-rank-host')) return;"), '路由: 重复注入不建第二个热点宿主');
ok(content.includes('rankSavedScrollY = null;\n    rankBackVisible(false);'),
   '路由: 换页清「返回位置」不滚旧坐标');
ok(content.includes('if (window.__xamContent) return;'), '路由: 同 world 重复注入守卫保留');

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
