/* 上游 0.1.29 round7：上架前审计锁定（行为断言为主） */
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
  delete require.cache[require.resolve(path.join(ROOT, 'src/module-adapter.js'))];
  require(path.join(ROOT, 'src/module-adapter.js'));
  const X = global.XAM;



  check('巡检发送限流四码行为：344/226 不落账，88/429 落账', () => {
    const core = require(path.join(ROOT, 'src/reply-review-core.js'));
    assert.deepStrictEqual(core.patrolSendLimitAction(344, 403), { pauseBatch: true, markRateLimited: false });
    assert.deepStrictEqual(core.patrolSendLimitAction(226, 403), { pauseBatch: true, markRateLimited: false });
    assert.deepStrictEqual(core.patrolSendLimitAction(88, 403), { pauseBatch: true, markRateLimited: true });
    assert.deepStrictEqual(core.patrolSendLimitAction(0, 429), { pauseBatch: true, markRateLimited: true });
  });


  check('模板凭据剥离大小写不敏感且导出侧同剥', () => {
    const o = read('src/options.js');
    assert.ok(o.includes("k.toLowerCase()"));
    assert.ok(o.includes("stripTplCreds(r[k], 0)"));
  });

  check('文档诚实性锁定：清单无自动同步假句、隐私标题非绝对化、grok.com 披露', () => {
    const checklist = path.join(ROOT, 'listing-assets/SUBMISSION-CHECKLIST.md');
    if (fs.existsSync(checklist)) assert.ok(!fs.readFileSync(checklist, 'utf8').includes('配对成功时自动同步'));
    else console.log('skip listing-assets checklist (未入仓)');
    assert.ok(!read('LISTING.md').includes('我们不收集数据'));
    assert.ok(read('LISTING.md').includes('自动向 grok.com 查询 Grok 周额度'));
    assert.ok(read('LISTING.md').includes('xhelper.yoxp.com'));
    assert.ok(read('CHANGELOG.md').includes('v1.9.279 — 对齐商店版 0.1.29–0.1.31 定版'));
  });

  check('manifest homepage_url 与无障碍死选择器已修', () => {
    const man = JSON.parse(read('manifest.json'));
    assert.strictEqual(man.homepage_url, 'https://xhelper.yoxp.com/');
    assert.strictEqual(man.version, require('./helpers/version').EXPECTED_VERSION);
    assert.ok(read('src/reply-review.css').includes('#xam-rv-root :focus-visible'));
    assert.ok(!read('src/reply-review.css').includes('.xrr-root :focus-visible'));
  });

  console.log(`\nround7: ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})();
