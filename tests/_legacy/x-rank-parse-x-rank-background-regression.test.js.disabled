/* v1.9.52 回归测试：右栏 X 榜单
 *  覆盖：数据源接线与权限、公开数据归一化与链接白名单、官网 HTML 解析、
 *        后台缓存与回退、组件安全渲染、设置/弹窗接入、版本与文档一致性。
 *  跑法：node tests/x-rank-parse-x-rank-background-regression.test.js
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
const popupHtml = read('src/popup.html');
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
    fail++; console.log('  ✗ ' + name + '\n    ' + (e && e.message)); runQueue();
  });
}

/* 真实执行解析模块：vm 里跑完整文件，不做文本切片 */
function loadParse() {
  const c = { URL: URL, encodeURIComponent: encodeURIComponent, console: console };
  vm.createContext(c);
  vm.runInContext(parseJs, c);
  assert.ok(c.XAM && c.XAM.XRankParse, '解析模块没挂到 globalThis.XAM');
  return c.XAM.XRankParse;
}
const P = loadParse();

/* 极简 DOMParser 替身，用于验证官网新版 .hwe-row 的解析路径 */
function fakeCard() {
  const node = (text) => ({ textContent: text });
  const title = node('墨尔本华人骑手遇害引熊猫外卖争议');
  const meta = node('社会民生 · 55 帖 · 38 人在说');
  const b = node('84.5万'), i = node('曝光');
  const sam = {
    getAttribute: (n) => n === 'href' ? 'https://x.com/realkawatu/status/2118996785532449208' : null,
    querySelector: (sel) => ({
      'span > i': node('爆款范本 · @realkawatu · 8348 粉 · 39.3万 曝光'),
      'span > i > strong': node('39.3万'),
      'span > em': node('正文样例文本')
    })[sel] || null
  };
  return {
    matches: (sel) => sel === '.hwe-row',
    querySelector: (sel) => ({
      '.hwe-t': title, '.hwe-m': meta, '.hwe-s': node('摘要'), '.wc-med': null, '.v': null,
      '.wc-w': null, '.wc-m': null
    })[sel] || null,
    querySelectorAll: (sel) => {
      if (sel === '.hwe-sam' || sel === '.wsam') return [sam];
      if (sel === '.hwe-r > b, .hwe-r > i') return [b, i];
      if (sel === '.hwe-wm' || sel === '.wc-tags em') return [node('社会民生')];
      return [];
    }
  };
}
function FakeParser() {}
FakeParser.prototype.parseFromString = function (html) {
  return {
    querySelectorAll: (sel) => String(sel).indexOf('.hwe-row') >= 0 || String(sel).indexOf('.wcard') >= 0
      ? [fakeCard()] : []
  };
};

const SUMMARY = {
  generated_at: '2026-11-08T09:04:35.939Z',
  model_id: 'nvidia/nemotron-test',
  updated: 1794127861,
  topics: [{
    rank: 1, title: '话题A', meta: '3 帖 · 77.3万曝光', median: '中位数 29.5万',
    views: '77.3万', tags: ['#标签1', '标签2'],
    samples: [{ url: 'https://x.com/abc/status/1234567890123456789', text: '样例正文',
      handle: '@abc', views: '39.3万', raw_views: 392788 }],
    source_ids: ['1234567890123456789', '9876543210987654321']
  }],
  rate: [{ id: '1234567890123456789', h: 'abc', n: 'A', t: '正文', v: 4062215, r: 930910,
    l: 5, age: 2, c: 'ai_coding' }],
  views: [{ id: '9876543210987654321', h: 'bad_', n: 'B', t: '正文2', v: 10000, r: 1,
    l: 1, age: 30, c: 'none' }]
};

/* ---------------- 1. manifest 与接线 ---------------- */
console.log('\n[1] manifest / 权限 / 文件接线');

t('版本号与四份文档同步（动态读 manifest）', () => {
  assert.ok(/^\d+\.\d+\.\d+$/.test(manifest.version));
  assert.ok(README.indexOf('**当前版本 v' + manifest.version + '**') >= 0, 'README 版本行未同步');
  assert.ok(CHANGELOG.indexOf('## v' + manifest.version) >= 0, 'CHANGELOG 缺当前版本');
  assert.ok(popupJs.indexOf("'v" + manifest.version + "'") >= 0, '弹窗更新说明缺当前版本');
});

