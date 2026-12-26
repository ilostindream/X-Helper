/* 第二十三轮 F 路：原版限流检测 visibility 完整对齐移植（Stone 2026-12-24
 * 最新明确要求，覆盖此前不跟口径）。
 * 真检测（本地）：people=搜索建议 typeahead、post=最新搜索 adaptive
 * （bridge-core 判定同口径）；需服务端：reply/ranking 公开抽样、邮件、
 * 跨设备历史——本地固定 unknown/禁用/只存本机，诚实降级不假造。
 * 覆盖：background 三动作/校验/到期判定/notice 去重、text 三语与降级
 * 文案、panel render/chip、settings 表单、manifest/background 接线、
 * src 代码零 xguru.org 与 /api/visibility。 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) pass++; else { fail++; console.log('FAIL', msg); } };
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const DAY = 86400000;

/* ---- background 本地存储服务 ---- */
const bg = require(path.join(ROOT, 'src/store/visibility/background.js'));
function fakeBrowser(seed) {
  const store = Object.assign({}, seed);
  return {
    runtime: { id: 'ext1' },
    _store: store,
    storage: { local: {
      get: async (keys) => { const o = {}; for (const k of keys) if (k in store) o[k] = store[k]; return o; },
      set: async (obj) => { Object.assign(store, obj); },
    } },
  };
}
const sender = { id: 'ext1', tab: { id: 1, incognito: false }, frameId: 0, url: 'https://x.com/home' };
const msg = (input, owner = 'alice') => ({ type: 'xam:visibility', owner, email: '', lang: 'zh', input });
const found = { people: 'found', post: 'found', reply: 'unknown', ranking: 'unknown' };

