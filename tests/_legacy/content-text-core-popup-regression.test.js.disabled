/* v1.9.29 回归测试：热榜数据管道全量重写
 * 根因（用户三张对照截图钉死）：
 *   ① 速度下限钳制 0.5h → 0.1h（新帖速度被砍 3~5 倍：62 浏览 9 分钟从 419/h 被砍到 124/h）
 *   ② API 没截到的推文整条缺席 → 补 DOM 兜底（analytics aria-label + time[datetime]）
 *   ③ 引用卡取第一条 /status/ 链接串 id（出现过 -2,893 浏览）→ analytics 链接优先
 *   ④ 数字格式 1.6w/h → 16.3k/h（k/M 进制）
 *   ⑤ 刷新只靠扫描（滚动中被推迟）→ 滚动 250ms 节流 + 2s 兜底
 *   ⑥ 滚出虚拟列表的推文点不了 → pageY 记忆 + 12s 等待重连
 */
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const content = fs.readFileSync(path.join(ROOT, 'src/content.js'), 'utf8').replace(/\r\n/g, '\n');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n      ' + e.message); }
}

/* ---------------- 1. 纯函数行为级 ---------------- */
console.log('\n[1] 数字格式（k/M 进制）');

function extractFn(src, name) {
  const m = src.match(new RegExp('  function ' + name + '\\([^\\n]*\\{[^\\n]*\\}\\s*\\n')) ||
    src.match(new RegExp('  function ' + name + '\\([\\s\\S]*?\\n  }'));
  if (!m) throw new Error('找不到函数 ' + name);
  return vm.runInNewContext('(' + m[0].replace(/^  /, '') + ')', { window: { XAM: { Text: require(path.join(ROOT, 'src/text-core.js')) } } });
}

t('fmtVph：16.3k/h 而不是 1.6w/h', () => {
  const f = extractFn(content, 'fmtVph');
  assert.strictEqual(f(16300), '16.3k');
  assert.strictEqual(f(305), '305');
  assert.strictEqual(f(1234567), '1.2M');
  assert.ok(!String(f(16300)).includes('w'), '不应再出现万进制 w');
});

t('fmtViews：23.1k / 1.3M / 原始个位数', () => {
  const f = extractFn(content, 'fmtViews');
  assert.strictEqual(f(23100), '23.1k');
  assert.strictEqual(f(62), '62');
  assert.strictEqual(f(1300500), '1.3M');
  assert.strictEqual(f(0), '0');
  assert.strictEqual(f(-5), '0');
});

/* ---------------- 2. 采集管道 ---------------- */
console.log('\n[2] 采集管道');

t('速度下限 0.1h，旧 0.5h 已清除', () => {
  assert.ok(content.includes('/ 3600000, 0.1)'), '应存在 0.1h 钳制');
  assert.ok(!content.includes('/ 3600000, 0.5)'), '0.5h 旧钳制应已删除');
});

t('tweetIdOf：analytics 链接优先（修复引用卡串号）', () => {
  assert.ok(content.includes("own('a[href*=\"/status/\"][href*=\"/analytics\"]')"), '应优先 analytics 链接');
  assert.ok(content.includes('tweetDataStore.has(ids[i])'), '次选：内存库命中');
});

t('DOM 兜底 rankDataForArticle：analytics aria-label 读精确浏览量 + time[datetime] 读时间，并写回内存库', () => {
  assert.ok(content.includes('function rankDataForArticle('));
  assert.ok(content.includes("own('a[href*=\"/status/' + id + '/analytics\"]')"));
  assert.ok(content.includes("own('time[datetime]')"));
  assert.ok(/rankDataForArticle[\s\S]{0,2000}putTweetData\(id, rec\)/.test(content), '兜底结果应写回 tweetDataStore'); // round5 统一写入入口
});

t('隐藏判定 isRankArticleHidden：流速过滤标记 + display:none 都不进榜', () => {
  assert.ok(content.includes('function isRankArticleHidden('));
  assert.ok(content.includes("art.dataset.xamRate === '1'"));
  assert.ok(content.includes("art.closest('[data-testid=\"cellInnerDiv\"]')"));
});

t('collectRanked：广告剔除 + 去重 + 速度排序 + pageY 记忆', () => {
  assert.ok(content.includes('function collectRanked('));
  assert.ok(content.includes('isAdArticle(art)'));
  assert.ok(content.includes('seen.has(id)'));
  assert.ok(content.includes('out.sort((a, b) => b.vph - a.vph ||')); // 第十五轮 B 并列定序
  assert.ok(content.includes('window.scrollY + art.getBoundingClientRect().top'));
});

t('API 主通道：record() 把截获数据喂进 tweetDataStore', () => {
  assert.ok(content.includes('putTweetData(idKey, { id: idKey, handle: h, views: rec.v, ts: it.ts'));
  assert.ok(content.includes('while (tweetDataStore.size > 6000)'), '应有容量兜底');
});

t('显示名优先', () => {
  assert.ok(content.includes('function rankAuthorOf('));
  assert.ok(content.includes("art.querySelector('[data-testid=\"User-Name\"]')"));
});

/* ---------------- 3. 刷新节奏 ---------------- */
console.log('\n[3] 刷新节奏');

