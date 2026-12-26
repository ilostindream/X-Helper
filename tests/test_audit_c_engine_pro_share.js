/* 审计 C 批：Grok/Pro 引擎、分享海报、聚光灯/庆祝第二步、Pro 客户端、协调者遗留 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let pass = 0, fail = 0;
function ok(name, fn) {
  try { fn(); pass++; console.log('ok - ' + name); }
  catch (e) { fail++; console.log('FAIL - ' + name + ': ' + e.message); }
}

const B = require('../src/ai-brain-core.js');
const SP = require('../src/share-poster.js');
const OC = require('../src/onboarding-core.js');
const manifest = JSON.parse(read('manifest.json'));
const wb = read('src/workbench.js');
const bg = read('src/background.js');
const ct = read('src/content.js');
const sprite = read('src/ai-sprite-front.js');

/* ---- 引擎归一 / 路由口径 ---- */
ok('引擎归一：存量默认 custom，不擅自切引擎', () => {
  assert.strictEqual(B.normalizeEngine('grok'), 'grok');
  assert.strictEqual(B.normalizeEngine('pro'), 'pro');
  assert.strictEqual(B.normalizeEngine(''), 'custom');
  assert.strictEqual(B.resolveEngine({}), 'custom');
  assert.strictEqual(B.resolveEngine({ aiEngineMode: 'grok' }), 'grok');
  assert.strictEqual(B.resolveEngine({ aiProvider: 'xguru-pro' }), 'pro');
  assert.strictEqual(B.providerIdOf('grok'), 'x-grok');
});
ok('定价三档与现行定价页一致 + 支付/退款', () => {
  assert.deepStrictEqual(B.PRICING_TIERS.map((x) => x.priceZh), ['¥18', '¥45', '¥128']);
  assert.deepStrictEqual(B.PRICING_TIERS.map((x) => x.priceEn), ['$3.9', '$9.9', '$29']);
  assert.strictEqual(B.REFUND_DAYS, 7);
  assert.ok(B.PAYMENT_METHODS.some((x) => x.zh === '支付宝') && B.PAYMENT_METHODS.some((x) => x.zh === 'Apple Pay'));
  assert.strictEqual(B.TRIAL_DAYS, undefined); // 分享得试用已删
  assert.strictEqual(B.HOSTED_DAILY_LIMIT, 100);
});
ok('待服务端清单齐全（不假装已通）', () => {
  assert.ok(B.PRO_SERVER_TODO.length >= 5);
  assert.ok(B.PRO_ENDPOINTS.generate.includes('/api/pro/ai/draft'));
  assert.ok(B.PRO_ENDPOINTS.sync.includes('/api/pro/sync'));
});

/* ---- Grok 周额度 proto 解析 ---- */
function varint(n) { const out = []; let v = n; do { let b = v % 128; v = Math.floor(v / 128); if (v) b += 128; out.push(b); } while (v); return out; }
function tsField(field, ms) {
  const sec = Math.floor(ms / 1000);
  const inner = [0x08, ...varint(sec)];
  return [(field << 3) | 2, inner.length, ...inner];
}
ok('Grok 额度 gRPC-Web 帧解析', () => {
  const reset = Date.now() + 3 * 86400000;
  const f32 = Buffer.alloc(4); f32.writeFloatLE(72.4);
  const cfg = [0x0d, ...f32, ...tsField(5, reset)];
  const payload = [0x0a, cfg.length, ...cfg];
  const frame = Buffer.from([0, 0, 0, 0, payload.length, ...payload]);
  const q = B.parseGrokCreditsConfig(new Uint8Array(frame));
  assert.strictEqual(q.ok, true);
  assert.strictEqual(q.usedPct, 72);
  assert.strictEqual(q.remainingPct, 28);
  assert.ok(Math.abs(q.resetAtMs - reset) < 2000);
  assert.strictEqual(B.parseGrokCreditsConfig(new Uint8Array([1, 2, 3])).ok, false);
});
ok('额度模型：无数据不编造，低量/用尽分级', () => {
  assert.strictEqual(B.grokQuotaModel(null, Date.now()).state, 'unknown');
  assert.strictEqual(B.grokQuotaModel({ remainingPct: 10 }, Date.now()).state, 'low');
  assert.strictEqual(B.grokQuotaModel({ remainingPct: 0 }, Date.now()).state, 'empty');
  assert.strictEqual(B.grokQuotaModel({ remainingPct: 80 }, Date.now()).state, 'ok');
});

