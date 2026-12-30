/* v1.9.53 回归测试：X 榜单开关状态修复 + 海外英文榜
 *  覆盖：开关正反向写入与实时状态、切换后强制刷新、内容脚本默认态与关闭态、
 *        海外榜 HTML 内嵌 JSON 解析（含真实页面）、分类/排序/语言筛选、
 *        后台抓取通道、组件接线、文档与版本一致性。
 *  跑法：node tests/x-rank-parse-x-rank-background-regression-x-rank-parse.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const exists = (p) => fs.existsSync(path.join(root, p));

const manifest = JSON.parse(read('manifest.json'));
const parseJs = read('src/x-rank-parse.js');
const rankJs = read('src/x-rank.js');
const rankCss = read('src/x-rank.css');
const backgroundJs = read('src/background.js');
const settingsJs = read('src/settings.js');
const optionsHtml = read('src/options.html');
const optionsJs = read('src/options.js');
const popupJs = read('src/popup.js');
const README = read('README.md');
const CHANGELOG = read('CHANGELOG.md');
const STORE = read('LISTING.md');

let pass = 0, fail = 0;
const queue = [];
let running = false;
function t(name, fn) {
  queue.push([name, fn]);
  if (!running) { running = true; runQueue(); }
}
function runQueue() {
  if (!queue.length) {
    console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
    if (fail) process.exitCode = 1;
    return;
  }
  const [name, fn] = queue.shift();
  Promise.resolve().then(() => fn()).then(() => {
    pass++; console.log('  ✓ ' + name); runQueue();
  }).catch((e) => {
    fail++; console.log('  ✗ ' + name + '\n    ' + (e && e.message || e)); runQueue();
  });
}

/* ---------- 公共 vm 上下文 ---------- */
function parseCtx() {
  const c = { URL, encodeURIComponent, console };
  vm.createContext(c);
  vm.runInContext(parseJs, c, { filename: 'x-rank-parse.js' });
  return c.XAM.XRankParse;
}
function settingsCtx() {
  const store = {};
  const chrome = {
    storage: {
      local: {
        get(keys, cb) { const o = {}; keys.forEach((k) => { if (k in store) o[k] = store[k]; }); cb(o); },
        set(obj, cb) { Object.assign(store, obj); if (cb) cb(); },
        remove() {}
      },
      onChanged: { addListener() {} }
    }
  };
  const c = { chrome, console, window: null };
  c.window = c;
  vm.createContext(c);
  vm.runInContext(settingsJs, c, { filename: 'settings.js' });
  return { SET: c.XAM.settings, store };
}

const SAMPLE = {
  date: '2026-11-07', fetched_at: '2026-11-08T08:29:42+08:00', version: 5,
  cats: {
    ai: { label: 'AI', items: [
      { id: '2119000000000000001', url: 'https://x.com/alice/status/2119000000000000001',
        handle: 'alice', name: 'Alice', text: 'This is an English AI post with }; inside',
        zh: '这是一条英文 AI 推文', cat: 'ai', lang: 'en', views: 900000,
        likes: 12000, rts: 300, replies: 10, bookmarks: 50, posted_at: '2026-11-07T13:00:00' },
      { id: '2119000000000000002', url: 'https://evil.example/status/2119000000000000002',
        handle: 'bob', name: 'Bob', text: '日本語の投稿です', zh: '这是一条日文推文',
        cat: 'ai', lang: 'ja', views: 500000, likes: 8000, posted_at: '2026-11-07T12:00:00' }
    ] },
    ent: { label: '娱乐', items: [
      { id: '2119000000000000003', handle: 'carol', name: 'Carol',
        text: 'Robert Pattinson tested for Bond', zh: '帕丁森试镜邦德',
        cat: 'ent', lang: 'en', views: 600000, likes: 40000,
        posted_at: '2026-11-07T11:00:00' },
      { id: 'bad id', handle: 'mallory', text: 'should be dropped', lang: 'en', views: 10 }
    ] }
  }
};
const sampleHtml = '<html><script>var GLOBAL_D=' + JSON.stringify(SAMPLE) +
  ';</script><script>other()</script></html>';
const REAL_GLOBAL = path.join(root, '..', '_research', 'refreshing', 'global.html');

/* ---------- 1. 开关状态修复 ---------- */
t('版本与更新说明跟随 manifest，历史在 CHANGELOG.md（r9）', () => {
  assert.ok(CHANGELOG.indexOf('## v' + manifest.version) >= 0, 'CHANGELOG 缺当前版本');
  assert.ok(popupJs.indexOf("'v" + manifest.version + "'") >= 0, '弹窗更新说明没加当前版本');
  assert.ok(CHANGELOG.indexOf('## v1.9.53') >= 0 && popupJs.indexOf("'v1.9.53'") < 0, '历史应在 CHANGELOG.md、popup 只留最近三版');
  assert.ok(README.indexOf('v' + manifest.version) >= 0);
});

