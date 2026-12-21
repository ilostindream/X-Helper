/* XGuru 0.1.29 对齐：作者卡/洞察/年度报告/数据层纯函数与接线断言 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0;
const check = (name, fn) => { try { fn(); pass++; console.log('✓ ' + name); } catch (e) { fail++; console.log('✗ ' + name + ': ' + e.message); } };

check('manifest 注册新模块与 spirit 资源且不升版', () => {
  const m = JSON.parse(read('manifest.json'));
  assert.strictEqual(m.version, '1.9.279');
  const js = m.content_scripts[1].js.join(' ');
  for (const f of ['store-adapter','author-card-format','author-insights','author-card','annual-report-data','annual-report-copy','annual-report-pro','annual-report-render','annual-report-peek','annual-report-modal','annual-report']) {
    assert.ok(js.includes('src/' + f + '.js'), f);
  }
  const war = m.web_accessible_resources[0].resources.join(' ');
  for (const n of ['jackpot','sprint','growth','coffee']) assert.ok(war.includes('spirit-' + n + '.webp'), n);
  assert.ok(!JSON.stringify(m).includes('xguru.org'));
});
check('author format 纯函数', () => {
  const fmt = require(path.join(ROOT, 'src/author-card-format.js'));
  assert.ok(fmt);
  const api = fmt.default || fmt;
  if (api.formatCompactCount) assert.strictEqual(api.formatCompactCount(12345, 'zh'), '1.2万');
});
check('annual data 纯函数', () => {
  global.XAM = { tz: { dayKey: (ms) => new Date(ms).toISOString().slice(0,10), isValidTimezone: () => true },
    estimate: { etaDays: () => ({ days: 3 }) } };
  delete require.cache[require.resolve(path.join(ROOT, 'src/annual-report-data.js'))];
  const data = require(path.join(ROOT, 'src/annual-report-data.js'));
  const stats = data.collectAnnualData(
    { handle: 'stone', displayName: 'Stone', followers: 100, verifiedFollowers: 600, isBlueVerified: true,
      daily: { '2026-01-02': { imp: 1000, impV: 800 } }, posts: [] },
    { now: Date.UTC(2026, 5, 1), lang: 'zh' }, Date.UTC(2026, 5, 1));
  assert.ok(stats);
  assert.strictEqual(data.canShowAnnualReport({ handle:'stone', daily:{'2026-01-02':{imp:1,impV:1}}, verifiedFollowers:600 }, {}, Date.UTC(2026,5,1)), true);
});
check('author insights prompt/parse', () => {
  const ins = require(path.join(ROOT, 'src/author-insights.js'));
  const prompt = ins.buildAuthorBreakdownPrompt({ handle:'stone', profile:{ name:'Stone', followers:10 }, lang:'zh' });
  assert.ok(prompt.includes('@stone'));
  const parsed = ins.parseAuthorBreakdown('{"persona":"a","credibility":"b","angle":"c","replyHint":"d"}');
  assert.strictEqual(parsed.persona, 'a');
  assert.strictEqual(ins.ABOUT_CACHE_KEY, 'xamAuthorAboutCache');
  assert.strictEqual(ins.NOTES_STORAGE_KEY, 'xamAuthorNotes');
});
check('inject 作者数据层与 stale 重试接线', () => {
  const inj = read('src/inject.js');
  for (const k of ['extractAuthorRecordFromNode','parseAboutAccountResponse','readRelayMetricsByIds','isStaleXWebTemplate','xam:author-about-req','xam:relay-metrics-req','DKYmDejxjofl1MTJnJgFfQ','a0mvFySD3-SneXZm-1XSFw','qx-zOZjx07o3yoUc4X90tQ']) {
    assert.ok(inj.includes(k), k);
  }
});
check('content/workbench/settings 作者卡与年度报告接线', () => {
  assert.ok(read('src/content.js').includes('scanAuthorCards'));
  assert.ok(read('src/content.js').includes('authorProfileCache'));
  assert.ok(read('src/workbench.js').includes('syncAnnualReport'));
  assert.ok(read('src/settings.js').includes('feedAuthorCard: true'));
  assert.ok(read('src/workbench.js').includes("setToggle('feedAuthorCard', '推文作者背景卡片'"));
});
check('新模块无原版品牌/上报残留', () => {
  for (const f of ['src/author-card.js','src/author-insights.js','src/annual-report.js','src/annual-report-render.js','src/annual-report-modal.js','src/annual-report-copy.js','src/store-adapter.js']) {
    const s = read(f);
    assert.ok(!s.includes('xguru.org'), f);
    assert.ok(!/蓝V大神/.test(s.replace(/对齐 XGuru[^\n]*/g,'')), f);
  }
});
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
