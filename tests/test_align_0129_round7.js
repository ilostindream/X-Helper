/* XGuru 0.1.29 round7：上架前审计锁定（行为断言为主） */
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
  global.XAM = {};
  delete require.cache[require.resolve(path.join(ROOT, 'src/store-adapter.js'))];
  require(path.join(ROOT, 'src/store-adapter.js'));
  const X = global.XAM;

  await checkAsync('adapter postToX 只填框契约：ok/partial/published 恒 false', async () => {
    X.SharePoster = { fillComposer: async () => ({ ok: true, image: false }) };
    const r = await X.share.postToX(null, 'hi', { autoPublish: true });
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.partial, true);
    assert.strictEqual(r.published, false);
  });
  await checkAsync('adapter postToX 取消时不调用 fillComposer', async () => {
    let called = false;
    X.SharePoster = { fillComposer: async () => { called = true; return { ok: true }; } };
    const r = await X.share.postToX(null, 'hi', { isCancelled: () => true });
    assert.strictEqual(called, false);
    assert.strictEqual(r.reason, 'cancelled');
  });
  await checkAsync('adapter postToX 无 fillComposer 报 no-composer', async () => {
    X.SharePoster = null;
    const r = await X.share.postToX(null, 'hi', {});
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.reason, 'no-composer');
  });

  check('annual modal 不再宣称一键发布/试用，填入成功走 ok 分支', () => {
    const m = read('src/annual-report-modal.js');
    assert.ok(!m.includes('一键 X 发布') && !m.includes('1-Click Post'));
    assert.ok(!m.includes('含 3 天试用权益'));
    assert.ok(m.includes('已填入发帖框，请审核后手动发布'));
    assert.ok(m.includes('autoPublish: false'));
  });
  check('esc bidi 口径：modal/peek 与 Text.esc 一致剥离', () => {
    for (const f of ['src/annual-report-modal.js', 'src/annual-report-peek.js']) {
      assert.ok(read(f).includes('\\u202A-\\u202E\\u2066-\\u2069'), f);
    }
  });

  check('author-card-format 无条件断言：负数/NaN/危险 URL', () => {
    const fmt = require(path.join(ROOT, 'src/author-card-format.js'));
    assert.strictEqual(typeof fmt.formatCompactCount, 'function');
    assert.strictEqual(fmt.formatCompactCount(-1), '—');
    assert.strictEqual(fmt.formatCompactCount(NaN), '—');
    assert.strictEqual(fmt.safeHttpUrl('javascript:alert(1)'), '');
    assert.strictEqual(fmt.safeHttpUrl('https://example.com/' + 'a'.repeat(1100)), '');
  });

  check('巡检发送限流四码行为：344/226 不落账，88/429 落账', () => {
    const core = require(path.join(ROOT, 'src/reply-review-core.js'));
    assert.deepStrictEqual(core.patrolSendLimitAction(344, 403), { pauseBatch: true, markRateLimited: false });
    assert.deepStrictEqual(core.patrolSendLimitAction(226, 403), { pauseBatch: true, markRateLimited: false });
    assert.deepStrictEqual(core.patrolSendLimitAction(88, 403), { pauseBatch: true, markRateLimited: true });
    assert.deepStrictEqual(core.patrolSendLimitAction(0, 429), { pauseBatch: true, markRateLimited: true });
  });

  check('annual copy hideMoney 不泄金额，五语气非空含链接', () => {
    const copy = require(path.join(ROOT, 'src/annual-report-copy.js'));
    const stats = { year: 2026, totalEarnings: 12345.67, payoutPeriods: 3, verifiedImpressions: 900000, verifiedShare: 0.4, lang: 'zh' };
    for (const tone of ['natural', 'flex', 'humble', 'shock', 'milestone']) {
      const out = copy.buildShareCopy('revenue-report', stats, { tone, hideMoney: true, lang: 'zh' });
      assert.ok(out && out.length > 10, tone);
      assert.ok(!/\$\s?[\d,]+/.test(out), tone + ' 泄金额: ' + out);
      assert.ok(out.includes('xhelper.yoxp.com'), tone + ' 缺链接');
    }
  });

  check('更新 actionUrl 白名单：任意域名被拒', () => {
    const upd = require(path.join(ROOT, 'src/update-state-core.js'));
    const evil = upd.normalizeState({ actionUrl: 'https://evil.example.com/x.zip' });
    assert.strictEqual(evil.actionUrl, '');
    const good = upd.normalizeState({ actionUrl: 'https://github.com/ilostindream/X-Helper/releases' });
    assert.ok(good.actionUrl.startsWith('https://github.com/'));
  });

  check('模板凭据剥离大小写不敏感且导出侧同剥', () => {
    const o = read('src/options.js');
    assert.ok(o.includes("k.toLowerCase()"));
    assert.ok(o.includes("stripTplCreds(r[k], 0)"));
  });

  check('文档诚实性锁定：清单无自动同步假句、隐私标题非绝对化、grok.com 披露', () => {
    const checklist = path.join(ROOT, 'store-assets/SUBMISSION-CHECKLIST.md');
    if (fs.existsSync(checklist)) assert.ok(!fs.readFileSync(checklist, 'utf8').includes('配对成功时自动同步'));
    else console.log('skip store-assets checklist (未入仓)');
    assert.ok(!read('STORE.md').includes('我们不收集数据'));
    assert.ok(read('STORE.md').includes('grok.com 查询 Grok 额度'));
    assert.ok(read('STORE.md').includes('xhelper.yoxp.com'));
    assert.ok(read('CHANGELOG.md').includes('v1.9.279 — 对齐商店版 0.1.29–0.1.31 定版'));
  });

  check('manifest homepage_url 与无障碍死选择器已修', () => {
    const man = JSON.parse(read('manifest.json'));
    assert.strictEqual(man.homepage_url, 'https://xhelper.yoxp.com/');
    assert.strictEqual(man.version, '1.9.281');
    assert.ok(read('src/reply-review.css').includes('#xam-rv-root :focus-visible'));
    assert.ok(!read('src/reply-review.css').includes('.xrr-root :focus-visible'));
  });

  console.log(`\nround7: ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
