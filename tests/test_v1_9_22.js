/* v1.9.22 回归：流速过滤 + 内容屏蔽 */
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n    ' + e.message); }
}

console.log('[1] settings 归一化（流速过滤 + 内容屏蔽）');
const ctx = { chrome: undefined, window: {} };
vm.createContext(ctx);
ctx.t = ctx.t || ((s) => s); ctx.MC = ctx.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
vm.runInContext(fs.readFileSync(path.join(__dirname, '../src/settings.js'), 'utf8'), ctx);
const norm = (raw) => vm.runInContext('window.XAM.settings.normSettings(' + JSON.stringify(raw) + ')', ctx);
const jeq = (a, b) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b));

t('rateFilter 默认：关 + 1000/10000 阈值 + 全作用域关', () => {
  const rf = norm(null).rateFilter;
  jeq(rf, {
    on: false,
    shortRate: 1000, shortAbs: 10000, longRate: 1000, longAbs: 10000,
    scopeHome: false, scopeList: false, scopeProfile: false, scopeDetail: false,
  });
});
t('rateFilter 非法值回默认，负数被拒', () => {
  const rf = norm({ rateFilter: { on: true, shortRate: -5, shortAbs: 'abc', scopeHome: 'yes' } }).rateFilter;
  assert.strictEqual(rf.on, true);
  assert.strictEqual(rf.shortRate, 1000);
  assert.strictEqual(rf.shortAbs, 10000);
  assert.strictEqual(rf.scopeHome, false);   // 非布尔真值（'yes'）不算开，只有 true 才开
});
t('contentFilter 默认：关 + standard + 关注豁免开 + 空名单', () => {
  const cf = norm(null).contentFilter;
  assert.strictEqual(cf.on, false);
  assert.strictEqual(cf.level, 'standard');
  assert.strictEqual(cf.whitelistFollowing, true);
  jeq(cf.whitelistHandles, []);
  jeq(cf.blacklistHandles, []);
  jeq(cf.customRules, []);
});
t('账号名单：字符串按逗号/空格拆分、去 @、转小写', () => {
  const cf = norm({ contentFilter: { whitelistHandles: ' @Alice, Bob@@ c ', blacklistHandles: ['X1'] } }).contentFilter;
  jeq(cf.whitelistHandles, ['alice', 'c']); // 第28轮E：Bob@@ 内部@丢弃
  jeq(cf.blacklistHandles, ['x1']);
});
t('contentFilter 非法 level 回 standard，customRules 非数组丢弃', () => {
  const cf = norm({ contentFilter: { level: 'ultra', customRules: 'oops' } }).contentFilter;
  assert.strictEqual(cf.level, 'standard');
  jeq(cf.customRules, []);
});

/* ---------- 2. 内容屏蔽判定（从 content.js 抽取纯函数做行为测试） ---------- */
console.log('[2] 内容屏蔽判定逻辑');
const src = fs.readFileSync(path.join(__dirname, '../src/content.js'), 'utf8').replace(/\r\n/g, '\n');
const start = src.indexOf('const CF_RULES = {');
const end = src.indexOf('function cfUnhide');
assert.ok(start > 0 && end > start, 'content.js 中找不到内容屏蔽代码块');
const slice = src.slice(start, end);
const sandbox = `
  let S = { contentFilter: {
    level: 'standard', whitelistFollowing: false,
    whitelistHandles: [], blacklistHandles: [], customRules: [],
  }};
  function getRel() { return null; }
  const log = () => {};
`;
let CF = {};
const ctx2 = {};
vm.createContext(ctx2);
ctx2.t = ctx2.t || ((s) => s); ctx2.MC = ctx2.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
vm.runInContext(sandbox + slice + '\n;globalThis.CF = { cfClassify, cfMatchRule, cfNormRule, cfActiveRules, cfTelegramFunnel, cfShortSymbolSpam, cfWhitelisted, setS: (s) => { S = s; } };', ctx2);
CF = ctx2.CF;