t('manifest 注册第三段独立内容脚本与 Shadow 样式资源（round11 去重后共四段）', () => {
  assert.strictEqual(manifest.content_scripts.length, 6); // 第五轮 B 新增 document_end 段
  const cs = manifest.content_scripts.find((c) => (c.js || []).indexOf('src/x-rank.js') >= 0);
  assert.strictEqual(cs.run_at, 'document_idle');
  assert.strictEqual(cs.world, 'ISOLATED');
  assert.ok(cs.js.indexOf('src/x-rank-parse.js') >= 0);
  assert.ok(cs.js.indexOf('src/x-rank.js') >= 0);
  ['https://x.com/*', 'https://twitter.com/*'] // S1-10 子域收窄
    .forEach((m) => assert.ok(cs.matches.indexOf(m) >= 0, '缺 ' + m));
  const war = manifest.web_accessible_resources || [];
  assert.ok(war.some((w) => (w.resources || []).indexOf('src/x-rank.css') >= 0),
    'x-rank.css 未暴露给页面');
});

t('公开只读域名为必需权限，AI 域名为可选权限', () => {
  const h = manifest.host_permissions || [];
  ['https://raw.githubusercontent.com/*', 'https://xbangdan.com/*']
    .forEach((p) => assert.ok(h.indexOf(p) >= 0, '缺 ' + p));
  assert.ok((manifest.optional_host_permissions || []).indexOf('https://api.deepseek.com/*') >= 0, 'AI 域名应为可选');
  assert.ok((manifest.optional_host_permissions || []).indexOf('https://*/*') >= 0);
});

t('四个新文件都在仓库里', () => {
  ['src/x-rank-parse.js', 'src/x-rank.js', 'src/x-rank.css', 'tests/x-rank-parse-x-rank-background-regression.test.js']
    .forEach((p) => assert.ok(exists(p), '缺 ' + p));
});

/* ---------------- 2. 解析层 ---------------- */
console.log('\n[2] 公开数据归一化与安全边界');

t('解析模块暴露完整 API', () => {
  ['safeStatusUrl', 'statusId', 'normalizePost', 'normalizeHot', 'normalizeSummary',
    'parseWordsHtml', 'filterPosts', 'formatCount', 'formatClock',
    'normalizeSource', 'normalizeTab'].forEach((k) =>
    assert.strictEqual(typeof P[k], 'function', '缺 API ' + k));
});

t('推文链接白名单：只认 https://x.com 的 status 固定链接', () => {
  assert.strictEqual(P.safeStatusUrl('https://x.com/abc/status/1234567890123456789'),
    'https://x.com/abc/status/1234567890123456789');
  assert.strictEqual(P.safeStatusUrl('/i/status/1234567890123456789'),
    'https://x.com/i/status/1234567890123456789');
  assert.strictEqual(P.safeStatusUrl('https://x.com/abc/status/1234567890123456789?evil=1'),
    'https://x.com/abc/status/1234567890123456789');
  ['javascript:alert(1)', 'https://evil.com/abc/status/1234567890123456789',
    'http://x.com/abc/status/1234567890123456789',
    'https://x.com.evil.com/abc/status/1234567890123456789',
    'https://x.com/abc/status/123', 'https://x.com/home'].forEach((u) =>
    assert.strictEqual(P.safeStatusUrl(u), '', '不该放行：' + u));
  assert.strictEqual(P.statusId('https://x.com/abc/status/1234567890123456789'),
    '1234567890123456789');
});

t('热贴条目：非法 id / handle 整条丢弃，字段限长且数值夹到非负', () => {
  const p = P.normalizePost(SUMMARY.rate[0]);
  assert.strictEqual(p.id, '1234567890123456789');
  assert.strictEqual(p.handle, 'abc');
  assert.strictEqual(p.url, 'https://x.com/abc/status/1234567890123456789');
  assert.strictEqual(p.category, 'ai_coding');
  assert.strictEqual(P.normalizePost({ id: 'x', h: 'abc' }), null);
  assert.strictEqual(P.normalizePost({ id: '1234567890123456789', h: 'has-dash' }), null);
  assert.strictEqual(P.normalizePost(null), null);
  const neg = P.normalizePost({ id: '1234567890123456789', h: 'abc', r: -99, v: 'abc' });
  assert.strictEqual(neg.rate, 0);
  assert.strictEqual(neg.views, 0);
});

