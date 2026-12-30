/* E 类切除第四批回归：core 八段（时区搜索/区间深链/面板路由/限流闸门/
 * 热点池判定/诊断报告组装/整词与 ngram 分词/停用表）与 workbench 三组
 * （头部 helpers+涨跌箭头自绘/页脚同步提示/设置页时区选择器）自有重写后
 * 口径不变。workbench 段用源码切片真执行渲染函数，不是静态扫描。 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const C = require('../src/workbench-core.js');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

const NOW = Date.parse('2026-12-29T12:00:00Z');
const H = 3600000;

ok('时区搜索：空查询全表/别名/偏移归一/英文面/子序列口径不变', () => {
  assert.strictEqual(C.matchTimezones('').length, C.TZ_ALIASES.length);
  assert.deepStrictEqual(C.matchTimezones('北京').map((r) => r[0]), ['Asia/Shanghai']);
  globalThis.XAM = { Timezone: { fmtUtcOffset: (z) => (z === 'Asia/Shanghai' ? 'UTC+8' : 'UTC') } };
  assert.ok(C.matchTimezones('utc8').some((r) => r[0] === 'Asia/Shanghai'));
  assert.ok(C.matchTimezones('gmt8').some((r) => r[0] === 'Asia/Shanghai'));
  assert.ok(C.matchTimezones('central europe').some((r) => r[0] === 'Europe/Berlin'));
  assert.ok(C.matchTimezones('us east').some((r) => r[0] === 'America/New_York'));
  assert.ok(C.matchTimezones('universal').some((r) => r[0] === 'UTC'));
  assert.deepStrictEqual(C.matchTimezones('不存在xyz'), []);
  assert.deepStrictEqual(C.TZ_ALIASES[0], ['Asia/Shanghai', '北京 / 上海', 'beijing shanghai china 东八区 cn zhongguo bj sh', 'CN', '中国']);
});

ok('区间深链：合法/兼容前缀/非法段/空时间 undefined 口径不变', () => {
  assert.deepStrictEqual(C.parsePeriod('#xhelper-range/total/current/2026-12-01/2026-12-15/'),
    { kind: 'total', which: 'current', from: '2026-12-01', to: '2026-12-15', time: undefined });
  assert.deepStrictEqual(C.parsePeriod('#xh-range/verified/previous/2026-11-01/2026-11-30/09:30'),
    { kind: 'verified', which: 'previous', from: '2026-11-01', to: '2026-11-30', time: '09:30' });
  assert.strictEqual(C.parsePeriod('#xhelper-range/total/current/2026-12-15/2026-12-01/'), '');
  assert.strictEqual(C.parsePeriod('#xhelper-range/total/current/2026-02-30/2026-03-01/'), '');
  assert.strictEqual(C.parsePeriod('#xhelper-range/total/current/2026-12-01/2026-12-15/24:00'), '');
  assert.strictEqual(C.parsePeriod('#xhelper-range/total/current/2026-12-01/2026-12-15'), '');
  assert.strictEqual(C.parsePeriod(''), '');
});

ok('面板路由与徽章封顶口径不变', () => {
  assert.strictEqual(C.panelRouteAllowed('/home', 'me'), true);
  assert.strictEqual(C.panelRouteAllowed('/amy/status/123', 'me'), true);
  assert.strictEqual(C.panelRouteAllowed('/amy/status/123/photo/1', 'me'), false);
  assert.strictEqual(C.panelRouteAllowed('/me/media', '@Me'), true);
  assert.strictEqual(C.panelRouteAllowed('/me/followers', 'me'), false);
  assert.strictEqual(C.panelRouteAllowed('/amy', 'me'), false);
  assert.strictEqual(C.panelRouteAllowed('/bookmarks', 'me'), false);
  assert.strictEqual(C.tabBadge(10, false), '9');
  assert.strictEqual(C.tabBadge(3, true), '');
});

ok('限流闸门：429 钳制/默认时长/剩余额度提前闸/脏 reset 口径不变', () => {
  assert.strictEqual(C.rateGateUntil(NOW, 0, 429, 0, null), NOW + 15 * 60000);
  assert.strictEqual(C.rateGateUntil(NOW, 0, 429, (NOW + 10000) / 1000, null), NOW + 60000);
  assert.strictEqual(C.rateGateUntil(NOW, 0, 429, Infinity, null), NOW + 30 * 60000);
  assert.strictEqual(C.rateGateUntil(NOW, NOW + 90 * 60000, 200, 0, null), NOW + 30 * 60000);
  assert.strictEqual(C.rateGateUntil(NOW, 0, 200, (NOW + 30 * 60000) / 1000, 0), NOW + 20 * 60000);
  assert.strictEqual(C.rateGateUntil(NOW, 0, 200, (NOW + 10 * 60000) / 1000, 3), 0);
});

ok('热点池判定门槛不变（近24h/浏览≥500/非本人/毒值拒）', () => {
  const hot = (views, ageH, handle) => ({ id: '1', views, createdAt: NOW - ageH * H, authorHandle: handle });
  assert.strictEqual(C.hasCurrentHotItems([hot(500, 1, 'amy')], NOW, 'me'), true);
  assert.strictEqual(C.hasCurrentHotItems([hot(499, 1, 'amy')], NOW, 'me'), false);
  assert.strictEqual(C.hasCurrentHotItems([hot(500, 25, 'amy')], NOW, 'me'), false);
  assert.strictEqual(C.hasCurrentHotItems([hot(2e12, 1, 'amy')], NOW, 'me'), false);
  assert.strictEqual(C.hasCurrentHotItems([hot(500, 1, 'Me')], NOW, '@me'), false);
});

ok('诊断报告 reporting/deliveryFailures 组装与键序不变', () => {
  const base = { now: NOW, version: '0.0.1', account: { handle: 'me', followers: 100 } };
  const plain = C.buildDiagnosticReport(base);
  assert.ok(!('reporting' in plain) && !('deliveryFailures' in plain));
  const withRep = C.buildDiagnosticReport({ ...base, reporting: { sent: 3 } });
  assert.deepStrictEqual(withRep.reporting, { sent: 3 });
  assert.deepStrictEqual(withRep.deliveryFailures, []);
  assert.deepStrictEqual(Object.keys(withRep).slice(-2), ['reporting', 'deliveryFailures']);
  const many = C.buildDiagnosticReport({ ...base, deliveryFailures: Array.from({ length: 25 }, (_, i) => ({ i })) });
  assert.strictEqual(many.deliveryFailures.length, 20);
  assert.strictEqual(many.deliveryFailures[0].i, 5);
  assert.ok(!('reporting' in many));
});

ok('整词/ngram 分词口径不变（hashtag/复合词/停用词/URL 不吞中文）', () => {
  const words = C.tokenizeWords('AI 工具效率提升，工作流自动化 https://example.com/path中文继续');
  assert.ok(words.includes('ai') && words.includes('工作流'));
  assert.ok(!words.some((w) => w.includes('example')));
  const hash = C.tokenizeWords('Check #AI工具 and #123abc workflow');
  assert.ok(hash.includes('ai') && hash.includes('workflow') && !hash.includes('123abc'));
  const grams = C.tokenizeNgrams('效率工具效率工具，自动化工作流');
  assert.ok(grams.has('效率') && grams.has('工作流'));
  assert.ok(!C.tokenizeWords('昨天的工作流哈哈哈').includes('昨天'));
});

/* ---- workbench 切片真执行 ---- */
const wb = fs.readFileSync(path.join(__dirname, '..', 'src/workbench.js'), 'utf8');
const slice = (a, b) => {
  const s = wb.indexOf(a); const e = wb.indexOf(b, s);
  assert.ok(s >= 0 && e > s, a);
  return wb.slice(s, e);
};
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

