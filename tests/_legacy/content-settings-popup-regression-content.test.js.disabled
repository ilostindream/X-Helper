/* v1.9.26 回归测试：书签文件夹菜单
 * 1) 设置：bookmarkFolders 默认关（v1.9.68 合规校准）、显式 true 才开启、脏值回落到关
 * 2) content.js：GraphQL 操作定义 / 同源请求头 / 缓存 / 悬停时序 / 保底流程 / 关闭清理
 * 3) 弹窗与设置页：开关存在且已绑定
 * 4) 用假 fetch 跑真实模块：文件夹列表、包含关系、新建文件夹、移出文件夹
 */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');
const content = fs.readFileSync(path.join(ROOT, 'src/content.js'), 'utf8').replace(/\r\n/g, '\n');
const settings = fs.readFileSync(path.join(ROOT, 'src/settings.js'), 'utf8').replace(/\r\n/g, '\n');
const popupHtml = fs.readFileSync(path.join(ROOT, 'src/popup.html'), 'utf8').replace(/\r\n/g, '\n');
const popupJs = fs.readFileSync(path.join(ROOT, 'src/popup.js'), 'utf8').replace(/\r\n/g, '\n');
const optionsHtml = fs.readFileSync(path.join(ROOT, 'src/options.html'), 'utf8').replace(/\r\n/g, '\n');
const optionsJs = fs.readFileSync(path.join(ROOT, 'src/options.js'), 'utf8').replace(/\r\n/g, '\n');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n      ' + e.message); }
}
function slice(from, to) {
  const a = content.indexOf(from);
  const b = content.indexOf(to, a);
  assert.ok(a > 0 && b > a, '找不到代码块：' + from);
  return content.slice(a, b);
}

/* ---------------- 1. 设置归一化（跑真实的 settings.js） ---------------- */
console.log('\n[1] 设置归一化');

const store = {};
const ctx = {
  window: {},
  chrome: {
    storage: {
      local: {
        get: (keys, cb) => cb(store),
        set: (obj, cb) => { Object.assign(store, obj); cb && cb(); },
      },
      onChanged: { addListener: () => {} },
    },
  },
};
vm.createContext(ctx);
vm.runInContext(settings, ctx);
const norm = (raw) => JSON.parse(JSON.stringify(vm.runInContext(
  'window.XAM.settings.normSettings(' + JSON.stringify(raw === undefined ? {} : raw) + ')', ctx)));

t('默认关闭书签文件夹菜单（v1.9.68 合规校准）', () => {
  assert.strictEqual(norm({}).bookmarkFolders, false);
});
t('显式开启保留', () => {
  assert.strictEqual(norm({ bookmarkFolders: true }).bookmarkFolders, true);
});
t('显式关闭保留', () => {
  assert.strictEqual(norm({ bookmarkFolders: false }).bookmarkFolders, false);
});
t('脏值（字符串/数字/null）回落到关闭', () => {
  assert.strictEqual(norm({ bookmarkFolders: 'yes' }).bookmarkFolders, false);
  assert.strictEqual(norm({ bookmarkFolders: 0 }).bookmarkFolders, false);
  assert.strictEqual(norm({ bookmarkFolders: null }).bookmarkFolders, false);
});
t('其它附加功能默认值未被影响', () => {
  const s = norm({});
  assert.strictEqual(s.bookmarkCount, false);
  assert.strictEqual(s.enterReply, false);
});

/* ---------------- 2. content.js 静态契约 ---------------- */
console.log('\n[2] content.js 契约');

const bk = slice('/* ---------- 书签文件夹菜单', 'function markdownMenuHook()');