/* ---- 错误分流 ---- */
ok('Pro 错误分流：状态码映射 + 降级建议', () => {
  assert.strictEqual(B.classifyProError({ status: 404 }).code, 'endpoint_missing');
  assert.strictEqual(B.classifyProError({ status: 429 }).code, 'daily_quota_exceeded');
  assert.strictEqual(B.classifyProError({ status: 503 }).code, 'hosted_ai_not_configured');
  assert.strictEqual(B.classifyProError({ code: 'missing_pro_token' }).degradeTo, 'grok');
  assert.ok(B.classifyProError({ status: 404 }).serverPending);
  assert.ok(B.errorText(B.classifyProError({ status: 404 }), 'zh').includes('待服务端'));
});
ok('Grok 错误分流：needWarmup', () => {
  const e = B.classifyGrokError({ code: 'need_warmup' });
  assert.ok(e.needWarmup);
  assert.ok(B.errorText(e, 'zh').includes('Grok'));
});
ok('托管额度归一：没给不编造', () => {
  assert.strictEqual(B.normalizeDailyQuota(null), null);
  assert.deepStrictEqual(B.normalizeDailyQuota({ remaining: 37, limit: 100 }).remaining, 37);
});

/* ---- 云同步纯逻辑 ---- */
ok('同步载荷：对标+风格卡+persona+偏好，截断上限', () => {
  const p = B.buildSyncPayload({
    benchmarks: [{ handle: '@Alice', name: 'A', styleCard: { text: '短句' } }],
    persona: 'x'.repeat(3000),
    preferences: { aiEngineMode: 'grok', lang: 'zh' },
  }, 123);
  assert.strictEqual(p.benchmarks[0].handle, 'alice');
  assert.strictEqual(p.benchmarks[0].styleCard.text, '短句');
  assert.strictEqual(p.styleCards[0].text, '短句');
  assert.strictEqual(p.persona.length, 2000);
  assert.strictEqual(p.preferences.aiEngineMode, 'grok');
});
ok('云端恢复：补缺不冲本地风格卡', () => {
  const merged = B.applySyncPayload(
    { benchmarks: [{ handle: 'alice', styleCard: { text: '本地卡' } }], persona: '' },
    { benchmarks: [{ handle: 'alice', styleCardText: '' }, { handle: 'bob', styleCardText: '云卡' }], persona: '云人设' });
  assert.strictEqual(merged.added, 1);
  assert.strictEqual(merged.benchmarks.find((b) => b.handle === 'alice').styleCard.text, '本地卡');
  assert.strictEqual(merged.persona, '云人设');
});
ok('同步状态机 + 状态条降级文案', () => {
  let st = B.syncReducer({ phase: 'idle' }, { type: 'start' });
  assert.strictEqual(st.phase, 'syncing');
  st = B.syncReducer(st, { type: 'degraded', note: '待服务端' });
  const m = B.syncStripModel(st, { isPro: true });
  assert.ok(m.show && m.text.includes('待服务端'));
  assert.strictEqual(B.syncStripModel({ phase: 'idle' }, { isPro: false }).show, false); // 未开通不占数据页
});
ok('分身包归一（分享得试用已删）', () => {
  const packs = B.normalizePacks({ packs: [{ id: 'p1', title: 'T', creators: [{ handle: '@Bob' }] }] });
  assert.strictEqual(packs.packs[0].creators[0].handle, 'bob');
  assert.strictEqual(B.normalizeTrial, undefined);
  assert.strictEqual(B.isSharePostUrl, undefined);
});