ok('workbench 头部 helpers 真执行：分隔符/原帖链接/精确计数/涨跌箭头', () => {
  for (const lg of ['zh', 'en', 'ja']) {
    const sb = { esc, lang: () => lg, L3: (zh, en, ja) => (lg === 'en' ? en : lg === 'ja' ? ja : zh),
      document: { getElementById: () => null, querySelector: () => null } };
    vm.runInNewContext(slice('  const RANGE_SEPS', '  const STORE')
      + slice('  function exactCount', '  let root = null;')
      + '\nthis.__api={rngSep,moneySep,radarPostUrl,exactCount,metricChangeHtml};', sb);
    const a = sb.__api;
    assert.strictEqual(a.rngSep(), lg === 'en' ? ' – ' : ' ～ ');
    assert.strictEqual(a.moneySep(), lg === 'en' ? '–' : ' ～ ');
    assert.strictEqual(a.radarPostUrl({ url: 'https://evil.com/x', id: '123' }), 'https://x.com/i/status/123');
    assert.strictEqual(a.radarPostUrl({ id: 'abc' }), '');
    assert.strictEqual(a.exactCount(null), '—');
    assert.strictEqual(a.exactCount(1234.6), '1,235');
    const up = a.metricChangeHtml(0.123);
    assert.ok(up.includes('xwb-delta up') && up.includes('--change-color:#22795e') && up.includes('12%'), up);
    assert.ok(a.metricChangeHtml(-0.005).includes('&lt;1%'));
    assert.strictEqual(a.metricChangeHtml(0), '<span class="xwb-delta">0%</span>');
    assert.strictEqual(a.metricChangeHtml(NaN), '');
  }
  assert.ok(wb.includes("const CHANGE_ARROW = 'M2.6 12.8"), '箭头自绘几何');
});