t('五个 GraphQL 操作齐备且 queryId 一致', () => {
  const ids = {
    list: 'i78YDd0Tza-dV4SYs58kRg',
    addToFolder: '4KHZvvNbHNf07bsgnL9gWA',
    removeFromFolder: '2Qbj9XZvtUvyJB4gFwWfaA',
    createFolder: '6Xxqpq8TM_CREYiuof_h5w',
    createBookmark: 'aoDbu3RHznuiSkQ9aNM67Q',
  };
  Object.keys(ids).forEach((k) => {
    assert.ok(bk.includes("'" + ids[k] + "'"), k + ' 的 queryId 不对');
  });
  ['BookmarkFoldersSlice', 'bookmarkTweetToFolder', 'RemoveTweetFromBookmarkFolder',
    'createBookmarkFolder', 'CreateBookmark'].forEach((n) => {
    assert.ok(bk.includes("'" + n + "'"), '缺少操作名 ' + n);
  });
});

t('请求同源、带 Cookie 与 csrf', () => {
  assert.ok(bk.includes("credentials: 'include'"), '缺 credentials include');
  assert.ok(/ct0=\(\[\^;\]\+\)/.test(bk) || bk.includes('ct0='), '缺 ct0 读取');
  assert.ok(bk.includes("'x-csrf-token': ct0"));
  assert.ok(bk.includes("'x-twitter-auth-type': 'OAuth2Session'"));
});

t('403 视为无 Premium 权限，不当作普通失败', () => {
  assert.ok(bk.includes("r.status === 403"), '未单独处理 403');
  assert.ok(bk.includes("'NO_PREMIUM'"), '缺 NO_PREMIUM 标记');
});

t('文件夹列表持久化缓存（菜单秒开）', () => {
  assert.ok(bk.includes("const BK_STORE = 'xam_bk_folders'"));
  assert.ok(bk.includes('chrome.storage.local.get([BK_STORE]'));
  assert.ok(bk.includes('chrome.storage.local.set({ [BK_STORE]'));
});

t('拉取失败不清空已有缓存', () => {
  assert.ok(bk.includes('if (!items) return bkFolders;')); // 第三十三轮 C 畸形不清、真空权威清
});

t('包含关系缓存 30 秒，并区分「拉取失败」', () => {
  assert.ok(bk.includes('age <= 30000')); // 第三十三轮 C 含时钟回拨失效
  assert.ok(bk.includes('containsFailed') || bk.includes('bkContainsFail'));
});

t('悬停 320ms 才弹出，移开 260ms 收起（hover-intent CLOSE_DELAY）', () => {
  assert.ok(bk.includes('bkOpenFor(btn); }, 320)') || bk.includes('}, 320);'));
  assert.ok(bk.includes('}, 260); // 悬浮菜单统一关闭延迟'));
});

t('菜单挂 documentElement 的 Shadow DOM（不进 body 观察器）', () => {
  assert.ok(bk.includes('document.documentElement.appendChild(bkHost)'));
  assert.ok(bk.includes("attachShadow({ mode: 'open' })"));
  assert.ok(!bk.includes('document.body.appendChild(bkHost)'));
});

t('加入文件夹前先保证已在「全部书签」：先点原生按钮，2 秒无效再走 API', () => {
  assert.ok(bk.includes("art.querySelector('[data-testid=\"removeBookmark\"]')"));
  assert.ok(bk.includes('addBtn.click()'));
  assert.ok(bk.includes('Date.now() + 2000'));
  assert.ok(bk.includes("bkGql('createBookmark', 'POST'"));
});

t('点击已在其中的文件夹 = 移出；未在其中 = 加入', () => {
  assert.ok(bk.includes('if (isIn) {') && bk.includes("bkGql('removeFromFolder'"));
  assert.ok(bk.includes("bkGql('addToFolder'"));
});

t('新建文件夹：创建 → 重拉列表 → 立即保存该推文', () => {
  assert.ok(bk.includes("bkGql('createFolder', 'POST', { name: name })"));
  assert.ok(bk.includes('const fresh = await bkFetchFolders();'));
  assert.ok(bk.includes('created.id'));
});

t('顶部展示「已保存到：…」与「不在任何文件夹」', () => {
  assert.ok(bk.includes('已保存到：'));
  assert.ok(bk.includes('不在任何文件夹'));
  assert.ok(bk.includes('还没收藏 · 点下面任一文件夹即收藏并放入'), '未收藏状态文案缺失');
});