/* ---- 分享海报 ---- */
ok('海报 2 套情绪模板 + mood 内嵌 data URI', () => {
  const t = SP.buildTemplates({ enrolled: true, total: 123.4, periodVerified: 500000, nextEst: 45 }, 'zh');
  assert.strictEqual(t.length, 2);
  assert.deepStrictEqual(t.map((x) => x.id), ['shock', 'flex']);
  assert.ok(t[0].text.includes('$123') && t[0].text.includes('xhelper.yoxp.com'));
  assert.strictEqual(Object.keys(SP.MOOD_ICONS).length, 2);
  for (const v of Object.values(SP.MOOD_ICONS)) assert.ok(v.startsWith('data:image/png;base64,'));
  const t2 = SP.buildTemplates({ enrolled: false, progress: { verifiedImpressions90d: 100000, target: 500000 } }, 'en');
  assert.strictEqual(t2.length, 2);
});
ok('海报最近使用置顶 + 1080×1350 + 填入发帖框', () => {
  assert.strictEqual(SP.orderTemplates(SP.buildTemplates({}, 'zh'), 'flex')[0].id, 'flex');
  assert.strictEqual(SP.orderTemplates(SP.buildTemplates({}, 'zh'), 'hype')[0].id, 'shock'); // 已删模板回退首位
  const src = read('src/share-poster.js');
  assert.ok(src.includes('W = 1080') && src.includes('H = 1350'));
  assert.ok(src.includes('fillComposer') && src.includes('ClipboardEvent'));
  assert.ok(src.includes('QrCore'));
  assert.ok(!fs.existsSync(path.join(root, 'icons/mood-shock.png')), 'mood 原图已删（2026-12-26 瘦身，只留内嵌 data URI）');
});

/* ---- 聚光灯 / 庆祝第二步 ---- */
ok('聚光灯步骤判定照原版', () => {
  assert.strictEqual(OC.spotlightStep({ pathname: '/home' }), 'step1');
  assert.strictEqual(OC.spotlightStep({ hasRewards: true, pathname: '/home' }), 'step2');
  assert.strictEqual(OC.spotlightStep({ hasRewards: true, hasOverview: true, pathname: '/home' }), 'stepContent');
  assert.strictEqual(OC.spotlightStep({ homeHintPending: true, pathname: '/home' }), 'homeCard');
  assert.strictEqual(OC.spotlightStep({ dismissed: true, pathname: '/home' }), null);
  assert.strictEqual(OC.spotlightStep({ pathname: '/i/account_analytics' }), 'step1');
});
ok('persona chips 开关 + 2500 字截断（第三十五轮 C 与输入框同口径）', () => {
  assert.strictEqual(OC.PERSONA_CHIPS.length, 4);
  let d = OC.togglePersonaChip('', '口语短句，少用破折号');
  d = OC.togglePersonaChip(d, '干货清单，结论先行');
  assert.ok(d.includes('口语短句') && d.includes('干货清单'));
  d = OC.togglePersonaChip(d, '口语短句，少用破折号');
  assert.ok(!d.includes('口语短句') && d.includes('干货清单'));
  assert.strictEqual(OC.togglePersonaChip('x'.repeat(3000), 'y').length, 2500);
  assert.strictEqual(OC.CELEBRATE_TRUST.length, 3);
});

