// 第二十四轮五区深度对齐商店版 0.1.26（不升版 1.9.277）
// A 工作台样式 / B core 纯逻辑 / C 前台守卫 / D 入口与喊话接线 / E background+隐私
'use strict';
const fs = require('fs'); const path = require('path'); const assert = require('assert');
const R = path.join(__dirname, '..'); const rd = (p) => fs.readFileSync(path.join(R, p), 'utf8');
let pass = 0, fail = 0;
const check = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

globalThis.XAM = globalThis.XAM || {};
require(path.join(R, 'src/text-core.js'));
const EC = require(path.join(R, 'src/earnings-core.js'));
const SC = require(path.join(R, 'src/ai-sprite-core.js'));
const SYNC = require(path.join(R, 'src/earnings-sync-core.js'));
require(path.join(R, 'src/workbench-core.js'));
const WC = globalThis.XAM.WorkbenchCore;

/* ---------- A：elig-tag 三态 / ob-step compact ---------- */
check('A elig-tag 三态文案与状态色（eligible ok/pending 中性/paused bad）', () => {
  const wb = rd('src/workbench.js'), css = rd('src/workbench.css');
  assert.ok(wb.includes("eligible: () => '<div class=\"xwb-elig-tag ok\">' + t('已达标，可以申请')"), 'eligible ok'); // 第十三批轨A：状态标签表驱动
  assert.ok(wb.includes("pending: () => '<div class=\"xwb-elig-tag\">' + t('审核中')"), 'pending 中性');
  assert.ok(wb.includes("paused: () => '<div class=\"xwb-elig-tag bad\">' + t('收益已暂停，详见收益页')"), 'paused bad');
  assert.ok(css.includes('.xwb-elig-tag.ok{color:var(--ok)}'), 'ok 状态色');
  assert.ok(css.includes('.xwb-elig-tag.bad{color:var(--bad,#f4212e)}'), 'bad 状态色');
  assert.ok(css.includes('.xwb-elig-tag{display:inline-block;margin-top:6px;padding:2px 8px;border-radius:10px'), 'tag 本体照原版 .tag');
});
check('A ob-step compact 紧凑步 margin-top:8px', () => {
  assert.ok(rd('src/workbench.css').includes('.xwb-ob-step.compact{margin-top:8px}'), 'compact 规则');
  assert.ok(rd('src/workbench.js').includes('class="xwb-ob-step compact"'), '紧凑缺失步挂 compact 类');
});