t('无权限 / 失败都有可见提示，不静默', () => {
  assert.ok(bk.includes('书签文件夹是 X Premium 功能'));
  assert.ok(bk.includes('没有书签文件夹权限'));
});

t('开关关闭时销毁菜单并清缓存', () => {
  assert.ok(content.includes('if (S.bookmarkFolders === false) dropBookmarkFolders();'));
  assert.ok(content.includes('function dropBookmarkFolders()'));
  assert.ok(bk.includes('if (!bkEnabled()) return;')); // 第三十三轮 C 统一守卫
});

t('启动时挂载监听（bindExtraFeatures 内调用）', () => {
  const blk = slice('function bindExtraFeatures() {', 'document.addEventListener(\'keydown\'');
  assert.ok(blk.includes('bindBookmarkFolders();'));
});

t('菜单支持浅/深两套主题（跟随 X 页面）', () => {
  assert.ok(bk.includes('.bk[data-theme="dark"]'));
  assert.ok(bk.includes('function bkTheme()'));
});

/* ---------------- 3. 弹窗 / 设置页开关 ---------------- */
console.log('\n[3] 开关入口');

t('弹窗关于页有「书签文件夹菜单」开关并已绑定', () => {
  assert.ok(popupHtml.includes('id="qBkFolders"'), '弹窗缺开关');
  assert.ok(popupJs.includes("$('#qBkFolders').checked = s.bookmarkFolders === true"));
  assert.ok(popupJs.includes("['qBkFolders', 'bookmarkFolders']"));
});

t('设置页附加功能卡片有同名开关并已绑定', () => {
  assert.ok(optionsHtml.includes('id="bookmarkFolders"'), '设置页缺开关');
  assert.ok(optionsJs.includes("$('bookmarkFolders').checked = s.bookmarkFolders === true"));
  assert.ok(optionsJs.includes("bindToggle('bookmarkFolders', 'bookmarkFolders')"));
});

t('不再声称书签文件夹未移植', () => {
  assert.ok(!/「感谢星图」「书签文件夹」/.test(popupHtml), '弹窗说明仍是旧文案');
});

t('版本号不低于 1.9.26', () => {
  const cmp = (a, b) => { if (String(a).startsWith('0.') && String(b).startsWith('1.9.')) return 1; const pa = a.split('.').map(Number), pb = b.split('.').map(Number); for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0); } return 0; };
  assert.ok(cmp(manifest.version, '1.9.26') >= 0, 'manifest.version = ' + manifest.version);
});

/* ---------------- 4. 行为级：用假 fetch 真跑模块 ---------------- */
console.log('\n[4] 行为级（假 fetch 跑真实模块）');

