'use strict';
/* 第三十三轮 C：书签/收藏（书签文件夹菜单）换角度深挖回归。
 * 探针实证的真实问题：
 * 1) 文件夹全删的真空列表被当抖动保留旧缓存永不清除；畸形响应又被当
 *    「不在任何文件夹」缓存 30 秒；
 * 2) 缓存无 owner：切号后展示/误写上一账号文件夹，contains 不分账号；
 *    缓存读回不 trim/去重，迟到回调覆盖更新的内存列表；
 * 3) 长 id 截 64 后同键双入列、contains 对不上被丢；name slice 劈代理对；
 * 4) folderId 拼选择器（含引号/方括号抛错）；contains 回读期间不占 busy
 *    可并发写，隐藏菜单清 busy 解锁在途写；关功能后在途流程复活菜单；
 * 5) 新建同名照样 create+pop 认旧文件夹报已新建，服务端归一名认不出
 *    报未找到、重试建重复；虚拟列表回收后误点新推文原生收藏钮；
 * 6) 错误态死输入框可聚焦、空名文件夹空白项、矮视口新建框被裁、
 *    retry-after HTTP-date 被忽略、失败标记整会话不失效。
 * 无新文案（复用既有三语串），三语无变更。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const pending = [];
function t(name, fn) {
  const r = (() => { try { return fn(); } catch (e) { return Promise.reject(e); } })();
  pending.push(Promise.resolve(r).then(
    () => { pass++; console.log('  ✓ ' + name); },
    (e) => { fail++; console.log('  ✗ ' + name + ' :: ' + e.message); }));
}
function slice(src, a, b) {
  const i = src.indexOf(a), j = src.indexOf(b, i);
  assert.ok(i >= 0 && j > i, '切片锚点缺失 ' + a + ' .. ' + b);
  return src.slice(i, j);
}
const content = read('src/content.js');
const seg = slice(content, '/* ---------- 书签文件夹菜单', 'function markdownMenuHook()');

function makeCtx(opts) {
  opts = opts || {};
  let resp = null, stored = null, getCb = null;
  const calls = [];
  const ctx = {
    console, setTimeout, clearTimeout, AbortController, JSON, Promise, Map, Set,
    t: (s) => s, L3: (zh) => zh,
    window: {}, document: { cookie: 'ct0=TESTCSRF' },
    state: { self: opts.self || '' },
    S: { bookmarkFolders: opts.enabled !== false },
    chrome: { storage: { local: {
      get: (k, cb) => { getCb = cb; },
      set: (o) => { stored = o; },
    } }, runtime: {} },
    fetch: async (url, init) => { calls.push({ url, init }); return typeof resp === 'function' ? resp(url, init) : resp; },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(seg + '\n;this.API={bkFetchFolders,bkFetchContains,bkLoadCache,bkNormFolders,bkSyncOwner,bkContainsOf,bkSetContains,bkMarkContainsFail,bkContainsFailed,bkHideNow,bkEnsureBookmarked,bkItemById,bkFolders:()=>bkFolders,setFolders:(v,at)=>{bkFolders=v;bkFoldersAt=at||0;bkFoldersOwner=bkOwner()||bkOwnerCur;} /* r34b：来源标记同生产赋值口径 */,busyN:()=>bkBusyN,setBusy:(n)=>{bkBusyN=n;},setWrap:(w)=>{bkWrap=w;}};', ctx);
  const wrap = (items) => ({ ok: true, status: 200, json: async () => ({ data: { viewer: { user_results: { result: { bookmark_collections_slice: { items } } } } } }) });
  return { ctx, API: ctx.API, wrap, calls,
    setResp: (r) => { resp = r; }, stored: () => stored, fireGet: (v) => getCb(v) };
}