/* ---------- B：eta/rpmBands/parseContent/ratioStat/studioRank ---------- */
check('B etaDaysRolling 数值字符串 target/override 可用，非法仍 null', () => {
  assert.deepStrictEqual(EC.etaDaysRolling({}, '500000', 'impV', '600000'), { days: 0, rough: false }, '字符串 override 已达标');
  assert.strictEqual(EC.etaDaysRolling({}, 'abc', 'impV', '600000'), null, '非数值 target null');
  assert.strictEqual(EC.etaDaysRolling({}, 0, 'impV', 10), null, 'target<=0 硬化保留');
  assert.strictEqual(EC.etaDaysRolling({}, '500000', 'impV', null), null, '无数据不编造');
});
check("B rpmBands maxPeriods '2' 取 2 期，负数回退 3", () => {
  const daily = {}; const t0 = Date.parse('2026-01-01T00:00:00Z');
  for (let i = 0; i < 200; i++) daily[new Date(t0 + i * 864e5).toISOString().slice(0, 10)] = { imp: 2000, impV: 1000 };
  const payouts = [{ date: '2026-06-02', amount: 10 }, { date: '2026-05-19', amount: 20 },
    { date: '2026-05-05', amount: 30 }, { date: '2026-04-21', amount: 40 }];
  assert.strictEqual(EC.rpmBands(daily, payouts, '2').samples.length, 2, "字符串 '2' 取 2 期");
  assert.strictEqual(EC.rpmBands(daily, payouts).samples.length, 3, '默认 3 期');
  assert.strictEqual(EC.rpmBands(daily, payouts, -1).samples.length, 3, '负数回退 3 不丢尾');
});
check('B parseContent 空 metrics 数组入档 views=null，对象型漂移不入档', () => {
  const now = Date.now();
  const mk = (m) => SYNC.parseContent({ tweets_results: [{ result: {
    rest_id: '9', legacy: { full_text: 'hi', created_at: new Date(now).toUTCString() },
    organic_metrics_total: m } }] });
  const empty = mk([]);
  assert.ok(empty && empty.length === 1 && empty[0].views === null, '空数组入档、views 未知不冒充 0');
  const drift = mk({ Impressions: 5 });
  assert.ok(!drift || drift.length === 0, '对象型 metric 漂移拒入档');
});
check('B ratioStat 负计数钳 0，不产生负互动率/误判藏赞', () => {
  assert.deepStrictEqual(WC.ratioStat({ likes: -10, reposts: -5, bookmarks: -1, replies: -2, views: 100 }),
    { kind: 'engage', pct: 0 }, '负计数全钳 0');
  assert.deepStrictEqual(WC.ratioStat({ likes: 10, bookmarks: 4, reposts: 0, replies: 0, views: 100 }),
    { kind: 'save', pct: 40 }, '正常藏赞比不变');
});
check('B studioRank profile.extra 词权重 3 计入 learn', () => {
  const now = Date.now();
  const lib = { profile: { audience: '', tone: '', method: '', extra: 'zebra quokka' },
    topic: [], draft: [], work: [], signals: [], adoptions: [] };
  const ranked = WC.studioRank([{ id: '1', text: 'zebra story' }, { id: '2', text: 'plain story' }], lib, [], now, 'me');
  assert.strictEqual(ranked[0].id, '1', 'extra 命中排前');
  assert.strictEqual(ranked[0].learnWeight, 3, 'extra 权重 3');
  assert.strictEqual(ranked[0].why, 'learn');
});

/* ---------- C：app-ready / 浏览量 click-only / isTrusted / dialog ---------- */
check('C app-ready #placeholder 在场永不就绪，兜底到点复核重等', () => {
  const ar = rd('src/app-ready.js');
  const iPh = ar.indexOf("if (document.getElementById('placeholder')) return false;");
  const iMax = ar.indexOf('return Date.now() - startedAt > MAX_WAIT;');
  assert.ok(iPh >= 0 && iMax > iPh, '占位判定先于超时兜底');
  assert.ok(ar.includes('const armFallback = () => {'), '兜底复核');
  assert.ok(ar.includes('if (isReady()) flush();\n        else armFallback();'), '占位未消失短周期重等');
  assert.ok(!ar.includes('fallbackTimer = setTimeout(flush,'), '无无条件 flush 兜底');
});
check('C 浏览量按钮 click-only：mouseenter 不开卡，mouseleave 仅锚点', () => {
  const ct = rd('src/content.js');
  assert.ok(!ct.includes("btn.addEventListener('mouseenter', (ev) => { if (!ev.buttons) openTip(); })"), 'mouseenter 开卡已删');
  assert.ok(ct.includes('if (!tt || (tt.isShownFor && !tt.isShownFor(btn))) return;'), 'mouseleave 锚点守卫');
  assert.ok(ct.includes('if (tt && tt.isShownFor && tt.isShownFor(btn)) tt.hide();\n        else openTip();'), 'click toggle');
});
check('C isTrusted 守卫：AI 菜单/翻译/巡检/发布合成 click 不触发', () => {
  const ct = rd('src/content.js');
  assert.strictEqual((ct.match(/ev\.isTrusted === false && !aiMenuKb\.has\(it\)/g) || []).length, 2, 'AI 菜单两处+键盘放行');
  assert.ok(ct.includes('aiMenuKb.add(items[i]); items[i].click();'), '键盘激活标记放行');
  const tr = rd('src/translate.js');
  assert.ok((tr.match(/if \(ev\.isTrusted === false\) return;/g) || []).length >= 2, '翻译+重译守卫');
  assert.ok(!rd('src/reply-review.js').includes('nowBtn'), '右下角浮动巡检钮已删');
  assert.ok(rd('src/ai-sprite-front.js').includes("pubBtn.addEventListener('click', (e) => { if (e.isTrusted === false) return; publishDraft(); })"), '一键发布守卫');
});
check('C dialog[open] Esc 守卫：审查窗/精灵不连带关', () => {
  const guard = "ev.composedPath().some((el) => el && el.matches && el.matches('dialog[open]'))";
  assert.ok(rd('src/reply-review.js').includes(guard), 'reply-review dialog 守卫');
  assert.ok(rd('src/ai-sprite-front.js').includes("e.composedPath().some((el) => el && el.matches && el.matches('dialog[open]'))"), 'sprite dialog 守卫');
});