ok('设置页时区选择器真执行渲染：auto/选中/搜索/空态/自定义区', () => {
  const code = slice('  const FLAG_SVGS', '  /* 面板显示方式卡面');
  const render = (draft, open, q) => {
    const sb = { esc, t: (s) => s, L3: (zh) => zh, resolveZone: () => 'Asia/Shanghai',
      tzOffsetLabel: () => 'UTC+8', C: { TZ_ALIASES: C.TZ_ALIASES, matchTimezones: C.matchTimezones },
      wbDraft: draft, tzPopOpen: open, tzQuery: q };
    vm.runInNewContext(code + '\nthis.__api={tzPickerHtml};', sb);
    return sb.__api.tzPickerHtml();
  };
  const auto = render({}, false, '');
  assert.ok(auto.includes('xwb-tz-trigger') && auto.includes('默认') && !auto.includes('xwb-tz-pop'));
  const open = render({ timezone: 'America/New_York' }, true, '');
  assert.ok(open.includes('role="listbox"') && open.includes('data-v="America/New_York"') && open.includes('aria-selected="true"'));
  const query = render({ timezone: 'auto' }, true, '东京');
  assert.ok(query.includes('东京') && !query.includes('纽约'));
  assert.ok(render({ timezone: 'auto' }, true, '不存在xyz').includes('未找到匹配时区'));
  assert.ok(render({ timezone: 'Europe/Paris' }, true, '').includes('Europe/Paris'));
});

ok('本批段落商店版出处注释已清（残留计数方向）', () => {
  const core = fs.readFileSync(path.join(__dirname, '..', 'src/workbench-core.js'), 'utf8');
  for (const gone of ['core/tz.js', 'core/log.js buildDiagnosticReport', 'isAllowedPanelRoute',
    'core/store.js updateRateLimit', 'mergeRadar 过滤口径', 'core/radar.js topicWords', 'parsePeriod 移植',
    'EN_STOPWORDS/ZH_STOPWORDS/COMMON_WORDS']) {
    assert.ok(!core.includes(gone), gone);
  }
  for (const gone of ['fmtRange：日期区间', 'radarPostUrl：只认', 'exactCount：非有限',
    'CHANGE_ARROW/metricChange/renderMetricChange', 'renderTimezonePicker 移植',
    'showSyncNote：warn', 'renderFoot title']) {
    assert.ok(!wb.includes(gone), gone);
  }
});

console.log('e-class-batch4 ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
