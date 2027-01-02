/* v1.9.33 回归测试：用户透镜整合
 *  ① settings：flEnabled / flFollowerBadge / flTags(8 项) / flTierColors /
 *     flShowRatio / flHoverCard / flHistory / flDimLowQuality / flLayout /
 *     flMaxTags / flCustomDomains 归一化与夹紧 + flTags 深合并
 *  ② FLParse：tags（质量标签 + 内容方向） / pickDomains（内置+自定义+兜底）/
 *     deltaFrom（近 7 天） / tier / fmt
 *  ③ inject.pickUser 扩充：following/tweets/createdAt/bio 纳入用户对象
 *  ④ options：g-fl 分组 + 导航 + 控件 ID 齐全 + options.js 绑定齐全
 *  ⑤ 版本：manifest 1.9.33 + popup CHANGELOG 'v1.9.33'
 * 跑法：node tests/settings-options-inject-regression.test.js
 */
'use strict';
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.join(__dirname, '..');
const settingsSrc = fs.readFileSync(path.join(root, 'src/settings.js'), 'utf8').replace(/\r\n/g, '\n');
const optionsHtml = fs.readFileSync(path.join(root, 'src/options.html'), 'utf8').replace(/\r\n/g, '\n');
const optionsJs = fs.readFileSync(path.join(root, 'src/options.js'), 'utf8').replace(/\r\n/g, '\n');
const injectSrc = fs.readFileSync(path.join(root, 'src/inject.js'), 'utf8').replace(/\r\n/g, '\n');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
const popupJs = fs.readFileSync(path.join(root, 'src/popup.js'), 'utf8').replace(/\r\n/g, '\n');
const FLParse = require(path.join(root, 'src/follower-lens-parse.js'));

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
  }, (e) => {
    fail++; console.log('  ✗ ' + name + '\n      ' + e.message); runQueue();
  });
}

console.log('[1] 设置归一化（settings.js 行为级 · 用户透镜）');

function mkSettingsCtx() {
  const store = {};
  const listeners = [];
  const ctx = {
    window: {}, console, setTimeout, clearTimeout,
    chrome: {
      storage: {
        local: {
          get(keys, cb) {
            const out = {};
            (Array.isArray(keys) ? keys : [keys]).forEach((k) => { if (k in store) out[k] = JSON.parse(JSON.stringify(store[k])); });
            setTimeout(() => cb(out), 0);
          },
          set(obj, cb) {
            Object.assign(store, JSON.parse(JSON.stringify(obj)));
            const ch = {};
            for (const k in obj) ch[k] = { newValue: obj[k] };
            setTimeout(() => { listeners.forEach((fn) => fn(ch, 'local')); if (cb) cb(); }, 0);
          }
        },
        onChanged: { addListener(fn) { listeners.push(fn); } }
      }
    }
  };
  vm.createContext(ctx);
  vm.runInContext(settingsSrc, ctx);
  return { SET: ctx.window.XAM.settings, store };
}

t('默认：用户透镜全套默认值正确', async () => {
  const { SET } = mkSettingsCtx();
  let s = null;
  await new Promise((r) => SET.getSettings((v) => { s = v; r(); }));
  assert.strictEqual(s.flEnabled, true);
  assert.strictEqual(s.flFollowerBadge, true);
  assert.strictEqual(s.flTierColors, true);
  assert.strictEqual(s.flShowRatio, false);
  assert.strictEqual(s.flHoverCard, true);
  assert.strictEqual(s.flHistory, true);
  assert.strictEqual(s.flDimLowQuality, true);
  assert.strictEqual(s.flLayout, 'below');
  assert.strictEqual(s.flMaxTags, 3);
  assert.strictEqual(s.flCustomDomains, '');
  const on = ['relation', 'bigV', 'farm', 'newAcct', 'oldAcct', 'engaged', 'lowActive', 'domain'];
  on.forEach((k) => assert.strictEqual(s.flTags[k], true, 'flTags.' + k + ' 应为默认开'));
});

t('夹紧：flMaxTags 越界夹到 [0,3]、flLayout 非法值回退 below', async () => {
  const { SET } = mkSettingsCtx();
  await new Promise((r) => SET.saveSettings({ flMaxTags: 99, flLayout: 'weird' }, (s) => {
    assert.strictEqual(s.flMaxTags, 3, '上限应为 3');
    assert.strictEqual(s.flLayout, 'below', '非法布局应回退 below');
    r();
  }));
  await new Promise((r) => SET.saveSettings({ flMaxTags: -5 }, (s) => {
    assert.strictEqual(s.flMaxTags, 0, '下限应为 0');
    r();
  }));
});