t('bk 真空列表清旧缓存、畸形响应不清且 contains 抛错不缓存假空', async () => {
  const h = makeCtx({ self: 'alice' });
  h.API.setFolders([{ id: 'old', name: '已删' }]);
  h.setResp(h.wrap('oops'));
  assert.strictEqual(JSON.stringify(await h.API.bkFetchFolders()), JSON.stringify([{ id: 'old', name: '已删' }]), '畸形不清好缓存');
  await assert.rejects(() => h.API.bkFetchContains('1'), /malformed/, '畸形 contains 当失败');
  assert.strictEqual(h.API.bkContainsOf('1'), null, '畸形不缓存假不在文件夹');
  h.setResp(h.wrap([]));
  assert.strictEqual(JSON.stringify(await h.API.bkFetchFolders()), '[]', '真空列表清旧文件夹');
  h.API.setFolders([{ id: 'old', name: '已删' }]);
  assert.deepStrictEqual([...await h.API.bkFetchContains('2')], [], 'contains 真空');
  assert.strictEqual(JSON.stringify(h.API.bkFolders()), '[]', 'contains 真空同步清列表');
});

t('bk 缓存 owner 分账：异账号/无 owner 弃用，同账号 trim 去重且不覆盖更新列表', async () => {
  const h = makeCtx({ self: 'alice' });
  h.API.bkLoadCache();
  h.fireGet({ xam_bk_folders: { owner: 'bob', folders: [{ id: '1', name: 'Bob的' }], at: Date.now() } });
  assert.strictEqual(JSON.stringify(h.API.bkFolders()), '[]', '异账号缓存不展示');
  h.API.bkLoadCache();
  h.fireGet({ xam_bk_folders: { folders: [{ id: '1', name: '旧缓存' }], at: Date.now() } });
  assert.strictEqual(JSON.stringify(h.API.bkFolders()), '[]', '无 owner 旧缓存弃用重拉');
  h.API.bkLoadCache();
  h.fireGet({ xam_bk_folders: { owner: 'alice', folders: [{ id: ' a ', name: '甲' }, { id: 'a', name: '甲2' }], at: Date.now() - 1000 } });
  assert.strictEqual(JSON.stringify(h.API.bkFolders()), JSON.stringify([{ id: 'a', name: '甲' }]), '同账号缓存 trim+去重');
  h.API.setFolders([{ id: 'fresh', name: '新' }], Date.now());
  h.API.bkLoadCache();
  h.fireGet({ xam_bk_folders: { owner: 'alice', folders: [{ id: 'stale', name: '旧' }], at: Date.now() - 60000 } });
  assert.strictEqual(h.API.bkFolders()[0].id, 'fresh', '迟到旧缓存不覆盖新列表');
  // 落盘带 owner
  h.setResp(h.wrap([{ id: '9', name: '九' }]));
  await h.API.bkFetchFolders();
  assert.strictEqual(h.stored().xam_bk_folders.owner, 'alice', '缓存落盘带 owner');
});

t('bk 本人未识别暂存缓存、识别后对账；切号清文件夹与 contains', async () => {
  const h = makeCtx({ self: '' });
  h.API.bkLoadCache();
  h.fireGet({ xam_bk_folders: { owner: 'alice', folders: [{ id: '1', name: '甲' }], at: Date.now() } });
  assert.strictEqual(JSON.stringify(h.API.bkFolders()), '[]', '未识别不先展示');
  h.ctx.state.self = 'alice';
  h.API.bkSyncOwner();
  assert.strictEqual(h.API.bkFolders().length, 1, '识别后同 owner 缓存生效');
  h.API.bkSetContains('100', new Set(['1']));
  assert.ok(h.API.bkContainsOf('100'), 'contains 已缓存');
  h.ctx.state.self = 'bob';
  h.API.bkSyncOwner();
  assert.strictEqual(JSON.stringify(h.API.bkFolders()), '[]', '切号清文件夹');
  assert.strictEqual(h.API.bkContainsOf('100'), null, '切号清 contains 分账');
});

t('bk 长 id 先截后去重、contains 对得上；name 码点截不劈代理对', async () => {
  const h = makeCtx({ self: 'alice' });
  const long1 = 'a'.repeat(64) + '1', long2 = 'a'.repeat(64) + '2';
  const norm = h.API.bkNormFolders([{ id: long1, name: 'x' }, { id: long2, name: 'y' }]);
  assert.strictEqual(norm.length, 1, '截后同键只留一');
  h.setResp(h.wrap([{ id: long1, name: 'x', contains_requested_tweet: true }]));
  assert.deepStrictEqual([...await h.API.bkFetchContains('5')], ['a'.repeat(64)], '长 id contains 不丢');
  const emoji = h.API.bkNormFolders([{ id: '1', name: '😀'.repeat(150) }])[0].name;
  assert.strictEqual([...emoji].length, 100, 'name 100 码点');
  assert.ok(!/[\ud800-\udbff]$/.test(emoji), '不留孤立高代理');
});