/* ---- 接线断言 ---- */
ok('manifest 加载新文件（MAIN grok / ISOLATED 引擎海报 insight monetization）', () => {
  const main = manifest.content_scripts.find((c) => c.world === 'MAIN');
  assert.ok(main.js.includes('src/xct-signer.js') && main.js.includes('src/grok-client.js'));
  assert.ok(main.js.indexOf('src/inject.js') < main.js.indexOf('src/grok-client.js'));
  const iso = manifest.content_scripts.find((c) => c.run_at === 'document_start' && c.world !== 'MAIN');
  const endSeg = manifest.content_scripts.find((c) => c.run_at === 'document_end');
  for (const f of ['src/ai-brain-core.js', 'src/monetization-config.js']) {
    assert.ok(iso.js.includes(f), '缺 ' + f);
  }
  assert.ok(endSeg && endSeg.js.includes('src/insight-core.js') && endSeg.js.includes('src/workbench.js'), 'insight/workbench 在 document_end 段（第五轮 B）');
  assert.ok(iso.js.indexOf('src/monetization-config.js') < iso.js.indexOf('src/license-core.js'));
  const idleSeg = manifest.content_scripts.find((c) => (c.js || []).includes('src/share-poster.js'));
  assert.ok(idleSeg && idleSeg.run_at === 'document_idle', 'share-poster round10 延后 document_idle');
  assert.ok(idleSeg.js.indexOf('src/qr-core.js') < idleSeg.js.indexOf('src/share-poster.js'));
  assert.ok(idleSeg.css.includes('src/share-poster.css') && iso.css.includes('src/onboarding-spotlight.css'));
});
ok('background 引擎路由 + Pro 消息 + 不偷切 BYOK', () => {
  for (const k of ['callAIByEngine', 'callGrokViaTab', 'callProHosted', 'xam_pro_sync_push', 'xam_pro_sync_pull',
    'xam_pro_packs', 'xam_pro_status', 'needWarmup', 'degradeTo']) {
    assert.ok(bg.includes(k), 'bg 缺 ' + k);
  }
});
ok('workbench 引擎三卡/会员 Pro 区/聚光灯/庆祝第二步/海报入口', () => {
  for (const k of ['免费', 'grokQuotaBoxHtml', 'renderProClientSections', '云端备份', '云端恢复',
    '官方分身包（待上线）', '服务端上线后启用', '管理订阅', 'xwb-pay-badge', 'title="支付宝"',
    'syncSpotlight', 'data-onboard-target', 'renderCelebratePersona', 'xwbCelePersona',
    'openSharePosterUi', 'peekAccountState', 'byAccount']) {
    assert.ok(wb.includes(k), 'wb 缺 ' + k);
  }
  assert.ok(!wb.includes('免费 · 暂未开通'));
});
ok('content 流速三档 + 归因阈值 + Grok 桥', () => {
  for (const k of ['核爆级', '起量中', '刚发芽', 'xam_grok_generate', '0.35', '0.28']) {
    assert.ok(ct.includes(k), 'content 缺 ' + k);
  }
  assert.ok(!/vph >= 250\b/.test(ct), '250/h 档已去');
});
ok('sprite needWarmup 链接 + 额度提示', () => {
  assert.ok(sprite.includes('needWarmup') && sprite.includes('x.com/i/grok') && sprite.includes('grokEngineHint'));
});
ok('缺陷#52 星标文案改未开通 Pro', () => {
  const mutual = read('src/mutual.js');
  assert.ok(mutual.includes("L3('未开通 Pro'") && !mutual.includes("t('暂未开通')"));
});
ok('earnings 无派息不丢 + jetfuel 复用同步核心', () => {
  const ui = read('src/earnings-ui.js');
  const jf = read('src/earnings-jetfuel-core.js');
  assert.ok(ui.includes('analyticsLocked') && ui.includes('needsPremium'));
  assert.ok(jf.includes('parseRewardsLines') && jf.includes('isAnalyticsPaywall'));
});
ok('Grok 客户端移植署名 + 无 xguru 残留', () => {
  for (const f of ['src/grok-client.js', 'src/xct-signer.js', 'src/ai-brain-core.js', 'src/share-poster.js']) {
    const src = read(f);
    assert.ok(src.includes('AGPL'), f + ' 缺署名');
    assert.ok(!src.includes('xguru:'), f + ' 残留原版消息名');
  }
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
