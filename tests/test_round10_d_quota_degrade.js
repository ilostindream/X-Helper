'use strict';
/* 第十轮 D 路：存储配额压力下各大键降级顺序回归。
 * 口径：先砍缓存类（翻译缓存/榜单缓存/about 缓存/粉丝历史/归档最旧），
 * 保用户数据（作者备注/巡检账本）；写失败明示不静默丢；
 * 读失败/载入未完成不整包覆盖存量。
 * unlimitedStorage 现行保留（manifest），本轮不改去留——配额场景
 * 按无该权限/磁盘压满口径模拟 QUOTA_BYTES 拒写。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' → ' + (e && e.message)); }
}
async function ta(name, fn) {
  try { await fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' → ' + (e && e.message)); }
}
function slicePure(src, start, end) {
  const a = src.indexOf(start), b = src.indexOf(end);
  assert.ok(a >= 0 && b > a, 'pure slice markers');
  return src.slice(a, b);
}

(async () => {
  console.log('第十轮 D 存储配额降级顺序');

  t('manifest unlimitedStorage 现行保留（待拍板项未擅自改）', () => {
    const m = JSON.parse(read('manifest.json'));
    assert.ok(m.permissions.includes('unlimitedStorage'));
    assert.ok(m.permissions.includes('storage'));
  });

  /* ---- 作者备注：用户数据优先 ---- */
  const ai = require(path.join(ROOT, 'src/author-insights.js'));

  await ta('备注读失败不整包覆盖盘上备注（写失败明示 false）', async () => {
    const disk = { xamAuthorNotes: { alice: { text: '旧备注', updatedAt: 1 } } };
    const local = {
      get: async () => { throw new Error('IO error'); },
      set: async (obj) => { Object.assign(disk, obj); },
      remove: async (k) => { delete disk[k]; },
    };
    const inst = ai.create();
    const ok = await inst.setNoteLocal('bob', '新备注', local);
    assert.strictEqual(ok, false);
    assert.deepStrictEqual(disk.xamAuthorNotes, { alice: { text: '旧备注', updatedAt: 1 } });
  });

  await ta('备注配额拒写先砍 about 缓存再重试成功', async () => {
    const disk = {
      xamAuthorNotes: { alice: { text: '旧备注', updatedAt: 1 } },
      xamAuthorAboutCache: { alice: { fetchedAt: Date.now() } },
    };
    let quotaLeft = 1;
    const local = {
      get: async (keys) => Object.fromEntries(keys.filter((k) => k in disk).map((k) => [k, structuredClone(disk[k])])),
      set: async (obj) => {
        if (quotaLeft > 0 && obj.xamAuthorNotes) { quotaLeft--; throw new Error('QUOTA_BYTES quota exceeded'); }
        Object.assign(disk, structuredClone(obj));
      },
      remove: async (k) => { delete disk[k]; },
    };
    const inst = ai.create();
    const ok = await inst.setNoteLocal('bob', '新备注', local);
    assert.strictEqual(ok, true);
    assert.strictEqual(disk.xamAuthorAboutCache, undefined, 'about 缓存应先被砍');
    assert.strictEqual(disk.xamAuthorNotes.alice.text, '旧备注');
    assert.strictEqual(disk.xamAuthorNotes.bob.text, '新备注');
  });

  await ta('备注非配额写失败返回 false 且不砍缓存', async () => {
    const disk = { xamAuthorNotes: {}, xamAuthorAboutCache: { a: { fetchedAt: Date.now() } } };
    const local = {
      get: async (keys) => Object.fromEntries(keys.filter((k) => k in disk).map((k) => [k, structuredClone(disk[k])])),
      set: async () => { throw new Error('IO error transient'); },
      remove: async (k) => { delete disk[k]; },
    };
    const inst = ai.create();
    assert.strictEqual(await inst.setNoteLocal('bob', 'x', local), false);
    assert.ok(disk.xamAuthorAboutCache, '非配额失败不该砍缓存');
  });

  t('备注保存失败 UI 保持编辑态并明示', () => {
    const s = read('src/author-insights.js');
    assert.ok(s.includes('noteErrors.set(key'), '缺备注失败明示');
    assert.ok(s.includes('if (savedNote) { editingNotes.delete(key)'), '失败不应退出编辑态');
  });

  /* ---- 翻译缓存：字节预算 + 配额减半 ---- */
  const trPure = slicePure(read('src/translate.js'), 'function validCacheRec', '/* TR-CACHE-PURE-END */');
  const tr = new Function('CACHE_VER', trPure + '; return { trimCacheToBudget, halveCacheObj };')(2);

  t('翻译缓存字节预算按新到旧装入、至少留最新一条', () => {
    const obj = {};
    for (let i = 0; i < 10; i++) obj['k' + i] = { ver: 2, src: 'a', dst: 'x'.repeat(1000), ts: i };
    const out = tr.trimCacheToBudget(obj, 3500);
    const keys = Object.keys(out);
    assert.ok(keys.includes('k9') && keys.includes('k8') && keys.includes('k7'));
    assert.ok(!keys.includes('k0'), '最旧应先被预算淘汰');
    const huge = tr.trimCacheToBudget({ only: { ver: 2, src: 'a', dst: 'x'.repeat(99999), ts: 1 } }, 100);
    assert.ok(huge.only, '单条超预算保留最新，不截断译文');
  });

  t('翻译缓存配额减半淘汰最旧一半', () => {
    const obj = {};
    for (let i = 0; i < 8; i++) obj['k' + i] = { ts: i };
    assert.deepStrictEqual(Object.keys(tr.halveCacheObj(obj)).sort(), ['k4', 'k5', 'k6', 'k7']);
  });

  t('翻译 flush 写失败分流：配额减半重试、非配额回填脏集', () => {
    const s = read('src/translate.js');
    assert.ok(s.includes('halveCacheObj(cur)'), '缺配额减半重试');
    assert.ok(s.includes('dirtyKeys.forEach((k) => cacheDirtyKeys.add(k))'), '缺非配额回填脏集');
    assert.ok(!s.includes("chrome.storage.local.set({ [CACHE_KEY]: out }, () => { void chrome.runtime.lastError; })"),
      '旧静默丢脏集写法应已移除');
  });

  /* ---- 粉丝历史：载入竞态 + 配额修剪 ---- */
  const flPure = slicePure(read('src/follower-lens.js'), 'function normFlHist', '/* FL-STORAGE-PURE-END */');
  const fl = new Function('HIST_MAX_USERS', 'HIST_MAX_POINTS', flPure + '; return { pruneFlHalf };')(3000, 24);

  t('粉丝历史配额修剪淘汰最旧一半、保留较新', () => {
    const hist = {};
    for (let i = 0; i < 8; i++) hist['u' + i] = [[1000 + i, i]];
    const dom = new Map();
    for (let i = 0; i < 8; i++) dom.set('u' + i, { ts: 1000 + i, s: {}, n: 1 });
    fl.pruneFlHalf(hist, dom);
    assert.deepStrictEqual(Object.keys(hist).sort(), ['u4', 'u5', 'u6', 'u7']);
    assert.deepStrictEqual([...dom.keys()].sort(), ['u4', 'u5', 'u6', 'u7']);
  });

  t('粉丝历史载入未完成不整包覆盖、写失败回填脏标记', () => {
    const s = read('src/follower-lens.js');
    assert.ok(s.includes('if (!flLoaded)'), '缺载入完成门');
    assert.ok(s.includes('const preHist = hist;'), '缺载入前新点合并');
    assert.ok(s.includes('pruneFlHalf(histWasDirty ? hist : {}, domWasDirty ? domScores : null)'), '缺配额修剪重试');
    assert.ok(!s.includes('storage.set(out);'), '旧无回调静默写应已移除');
  });

  /* ---- 榜单缓存 / 归档（background） ---- */
  t('榜单缓存总量封顶先淘汰旧槽、写失败不丢已抓数据', () => {
    const s = read('src/background.js');
    assert.ok(s.includes('total > 4000000'), '缺榜单缓存总量预算');
    const xr = s.slice(s.indexOf('function xrWrite'), s.indexOf('async function xrFetch'));
    assert.ok(xr.includes('catch (e)'), 'xrWrite 应吞缓存写失败');
    assert.ok(xr.includes('return entry;'), '缓存失败仍返回数据');
    assert.ok(xr.includes('{ [XR_CACHE_KEY]: { [key]: entry } }'), '配额时只留本槽重试');
  });

  t('归档配额拒写淘汰最旧四分之一重试、非配额照常抛', () => {
    const s = read('src/background.js');
    const arc = s.slice(s.indexOf('async function mergePostArchive'), s.indexOf('/* ---------- AI 草稿'));
    assert.ok(arc.includes('/quota/i.test'), '缺配额分流');
    assert.ok(arc.includes('Math.floor(ks.length / 4)'), '缺淘汰最旧四分之一');
    assert.ok(arc.includes('ks.length <= 10) throw e'), '淘汰下限仍失败应抛给调用方保留脏集');
  });

  /* ---- 巡检账本 ---- */
  t('巡检 saveOnly 保存失败不假报已保存、账本失败明示', () => {
    const s = read('src/reply-review.js');
    assert.ok(s.includes('const ledgerSaved = await saveState();'), '缺账本保存结果检查');
    assert.ok(s.includes('if (!ledgerSaved && saveOnly)'), 'saveOnly 失败应拦截假成功');
    assert.ok(s.includes('已回复账本保存失败'), '缺已回复账本失败明示');
  });

  /* ---- 既有降级顺序不回退（抽查保用户数据侧） ---- */
  t('许可/设置/深度解读/粉丝洞察既有明示与淘汰不回退', () => {
    assert.ok(read('src/license-core.js').includes('persisted: false'), '许可写失败应明示');
    assert.ok(read('src/settings.js').includes('读失败禁止整包写回'), '设置读失败守卫');
    assert.ok(read('src/pro/post-deep-read/index.js').includes('saved:false') ||
      read('src/pro/post-deep-read/index.js').includes('saved: false') ||
      read('src/pro/post-deep-read/index.js').includes('saved,'), '深度解读落盘明示');
    assert.ok(read('src/workbench.js').includes('淘汰其它账号'), '粉丝洞察配额淘汰其它账号');
  });

  console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
  process.exit(fail ? 1 : 0);
})();