t('bk folderId 不拼选择器、错误态死输入框、空名回退、矮视口、busy 不被隐藏清零', () => {
  assert.ok(!seg.includes("querySelector('.it[data-id="), '无选择器拼接');
  assert.ok(seg.includes('bkItemById(bkFocusId)') && seg.includes('bkItemById(folderId)'), '两处按值定位');
  assert.ok(seg.includes('disabled tabindex="-1"'), '错误态输入框不可聚焦');
  assert.ok(seg.includes('bkEsc(f.name || f.id)'), '空名回退 id');
  assert.ok(seg.includes('max-height: min(430px, calc(100vh - 16px))'), '矮视口封顶');
  const h = makeCtx({ self: 'alice' });
  h.API.setBusy(1);
  h.API.bkHideNow();
  assert.strictEqual(h.API.busyN(), 1, '隐藏菜单不解锁在途写');
  assert.ok(seg.includes('bkBusyN++') && seg.includes('bkBusyN = Math.max(0, bkBusyN - 1)'), 'busy 计数进出');
  assert.ok(!/\bbkBusy\b(?!N)/.test(seg.replace(/\/\/[^\n]*/g, '')), '旧 bkBusy 布尔无残留');
});

t('bk 关功能后不复活：render/open/click/create/refresh/drop 代次守卫', () => {
  assert.ok(seg.includes('if (!bkEnabled()) return; // 关功能后在途流程不复活菜单'), 'render 守卫');
  assert.ok(seg.includes('const alive = () => gen === bkGen'), 'open 代次守卫');
  assert.ok(/function dropBookmarkFolders\(\) \{\s*\n\s*bkGen\+\+;/.test(seg), 'drop 递增代次');
  assert.ok(seg.includes('if (bkRefreshT) { clearTimeout(bkRefreshT); bkRefreshT = null; }'), 'drop 清刷新定时器');
  assert.ok(content.includes('try { bkSyncOwner(); } catch (e) {}'), 'detectSelf 切号清分账');
});

t('bk 新建同名复用、认新按 id 差集、ensure 核对 article 本体 id', async () => {
  assert.ok(seg.includes("const existing = bkFolders.find((f) => String(f.name || '').trim() === name)"), '同名复用不发 create');
  assert.ok(seg.includes('fresh.find((f) => !beforeIds.has(f.id)'), '按 id 差集认新文件夹');
  assert.ok(!seg.includes('.filter((f) => f.name === name).pop()'), '旧 pop 认名已除');
  // 虚拟列表回收：article 已是另一条推文时不点原生钮、走 API
  const h = makeCtx({ self: 'alice' });
  h.ctx.tweetIdOf = () => '999';
  let clicked = false;
  const art = { isConnected: true,
    querySelector: (sel) => sel.includes('removeBookmark') ? null : { click: () => { clicked = true; } } };
  h.setResp({ ok: true, status: 200, json: async () => ({ data: {} }) });
  const r = await h.API.bkEnsureBookmarked(art, '100');
  assert.strictEqual(clicked, false, '回收 article 不误点原生收藏');
  assert.strictEqual(r, 'api', '按 tweetId 走 API 收藏');
});

t('bk 失败标记过期与 contains 时钟回拨失效', () => {
  const h = makeCtx({ self: 'alice' });
  h.API.bkMarkContainsFail('7');
  assert.strictEqual(h.API.bkContainsFailed('7'), true, '失败标记生效');
  assert.ok(seg.includes('age <= 30000'), '失败/contains 30 秒过期口径');
  assert.ok(seg.includes("Date.parse(e.retryAfter)"), 'retry-after HTTP-date');
});

Promise.all(pending).then(() => {
  console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
  process.exit(fail ? 1 : 0);
});