t('设置默认值新增海外页签三项，norm 保留 false', () => {
  const s = settingsCtx();
  assert.strictEqual(s.SET.DEFAULTS.xRankGlobal, true);
  assert.strictEqual(s.SET.DEFAULTS.xRankGlobalZh, true);
  assert.strictEqual(s.SET.DEFAULTS.xRankGlobalOnlyEn, true);
  const d = s.SET.normSettings({ xRankGlobal: false, xRankGlobalZh: false, xRankGlobalOnlyEn: false });
  assert.strictEqual(d.xRankGlobal, false);
  assert.strictEqual(d.xRankGlobalZh, false);
  assert.strictEqual(d.xRankGlobalOnlyEn, false);
  assert.strictEqual(s.SET.normSettings({ xRankTab: 'global' }).xRankTab, 'global');
});

t('开关正向 / 反向都按原值写入，不取反', () => {
  const s = settingsCtx();
  s.SET.saveSettings({ xRankEnabled: false });
  assert.strictEqual(s.store.xam_settings_v1.xRankEnabled, false, '关 → 应写 false');
  s.SET.saveSettings({ xRankEnabled: true });
  assert.strictEqual(s.store.xam_settings_v1.xRankEnabled, true, '开 → 应写 true');
});

t('设置页：双向文案 + 实时状态 + 三个海外开关齐全', () => {
  ['开启：右栏显示榜单', '关闭：立即移除组件', 'id="xRankState"',
    'id="xRankGlobal"', 'id="xRankGlobalZh"', 'id="xRankGlobalOnlyEn"']
    .forEach((k) => assert.ok(optionsHtml.indexOf(k) >= 0, '设置页缺 ' + k));
});

t('设置页：切换开关会更新状态并广播强制重载', () => {
  ["function setXRankState", '当前：已启用', '当前：已关闭',
    "function forceXRankReload", "xam_xrank_bust",
    "$('xRankEnabled').addEventListener('change'"].forEach((k) =>
    assert.ok(optionsJs.indexOf(k) >= 0, '设置页逻辑缺 ' + k));
  assert.ok(optionsJs.indexOf("bindToggle('xRankEnabled'") < 0, '总开关不该再用通用绑定');
});

t('弹窗快捷开关也广播强制重载，与设置页一致', () => {
  assert.ok(popupJs.indexOf('xam_xrank_bust') >= 0);
  assert.ok(popupJs.indexOf("xRankEnabled: on") >= 0);
});

t('内容脚本：默认启用与设置一致，关闭时忽略刷新广播', () => {
  assert.ok(/var enabled = true,/.test(rankJs), '默认态应为 true');
  assert.ok(rankJs.indexOf('changes.xam_xrank_bust && enabled') >= 0,
    '关闭时仍会响应刷新广播');
  assert.ok(rankJs.indexOf('var turnedOn = !wasEnabled && nextEnabled') >= 0,
    '关→开没有强制重拉');
  assert.ok(rankJs.indexOf('if (turnedOn) { render(); scheduleScan(0); preload(true); }') >= 0);
});

/* ---------- 2. 海外榜解析 ---------- */
t('内嵌 JSON 提取：推文正文里的 }; 不会截断', () => {
  const P = parseCtx();
  const json = P.extractGlobalJson(sampleHtml);
  assert.ok(json.length > 100);
  const d = JSON.parse(json);
  assert.strictEqual(d.date, '2026-11-07');
  assert.ok(d.cats.ai.items[0].text.indexOf('};') >= 0);
  assert.strictEqual(P.extractGlobalJson('<html>no data</html>'), '');
});

t('parseGlobalHtml：字段归一化、去重、只信自己拼的链接', () => {
  const P = parseCtx();
  const d = P.parseGlobalHtml(sampleHtml);
  assert.strictEqual(d.total, 3, '非法 id 应被丢弃');
  assert.strictEqual(d.date, '2026-11-07');
  assert.strictEqual(d.generatedAt, '2026-11-08T08:29:42+08:00');
  const alice = d.items.filter((x) => x.handle === 'alice')[0];
  assert.ok(alice, '缺 alice');
  assert.strictEqual(alice.url, 'https://x.com/alice/status/2119000000000000001');
  assert.strictEqual(alice.translation, '这是一条英文 AI 推文');
  assert.strictEqual(alice.category, 'ai');
  assert.strictEqual(alice.views, 900000);
  assert.ok(d.items.every((x) => /^https:\/\/x\.com\/[A-Za-z0-9_]{1,15}\/status\/\d{5,25}$/.test(x.url)),
    '出现非白名单链接');
  assert.ok(d.items.every((x) => x.text.length <= 1000));
});

t('parseGlobalHtml：结构变化给出可读错误', () => {
  const P = parseCtx();
  assert.throws(() => P.parseGlobalHtml('<html>nothing</html>'), /找不到 GLOBAL_D/);
  assert.throws(() => P.parseGlobalHtml('<script>var GLOBAL_D={"x":1};</script>'), /缺少 cats/);
});