/* ---------- D：peek 阈值 / sourceType 三入口 / publish_notice / headline / voiceHandle ---------- */
check('D peek 相关性条藏赞/转赞阈值 0.2，无统计不渲染 span', () => {
  const wb = rd('src/workbench.js');
  assert.ok(wb.includes('marks / likes >= G.XAM.InsightCore.DISPLAY_RATIO'), '藏赞比展示阈值单源（S2-15）');
  assert.ok(wb.includes('rts / likes >= G.XAM.InsightCore.DISPLAY_RATIO'), '转赞比展示阈值单源（S2-15）');
  assert.ok(rd('src/insight-core.js').includes('DISPLAY_RATIO = 0.2'), 'DISPLAY_RATIO=0.2');
  assert.ok(wb.includes("(statText ? '<span class=\"xwb-hotpeek-stat\">' + esc(statText) + '</span>' : '')"), '无统计不渲染右侧 span');
  assert.ok(wb.includes("if (r) left = ic('sparkle') + ' ' + left;"), 'personal 理由 sparkle 图标');
});
check('D sourceType 三入口发送+前台消费（formula-topic/hero-spirit/bm-free）', () => {
  const wb = rd('src/workbench.js'), front = rd('src/ai-sprite-front.js');
  assert.ok(wb.includes("sourceType: 'formula-topic', freeWrite: true, topic: v, idea"), '公式选题入口带 topic/idea');
  assert.ok(wb.includes("sourceType: 'hero-spirit', freeWrite: true"), 'hero 精灵入口');
  assert.ok(wb.includes("sourceType: 'bm-free', authorHandle: handle, freeWrite: true"), '分身自由写入口');
  assert.ok(front.includes('sourceType: o.sourceType || (o.source && o.source.sourceType)'), '前台存 sourceType');
  assert.ok(front.includes('prefillUntrusted = !(o.trusted === true || o.sourceType)'), '入口预填不标不可信');
});
check('D xam_publish_notice 发送端三相位+接收端 posting/done/hide', () => {
  const front = rd('src/ai-sprite-front.js'), wb = rd('src/workbench.js');
  assert.ok(front.includes("new CustomEvent('xam_publish_notice', { detail: { phase } })"), '发送端 dispatch');
  for (const ph of ["dispatchPublishNotice('posting')", "dispatchPublishNotice('done')", "dispatchPublishNotice('hide')"])
    assert.ok(front.includes(ph), '发送 ' + ph);
  assert.ok(wb.includes("window.addEventListener('xam_publish_notice'"), '接收端监听');
  assert.ok(wb.includes("if (phase === 'hide') { removePublishNotice(); return; }"), 'hide 直接移除');
  assert.ok(wb.includes('publishNoticeTimer = setTimeout(removePublishNotice, 3200)'), 'done 3200ms 移除');
  assert.ok(wb.includes("esc(L3('正在发布…', 'Posting…', '投稿中…'))"), 'posting 文案');
  assert.ok(wb.includes("esc(L3('发出去啦！', 'Posted!', '投稿しました！'))"), 'done 文案');
});
check('D headline 三入口文案（公式/hero/bm-free 分身与无分身）', () => {
  const front = rd('src/ai-sprite-front.js');
  for (const s of ['按近期爆款公式，用「{n}」风格写这条选题：', '已按爆款公式填入选题，可直接微调后开写：',
    '小推就位！用「{n}」的风格写一条：', '主人想写什么？填个选题，小推来起草：',
    '用「{n}」的近期风格直接写一条：'])
    assert.ok(front.includes(s), 'headline ' + s.slice(0, 12));
  assert.ok(front.includes("entryType === 'formula-topic'") && front.includes("entryType === 'hero-spirit'")
    && front.includes("entryType === 'bm-free'"), 'headline 按 entryType 分流');
});
check('D voiceHandle/voiceName 透传 core，prompt 带 @handle（name）', () => {
  const front = rd('src/ai-sprite-front.js');
  assert.ok(front.includes('voiceNow.handle ? { voiceHandle: voiceNow.handle }'), 'front 透传 voiceHandle');
  assert.ok(front.includes('voiceNow.name ? { voiceName: voiceNow.name }'), 'front 透传 voiceName');
  const p = SC.buildStructuredPrompt({ mode: 'post', lang: 'zh', idea: '主题',
    voiceLines: '样本', voiceHandle: 'alice', voiceName: 'Alice A' });
  assert.ok(p.includes('借鉴写作分身 @alice（Alice A）'), 'post voice intro 带 handle');
  const p2 = SC.buildStructuredPrompt({ mode: 'reply', lang: 'zh',
    sourceTweet: { text: '评论', authorHandle: 'bob' },
    voiceLines: '样本', voiceHandle: 'alice', voiceName: 'Alice A' });
  assert.ok(p2.includes('借鉴写作分身 @alice（Alice A）的表达节奏'), 'reply voice intro 带 handle');
});

