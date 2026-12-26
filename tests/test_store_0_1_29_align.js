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
  assert.strictEqual(m.version, '1.9.283');
  const js = [...m.content_scripts[1].js, ...m.content_scripts[2].js].join(' '); // 第五轮 B：新模块在 document_end 段
  for (const f of ['store-adapter','author-card-format','author-insights','author-card']) {
    assert.ok(js.includes('src/' + f + '.js'), f);
  }
  const war0 = m.web_accessible_resources[0].resources.join(' ');
  assert.ok(!war0.includes('annual-report'), '年度报告资源已移除');
  assert.ok(!JSON.stringify(m).includes('xguru.org'));
});
check('author format 纯函数', () => {
  const fmt = require(path.join(ROOT, 'src/author-card-format.js'));
  assert.ok(fmt);
  const api = fmt.default || fmt;
  if (api.formatCompactCount) assert.strictEqual(api.formatCompactCount(12345, 'zh'), '1.2万');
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
check('content/workbench/settings 作者卡接线（年度报告已去除）', () => {
  assert.ok(read('src/content.js').includes('scanAuthorCards'));
  assert.ok(read('src/content.js').includes('authorProfileCache'));
  assert.ok(!read('src/workbench.js').includes('syncAnnualReport'));
  assert.ok(read('src/settings.js').includes('feedAuthorCard: true'));
  assert.ok(read('src/workbench.js').includes("setToggle('feedAuthorCard', '推文作者背景卡片'"));
});
check('新模块无原版品牌/上报残留', () => {
  for (const f of ['src/author-card.js','src/author-insights.js','src/store-adapter.js']) {
    const s = read(f);
    assert.ok(!s.includes('xguru.org'), f);
    assert.ok(!/蓝V大神/.test(s.replace(/对齐 XGuru[^\n]*/g,'')), f);
  }
});
console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
