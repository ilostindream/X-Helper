/* v1.9.63 回归测试：修复「bio / 推文改了内容，旧译文一直挂着，强制刷新也没用」
 *  根因：译文缓存 key 只有「推文ID / bio:handle + 目标语言」，不含原文，且写进
 *        chrome.storage.local；扫描 ensureBioWrap 命中即自动回显、doTranslate 命中即返回，
 *        从未拿 rec.src（缓存里本来就存了原文）比对。
 *  覆盖：两端真实函数切片（扫描不回显 / 点击失效重译 / 失效写盘 / 已显示译文收起 /
 *        有效缓存仍命中）、源码结构、性能口径（扫描零 reflow）、版本与文档同步。
 *  跑法：node tests/translate-popup-inject-regression.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const manifest = JSON.parse(read('manifest.json'));
const translate = read('src/translate.js');
const mobileTranslate = read('mobile-ai/src/translate.js');
const mobileManifest = JSON.parse(read('mobile-ai/manifest.json'));
const mobileStore = read('mobile-ai/LISTING.md');
const README = read('README.md');
const CHANGELOG = read('CHANGELOG.md');
const STORE = read('LISTING.md');
const popupJs = read('src/popup.js');

let pass = 0, fail = 0;
const queue = [];
let running = false;
function t(name, fn) { queue.push([name, fn]); if (!running) { running = true; runQueue(); } }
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

console.log('[v1.9.63] 译文缓存原文一致性校验（桌面 + 手机同源）');

const OLD_SRC = 'Chasing gossip, entertainment, wandering the streets...';
const OLD_DST = '追逐热门八卦，娱乐大众，穿梭街头……';
const NEW_BIO = '热点吃瓜，娱乐大众，混迹市井，肆意三俗。';
const KEY = 'bio:lostindream|zh-Hans';
const FILES = ['src/translate.js', 'mobile-ai/src/translate.js'];

/* ---------- 真实缓存模块切片（不复制实现） ---------- */

function mkCacheApi(file, initialDisk) {
  const src = fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
  const a = src.indexOf('const CACHE_KEY');
  const b = src.indexOf('/* ---------- DOM 读取', a);
  assert.ok(a >= 0 && b > a, file + '：缓存切片定位失败');
  const disk = Object.assign({}, initialDisk);
  let writes = 0, hidden = 0;
  const ctx = {
    console,
    setTimeout: (fn) => { fn(); return 0; },   // 防抖写盘立即执行，便于断言落盘结果
    clearTimeout: () => {},
    chrome: { storage: { local: {
      get: (keys, cb) => cb({ [keys[0]]: Object.assign({}, disk) }),
      set: (o) => {
        writes++;
        const inner = o[Object.keys(o)[0]] || {};
        Object.keys(disk).forEach((k) => delete disk[k]);
        Object.assign(disk, inner);
      }
    } } },
    hideBody: () => { hidden++; }
  };
  vm.createContext(ctx);
  vm.runInContext(src.slice(a, b) +
    '\nthis.__api = { memCache, loadCache, cachePut, cacheHit, cacheInvalidate, reconcileWrap, normSrc,' +
    ' CACHE_VER: typeof CACHE_VER !== "undefined" ? CACHE_VER : undefined,' +
    ' PROMPT_VER: typeof PROMPT_VER !== "undefined" ? PROMPT_VER : undefined };', ctx);
  // S5-03：桌面缓存记录现带 ver/fp 校验（旧夹具无此二字段会被 loadCache/cacheHit 判失效）；
  // 按切片暴露的现行版本补齐夹具，不写死数字。手机端无此校验则不补。
  const api = ctx.__api;
  const fixRec = (r) => {
    if (r && typeof r === 'object' && api.CACHE_VER !== undefined) {
      if (r.ver === undefined) r.ver = api.CACHE_VER;
      if (r.fp === undefined) r.fp = 'auto|p' + api.PROMPT_VER;
    }
    return r;
  };
  Object.keys(disk).forEach((k) => fixRec(disk[k]));
  const rawPut = api.cachePut;
  api.cachePut = (k, v) => rawPut(k, fixRec(v));
  return { api, disk, writes: () => writes, hidden: () => hidden };
}

/* ---------- ① 源码结构 ---------- */