t('filterGlobal：分类 / 排序 / 仅英文 / 限长都是白名单', () => {
  const P = parseCtx();
  const all = P.parseGlobalHtml(sampleHtml).items;
  assert.strictEqual(P.filterGlobal(all, 'all', 'views', true).length, 2, '仅英文应剩 2 条');
  assert.strictEqual(P.filterGlobal(all, 'all', 'views', false).length, 3);
  assert.strictEqual(P.filterGlobal(all, 'ent', 'views', true).length, 1);
  assert.strictEqual(P.filterGlobal(all, 'all', 'likes', true)[0].handle, 'carol', '按点赞应 Carol 第一');
  assert.strictEqual(P.filterGlobal(all, 'all', 'views', true)[0].handle, 'alice', '按浏览应 Alice 第一');
  assert.strictEqual(P.filterGlobal(all, 'all', 'newest', false)[0].handle, 'alice');
  assert.strictEqual(P.filterGlobal(all, 'BAD', 'BAD', true)[0].handle, 'alice', '脏值应回落默认');
  assert.strictEqual(P.filterGlobal(all, 'all', 'views', false, 2).length, 2);
});

t('normalizeTab 接受海外页签，非法值回落话题榜', () => {
  const P = parseCtx();
  assert.strictEqual(P.normalizeTab('global'), 'global');
  assert.strictEqual(P.normalizeTab('words'), 'words');
  assert.strictEqual(P.normalizeTab('<script>'), 'words');
});

t('真实海外榜页面：能解析出足量英文推文且带中文翻译', () => {
  if (!fs.existsSync(REAL_GLOBAL)) { console.log('    (跳过：未抓到本地样本)'); return; }
  const P = parseCtx();
  const d = P.parseGlobalHtml(fs.readFileSync(REAL_GLOBAL, 'utf8'));
  const en = P.filterGlobal(d.items, 'all', 'views', true, 200);
  assert.ok(d.total > 400, '真实数据条目过少：' + d.total);
  assert.ok(en.length > 150, '英文推文过少：' + en.length);
  assert.ok(en.filter((x) => x.translation).length > en.length * 0.8, '中文机翻覆盖率过低');
  assert.ok(d.cats.indexOf('ai') >= 0);
});

/* ---------- 3. 后台 / 组件接线 ---------- */
t('后台：global 通道 URL、类型、缓存键与权限域名', () => {
  ["global: 'https://xbangdan.com/global/'", "if (kind === 'global') return 'global';",
    "type === 'global'", 'GLOBAL_D', "kindRaw === 'global'"].forEach((k) =>
    assert.ok(backgroundJs.indexOf(k) >= 0, '后台缺 ' + k));
  assert.ok(backgroundJs.indexOf('1600000') >= 0, '海外榜页面限长缺失');
});

t('组件：第四页签 / 翻译渲染 / 分类排序交互 / 懒加载', () => {
  ["tabList.push(['global', '🌍', '海外榜'])", "['words', '💬', '话题榜']",
    'function globalNode', 'xrk-global-zh',
    "'glane'", "'gsort'", "'loadGlobal'", 'P.filterGlobal(cache.global',
    "bucket === 'global' ? !!cache.global", "if (tab === 'global' && showGlobal) load('global'"
  ].forEach((k) => assert.ok(rankJs.indexOf(k) >= 0, '组件缺 ' + k));
  assert.ok(rankJs.indexOf("source: bucket === 'global' ? 'website' : source") >= 0,
    '海外榜请求必须用 xbangdan.com 的权限域');
});

t('组件：关闭海外页签时页签自动回落，翻译与语言设置生效', () => {
  ["if (!showGlobal && tab === 'global') tab = 'words'", 'showZh && post.translation',
    'P.filterGlobal(cache.global || [], globalCat, globalSort, onlyEn, 60)'].forEach((k) =>
    assert.ok(rankJs.indexOf(k) >= 0, '组件缺 ' + k));
});

t('样式：中文翻译弱于原文且限行', () => {
  assert.ok(rankCss.indexOf('.xrk-global-zh') >= 0);
  assert.ok(rankCss.indexOf('line-clamp') >= 0);
});

t('manifest 四段注入、X 榜单为第三段，新文件均在包内', () => {
  assert.strictEqual(manifest.content_scripts.length, 6); // 第五轮 B 新增 document_end 段，榜单段顺延
  const third = manifest.content_scripts.find((c) => (c.js || []).includes('src/x-rank.js')).js;
  assert.ok(third.indexOf('src/x-rank-parse.js') >= 0);
  assert.ok(third.indexOf('src/x-rank.js') >= 0);
  ['src/x-rank.css', 'src/options.css'].forEach((f) => assert.ok(exists(f), '缺 ' + f));
});

t('文档：README / CHANGELOG / STORE 写明英文榜与权限口径', () => {
  ['🌍 海外英文榜', 'xbangdan.com/global/', '仅显示英文推文', '中文机翻'].forEach((k) =>
    assert.ok(README.indexOf(k) >= 0, 'README 缺 ' + k));
  ['v1.9.53', '海外', '实时状态'].forEach((k) =>
    assert.ok(CHANGELOG.indexOf(k) >= 0, 'CHANGELOG 缺 ' + k));
  ['/global/', '三组口径', 'x-helper-v' + manifest.version + '.zip'].forEach((k) =>
    assert.ok(STORE.indexOf(k) >= 0, 'STORE 缺 ' + k));
});