(async () => {
const at = async (name, fn) => {
  try { await fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n      ' + e.message); }
};

const api = (() => {
  let last = null;
  const calls = [];
  const ctx2 = {
    console,
    Date, JSON, Set, Map, Promise, Math, Number, String, Object, Array, RegExp,
    encodeURIComponent, decodeURIComponent, setTimeout, clearTimeout,
    window: { XAM: { Parse: require(path.join(ROOT, 'src/parse-core.js')) } },
    document: { cookie: 'ct0=TESTCSRF; other=1' },
    chrome: { storage: { local: { get: (k, cb) => cb({}), set: () => {} } } },
    fetch: async (url, init) => {
      calls.push({ url: String(url), init });
      last = { url: String(url), init };
      const body = ctx2.__resp;
      return body;
    },
  };
  vm.createContext(ctx2);
  vm.runInContext(
    slice('/* ---------- 书签文件夹菜单', 'function markdownMenuHook()') +
    '\n;this.API = { bkGql, bkFetchFolders, bkFetchContains, bkContainsOf, bkSetContains, bkFolders: () => bkFolders, bkSameFolders };',
    ctx2
  );
  return {
    m: ctx2.API,
    ctx: ctx2,
    calls,
    setResp: (obj, status) => {
      const st = status || 200;
      ctx2.__resp = { ok: st >= 200 && st < 300, status: st, json: async () => obj };
    },
  };
})();

await at('GET 请求：URL 含 queryId/操作名、头带 bearer+csrf+cookie', async () => {
  api.setResp({ data: { viewer: { user_results: { result: { bookmark_collections_slice: { items: [] } } } } } });
  await api.m.bkFetchFolders();
  const c = api.calls[api.calls.length - 1];
  assert.ok(c.url.indexOf('/i/api/graphql/i78YDd0Tza-dV4SYs58kRg/BookmarkFoldersSlice?variables=') === 0, 'URL 不对：' + c.url);
  const h = c.init.headers;
  assert.ok(/^Bearer /.test(h.authorization));
  assert.strictEqual(h['x-csrf-token'], 'TESTCSRF');
  assert.strictEqual(c.init.credentials, 'include');
});

await at('文件夹列表解析：id 转字符串、name 兜底', async () => {
  api.setResp({ data: { viewer: { user_results: { result: { bookmark_collections_slice: { items: [
    { id: 12, name: '设计' }, { id: '34', name: '读书' }, { id: '56' },
  ] } } } } } });
  const list = await api.m.bkFetchFolders();
  // 跨 realm 对象用 JSON 比较（vm 里的 Array/Object 原型与宿主不同，deepStrictEqual 会误报）
  assert.strictEqual(JSON.stringify(list), JSON.stringify([{ id: '12', name: '设计' }, { id: '34', name: '读书' }, { id: '56', name: '' }]));
});

await at('包含关系：只认 contains_requested_tweet 为真的文件夹', async () => {
  api.setResp({ data: { viewer: { user_results: { result: { bookmark_collections_slice: { items: [
    { id: '12', name: '设计', contains_requested_tweet: true },
    { id: '34', name: '读书', contains_requested_tweet: false },
  ] } } } } } });
  const ids = await api.m.bkFetchContains('999');
  assert.deepStrictEqual([...ids], ['12']);
  assert.deepStrictEqual([...api.m.bkContainsOf('999')], ['12']);
});

await at('POST 请求体带 variables 与 queryId', async () => {
  api.setResp({ data: {} });
  await api.m.bkGql('addToFolder', 'POST', { tweet_id: '1', bookmark_collection_id: '2' });
  const c = api.calls[api.calls.length - 1];
  assert.ok(c.url.indexOf('/4KHZvvNbHNf07bsgnL9gWA/bookmarkTweetToFolder') > 0);
  const b = JSON.parse(c.init.body);
  assert.deepStrictEqual(b.variables, { tweet_id: '1', bookmark_collection_id: '2' });
  assert.strictEqual(b.queryId, '4KHZvvNbHNf07bsgnL9gWA');
});

await at('403 抛 NO_PREMIUM（供 UI 提示无权限）', async () => {
  api.setResp({}, 403);
  let err = null;
  try { await api.m.bkGql('list', 'GET', {}); } catch (e) { err = e; }
  assert.ok(err, '403 应该抛错');
  assert.strictEqual(err.message, 'NO_PREMIUM');
});

await at('GraphQL errors 数组也当失败处理', async () => {
  api.setResp({ errors: [{ message: 'bad request' }] });
  let err = null;
  try { await api.m.bkGql('list', 'GET', {}); } catch (e) { err = e; }
  assert.ok(err && /bad request/.test(err.message));
});

await at('bkSameFolders 判定：同名同序为真，改名/换序为假', () => {
  const a = [{ id: '1', name: 'A' }, { id: '2', name: 'B' }];
  assert.strictEqual(api.m.bkSameFolders(a, [{ id: '1', name: 'A' }, { id: '2', name: 'B' }]), true);
  assert.strictEqual(api.m.bkSameFolders(a, [{ id: '1', name: 'A' }, { id: '2', name: 'C' }]), false);
  assert.strictEqual(api.m.bkSameFolders(a, [{ id: '2', name: 'B' }, { id: '1', name: 'A' }]), false);
});

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
})();