t('热贴榜结构校验：缺 rate / views 直接抛错', () => {
  const hot = P.normalizeHot(SUMMARY);
  assert.strictEqual(hot.rate.length, 1);
  assert.strictEqual(hot.views.length, 1);
  assert.strictEqual(hot.updated, 1794127861);
  assert.throws(() => P.normalizeHot({ rate: [] }), /格式不对/);
  assert.throws(() => P.normalizeHot(null), /格式不对/);
});

t('AI 汇总榜：话题 / 标签 / 代表推文关联都正确且不重复', () => {
  const s = P.normalizeSummary(SUMMARY);
  assert.strictEqual(s.modelId, 'nvidia/nemotron-test');
  assert.strictEqual(s.generatedAt, '2026-11-08T09:04:35.939Z');
  assert.strictEqual(s.words.topics.length, 1);
  const topic = s.words.topics[0];
  assert.strictEqual(topic.title, '话题A');
  assert.deepStrictEqual(Array.from(topic.tags), ['标签1', '标签2']);
  assert.strictEqual(topic.samples.length, 2, '代表推文应来自 source_ids 且不重复');
  assert.strictEqual(topic.samples[0].handle, '@abc');
  assert.strictEqual(topic.samples[0].rawViews, 392788);
  assert.strictEqual(topic.samples[1].url, 'https://x.com/bad_/status/9876543210987654321');
  assert.ok(topic.searchUrl.indexOf('encodeURIComponent') < 0);
});

t('不合规汇总数据不会污染渲染层', () => {
  assert.throws(() => P.normalizeSummary({}), /缺少 topics/);
  assert.throws(() => P.normalizeSummary({ topics: [], rate: [], views: [] }), /没有有效话题/);
  const dirty = P.normalizeSummary({
    topics: [{ title: '' }, { title: '有效' }], rate: [], views: []
  });
  assert.strictEqual(dirty.words.topics.length, 1);
});

t('官网新版 .hwe-row 解析：标题 / 样例推文 / 标签 / 更新时间', () => {
  const html = '<details class="hwe-row">…</details><footer>页面更新于 11-08 17:31<br></footer>';
  const r = P.parseWordsHtml(html, FakeParser);
  assert.strictEqual(r.topics.length, 1);
  const topic = r.topics[0];
  assert.strictEqual(topic.title, '墨尔本华人骑手遇害引熊猫外卖争议');
  assert.strictEqual(topic.samples.length, 1);
  assert.strictEqual(topic.samples[0].handle, '@realkawatu');
  assert.strictEqual(topic.samples[0].views, '39.3万');
  assert.strictEqual(topic.samples[0].url, 'https://x.com/realkawatu/status/2118996785532449208');
  assert.deepStrictEqual(Array.from(topic.tags), ['社会民生']);
  assert.ok(r.sourceUpdated.indexOf('11-08') >= 0, '没读到页面更新时间');
  assert.strictEqual(P.parseWordsHtml(html).topics.length, 0, 'Node 无 DOMParser 应安全返回空');
});

t('分类与时间窗筛选：白名单值才生效，非法值回退默认', () => {
  const list = P.normalizeSummary(SUMMARY).posts.rate.concat(P.normalizeSummary(SUMMARY).posts.views);
  assert.strictEqual(P.filterPosts(list, 'rate', { rate: { lane: 'ai_coding', hours: 3 } }).length, 1);
  assert.strictEqual(P.filterPosts(list, 'rate', { rate: { lane: 'finance', hours: 3 } }).length, 0);
  assert.strictEqual(P.filterPosts(list, 'views', { views: { lane: 'all', hours: 24 } }).length, 1);
  // 时间窗真的生效：额外加一条 10h 前的帖子，3h 挡掉、12h 放行
  const older = P.normalizePost({ id: '1111111111111111111', h: 'old', t: '旧帖',
    v: 1, r: 1, l: 0, age: 10, c: 'ai_coding' });
  const more = list.concat([older]);
  assert.strictEqual(P.filterPosts(more, 'rate', { rate: { lane: 'ai_coding', hours: 3 } }).length, 1);
  assert.strictEqual(P.filterPosts(more, 'rate', { rate: { lane: 'ai_coding', hours: 12 } }).length, 2);
  // hours=1 不在 [3,6,12,24] 白名单里 → 回退到 rate 的默认 3h
  assert.strictEqual(P.filterPosts(list, 'rate', { rate: { lane: 'all', hours: 1 } }).length, 1);
  const nf = P.normalizeFilters({ rate: { lane: 'bad', hours: 99 } }, 'rate');
  assert.strictEqual(nf.lane, 'all');
  assert.strictEqual(nf.hours, 3);
});

