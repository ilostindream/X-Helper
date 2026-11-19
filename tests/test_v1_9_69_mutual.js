/* v1.9.69 关系手帐回归（零依赖，Node vm 真跑 + 源码接线断言）
 * 覆盖：① 互关差集检测 ② 账号受限区分 ③ 记录合并/关注回来删除
 *      ④ 搜索/筛选/分页 ⑤ 批量取关安全约束 ⑥ 默认关与 MAIN/ISOLATED 接线
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const mutual = fs.readFileSync(path.join(ROOT, 'src/mutual.js'), 'utf8');
const inject = fs.readFileSync(path.join(ROOT, 'src/inject.js'), 'utf8');
const background = fs.readFileSync(path.join(ROOT, 'src/background.js'), 'utf8');
const settings = fs.readFileSync(path.join(ROOT, 'src/settings.js'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
const popupJs = fs.readFileSync(path.join(ROOT, 'src/popup.js'), 'utf8');
const optionsJs = fs.readFileSync(path.join(ROOT, 'src/options.js'), 'utf8');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n      ' + ((e && e.message) || e)); }
}

// 切出 PURE 区块，vm 里真跑（不依赖 window/document/chrome）
const i0 = mutual.indexOf('/* PURE:BEGIN */');
const i1 = mutual.indexOf('/* PURE:END */');
assert.ok(i0 >= 0 && i1 > i0, 'PURE 切片锚点失效');
const PURE_SRC = mutual.slice(i0, i1) +
  '\nthis.__core = { accountState, isRealUnfollow, diffScan, mergeUnfollowers, esc, filterSort, paginate, RESTRICTED };';
const ctx = { Date, Object, Array, Math, String, Number, RegExp, parseInt, console };
vm.createContext(ctx);
vm.runInContext(PURE_SRC, ctx);
const C = ctx.__core;

