/* 第二十二轮 B：多账号切换数据隔离（换角度深挖）
 * Fixture：A 账号数据在槽 → 换仓到 B → 旧账号异步晚到（收益 rewards 无
 * handle / content 帖 / 模板 / AI 回调 / hot 防抖落盘 / 陈旧页签 persist）
 * 不得覆盖新账号；新账号正常写入放行；换仓标记未清全拦。
 * 覆盖数据面：收益/曝光缓存、今日活跃（authors 公开表+self 身份源）、
 * 热点、作者卡（公开缓存/备注全局）、通知/追踪/深度解读（per-owner 键）、
 * 设置/AI 配置/Pro（全局+额度分账）——后几类以键清单与 owner 键断言锁定。 */
'use strict';
const fs = require('fs');
const vm = require('vm');
let pass = 0, fail = 0;
function ok(cond, name) { if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); } }

const sw = require('../src/sw-core.js');
const plan = sw.AccountSwitch.planAccountSwitch;
const gate = sw.storageKeys.swapGateDecision;
const SCOPED = sw.AccountSwitch.ACCOUNT_SCOPED_KEYS;

// ---- 1. 换仓 fixture：A 数据 stash、B 数据 restore、全局键不动 ----
{
  const values = {};
  for (const k of SCOPED) values[k] = { owner: 'alice', k };
  values.xam_earnings_sync_v1 = { handle: 'alice', payouts: [{ date: '2026-12-01', amount: 10 }] };
  const vault = { bob: { xam_earnings_sync_v1: { handle: 'bob', payouts: [] }, xam_ask_history_v1: [{ q: 'bob-q', a: 'bob-a' }] } };
  const r = plan('alice', 'bob', values, vault);
  ok(r.action === 'swap' && r.active === 'bob', '换仓: alice→bob swap');
  ok(r.set.xam_earnings_sync_v1.handle === 'bob', '换仓: 收益 meta 恢复 bob 分账');
  ok(r.set.xam_ask_history_v1[0].q === 'bob-q', '换仓: 问答历史恢复 bob 分账');
  ok(r.remove.includes('xam_hot_cache_v1') && r.remove.includes('xam_trend_v1'), '换仓: bob 无热点/趋势缓存则清槽不留 alice');
  ok(r.vault.alice.xam_earnings_sync_v1.payouts[0].amount === 10, '换仓: alice 收益进保险库');
  ok(!r.vault.bob, '换仓: bob 保险库条目消费掉');
  // 全局键不在账号域：设置/AI 配置/许可/作者备注/粉丝透镜公开史不换仓
  for (const g of ['xam_settings_v1', 'xam_ai_cfg_v1', 'xam_license_v1', 'xamAuthorNotes', 'xamAuthorAboutCache', 'xam_fl_hist', 'xam_data_v1', 'xam_meta_v1', 'xam_xrank_cache_v1', 'xam_tr_cache_v2']) {
    ok(!SCOPED.includes(g), '全局键不换仓: ' + g);
  }
  // 账号域必含：收益/曝光/热点/追踪相关/Pro 额度/问答/趋势/建议/对标/关系
  for (const k of ['xam_earnings_v1', 'xam_earnings_content_v1', 'xam_earn_tpl_v1', 'xam_hot_cache_v1', 'xam_pro_quota_v1', 'xam_grok_quota_v1', 'xam_pro_sync_v1', 'xam_ask_history_v1', 'xam_trend_v1', 'xam_exposure_advice_v1', 'xam_benchmarks_v1', 'xam_rel_v1', 'xam_follower_insights_v1', 'xam_reply_review_v1', 'xam_studio_v1', 'xam_ai_sprite_state_v1']) {
    ok(SCOPED.includes(k), '账号域含: ' + k);
  }
  // 切回 alice：数据原样回来
  const back = plan('bob', 'alice', Object.assign({}, r.set), r.vault);
  ok(back.set.xam_earnings_sync_v1.payouts[0].amount === 10, '换仓: 切回 alice 收益原样恢复');
}

