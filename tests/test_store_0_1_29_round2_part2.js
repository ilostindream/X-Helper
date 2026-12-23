/* XGuru 0.1.29 round2 part2：年度口径/作者洞察门禁/漂移修复锁定 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0;
const check = (name, fn) => { try { fn(); pass++; console.log('✓ ' + name); } catch (e) { fail++; console.log('✗ ' + name + ': ' + e.message); } };
const checkAsync = async (name, fn) => { try { await fn(); pass++; console.log('✓ ' + name); } catch (e) { fail++; console.log('✗ ' + name + ': ' + e.message); } };

(async () => {
  // 适配层装配：Timezone/EarningsCore + store-adapter（同 manifest 顺序语义）
  global.XAM = {};
  global.XAM.Timezone = require(path.join(ROOT, 'src/earnings-tz.js'));
  global.XAM.EarningsCore = require(path.join(ROOT, 'src/earnings-core.js'));
  delete require.cache[require.resolve(path.join(ROOT, 'src/store-adapter.js'))];
  require(path.join(ROOT, 'src/store-adapter.js'));

  check('adapter proUi css/rolling90/access 语义', () => {
    const X = global.XAM;
    assert.ok(X.proUi.css.includes('.xam-pro-corner{display:inline-block'));
    assert.ok(X.proUi.css.includes('linear-gradient(120deg,#fff1b8,#ffc655 80%)'));
    assert.strictEqual(typeof X.estimate.rolling90, 'function');
    const r = X.estimate.rolling90({ '2026-12-18': { impV: 10 }, '2026-12-19': { impV: 5 } }, 'impV');
    assert.strictEqual(r.value, 15);
  });

  await checkAsync('adapter access 未开通不假造、开通直达', async () => {
    const X = global.XAM;
    let opened = 0;
    const authOff = X.proUi.access({ verify: async () => false, active: () => false, open: () => { opened++; return null; } }, () => {}, (zh) => zh);
    assert.strictEqual(await authOff(() => true), false);
    assert.strictEqual(opened, 1);
    const authOn = X.proUi.access({ verify: async () => true, active: () => true, open: () => null }, () => {}, (zh) => zh);
    assert.strictEqual(await authOn(() => true), true);
    assert.strictEqual(await authOn(() => false), false);
  });

  check('作者洞察 AI 免费/非 AI Pro 门禁', () => {
    const src = read('src/author-insights.js');
    assert.ok(src.includes('AI 全免费 BYOK：拆解不查 Pro'));
    assert.ok(!/ai-run[\s\S]{0,200}authorizeAction/.test(src));
    assert.ok(src.includes('lockHtml'));
    // 锁定态渲染：AI 盒 + 锁卡，无底细网格/对标/备注
    const ins = require(path.join(ROOT, 'src/author-insights.js'));
    const inst = ins.create();
    const slot = { innerHTML: '', isConnected: true, querySelector: () => null };
    inst.renderSlot(slot, { handle: 'someone', profile: { name: 'S', followers: 10 }, metrics: null,
      source: { text: 'hi' }, tweetContainer: null, lang: 'zh', tweetId: '1', rerender: () => {},
      host: { membership: { active: () => false, open: () => {} }, local: null,
        hasBenchmark: () => false, generateAi: async () => ({ ok: false }) } });
    assert.ok(slot.innerHTML.includes('data-xgai-act="ai-run"'), 'AI 拆解免费可见');
    assert.ok(slot.innerHTML.includes('data-xgai-act="unlock"'), '非 AI 锁卡');
    assert.ok(!slot.innerHTML.includes('xgai-grid'), '底细网格锁定');
    assert.ok(!slot.innerHTML.includes('bench-add'), '加入对标锁定');
    assert.ok(!slot.innerHTML.includes('note-edit'), '备注锁定');
  });

  check('设置开关 en 文案同原版 view.js', () => {
    const i18n = require('./helpers/i18n.js').virtualSource();
    assert.ok(i18n.includes('"推文作者背景卡片": "Tweet author dossier"'));
    assert.ok(i18n.includes('Show followers, account age, bio & relationship below author names'));
  });

  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