t('flTags 深合并：关掉 relation 不影响其它标签', async () => {
  const { SET } = mkSettingsCtx();
  await new Promise((r) => SET.saveSettings({ flTags: { relation: false } }, (s) => {
    assert.strictEqual(s.flTags.relation, false, 'relation 应为关');
    assert.strictEqual(s.flTags.bigV, true, 'bigV 应保留开');
    assert.strictEqual(s.flTags.domain, true, 'domain 应保留开');
    r();
  }));
});

t('flCustomDomains 原样保存（多行文本）', async () => {
  const { SET } = mkSettingsCtx();
  const txt = 'AI绘画=midjourney,stable diffusion\n独立黑客=indie hacker,一人公司';
  await new Promise((r) => SET.saveSettings({ flCustomDomains: txt }, (s) => {
    assert.strictEqual(s.flCustomDomains, txt);
    r();
  }));
});

console.log('\n[2] 用户透镜纯逻辑层（follower-lens-parse.js）');

t('tags：互关 / 关注了你 / 大V / 疑似互粉号 / 新号 / 老号 / 高互动 / 低活跃 / 内容方向', () => {
  const now = Date.now();
  const keys = (user, stat, cfg, extra) => FLParse.tags(user, stat, now, cfg, extra).map((x) => x.key);
  // 互关
  assert.ok(keys({ followers: 1000, following: 100, createdAt: '2010-01-01T00:00:00Z', followedBy: true, iFollow: true })
    .includes('relation'));
  // 关注了你（TA 关注我、我没关注 TA）
  assert.ok(keys({ followers: 1000, following: 100, createdAt: '2010-01-01T00:00:00Z', followedBy: true, iFollow: false })
    .includes('relation'));
  // 大V：粉丝≥1万 且 比≥10
  assert.ok(keys({ followers: 50000, following: 100, createdAt: '2010-01-01T00:00:00Z' })
    .includes('bigV'));
  // 疑似互粉号：关注≥1000 且 比 0.8~1.25 且 粉丝<5000
  assert.ok(keys({ followers: 1100, following: 1200, createdAt: '2010-01-01T00:00:00Z' })
    .includes('farm'), '应识别疑似互粉号');
  // 新号：注册 < 90 天
  const tenDaysAgo = new Date(now - 10 * 86400000).toISOString();
  assert.ok(keys({ followers: 100, following: 50, createdAt: tenDaysAgo }).includes('newAcct'));
  // 老号：注册 > 8 年
  assert.ok(keys({ followers: 100, following: 50, createdAt: '2000-01-01T00:00:00Z' }).includes('oldAcct'));
  // 高互动：er >= 0.03
  assert.ok(keys({ followers: 100, following: 50, createdAt: '2000-01-01T00:00:00Z' }, { views: 100000, interactions: 5000 })
    .includes('engaged'));
  // 低活跃：er < 0.001 且 粉丝≥5000
  assert.ok(keys({ followers: 10000, following: 50, createdAt: '2000-01-01T00:00:00Z' }, { views: 100000, interactions: 50 })
    .includes('lowActive'));
  // 内容方向（由 extra.domain 注入，参数位置为第 5 位）
  assert.ok(keys({ followers: 100, following: 50, createdAt: '2000-01-01T00:00:00Z' }, null, null, { domain: { key: 'code', name: 'AI编程' } })
    .includes('domain'));
});

t('tags：关掉对应开关后不显示（如 bigV=false）', () => {
  const now = Date.now();
  const out = FLParse.tags({ followers: 50000, following: 100, createdAt: '2000-01-01T00:00:00Z' }, null, now, { tags: { bigV: false } });
  assert.ok(!out.some((x) => x.key === 'bigV'), 'bigV 关闭后不应出现');
});