// ---- 2. 晚到捕获门控（earnings captureBlocked 真跑切片）----
{
  const earn = fs.readFileSync('src/earnings-ui.js', 'utf8');
  const m = /function captureBlocked\(res, handle\) \{[\s\S]*?\n  \}/.exec(earn);
  ok(!!m, '门控: captureBlocked 可抽取');
  const ctx = { window: { XAM: { storageKeys: sw.storageKeys } } };
  vm.createContext(ctx);
  vm.runInContext("const ACTIVE_KEY='xam_active_account_v1'; const SWAP_KEY='xam_acct_swap_v1';\n" + m[0] + '\nglobalThis.__cb = captureBlocked;', ctx);
  const cb = ctx.__cb;
  const afterSwap = { xam_active_account_v1: 'bob' };
  ok(cb(afterSwap, 'alice') === true, '晚到: 切到 bob 后 alice rewards/content 捕获丢弃');
  ok(cb(afterSwap, 'bob') === false, '晚到: bob 正常捕获放行');
  ok(cb({ xam_active_account_v1: 'alice' }, 'bob') === true, '换仓前: bob 响应不先污染 alice 分账');
  ok(cb({ xam_active_account_v1: 'bob', xam_acct_swap_v1: { state: 'pending', from: 'alice', to: 'bob' } }, 'bob') === true, '标记未清: bob 也拦（混合分账期）');
  ok(cb({ xam_active_account_v1: 'bob', xam_acct_swap_v1: { state: 'failed', committed: true } }, 'alice') === true, '标记 failed: 全拦');
  ok(cb({}, 'alice') === false, '首次 adopt 前活跃未探明不拦');
  ok(cb(afterSwap, '') === false, '无 handle 且盖章失败时不误拦（残余见报告）');
  // 接线：store/content/articles/tpl/profile/backfill/restore/auto 全过门
  for (const frag of [
    'if (captureBlocked(r, owner)) { resolve(); return; }',
    'if (captureBlocked(r, posts.handle || captureOwner)) return;',
    'if (captureBlocked(r, patch.handle || patch._owner || pageHandle())) return;',
    '旧账号查询模板（含 userId 变量）不落新账号模板槽',
    '换仓未完成不把旧账号模板重放到新账号会话',
    '_owner: captureOwner',
    'delete meta._owner',
  ]) ok(earn.includes(frag), '门控接线: ' + frag.slice(0, 36));
  ok((earn.match(/captureBlocked\(r,/g) || []).length >= 9, '门控接线: 至少 9 处写路径过门');
}

// ---- 3. 陈旧页签判定（content evalStaleTab 真跑切片）----
{
  const content = fs.readFileSync('src/content.js', 'utf8');
  const m = /let activeAcct = ''[\s\S]*?function evalStaleTab\(\) \{[\s\S]*?\n  \}/.exec(content);
  ok(!!m, '陈旧: evalStaleTab 可抽取');
  const ctx = { state: { self: 'alice' } };
  vm.createContext(ctx);
  vm.runInContext(m[0] + '\nglobalThis.__set = (a, ca, cs, self) => { activeAcct=a; activeChangedAt=ca; selfChangedAt=cs; state.self=self; return evalStaleTab(); };', ctx);
  const set = ctx.__set;
  ok(set('bob', 2000, 1000, 'alice') === true, '陈旧: 他页切 bob 后 alice 页签判陈旧');
  ok(set('bob', 2000, 3000, 'alice') === false, '陈旧: 本页刚切回 alice（self 变更更新）不误判，换仓可触发');
  ok(set('bob', 2000, 1000, 'bob') === false, '陈旧: 真切号页 self 已对齐 active 不判');
  ok(set('alice', 0, 1000, 'bob') === false, '陈旧: 冷启动 bob 页 active 未变更不判（等换仓）');
  ok(set('', 2000, 1000, 'alice') === false, '陈旧: active 未知不判');
  ok(content.includes("self: evalStaleTab() ? ((cur && cur.self) || null)"), '陈旧接线: persist 不翻 self');
  ok(content.includes('if (evalStaleTab() && metaDirty.rel.size) metaDirty.rel.clear();'), '陈旧接线: rel 增量丢弃');
}

// ---- 4. workbench 内存复位 + AI/hot 晚到守卫接线 ----
{
  const wb = fs.readFileSync('src/workbench.js', 'utf8');
  ok(wb.includes('function resetAccountMemory()'), '复位: resetAccountMemory 存在');
  for (const frag of ['askHistory = [];', 'trendOut = \'\';', 'adviceEntry = null;', 'expCache = null;',
    'radarItems = [];', 'benchState = null;', 'proQuota = null;', 'studioLib = null;',
    'clearTimeout(hotCacheTimer)', 'analysisGen++']) {
    ok(wb.includes(frag), '复位含: ' + frag);
  }
  ok(wb.includes('if (prevH && nextH && prevH !== nextH) {'), '复位: loadData 切号触发');
  ok(wb.includes('if (!skipProbe && acctSwapBusy) { acctSwapQueue.push([cb, onlyKeys]); return; }'),
    '竞态: 换仓中 loadData 排队不穿透读旧分账');
  ok(wb.includes('if (has(ASK_KEY)) askHistory = (Array.isArray(r[ASK_KEY]) ? r[ASK_KEY] : [])'),
    '复位: ask 读键即整表替换（不再只填空）');
  ok(!wb.includes('if (!askHistory.length && Array.isArray(r[ASK_KEY]))'), '复位: ask 只填空旧写法已删');
  ok(wb.includes('if (has(ADVICE_KEY)) adviceEntry = plainW(r[ADVICE_KEY]) ? r[ADVICE_KEY] : null;'),
    '复位: advice 整表替换');
  ok(wb.includes('if (has(EARN_META)) earnMeta = plainW(r[EARN_META]) ? r[EARN_META] : null;'),
    '复位: earnMeta 无新账号 meta 时不残留旧账号');
  for (const frag of [
    '旧账号问答不 persist 进新账号 ask 分账',
    '切号后旧账号洞察不入新账号历史',
    '切号后晚到：旧账号趋势解读不展示、不落新账号 trend 分账',
    '切号后旧样本建议不落新账号 advice 分账',
    '旧账号公式不落新账号 formula 分账',
    '防抖 1.5s 内切号：旧池不写进新账号 hot 分账',
    '读回调晚到切号后：旧池不入新账号内存',
    '冷启动切号时与换仓并发',
  ]) ok(wb.includes(frag), '晚到守卫: ' + frag.slice(0, 30));
}

// ---- 5. 后台 marker 门控（merge self / meta rel）----
{
  const bg = fs.readFileSync('src/background.js', 'utf8');
  ok(bg.includes("self=null; // r22b 换仓中不改 self 身份源"), '后台: 换仓中 merge 不改 data.self');
  ok(bg.includes("d = { heat: d.heat, rel: {} };") && bg.includes('r22b 换仓中/r23a 盖章与活跃不一致丢 rel'), '后台: 换仓中 meta rel 增量丢弃、heat 照常（r23a 盖章门控同路）');
  ok(bg.includes('await assertSwapClear(); return mergePostArchive(msg.posts);'), '后台: archive 既有门控保留');
  ok(bg.includes('await assertSwapClear(); return mergeMutualIntoStorage(msg.data, msg.base);'), '后台: mutual 既有门控保留');
}

// ---- 6. per-owner 动态键数据面（通知/追踪/深度解读/精灵/peek）----
{
  const deep = fs.readFileSync('src/pro/post-deep-read/index.js', 'utf8');
  ok(deep.includes("const storeKey = owner => STORE_PREFIX + owner;"), '深度解读: 按 owner 分键');
  ok(deep.includes('scope.owner===host.activeAccount() && scope.generation===generation'), '深度解读: owner+generation 双守卫');
  const track = fs.readFileSync('src/pro/post-tracking/background.js', 'utf8');
  ok(track.includes("'xam_post_tracking:'+owner"), '追踪: 按 owner 分键');
  const sprite = fs.readFileSync('src/ai-sprite-front.js', 'utf8');
  ok(sprite.includes('stateByAccount[acct] = state;'), '精灵: byAccount 分账');
  const reply = fs.readFileSync('src/reply-review.js', 'utf8');
  ok(reply.includes('saved.byAccount && saved.byAccount[selfHandle]'), '巡检: byAccount 分账');
  // Pro：许可全局、额度/同步账号域（见第 1 节清单断言）；AI 配置全局
  const lic = fs.readFileSync('src/license-core.js', 'utf8');
  ok(lic.includes('xam_license_v1'), 'Pro: 许可键全局（设备级）');
}

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