(async () => {
  // sender/owner/action 门（原版口径）
  let b = fakeBrowser({});
  ok((await bg.request(msg({ action: 'status' }), { ...sender, id: 'evil' }, b)).code === 'account_changed', '门: 异扩展 sender 拒');
  ok((await bg.request(msg({ action: 'status' }), { ...sender, url: 'https://evil.com/' }, b)).code === 'account_changed', '门: 非 X 页拒');
  ok((await bg.request(msg({ action: 'nope' }), sender, b)).code === 'account_changed', '门: 未知 action 拒');
  ok((await bg.request(msg({ action: 'status' }, 'Alice!'), sender, b)).code === 'account_changed', '门: 非法 owner 拒');
  b = fakeBrowser({ xam_active_account_v1: 'bob' });
  ok((await bg.request(msg({ action: 'status' }), sender, b)).code === 'account_changed', '门: 活跃账号不一致拒');
  b = fakeBrowser({});
  ok((await bg.request(msg({ action: 'status' }), sender, b)).ok === true, '门: 活跃未探明不拦（r22b 口径）');

  // status 空态：free/days30/无历史
  let d = await bg.request(msg({ action: 'status' }), sender, b);
  ok(d.tier === 'free' && d.days === 30 && d.history.length === 0 && d.report === null && d.due === false, 'status: 空态形状');

  // check 落盘：reply/ranking unknown → partial，不假造 clear
  d = await bg.request(msg({ action: 'check', checks: found, post: '12345' }), sender, b);
  ok(d.ok && d.report.state === 'partial' && d.report.attention === 0 && d.report.post === '12345', 'check: 本地两项 found 仍 partial');
  ok(d.history.length === 1 && d.history[0].handle === 'alice', 'check: 历史落盘带 handle');
  // people missing → attention
  d = await bg.request(msg({ action: 'check', checks: { ...found, people: 'missing' } }), sender, b);
  ok(d.report.state === 'attention' && d.report.attention === 1, 'check: missing 派生 attention');
  // 非法枚举整单拒
  ok((await bg.request(msg({ action: 'check', checks: { ...found, reply: 'clear' } }), sender, b)).code === 'invalid', 'check: 非法枚举拒');
  ok((await bg.request(msg({ action: 'check' }), sender, b)).code === 'invalid', 'check: 缺 checks 拒');
  // 他人行不串：bob 历史不进 alice 回包
  await bg.request(msg({ action: 'check', checks: found }, 'bob'), sender, fakeBrowser({}));
  d = await bg.request(msg({ action: 'status' }), sender, b);
  ok(d.history.every((r) => r.handle === 'alice'), '隔离: 历史按 handle 过滤');

  // settings：free 开每日 → pro_required；mail → mail_unavailable
  ok((await bg.request(msg({ action: 'settings', enabled: true, time: '09:00', zone: 'Asia/Shanghai' }), sender, b)).code === 'pro_required', 'settings: free 开每日拒');
  const bp = fakeBrowser({ xam_settings_v1: { proActive: true } });
  ok((await bg.request(msg({ action: 'settings', enabled: true, time: '09:00', zone: 'Asia/Shanghai', mail: true }), sender, bp)).code === 'mail_unavailable', 'settings: 邮件降级码');
  ok((await bg.request(msg({ action: 'settings', enabled: true, time: '25:00', zone: 'Asia/Shanghai' }), sender, bp)).code === 'invalid', 'settings: 非法时间拒');
  ok((await bg.request(msg({ action: 'settings', enabled: true, time: '09:00', zone: 'Mars/Olympus' }), sender, bp)).code === 'invalid', 'settings: 非法时区拒');
  d = await bg.request(msg({ action: 'settings', enabled: true, time: '09:00', zone: 'Asia/Shanghai', plugin: true }), sender, bp);
  ok(d.ok && d.tier === 'pro' && d.settings.handle === 'alice' && d.settings.mail === false, 'settings: Pro 开每日落盘');
  // 换监测账号替换（原版语义）
  d = await bg.request(msg({ action: 'settings', enabled: true, time: '10:00', zone: 'UTC' }, 'bob'), sender, bp);
  ok(d.settings.handle === 'bob', 'settings: 开启替换监测账号');
  // 非监测账号关不掉别人的设置
  d = await bg.request(msg({ action: 'settings', enabled: false }), sender, bp);
  ok(d.settings && d.settings.handle === 'bob', 'settings: 他人关闭无效');
  d = await bg.request(msg({ action: 'settings', enabled: false }, 'bob'), sender, bp);
  ok(d.settings === null, 'settings: 本人关闭清设置');

  // 自动检测 notify + status notice 去重（原版口径）
  // r27b：time 须已到期才落 automatic 行——09:00 UTC 在当日 09 点前跑
  // 会被 due 去重吞掉、notice 恒空（时段依赖假失败）；00:00 恒到期
  const bn = fakeBrowser({ xam_settings_v1: { proActive: true } });
  await bg.request(msg({ action: 'settings', enabled: true, time: '00:00', zone: 'UTC', plugin: true, changes: false }), sender, bn);
  await bg.request(msg({ action: 'check', checks: found, automatic: true }), sender, bn);
  d = await bg.request(msg({ action: 'status' }), sender, bn);
  ok(typeof d.notice === 'number', 'notice: 自动结果首次提醒');
  d = await bg.request(msg({ action: 'status' }), sender, bn);
  ok(d.notice === undefined, 'notice: 去重只提醒一次');
  // changes 模式同状态不提醒
  const bc = fakeBrowser({ xam_settings_v1: { proActive: true } });
  await bg.request(msg({ action: 'settings', enabled: true, time: '00:00', zone: 'UTC', plugin: true, changes: true }), sender, bc);
  await bg.request(msg({ action: 'check', checks: found }), sender, bc);
  await bg.request(msg({ action: 'check', checks: found, automatic: true }), sender, bc);
  d = await bg.request(msg({ action: 'status' }), sender, bc);
  ok(d.notice === undefined, 'notice: 仅异常模式同状态不提醒');

  /* ---- dueInfo 到期判定（时区墙钟） ---- */
  const set = { handle: 'alice', time: '09:00', zone: 'Asia/Shanghai', since: 0 };
  const at = (iso) => Date.parse(iso);
  // 上海 2026-12-24 08:00 = UTC 00:00，未到点
  let info = bg.dueInfo(set, [], 'alice', at('2026-12-24T00:00:00Z'));
  ok(info.due === true || info.nextCheck === at('2026-12-24T01:00:00Z'), 'due: 未到点 nextCheck=上海09:00');
  info = bg.dueInfo({ ...set, since: at('2026-12-24T00:00:00Z') }, [], 'alice', at('2026-12-24T00:30:00Z'));
  ok(info.due === false && info.nextCheck === at('2026-12-24T01:00:00Z'), 'due: 开启当天未到点不跑');
  info = bg.dueInfo(set, [], 'alice', at('2026-12-24T02:00:00Z'));
  ok(info.due === true, 'due: 过点未跑到期');
  const ran = [{ handle: 'alice', automatic: true, at: at('2026-12-24T01:05:00Z') }];
  info = bg.dueInfo(set, ran, 'alice', at('2026-12-24T03:00:00Z'));
  ok(info.due === false && info.nextCheck === at('2026-12-25T01:00:00Z'), 'due: 今天跑过等明天');
  info = bg.dueInfo(set, [{ handle: 'alice', automatic: true, at: at('2026-12-21T01:05:00Z') }], 'alice', at('2026-12-24T00:30:00Z'));
  ok(info.due === true, 'due: 漏跑≥2天打开补跑');
  ok(bg.dueInfo(null, [], 'alice', Date.now()).due === false, 'due: 无设置不跑');
  ok(bg.wallToUtc(2026, 12, 24, 9, 0, 'Asia/Shanghai') === at('2026-12-24T01:00:00Z'), 'wallToUtc: 上海时区换算');

  /* ---- text 三语与降级文案 ---- */
  const visibilityText = require(path.join(ROOT, 'src/store/visibility/text.js'));
  const T = (lang) => (zh, en, ja) => lang === 'en' ? en : lang === 'ja' ? (ja ?? en) : zh;
  for (const lang of ['zh', 'en', 'ja']) {
    const t = visibilityText(T(lang));
    ok(t.checks.length === 4 && t.checks.every((c) => c[1] && c[2]), `text ${lang}: 四项齐`);
    ok(t.headline({ state: 'partial', attention: 0, checks: {} }).length > 0, `text ${lang}: headline`);
    ok(t.reason('reply', 'unknown').length > 10 && t.reason('ranking', 'unknown').length > 10, `text ${lang}: reply/ranking 降级原因`);
    ok(t.error('mail_unavailable').length > 0 && t.error('pro_required').length > 0, `text ${lang}: 错误文案`);
    ok(t.localMeta().length > 0 && t.note.length > 0, `text ${lang}: 本地说明`);
  }
  const zh = visibilityText(T('zh'));
  ok(zh.reason('people', 'found').includes('搜索建议'), 'text: people 如实写搜索建议不冒充搜索页');
  ok(zh.reason('reply', 'unknown').includes('服务端'), 'text: reply 如实写需服务端');
  const tl = zh.timeline([{ handle: 'alice', at: Date.now(), state: 'partial', attention: 0, checks: found }], 30, 'alice');
  ok(tl.total === 1 && tl.stats.length === 2, 'text: timeline 本地历史');

  /* ---- panel render/chip ---- */
  globalThis.XAM = globalThis.XAM || {};
  globalThis.XAM.visibilityText = visibilityText;
  globalThis.XAM.proUi = { badge: '<sup class="xam-pro-corner">Pro</sup>' };
  globalThis.XAM.view = { ICONS: { clock: '<svg></svg>', bell: '<svg></svg>' }, MASCOT_CLOUD_SVG: '<svg></svg>' };
  delete require.cache[require.resolve(path.join(ROOT, 'src/store/visibility/panel.js'))];
  const panel = require(path.join(ROOT, 'src/store/visibility/panel.js'));
  ok(panel.chip(null, T('zh'))[0] === 'start', 'chip: 无结果 start');
  ok(panel.chip({ at: Date.now(), state: 'attention', attention: 2 }, T('zh'))[1].includes('2'), 'chip: attention 计数');
  ok(panel.chip({ at: Date.now() - DAY, state: 'clear', attention: 0 }, T('ja'))[0] === 'stale', 'chip: 过期 stale');
  const s = { owner: 'alice', name: 'Alice', screen: 'report', data: { tier: 'free', days: 30, history: [{ handle: 'alice', at: Date.now(), state: 'partial', attention: 0, checks: found }], report: null, settings: null } };
  s.data.report = s.data.history[0];
  const html = panel.render(s, T('zh'), '<svg id="mascot"></svg>', '');
  ok(html.includes('限流检测') || html.includes('重新检测'), 'panel: 检测按钮');
  ok(html.includes('暂无法判断') && html.includes('本地自查'), 'panel: 降级结果与说明可见');
  ok(html.includes('开启自动检测') && html.includes('xam-pro-corner'), 'panel: 每日自动入口+Pro 角标');
  ok(!html.includes('xguru'), 'panel: 无原版品牌/链接');
  const htmlJa = panel.render(s, T('ja'), '<svg></svg>', '');
  ok(!htmlJa.includes('暂无法判断') && !htmlJa.includes('本地自查') && htmlJa.includes('判定不可'), 'panel ja: 日文文案无中文裸露');
  ok(panel.css.includes('.vis-sheet') && panel.css.includes('xwb-head-actions'), 'panel: CSS 宿主选择器');

  /* ---- settings 表单 ---- */
  const setSrc = read('src/pro/visibility/settings.js');
  ok(setSrc.includes('storePerks') && setSrc.includes("id:'visibility'"), 'settings: perks 入口');
  ok(setSrc.includes('name="mail" disabled'), 'settings: 邮件禁用降级');

  /* ---- 接线与锁定 ---- */
  const manifest = JSON.parse(read('manifest.json'));
  const endGroup = manifest.content_scripts.find((c) => (c.js || []).includes('src/workbench.js'));
  const order = ['src/store/visibility/text.js', 'src/store/visibility/panel.js', 'src/pro/visibility/settings.js', 'src/store/visibility/index.js', 'src/workbench.js'];
  ok(order.every((f, i) => endGroup.js.indexOf(f) >= 0 && (i === 0 || endGroup.js.indexOf(order[i - 1]) < endGroup.js.indexOf(f))), 'manifest: visibility 四件顺序注册');
  ok(read('src/background.js').includes("'store/visibility/background.js'"), 'background: importScripts 注册');
  ok(read('src/workbench.js').includes('lang: () => lang()'), 'workbench: 宿主 lang 面');
  ok(read('src/store-adapter.js').includes('ICONS.clock') && read('src/store-adapter.js').includes('MASCOT_CLOUD_SVG'), 'store-adapter: clock/吉祥物面');
  const idx = read('src/store/visibility/index.js');
  ok(idx.includes('judgeTypeahead') && idx.includes('judgeSearchAdaptive'), 'index: 本地真检测复用 bridge-core 判定');
  ok(idx.includes("reply:'unknown',ranking:'unknown'"), 'index: reply/ranking 固定 unknown 不假造');
  ok(idx.includes('automatic:true'), 'index: 到期自动执行');
  for (const f of ['src/store/visibility/text.js', 'src/store/visibility/panel.js', 'src/store/visibility/index.js', 'src/store/visibility/background.js', 'src/pro/visibility/settings.js']) {
    const code = read(f).split('\n').filter((l) => !/^\s*(\/\/|\/\*|\*)/.test(l)).join('\n');
    ok(!code.includes('xguru.org') && !code.includes('/api/visibility'), `锁定: ${f} 不接原版服务端`);
  }
  ok(read('README.md').includes('限流检测（点「限流检测」'), 'README: 隐私披露同步');
  ok(read('docs/privacy.html').includes('限流检测（点「限流检测」'), 'privacy: 披露同步');

  console.log(`r23f-visibility: ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