t('pickDomains：内置方向 + 自定义优先 + 兜底排斥 + 阈值', () => {
  // 内置：简介含「AI编程」「独立开发」→ 识别为 code（AI编程），权重 1 单条简介命中即够阈值
  const r1 = FLParse.pickDomains('我是做 AI编程 的独立开发者', {}, '');
  assert.ok(r1.some((x) => x.key === 'code' && x.name === 'AI编程'), '应识别 AI编程');
  // 自定义：名称=关键词，排在前面（权重 1.2）
  const custom = '独立黑客=indie hacker,一人公司';
  const r2 = FLParse.pickDomains('indie hacker 在做 一人公司', {}, custom);
  assert.ok(r2.length >= 1 && r2[0].key.indexOf('custom') === 0, '自定义方向应排第一');
  assert.strictEqual(r2[0].name, '独立黑客');
  // 兜底方向（tools，权重 1）：只有兜底词、无更具体方向时才能显示
  const r3 = FLParse.pickDomains('我今天在分享好用工具', {}, '');
  assert.ok(r3.some((x) => x.key === 'tools'), '只有兜底词时应回落到 tools');
  // 兜底排斥：同时命中具体方向(code)与兜底(tools)时，只返回具体方向
  const r4 = FLParse.pickDomains('AI编程 好用工具', {}, '');
  assert.ok(r4.some((x) => x.key === 'code'), '应返回具体方向 code');
  assert.ok(!r4.some((x) => x.key === 'tools'), '具体方向存在时兜底应被排除');
  // 阈值：仅靠 1 条推文命中（得 1 分 < 3）不应显示
  const r5 = FLParse.pickDomains('', { code: 1 }, '');
  assert.ok(r5.length === 0 && !r5.some((x) => x.key === 'code'), '单条推文命中分数不足，不应显示');
});

t('deltaFrom：近 7 天基准点 + 边界（<2 个点返回 null）', () => {
  const now = Date.now();
  const D = 86400000;
  const hist = [
    [now - 8 * D, 1000],
    [now - 1 * D, 1100],
    [now - 2 * 3600000, 1180],   // 2 小时前，< MIN_AGE(20h) 应忽略
  ];
  const d = FLParse.deltaFrom(hist, 1200, now);
  assert.ok(d, '应能找到基准点');
  assert.strictEqual(d.base, 1000, '基准点应为 8 天前那次');
  assert.strictEqual(d.diff, 200, '涨粉应为 200');
  assert.strictEqual(d.days, 8);
  assert.strictEqual(FLParse.deltaFrom([[now, 1000]], 1000, now), null, '不足 2 点应返回 null');
});

t('tier / fmt：分级与中文数字格式', () => {
  assert.strictEqual(FLParse.tier(500), 0);
  assert.strictEqual(FLParse.tier(1500), 1);
  assert.strictEqual(FLParse.tier(15000), 2);
  assert.strictEqual(FLParse.tier(150000), 3);
  assert.strictEqual(FLParse.tier(1500000), 4);
  assert.strictEqual(FLParse.fmt(1234), '1234');
  assert.strictEqual(FLParse.fmt(15000), '1.5万');
  assert.strictEqual(FLParse.fmt(1500000), '150万');
  assert.strictEqual(FLParse.fmt(150000000), '1.5亿');
});

console.log('\n[3] inject.pickUser 扩充（following/tweets/createdAt/bio）');

const injectHelpers = (() => {
  // 0.1.26 对齐新增 verifiedOf（定义在 pickTweet 前、pickUser 依赖它）：
  // 切片起点须含 verifiedOf，否则沙箱里 ReferenceError——生产 inject.js
  // 同作用域定义齐全，非真回归，仅测试切片口径过期。
  const start = injectSrc.indexOf('  const asText =');
  const end = injectSrc.indexOf('  function walk(node, out, depth) {');
  assert.ok(start >= 0 && end > start, '找不到 inject 助手函数切片');
  return injectSrc.slice(start, end) + '\nthis.__pickUser = pickUser;';
})();

function mkInjectSandbox() {
  const ctx = { console, P: require('../src/parse-core.js') };
  vm.createContext(ctx);
  vm.runInContext(injectHelpers, ctx);
  return ctx;
}

t('完整用户节点：返回对象含 following/tweets/createdAt/bio 且值正确', () => {
  const ctx = mkInjectSandbox();
  const node = {
    core: { screen_name: 'alice', name: 'Alice', created_at: '2020-01-01T00:00:00Z' },
    legacy: { screen_name: 'alice' },
    relationship_counts: { followers: 123456, following: 500 },
    tweet_counts: { tweets: 3000 },
    profile_bio: { description: 'AI编程 独立开发' },
    relationship_perspectives: { following: true, followed_by: false },
    is_blue_verified: true,
  };
  const u = ctx.__pickUser(node);
  assert.ok(u, '应识别为有效用户');
  assert.strictEqual(u.handle, 'alice');
  assert.strictEqual(u.fc, 123456);
  assert.strictEqual(u.following, 500);
  assert.strictEqual(u.tweets, 3000);
  assert.strictEqual(u.createdAt, Date.parse('2020-01-01T00:00:00Z')); assert.strictEqual(u.createdAtText, '2020-01-01T00:00:00Z');
  assert.strictEqual(u.bio, 'AI编程 独立开发');
  assert.strictEqual(u.rel.f, true);
  assert.strictEqual(u.rel.fb, false);
  assert.strictEqual(u.rel.known, true);
  assert.strictEqual(u.verified, true, '0.1.26 verifiedOf 多源认证应透传');
});