(async () => {
  console.log('\n[1] 账号状态判定（真取关 / 受限 / 关注数0）');
  t('真取关账号判为 real', () => {
    assert.strictEqual(C.accountState({ interstitial: '', followingCount: 120 }), 'real');
    assert.strictEqual(C.isRealUnfollow({ interstitial: '', followingCount: 3 }), true);
  });
  t('三类受限标记都不算真取关', () => {
    ['fake_account', 'timeout', 'suspended'].forEach((x) => {
      assert.strictEqual(C.accountState({ interstitial: x, followingCount: 200 }), 'restricted');
      assert.strictEqual(C.isRealUnfollow({ interstitial: x }), false);
    });
  });
  t('关注数为 0 判为 cleared，不算真取关', () => {
    assert.strictEqual(C.accountState({ interstitial: '', followingCount: 0 }), 'cleared');
    assert.strictEqual(C.isRealUnfollow({ followingCount: 0 }), false);
  });
  t('空对象/受限优先于关注数0', () => {
    assert.strictEqual(C.accountState(null), 'unknown');
    assert.strictEqual(C.accountState({ interstitial: 'timeout', followingCount: 0 }), 'restricted');
  });

  console.log('\n[2] 互关差集检测');
  const U = (id, fb, opts) => Object.assign({ id, handle: id, followedBy: fb, followingCount: 10, interstitial: '' }, opts || {});
  t('上次互关、这次仍关注但不回关 → 检出取关', () => {
    const cur = [U('a', true), U('b', false), U('c', false)];
    const r = C.diffScan({ a: 1, b: 1 }, cur, true);
    assert.deepStrictEqual(Object.keys(r.unfollowers), ['b']);
    assert.strictEqual(r.unfollowers.b.handle, 'b');
    assert.strictEqual(r.baseline.a, 1, 'a 仍互关');
    assert.ok(!r.baseline.b, 'b 不再互关');
    assert.strictEqual(r.mutualCount, 1);
    assert.strictEqual(r.followingCount, 3);
  });
  t('上次互关、这次没读到 → 不误判为取关（半途扫描保护）', () => {
    const r = C.diffScan({ a: 1, b: 1 }, [U('a', true)], false);
    assert.deepStrictEqual(Object.keys(r.unfollowers), []);
  });
  t('未回关的人（从未互关）不进取关表', () => {
    const r = C.diffScan({}, [U('x', false)], true);
    assert.deepStrictEqual(Object.keys(r.unfollowers), []);
  });
  t('followedBy 缺失(null) 不算 false，不误判', () => {
    const r = C.diffScan({ a: 1 }, [U('a', null)], true);
    assert.deepStrictEqual(Object.keys(r.unfollowers), []);
  });
  t('空基线时只建立基线、不报任何人取关', () => {
    const r = C.diffScan({}, [U('a', true), U('b', true)], true);
    assert.deepStrictEqual(Object.keys(r.unfollowers), []);
    assert.strictEqual(r.mutualCount, 2);
  });
  t('complete 字段透传', () => {
    assert.strictEqual(C.diffScan({}, [U('a', true)], true).complete, true);
    assert.strictEqual(C.diffScan({}, [U('a', true)], false).complete, false);
  });

  console.log('\n[3] 历史记录合并');
  t('新检出合并保留 detectedAt', () => {
    const prev = { b: { id: 'b', detectedAt: 1000, tag: 'old' } };
    const out = C.mergeUnfollowers(prev, { b: U('b', false) }, [U('b', false)], true);
    assert.strictEqual(out.b.detectedAt, 1000);
    assert.strictEqual(out.b.tag, 'old');
  });
  t('又关注回来 → 删除记录', () => {
    const out = C.mergeUnfollowers({ b: { id: 'b', detectedAt: 1 } }, {}, [U('b', true)], true);
    assert.ok(!out.b);
  });
  t('我已不再关注（完整扫描读不到）→ 删除记录', () => {
    const out = C.mergeUnfollowers({ b: { id: 'b', detectedAt: 1 } }, {}, [], true);
    assert.ok(!out.b);
  });
  t('不完整扫描读不到 → 保留记录', () => {
    const out = C.mergeUnfollowers({ b: { id: 'b', detectedAt: 1 } }, {}, [], false);
    assert.ok(out.b);
  });

  console.log('\n[4] 搜索 / 筛选 / 分页 / 转义');
  t('tab=unf + real 只留真取关', () => {
    const list = [U('a', false), U('b', false, { interstitial: 'timeout' })];
    const out = C.filterSort(list, 'unf', 'real', '', {});
    assert.deepStrictEqual(out.map((u) => u.id), ['a']);
  });
  t('tab=unf + odd 只留异常账号', () => {
    const list = [U('a', false), U('b', false, { followingCount: 0 })];
    const out = C.filterSort(list, 'unf', 'odd', '', {});
    assert.deepStrictEqual(out.map((u) => u.id), ['b']);
  });
  t('搜索按 handle / 昵称命中（大小写不敏感）', () => {
    const list = [U('Alice', false), U('bob', false, { name: 'Alice Zhang' })];
    assert.deepStrictEqual(C.filterSort(list, 'unf', 'real', 'alice', {}).map((u) => u.id).sort(), ['Alice', 'bob']);
  });
  t('忽略列表生效', () => {
    assert.deepStrictEqual(C.filterSort([U('a', false)], 'unf', 'real', '', { a: 1 }), []);
  });
  t('分页边界钳制', () => {
    const list = [1, 2, 3, 4, 5].map((n) => U('u' + n, false));
    const p1 = C.paginate(list, 0, 2);
    assert.strictEqual(p1.rows.length, 2); assert.strictEqual(p1.total, 3);
    const p3 = C.paginate(list, 99, 2);
    assert.strictEqual(p3.page, 2); assert.strictEqual(p3.rows.length, 1);
  });
  t('esc 转义五种危险字符含单引号', () => {
    assert.strictEqual(C.esc(`<a href='x'>&"'`), '&lt;a href=&#39;x&#39;&gt;&amp;&quot;&#39;');
  });

  console.log('\n[5] 批量取关安全约束（源码级）');
  t('批量取关有二次确认', () => {
    assert.ok(/window\.confirm\(msg\)/.test(mutual), '缺批量二次确认');
    assert.ok(/window\.confirm\(/.test(mutual), '缺单个取关确认');
  });
  t('批量间隔与连续失败即停', () => {
    assert.ok(/BULK_GAP_MS\s*=\s*3500/.test(mutual), '缺间隔配置');
    assert.ok(/BULK_MAX_FAIL\s*=\s*3/.test(mutual), '缺失败阈值');
    assert.ok(/streak >= BULK_MAX_FAIL/.test(mutual), '缺失败即停分支');
    assert.ok(/if \(bulkStop\) break;/.test(mutual), '缺停止检查');
  });
  t('取关响应超时兜底（不会永久悬挂）', () => {
    assert.ok(/pendingUnfollow\.has\(reqId\)/.test(mutual), '缺超时清理');
    assert.ok(/15000/.test(mutual), '缺超时时间');
  });

  console.log('\n[6] 默认关 + 接线（源码级）');
  t('settings 默认 mutualTracker=false 且严格 === true', () => {
    assert.ok(/mutualTracker:\s*false/.test(settings), '默认值不是关');
    assert.ok(/s\.mutualTracker\s*=\s*s\.mutualTracker\s*===\s*true/.test(settings), '归一化不是严格 true');
  });
  t('manifest 第四段含 mutual.js（段数不变）', () => {
    assert.strictEqual(manifest.content_scripts.length, 4, '应保持四段');
    const seg = manifest.content_scripts[1];
    assert.ok(seg.js.includes('src/mutual.js'), 'ISOLATED 段未挂 mutual.js');
  });
  t('MAIN world 有主动 scan / unfollow / 反查 id，且仅在 REQ 触发', () => {
    ['__XAM_MUTUAL_REQ__', "d.type === 'scan'", "d.type === 'unfollow'", 'mutUserIdByHandle', 'mutDiscoverQidOp'].forEach((s) => {
      assert.ok(inject.indexOf(s) >= 0, 'inject.js 缺 ' + s);
    });
    assert.ok(/if \(!d \|\| d\.source !== MUT_REQ\) return;/.test(inject), '未校验消息来源');
  });
  t('429 退避 / 20s 超时 / 可停止', () => {
    assert.ok(/x-rate-limit-reset/.test(inject), '缺 429 reset 解析');
    assert.ok(/Date\.now\(\) - t0 > 20000/.test(inject), '缺单请求超时');
    assert.ok(/mutStop/.test(inject), '缺停止标记');
  });
  t('background 有串行存储通道且 key 独立', () => {
    assert.ok(/MUTUAL_KEY\s*=\s*'xam_mutual_v1'/.test(background), '缺独立 key');
    ['xam_mutual_get', 'xam_mutual_set', 'xam_mutual_clear'].forEach((k) => {
      assert.ok(background.indexOf(k) >= 0, 'background 缺 ' + k);
    });
    assert.ok(/writeChain = writeChain[\s\S]*xam_mutual_set/.test(background), 'set 未走串行链');
  });
  t('popup / options 都有开关，且 popup 有打开入口', () => {
    ['qMutual', 'qOpenMutual', 'xam_mutual_open'].forEach((s) => assert.ok(popupJs.indexOf(s) >= 0, 'popup 缺 ' + s));
    assert.ok(optionsJs.indexOf('mutualTracker') >= 0, 'options 未绑定');
  });
  t('默认关闭时无按钮：enabled 严格等于设置 true', () => {
    assert.ok(/const on = S\.mutualTracker === true/.test(mutual), '未严格判 true');
    assert.ok(/if \(!enabled\) \{ if \(fab\) fab\.remove\(\); return; \}/.test(mutual), '关闭时未移除悬浮按钮');
  });
  t('功能未开时检测按钮禁用，面板提示去设置', () => {
    assert.ok(/id="mScan"'\s*\+\s*\(enabled \? '' : ' disabled'\)/.test(mutual), '检测按钮未按开关禁用');
    assert.ok(/功能未开启：请在设置页打开/.test(mutual), '缺未开启提示');
  });
  t('数据只存本地，不上报第三方', () => {
    const urls = inject.match(/https?:\/\/[^'")\s]+/g) || [];
    const bad = urls.filter((u) => !/x\.com|twitter\.com|twimg\.com|w3\.org/.test(u));
    assert.strictEqual(bad.length, 0, '出现可疑外部地址: ' + bad.join(','));
  });

  console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
  process.exitCode = fail ? 1 : 0;
})();