/* ---------- E：cancel 双函数 / 数组 payload 拒 / privacy 三引擎 ---------- */
check('E cancelNativeGrokJob 与 cancelGrokViaTabJob 各一定义，取消单入口', () => {
  const bg = rd('src/background.js');
  assert.strictEqual((bg.match(/async function cancelNativeGrokJob\(/g) || []).length, 1, '原生版一定义');
  assert.strictEqual((bg.match(/async function cancelGrokViaTabJob\(/g) || []).length, 1, '注册表版一定义');
  assert.strictEqual((bg.match(/msg\.type === 'xam_grok_cancel'/g) || []).length, 1, '取消消息单入口');
  assert.ok(bg.includes('Promise.all([cancelNativeGrokJob(sender.tab.id, kind), cancelGrokViaTabJob(sender.tab.id, kind)])'), '两通道一并取消');
  assert.ok(bg.includes('if (kind && activeNativeJob.kind !== kind) return { ok: true, cancelled: false };'), 'kind 门禁不误杀');
});
check('E 数组型 payload 一律拒（merge/meta/archive/mutual/ai/bridge/pro）', () => {
  const bg = rd('src/background.js');
  for (const s of ['!Array.isArray(msg.authors)', '!Array.isArray(msg.meta)', '!Array.isArray(msg.posts)',
    '!Array.isArray(msg.data)', '!Array.isArray(msg.payload)'])
    assert.ok(bg.includes(s), '数组拒 ' + s);
  assert.ok((bg.match(/!Array\.isArray\(msg\.payload\)/g) || []).length >= 2, 'ai+bridge payload 数组拒');
  assert.ok(bg.includes('Array.isArray(msg.payload) || JSON.stringify(msg.payload).length > 200000'), '流式通道数组拒');
});
check('E privacy 三引擎披露齐全、无媒体收集残留、日期同步', () => {
  const pv = rd('docs/privacy.html'), store = rd('LISTING.md');
  assert.ok(pv.includes('生效日期：2026-12-24') && store.includes('生效日期：2026-12-24'), '生效日期 12-24 两处同步');
  assert.ok(pv.includes('自备 Key') && pv.includes('Grok 引擎经 X 页面 Grok 私密对话')
    && pv.includes('Pro 引擎发往 xhelper.pages.dev'), '三引擎披露');
  assert.ok(pv.includes('服务端尚未上线') && pv.includes('不假装成功'), 'Pro 未上线诚实降级');
  assert.ok(!pv.includes('媒体收集'), '无媒体收集清单残留');
  assert.ok(!/mediaBackup|媒体备份/.test(pv), '无媒体备份残留');
});

console.log('\n第二十四轮对齐：' + pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