t('中文量级与更新时间格式', () => {
  assert.strictEqual(P.formatCount(392788), '39.2万');
  assert.strictEqual(P.formatCount(123456789), '1.2亿');
  assert.strictEqual(P.formatCount(999), '999');
  assert.strictEqual(P.formatCount('abc'), '0');
  assert.ok(/^\d{2}-\d{2} \d{2}:\d{2}$/.test(P.formatClock('2026-11-08T09:04:35.939Z')));
  assert.strictEqual(P.formatClock(''), '');
});

t('来源与页签都走白名单', () => {
  assert.strictEqual(P.normalizeSource('website'), 'website');
  assert.strictEqual(P.normalizeSource('<script>'), 'summary');
  assert.strictEqual(P.normalizeTab('views'), 'views');
  assert.strictEqual(P.normalizeTab('bogus'), 'words');
});

/* ---------------- 3. 后台数据通道 ---------------- */
console.log('\n[3] 后台抓取 / 缓存 / 隐私');

t('后台只从三个公开端点 GET，且不附带凭据', () => {
  ['ai-catcher/ai-data-server', 'xbangdan.com/words/', 'xbangdan.com/hot.json',
    "credentials: 'omit'", "referrerPolicy: 'no-referrer'", "cache: 'no-store'",
    'xam_xrank_get', 'XR_TTL', 'xrCacheKey', 'xrInflight']
    .forEach((k) => assert.ok(backgroundJs.indexOf(k) >= 0, '后台缺 ' + k));
  assert.ok(backgroundJs.indexOf('chrome.permissions.contains') >= 0, '缺权限检查');
});

t('缓存命中 / 并发去重 / 失败回退三条路径齐全', () => {
  assert.ok(backgroundJs.indexOf('now - fetchedAt < XR_TTL') >= 0, '缺 TTL 命中');
  assert.ok(backgroundJs.indexOf('xrInflight.has(key)') >= 0, '缺并发去重');
  assert.ok(backgroundJs.indexOf('stale: true') >= 0, '缺失败回退');
  assert.ok(backgroundJs.indexOf('xam_xrank_clear_cache') >= 0, '缺清缓存入口');
  assert.ok(backgroundJs.indexOf('AI 汇总榜结构已变化') >= 0, '缺结构校验');
});