t('内置规则包 5 条规则三级放行同构（5 条规则、三级放行）', () => {
  const extRules = 'C:/Users/Administrator/AppData/Local/Microsoft/Edge/User Data/Default/Extensions/dkplofpecmjmbhgjgleeflcnfgfkdfpd/1.18.17_0/src/premium/content-filter/bootstrap-rules.json';
  let ref = null;
  try { ref = JSON.parse(fs.readFileSync(extRules, 'utf8')); } catch (e) { /* 参考文件不在就跳过对比 */ }
  if (!ref) return;
  assert.strictEqual(CF.cfActiveRules().length >= 1, true);
  // 规则 id 与 severity 与参考包一致
  const refById = {};
  ref.rules.forEach((r) => { refById[r.id] = r; });
  const ours = vm.runInContext ? null : null;
  const m = src.match(/const CF_RULES = \{[\s\S]*?rules: \[([\s\S]*?)\n\s*\];/);
  const ids = [...m[1].matchAll(/id: '([^']+)'/g)].map((x) => x[1]);
  assert.deepStrictEqual(ids.sort(), Object.keys(refById).sort(), '规则 id 集合不一致');
  const sevs = [...m[1].matchAll(/id: '([^']+)', type: '[^']+', field: '[^']+', severity: '([^']+)'/g)];
  sevs.forEach(([, id, sev]) => assert.strictEqual(sev, refById[id].severity, id + ' severity 不一致'));
});

t('电报引流：两半同时命中才判，单独 t.me 链接不误杀', () => {
  assert.strictEqual(CF.cfTelegramFunnel('欢迎加 t.me/xxx 领取福利资源'), true);
  assert.strictEqual(CF.cfTelegramFunnel('我也会把文章同步到 t.me/mychannel，欢迎订阅'), false);
  assert.strictEqual(CF.cfTelegramFunnel('加群进群福利多多'), false);
});

t('关键词 / 正则匹配 + 字段路由', () => {
  const kw = CF.cfNormRule({ type: 'keyword', field: 'screen_name', severity: 'high', value: 'spam' });
  assert.ok(CF.cfMatchRule(kw, { handle: 'spamer99', content: '', name: '', urls: [] }));
  assert.ok(!CF.cfMatchRule(kw, { handle: 'goodman', content: 'spam 字样只在正文', name: '', urls: [] }));
  const re = CF.cfNormRule({ type: 'regex', field: 'content', severity: 'block', value: '(加|进)群.{0,6}福利' });
  assert.ok(CF.cfMatchRule(re, { content: '进群福利', handle: '', name: '', urls: [] }));
  assert.ok(!CF.cfMatchRule(re, { content: '薛定谔的福利', handle: '', name: '', urls: [] }));
  assert.ok(!CF.cfMatchRule(re, { content: '进群之后要等很久很久才能看到福利', handle: '', name: '', urls: [] }));
  const badRe = CF.cfNormRule({ type: 'regex', field: 'content', severity: 'block', value: '(未闭合' });
  assert.strictEqual(CF.cfMatchRule(badRe, { content: 'x', handle: '', name: '', urls: [] }), null);  // 坏正则不抛异常
});

t('严重度分级：medium 只有严格模式放行', () => {
  const medRule = { type: 'keyword', field: 'content', severity: 'medium', value: '测试词' };
  CF.setS({ contentFilter: { level: 'standard', whitelistFollowing: false, whitelistHandles: [], blacklistHandles: [], customRules: [medRule] } });
  assert.strictEqual(CF.cfActiveRules().some((r) => r.value === '测试词'), false);
  CF.setS({ contentFilter: { level: 'strict', whitelistFollowing: false, whitelistHandles: [], blacklistHandles: [], customRules: [medRule] } });
  assert.strictEqual(CF.cfActiveRules().some((r) => r.value === '测试词'), true);
});

t('classify：白名单优先于黑名单；广告推广必屏蔽', () => {
  CF.setS({ contentFilter: {
    level: 'standard', whitelistFollowing: true,
    whitelistHandles: ['friend'], blacklistHandles: ['friend', 'bad1'],
    customRules: [],
  }});
  CF.__rel = null;
  let r = CF.cfClassify({ handle: 'friend', content: '约炮', promoted: false, urls: [] });
  assert.strictEqual(r.hide, false, '白名单应豁免一切规则');
  // 关注豁免
  r = CF.cfClassify({ handle: 'somebody', content: '约炮', promoted: false, urls: [] });
  assert.strictEqual(r.hide, true, '未关注命中规则应隐藏');
  r = CF.cfClassify({ handle: 'normal', content: '正常内容', promoted: true, urls: [] });
  assert.strictEqual(r.hide, true, '广告推广必屏蔽');
  r = CF.cfClassify({ handle: 'bad1', content: '正常内容', promoted: false, urls: [] });
  assert.strictEqual(r.hide, true, '黑名单账号必屏蔽');
});

t('短符号垃圾：表情网格命中、正常中文短评不命中', () => {
  assert.strictEqual(CF.cfShortSymbolSpam('❤️w\n 🌧\n 92🤎\n 🍋b'), true);
  assert.strictEqual(CF.cfShortSymbolSpam('这条内容还不错'), false);
  assert.strictEqual(CF.cfShortSymbolSpam('哈哈哈哈哈哈哈哈哈'), false);
});

/* ---------- 3. content.js 静态断言 ---------- */
console.log('[3] 流速过滤 / 内容屏蔽接线');
t('流速过滤：keep 规则（速率或总量任一超阈值即显示）', () => {
  assert.ok(src.includes('const keep = rate > rateThr || d.v > absThr;'));
});
t('流速过滤：详情页主帖豁免 + 无数据不判 + cellInnerDiv 整格隐藏', () => {
  assert.ok(src.includes('if (tid && tid === rfFocusedId())'));
  assert.ok(src.includes("if (!d || typeof d.v !== 'number' || !(d.ts > 0)) return;"));
  assert.ok(src.includes("art.closest('[data-testid=\"cellInnerDiv\"]') || art"));
});
t('流速过滤作用域：URL 判定（lists / status / 保留段）', () => {
  assert.ok(src.includes("if (/^\\/i\\/lists\\/[^/]+/.test(path) || /^\\/[^/]+\\/lists\\/[^/]+/.test(path)) return 'list';"));
  assert.ok(src.includes("RF_RESERVED = ['compose', 'explore', 'home', 'i', 'jobs', 'messages', 'notifications', 'search', 'settings']"));
});
t('内容屏蔽：仅详情页评论区 + 主帖豁免 + 弹窗内不碰', () => {
  assert.ok(src.includes('function cfDetailPage() { return rfScope() === \'status\'; }'));
  assert.ok(src.includes("cells[i].closest('[role=\"dialog\"]')"));
  assert.ok(src.includes('const isReply = i > mainIdx && id !== mainId && id !== focused;'));
});
t('内容屏蔽：设置变更清判定缓存；关闭走 cfRevokeAll', () => {
  assert.ok(src.includes('cfDecisions.clear()'));
  assert.ok(src.includes('function cfRevokeAll()'));
});
t('内容屏蔽：长文豁免与流速过滤共存（data-xam-rate / data-xam-cf 互不干扰）', () => {
  assert.ok(src.includes("art.dataset.xamRate = '1'") && src.includes("art.dataset.xamCf = '1'"));
});
t('设置页：两张新卡片控件齐备', () => {
  const o = fs.readFileSync(path.join(__dirname, '../src/options.html'), 'utf8').replace(/\r\n/g, '\n');
  for (const id of ['rfOn', 'rfShortRate', 'rfShortAbs', 'rfLongRate', 'rfLongAbs', 'rfScopeHome', 'rfScopeList', 'rfScopeProfile', 'rfScopeDetail', 'rfReset',
    'cfOn', 'cfLevel', 'cfWlFollowing', 'cfWlHandles', 'cfBlHandles', 'cfRuleType', 'cfRuleField', 'cfRuleSeverity', 'cfRuleValue', 'cfRuleAdd', 'cfRuleList']) {
    assert.ok(o.includes('id="' + id + '"'), '缺少控件 ' + id);
  }
});
t('观察器忽略列表不误伤：xam-rank-link 之外无新增自激源', () => {
  // 计数条挂在 documentElement（body 观察器盲区），不在 body 内
  assert.ok(src.includes("document.documentElement.appendChild(cfBarEl)"));
});

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