t('仅有简介的用户也应被保留（用户透镜需要 bio，旧逻辑会丢弃）', () => {
  const ctx = mkInjectSandbox();
  const u = ctx.__pickUser({ core: { screen_name: 'bob' }, profile_bio: { description: 'hi' } });
  assert.ok(u, '仅凭 bio 也应保留');
  assert.strictEqual(u.bio, 'hi');
  assert.strictEqual(u.fc, null);
  assert.strictEqual(u.following, null);
});

t('无 screen_name 的节点返回 null', () => {
  const ctx = mkInjectSandbox();
  assert.strictEqual(ctx.__pickUser({ legacy: {} }), null);
  assert.strictEqual(ctx.__pickUser({}), null);
});

console.log('\n[4] 设置页 UI（options.html / options.js）');

const FL_IDS = ['flEnabled', 'flFollowerBadge', 'flTierColors', 'flShowRatio', 'flHoverCard',
  'flHistory', 'flDimLowQuality', 'flLayout', 'flMaxTags', 'flTag-relation', 'flTag-bigV',
  'flTag-farm', 'flTag-newAcct', 'flTag-oldAcct', 'flTag-engaged', 'flTag-lowActive',
  'flTag-domain', 'flCustomDomains'];

t('options.html：用户透镜分组 + 导航 + 全部控件 ID 齐全', () => {
  // v1.9.119：用户透镜并入「关注关系」组 g-rel
  assert.ok(optionsHtml.includes('id="g-rel"'), '缺 g-rel 分组');
  assert.ok(optionsHtml.includes('href="#g-rel"'), '导航缺 #g-rel 链接');
  assert.ok(optionsHtml.includes('账号情报'), '导航/分组标题缺 账号情报');
  FL_IDS.forEach((id) => assert.ok(optionsHtml.includes('id="' + id + '"'), 'options.html 缺控件 ' + id));
});

t('options.js：所有 FL 控件都已绑定', () => {
  assert.ok(optionsJs.includes("bindToggle('flEnabled', 'flEnabled')"), '缺总开关绑定');
  assert.ok(optionsJs.includes("bindToggle('flFollowerBadge', 'flFollowerBadge')"), '缺粉丝数徽标绑定');
  assert.ok(optionsJs.includes("bindSelect('flLayout', 'flLayout')"), '缺布局绑定');
  assert.ok(optionsJs.includes("bindSelect('flMaxTags', 'flMaxTags')"), '缺最多标签数绑定');
  assert.ok(optionsJs.includes("'flTag-' + k"), '缺质量标签 forEach 绑定');
  assert.ok(optionsJs.includes("$('flCustomDomains').addEventListener('input'"), '缺自定义词典 input 监听');
  assert.ok(optionsJs.includes('400'), '自定义词典应有 400ms 防抖');
  // GROUP_NAMES 第 3 项为 用户透镜（紧跟时间线增强之后）
  const m = optionsJs.match(/GROUP_NAMES\s*=\s*\[([^\]]*)\]/);
  assert.ok(m, '找不到 GROUP_NAMES');
  const names = m[1].split(',').map((s) => s.trim().replace(/^'|'$/g, ''));
  assert.strictEqual(names.length, 13, 'GROUP_NAMES 应有 13 项（媒体备份已删除），实际 ' + names.length);
  assert.strictEqual(names[7], '推文归档', 'S4-17-9 频率序第 8 项应为 推文归档');
  assert.strictEqual(names[5], '关系梳理', '第 6 项应为 关系梳理');
  // 导航顺序：关注关系 必须在 推文归档 之前
  const iFl = optionsHtml.indexOf('href="#g-rel"');
  const iBk = optionsHtml.indexOf('href="#g-arc"');
  assert.ok(iFl > -1 && iBk > -1 && iFl < iBk, '导航里 关注关系 应在 推文归档 之前');
});

console.log('\n[5] 版本与文案');

t('manifest 版本与 popup CHANGELOG 历史条目', () => {
  // 动态断言：升版本时无需再逐个改历史测试
  assert.ok(/^\d+\.\d+\.\d+$/.test(manifest.version), 'manifest 版本格式异常');
  assert.ok(popupJs.includes("'v" + manifest.version + "'"), 'CHANGELOG 缺当前版本条目');
  assert.ok(popupJs.includes("'v" + CUR_VER + "'"), 'CHANGELOG 缺 v1.9.33');
});