t('两端都新增了四个缓存校验函数，三处命中点统一走 cacheHit', () => {
  for (const f of FILES) {
    const src = fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');
    ['function normSrc(', 'function cacheInvalidate(', 'function cacheHit(', 'function reconcileWrap(']
      .forEach((sig) => assert.ok(src.indexOf(sig) >= 0, f + ' 缺 ' + sig));
    const hits = src.match(/const cached = cacheHit\(/g) || [];
    assert.strictEqual(hits.length, 3, f + ' 应有 3 处命中点（doTranslate / ensureWrap / ensureBioWrap）');
    assert.ok(src.indexOf('const cached = memCache.get(') < 0, f + ' 仍有不校验原文的裸命中');
  }
});

t('扫描用 textContent 廉价判定，点击用 innerText 精确判定（零 reflow 口径不破）', () => {
  for (const f of FILES) {
    const src = fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');
    assert.ok(src.indexOf('const cheapText = textEl.textContent') >= 0, f + ' 缺推文廉价原文');
    assert.ok(src.indexOf('const cheapText = el.textContent') >= 0, f + ' 缺 bio 廉价原文');
    const cheapHits = src.match(/cacheHit\(id \+ '\|' \+ target, cheapText, false\)/g) || [];
    assert.strictEqual(cheapHits.length, 2, f + ' 推文与 bio 两处扫描都要走 strict=false');
    assert.ok(src.indexOf('cacheHit(key, text, true)') >= 0, f + ' 点击未走 strict=true');
    // 只切两个挂载函数体：bioTextOf / textOf 里的 innerText 属于点击时才执行的闭包，不算扫描路径
    const w0 = src.indexOf('function ensureWrap(');
    const w1 = src.indexOf('/* ---------- profile 页 bio', w0);
    const b0 = src.indexOf('function ensureBioWrap(');
    const b1 = src.indexOf('/* ---------- 扫描循环', b0);
    const scanBodies = src.slice(w0, w1) + src.slice(b0, b1);
    assert.ok(scanBodies.indexOf('innerText') < 0, f + ' 扫描路径出现 innerText，会重新引入 forced reflow');
  }
});

t('失效写盘：重译与「原文已是目标语言」两条路径都改用 cacheInvalidate', () => {
  for (const f of FILES) {
    const src = fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');
    assert.ok(src.indexOf('cacheInvalidate(id + \'|\' + target)') >= 0, f + ' 重译没有删除并写盘');
    assert.ok(src.indexOf('cacheInvalidate(key);') >= 0, f + ' looksTarget 早退没清陈旧缓存');
    assert.ok(src.indexOf('memCache.delete(id + \'|\' + target)') < 0, f + ' 仍有只删内存不写盘的路径');
    assert.ok(src.indexOf('cacheDirty = true;') >= 0, f + ' cacheInvalidate 必须触发写盘');
  }
});

t('已挂载译文块会做原文复核（reconcileWrap），bio 改内容后自动收起', () => {
  for (const f of FILES) {
    const src = fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');
    const count = src.match(/reconcileWrap\(existing, cheapText\)/g) || [];
    assert.strictEqual(count.length, 2, f + ' 推文与 bio 两处都要复核');
  }
});

t('缓存结构与 key 未改（复用 rec.src，不动已有数据）', () => {
  for (const f of FILES) {
    const src = fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n');
    assert.ok(src.indexOf("const key = id + '|' + target;") >= 0, f + ' key 结构被改动');
    assert.ok(src.indexOf('src: text.slice(0, 400)') >= 0, f + ' 缓存记录不再存原文');
    assert.ok(src.indexOf('function normSrc(') >= 0, f + ' 缺原文规范化');
  }
});

/* ---------- ② 两端真实函数行为 ---------- */

for (const f of FILES) {
  const tag = f.indexOf('mobile-ai/') >= 0 ? '手机端' : '桌面端';

  t(tag + '：原文已变 → 扫描不回显、点击不命中且删缓存并写盘', () => {
    const E = mkCacheApi(f, { [KEY]: { src: OLD_SRC, dst: OLD_DST, by: 'AI', ms: 1500, ts: 1 } });
    E.api.loadCache(() => {});
    assert.ok(E.api.memCache.has(KEY), '前置：盘里应有旧译文');

    assert.strictEqual(E.api.cacheHit(KEY, NEW_BIO, false), null, '扫描阶段不得回显旧译文');
    assert.ok(E.api.memCache.has(KEY), '扫描阶段不应误删缓存（textContent 可能与 innerText 有差异）');

    assert.strictEqual(E.api.cacheHit(KEY, NEW_BIO, true), null, '点击不得命中旧缓存');
    assert.ok(!E.api.memCache.has(KEY), 'strict 失效必须删缓存');
    assert.ok(E.writes() > 0, '必须触发写盘');
    assert.ok(!(KEY in E.disk), '盘里的陈旧记录必须被覆盖掉，否则刷新后旧译文复活');
  });

  t(tag + '：原文未变（含空白差异）→ 有效缓存继续命中，不重复翻译', () => {
    const E = mkCacheApi(f, {});
    E.api.cachePut('tweet:123|zh-Hans', { src: 'Hello world', dst: '你好世界', by: 'AI', ms: 100, ts: 2 });
    const hit = E.api.cacheHit('tweet:123|zh-Hans', 'Hello\n  world', false);
    assert.ok(hit && hit.dst === '你好世界', '有效缓存必须继续命中');
    assert.ok(E.api.memCache.has('tweet:123|zh-Hans'), '不得误删有效缓存');
  });

  t(tag + '：已显示译文遇原文变化收起，未变不误收起；老缓存缺 src 时向后兼容', () => {
    const E = mkCacheApi(f, { [KEY]: { src: OLD_SRC, dst: OLD_DST, by: 'AI', ms: 1, ts: 1 } });
    E.api.loadCache(() => {});
    const wrap = {
      getAttribute: () => KEY.split('|')[0],
      querySelector: () => ({ style: { display: '' } })
    };
    E.api.reconcileWrap(wrap, NEW_BIO);
    assert.strictEqual(E.hidden(), 1, '原文变化必须收起旧译文');
    E.api.reconcileWrap(wrap, OLD_SRC);
    assert.strictEqual(E.hidden(), 1, '原文未变不得误收起');
    // 早期缓存可能没有 src 字段：保持命中，不因新校验而报错或失效
    E.api.cachePut('old:1|zh-Hans', { dst: '旧译文', by: 'AI', ms: 1, ts: 1 });
    const legacy = E.api.cacheHit('old:1|zh-Hans', '任意原文', true);
    assert.ok(legacy && legacy.dst === '旧译文', '缺 src 的老记录应向后兼容');
  });

  t(tag + '：400 字截断边界（超长文本前 400 字相同仍命中）', () => {
    const E = mkCacheApi(f, {});
    const long = 'A'.repeat(500);
    E.api.cachePut('long:1|zh-Hans', { src: long.slice(0, 400), dst: '译文', by: 'AI', ms: 1, ts: 1 });
    assert.ok(E.api.cacheHit('long:1|zh-Hans', long, true), '前 400 字一致应命中');
    assert.ok(E.api.normSrc('  中\u00a0 文 ').indexOf(' ') < 0, '规范化必须抹平 NBSP 与空白');
  });
}

/* ---------- ③ 版本与文档 ---------- */

t('版本同步：manifest / CHANGELOG / 弹窗 / README / STORE（相对定位）', () => {
  const V = manifest.version;
  assert.ok(/^\d+\.\d+\.\d+$/.test(V), '版本号格式不对');
  assert.ok(/^\d+\.\d+\.\d+$/.test(mobileManifest.version), '手机版本号格式不对');
  const heads = CHANGELOG.match(/^## v\d+\.\d+\.\d+/gm) || [];
  assert.strictEqual(heads[0], '## v' + V);
  assert.ok(CHANGELOG.indexOf('缓存') >= 0 && CHANGELOG.indexOf('src') >= 0, 'CHANGELOG 缺修复说明');
  assert.ok(popupJs.indexOf("'v" + V + "'") >= 0, '弹窗更新说明缺少当前版本');
  assert.ok(popupJs.indexOf("'v" + V + "'") >= 0, '弹窗更新说明缺少当前版本');
  assert.ok(README.indexOf('**当前版本 v' + V + '**') >= 0);
  assert.ok(README.indexOf('v1.9.63 修复「旧译文一直挂着」') >= 0, 'README 缺修复条目');
  assert.ok(STORE.indexOf('x-helper-v' + V + '.zip') >= 0);
  assert.ok(STORE.indexOf('x-helper-v' + V + '.zip') >= 0);
  assert.ok(mobileStore.indexOf('x-ai-mobile-v' + mobileManifest.version + '.zip') >= 0, '手机 STORE 包名未更新');
  assert.ok(mobileStore.indexOf('译文缓存原文校验（v1.2.1）') >= 0, '手机 STORE 缺修复说明');
});

t('未越界：无 downloads 权限、inject.js 在 MAIN 段、手机版单条 ISOLATED（S5-03）', () => {
  assert.ok(!manifest.permissions.includes('downloads'), '不应含 downloads'); // 精确集见 permissions.test.js
  const main = manifest.content_scripts.find((c) => c.world === 'MAIN');
  assert.ok(main && main.js.includes('src/inject.js'), 'inject.js 应在 MAIN 段');
  assert.strictEqual(mobileManifest.content_scripts.length, 1, '手机版必须保持单条 ISOLATED');
  assert.ok(!('world' in mobileManifest.content_scripts[0]));
  assert.ok(mobileTranslate.indexOf('XAM_M_TR.translateText') >= 0, '手机端对外引擎导出不能丢');
});