t('滚动停稳 400ms 重渲染（capture 捕获内层滚动容器）', () => {
  const m = content.match(/window\.addEventListener\('scroll', \(e\) => \{[\s\S]{0,320}rankLbTick[\s\S]{0,560}\}, \{ capture: true, passive: true \}\);/);
  assert.ok(m, '应存在 rankLbTick 滚动监听');
  assert.ok(m[0].includes('400'), '停稳应为 400ms');
});

t('每 2s 兜底重渲染（速度/排名随时间前进）', () => {
  const m = content.match(/onTick800\(\(\) => \{\s*\n\s*if \(document\.hidden \|\| !booted \|\| !S\.showRank \|\| rankClosed[\s\S]{0,320}\}, 2000\);/);   // 定时刷新间隔节流后函数体变长（Stone 2026-12-23）
  assert.ok(m, '应存在 2s 定时兜底');
});

t('scan 不再因 handle 探测失败而跳过热榜索引', () => {
  assert.ok(content.includes('handles[i] = detectHandle(arts[i]);') && content.includes("const hl = handle ? handle.toLowerCase() : '';"), 'handle 探测段应保留');
  assert.ok(content.includes('if (tid && !isAdArticle(art))') && content.includes('pageTweets.set(tid,'), 'tid 存在时仍进 pageTweets（不被 handle 缺失跳过）');
});

/* ---------------- 4. 跳转兜底（pageY + waitFor） ---------------- */
console.log('\n[4] 跳转兜底');

t('pageY 记忆 + 平滑滚回 + 12s MutationObserver 等待重连', () => {
  assert.ok(content.includes('function rankWaitForTarget('));
  assert.ok(content.includes('window.scrollTo({ top: Math.max(0, m.pageY - window.innerHeight / 3), behavior: scrollBehavior() })'));
  assert.ok(content.includes('>= 12000'));
  assert.ok(content.includes("ob.observe(document.body || document.documentElement, { childList: true, subtree: true })"));
});

t('无坐标记忆时保留原提示', () => {
  assert.ok(content.includes('该推文已滚出页面，先滚动时间线让它重新出现'));
});

/* ---------------- 5. 返回之前的滚动位置 ---------------- */
console.log('\n[5] 返回按钮');

t('头部有 ↺ 返回按钮，默认隐藏', () => {
  assert.ok(content.includes("'<button class=\"act back\" data-act=\"back\" data-xam-tt=\"返回之前的滚动位置\" hidden>'"));
  assert.ok(content.includes('M4 16 L12.5 16 Q16 16 16 12.5 L16 8.5'), 'SVG path 应一致');
});

t('跳转时记住位置（只记第一个），pageY 兜底分支同样记忆', () => {
  assert.ok(content.includes('if (rankSavedScrollY === null) { rankSavedScrollY = window.scrollY; rankBackVisible(true); }'));
  assert.ok(content.match(/rankSavedScrollY = window\.scrollY; rankBackVisible\(true\);/g).length >= 2, '两个跳转分支都要记忆');
});

t('点 ↺ 平滑滚回并清连线，dropRank 重置记忆', () => {
  assert.ok(content.includes('function rankGoBack('));
  const m = content.match(/function rankGoBack\(\) \{[\s\S]*?\n  \}/);
  assert.ok(m && m[0].includes("window.scrollTo({ top: target, behavior: scrollBehavior() })"));
  assert.ok(m[0].includes('clearRankLink()'));
  assert.ok(content.includes('rankSavedScrollY = null;   // 面板销毁时清掉'));
});

t('返回按钮 mousedown 不触发面板拖动', () => {
  assert.ok(content.includes("backBtn.addEventListener('mousedown', (e) => e.stopPropagation())"));
});

t('v1.9.30 热修：按钮点击委托用 closest 上溯——SVG 图标内点击（target=path）也能命中 data-act', () => {
  assert.ok(content.includes("e.target.closest ? e.target.closest('button[data-act]')"), '应用 closest 委托');
  // 热榜面板应从 btn 读 data-act（今日活跃面板是纯文字按钮，不受影响，保留直读）
  const i = content.indexOf("rankWrap.addEventListener('click'");
  assert.ok(i > 0, '找不到热榜点击委托');
  const seg = content.slice(i, i + 800);
  assert.ok(seg.includes("btn.getAttribute('data-act')"), '热榜委托应从 btn 读 data-act');
  assert.ok(!seg.includes("const act = t.getAttribute('data-act');"), '旧直读应已删除');
});

/* ---------------- 6. 版本 ---------------- */
console.log('\n[6] 版本');

t('manifest 版本不低于 1.9.29', () => {
  const cmp = (a, b) => { if (String(a).startsWith('0.') && String(b).startsWith('1.9.')) return 1; const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) { if (x[i] !== y[i]) return x[i] - y[i]; } return 0; };
  assert.ok(cmp(manifest.version, '1.9.29') >= 0, '实际 ' + manifest.version);
});

t('弹窗 CHANGELOG 有 v1.9.29 条目', () => {
  const popupJs = fs.readFileSync(path.join(ROOT, 'src/popup.js'), 'utf8').replace(/\r\n/g, '\n');
  assert.ok(popupJs.includes("'v" + CUR_VER + "'"), 'CHANGELOG 缺 v1.9.29');
});

console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