t('组件不直接联网、不请求 X API', () => {
  assert.ok(rankJs.indexOf('xam_xrank_get') >= 0);
  assert.ok(!/\bfetch\s*\(/.test(rankJs), '组件不该自己 fetch');
  assert.ok(rankJs.indexOf('XMLHttpRequest') < 0, '组件不该用 XHR');
  assert.ok(backgroundJs.indexOf('api.x.com') < 0, '不该请求 X 官方 API');
});

t('外部文本用 textContent 写入，链接走白名单', () => {
  assert.ok(!/innerHTML\s*=/.test(rankJs), '渲染层不该用 innerHTML 拼外部数据');
  assert.ok(rankJs.indexOf('function el(tag, cls, text)') >= 0);
  assert.ok(rankJs.indexOf('n.textContent = String(text)') >= 0);
  assert.ok(rankJs.indexOf('openUrl') >= 0);
  assert.ok(rankJs.indexOf('xam_open_tab') >= 0);
});

t('Shadow DOM 挂载到 X 右栏并带自愈', () => {
  ["attachShadow({ mode: 'open' })", 'sidebarColumn', 'SearchBox_Search_Input',
    'MutationObserver', 'armWatchdog', 'data-theme', 'xrk-card']
    .forEach((k) => assert.ok(rankJs.indexOf(k) >= 0 || rankCss.indexOf(k) >= 0, '缺 ' + k));
  assert.ok(rankCss.indexOf(':host([data-theme="dark"])') >= 0, '缺深色主题');
});

/* ---------------- 4. 设置与弹窗 ---------------- */
console.log('\n[4] 设置页 / 弹窗 / 文档');

t('settings：X 榜单默认开、来源与筛选严格归一', () => {
  const sctx = {
    window: {},
    chrome: { storage: { local: { get: (k, cb) => cb({}), set: (o, cb) => { if (cb) cb(); } },
      onChanged: { addListener: () => {} } } }
  };
  vm.createContext(sctx);
  vm.runInContext(settingsJs, sctx);
  const SET = sctx.window.XAM.settings;
  assert.strictEqual(SET.DEFAULTS.xRankEnabled, true);
  assert.strictEqual(SET.DEFAULTS.xRankSource, 'summary');
  const d = SET.normSettings(null);
  assert.strictEqual(d.xRankEnabled, true);
  assert.strictEqual(d.xRankSource, 'summary');
  assert.strictEqual(SET.normSettings({ xRankSource: 'evil' }).xRankSource, 'summary');
  assert.strictEqual(SET.normSettings({ xRankTab: 'evil' }).xRankTab, 'words');
  assert.strictEqual(SET.normSettings({ xRankFilters: { rate: { hours: 99 } } }).xRankFilters.rate.hours, 3);
  assert.ok(settingsJs.indexOf("'xRankFilters'") >= 0, 'saveSettings 深合并漏了 xRankFilters');
});

t('设置页：开关 / 来源 / 清空缓存与隐私说明齐全', () => {
  ['id="xRankEnabled"', 'id="xRankSource"', 'id="xRankClear"', 'raw.githubusercontent.com',
    'xbangdan.com', '不上传任何本机数据'].forEach((k) =>
    assert.ok(optionsHtml.indexOf(k) >= 0, '设置页缺 ' + k));
  ["$('xRankEnabled').addEventListener('change'", "bindSelect('xRankSource', 'xRankSource')",
    "xam_xrank_clear_cache", 'xam_xrank_bust', 'forceXRankReload'].forEach((k) =>
    assert.ok(optionsJs.indexOf(k) >= 0, '设置页逻辑缺 ' + k));
  assert.ok(rankJs.indexOf('changes.xam_xrank_bust') >= 0, '组件没监听清缓存广播');
});

t('弹窗：流速榜页签加快捷开关与来源切换', () => {
  ['id="qXRank"', 'id="qXRankSource"', 'X 榜单 · 全站热点'].forEach((k) =>
    assert.ok(popupHtml.indexOf(k) >= 0, '弹窗缺 ' + k));
  ['function renderXRank', 'renderXRank(s);', 'xRankEnabled: on', // 第十八轮 B：开启手势内申请榜单域名，先取 on 再保存+申请
    'xRankSource: e.target.value'].forEach((k) =>
    assert.ok(popupJs.indexOf(k) >= 0, '弹窗逻辑缺 ' + k));
});

t('备份导出补上 X 榜单界面状态（不含可再生的大缓存）', () => {
  assert.ok(optionsJs.indexOf("'xam_xrank_ui_v1'") >= 0);
  assert.ok(optionsJs.indexOf("'xam_xrank_cache_v1'") < 0, '缓存不该进备份');
});

t('README / CHANGELOG / STORE 写明数据源、口径与权限', () => {
  ['X 榜单', '不向 X 多发一个请求', 'ai-catcher/ai-data-server', '10 分钟缓存'].forEach((k) =>
    assert.ok(README.indexOf(k) >= 0, 'README 缺 ' + k));
  ['v1.9.52', '话题榜', 'AI 汇总', '不请求 X 官方 API'].forEach((k) =>
    assert.ok(CHANGELOG.indexOf(k) >= 0, 'CHANGELOG 缺 ' + k));
  ['raw.githubusercontent.com', 'xbangdan.com', '六段', '不含账号与本机数据']
    .forEach((k) => assert.ok(STORE.indexOf(k) >= 0, 'STORE 缺 ' + k));
});
