/* 审计高性价比轮 + 对齐追加回归（未升版轮，干净室自写）
 * 热帖按钮行 / 回复占比 / 曝光悬浮双列排行 / mutual 回执配额 / 巡检三写者合并 /
 * aiSetup 校验 / _locales 三语 / i18n 重复键 / AI 引擎禁用 / 分组 settings /
 * 保存假成功 / 导入 sanitize + safeHttpsUrl / 导出补键 / 黑气泡三套统一 /
 * 今日曝光气泡贴精灵 / 今日实时数字动效 */
'use strict';
const fs = require('fs'); const assert = require('assert'); const path = require('path'); const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) pass++; else { fail++; console.log('FAIL: ' + n); } };

const wb = read('src/workbench.js'), wbCss = read('src/workbench.css');
const mutual = read('src/mutual.js'), options = read('src/options.js'), content = read('src/content.js');
const manifest = JSON.parse(read('manifest.json'));

// 1 热帖卡按钮行：少看/+对标/加入选题/借势写 图标+文字 26px 右对齐黑气泡
const hot = wb.slice(wb.indexOf('function renderHot()'), wb.indexOf('function thumbUrl'));
ok(hot.includes("t('少看')") && hot.includes("t(isWatched ? '取消对标' : '+ 对标')") &&
   hot.includes("t(saved ? '已加入' : '加入选题')") && hot.includes("t('借势写')"), '1 四按钮齐全');
ok((hot.match(/tipAttr\(/g) || []).length >= 5 && (hot.match(/tipSrc\(/g) || []).length >= 5, '1 四按钮+引用黑气泡');
ok(wbCss.includes('.xwb-pick .xwb-rowfoot{flex:none;padding-left:0;justify-content:flex-end'), '1 右对齐');
ok(wbCss.includes('.xwb-pick .xwb-rowfoot .xwb-chip-xs{height:22px;padding:0 8px;font-size:11px'), '1 26px高');
ok(!wbCss.includes('[data-act="hot-less"] svg{display:none}'), '1 窄宽不藏图标');

// 2 回复占比：分子回复/分母同期全部、窗口随7/30、阈值>=15%、纯文字灰盒
const C = require(path.join(ROOT, 'src/workbench-core.js'));
const now = Date.now(), D = 86400000;
const mk = (id, daysAgo, kind, views) => ({ id, authorHandle: 'me', createdAt: now - daysAgo * D, kind, views, text: 'x' + id });
const items = [mk('1', 1, 'post', 100), mk('2', 1, 'reply', 100), mk('3', 20, 'reply', 300), mk('4', 20, 'article', 100), mk('5', 1, 'rt', 9999)];
const r7 = C.buildHitPosts(items, 'me', now, { days: 7 });
const r30 = C.buildHitPosts(items, 'me', now, { days: 30 });
ok(r7.replyViews === 100 && r7.totalViews === 200 && r7.replyShare === 0.5 && r7.replyDays === 7, '2 近7分子分母');
ok(r30.replyViews === 400 && r30.totalViews === 600 && r30.replyDays === 30, '2 近30窗口随切换');
ok(wb.includes('r.replyShare >= 0.15') && wb.includes('data-days="'), '2 阈值>=15%保留');
ok(wbCss.includes('.xwb-card .xwb-hitreply{margin-top:6px;padding:6px 8px'), '2 纯文字灰盒');
ok(read('src/workbench-core.js').includes('显示阈值 >=15%（原版同值）'), '2 阈值原版同值');

// 3 总曝光/蓝V悬浮双列 + 当日排行
ok(wb.includes('xwb-tip-cmp2') && wb.includes("t('蓝V曝光')") && wb.includes("t('总曝光')"), '3 曲线悬浮双列');
ok(wb.includes("t('当日发帖曝光排行')") && wb.includes('xwb-tip-rankrow'), '3 当日排行');
ok(wbCss.includes('.xwb-tip-cmp2-h,.xwb-tip-cmp2-r{display:grid;grid-template-columns:1fr auto auto;gap:14px'), '3 双列像素');
ok(wb.includes("ic('me') + t('总曝光')") && wb.includes('IC.verified + t(\'蓝V曝光\')'), '3 曝光悬浮图标');

// mutual 回执 + 配额先扣失败退 + 账号分桶
ok(mutual.includes('replyResult(startScan') && mutual.includes('replyResult(runBulk') &&
   mutual.includes('replyResult(unfollowSingle') && mutual.includes('replyResult(ignoreUser') &&
   mutual.includes('replyResult(toggleStar') && mutual.includes('replyResult(stopScan'), 'mutual 全命令回执');
ok(mutual.includes("return { ok: true, started: true, count: list.length }"), 'mutual bulk 启动回执');
ok(options.includes('await quotaWrite(ids.length)') && options.includes('await quotaWrite(-ids.length)'), '配额先扣失败退');
ok(options.includes('accounts[quotaAcct]') && options.includes('quotaAcct'), '配额账号维度');
ok(options.includes("r && typeof r === 'object' ? r : { ok: false"), '无回执不算成功');

// 巡检三写者写前合并
const R = require(path.join(ROOT, 'src/reply-review-core.js'));
const merged = R.mergePatrolState(
  { handledIds: ['1'], blacklist: ['a'], stats: { reply: 2, ignore: 0, skip: 0, block: 0 }, mutedUntil: 100, repliedLog: [{ id: '1', v: 'disk' }] },
  { handledIds: ['2'], blacklist: ['b'], stats: { reply: 1, ignore: 3, skip: 0, block: 0 }, mutedUntil: 50, repliedLog: [{ id: '1', v: 'local' }, { id: '2' }] });
ok(merged.handledIds.join() === '1,2' && merged.blacklist.map((e) => e.handle).join() === 'a,b', '巡检并集合并（黑名单对象化）');
ok(merged.stats.reply === 2 && merged.stats.ignore === 3 && merged.mutedUntil === 100, '巡检统计/免打扰取大');
ok(merged.repliedLog.length === 2 && merged.repliedLog[0].v === 'local', '巡检 repliedLog 本地优先');
ok(R.mergePatrolState({ blacklist: ['a'] }, { blacklist: [] }, { blacklistAuthoritative: true }).blacklist.length === 0, '巡检黑名单权威可清');
ok(read('src/reply-review.js').includes('mergePatrolState') && options.includes('mergePatrolState') && wb.includes('mergePatrolState'), '巡检三写者都合并');

// aiSetup 空地址拒绝+校验
ok(content.includes('接口地址不合法') && content.includes('baseOk'), 'aiSetup 校验拒绝');

// manifest _locales 三语
ok(manifest.default_locale === 'zh_CN' && manifest.name === '__MSG_appName__' && manifest.description === '__MSG_appDesc__', 'manifest MSG');
for (const loc of ['zh_CN', 'en', 'ja']) {
  const msgs = JSON.parse(read('_locales/' + loc + '/messages.json'));
  ok(msgs.appName && msgs.appDesc && msgs.actionTitle, '_locales ' + loc + ' 三键');
  ok(msgs.appDesc.message.length <= 132, '_locales ' + loc + ' 描述<=132');
}
ok(read('tools/release-sync.js').includes("'_locales'"), '打包含 _locales');

// i18n 重复键守卫 + 上升冲突
const core = read('src/i18n-core.js');
const enSeg = core.slice(core.indexOf('var EN = {'), core.indexOf('var JA = {'));
const jaSeg = core.slice(core.indexOf('var JA = {'), core.indexOf('/* PURE:END */'));
for (const [nm, seg] of [['EN', enSeg], ['JA', jaSeg]]) {
  const keys = [...seg.matchAll(/^\s*"((?:\\.|[^"\\])*)"\s*:/gm)].map((m) => m[1]);
  ok(new Set(keys).size === keys.length, 'i18n ' + nm + ' 无重复键');
}
const pure = core.slice(core.indexOf('/* PURE:BEGIN */'), core.indexOf('/* PURE:END */'));
const ctx = {}; vm.createContext(ctx); vm.runInContext(pure + ';this.EN=EN;this.JA=JA;', ctx);
ok(ctx.EN['上升'] === ' up', '上升冲突修复为后缀 up');
ok(ctx.EN['+ 对标'] && ctx.JA['+ 对标'] && ctx.EN['未知指令'] && ctx.JA['未知指令'], '新键三语');

// AI 引擎三卡可选（审计 C 批遗漏#1：Grok/Pro 不再「暂未开通」）
ok(!wb.includes("const locked = v !== 'custom'") && wb.includes('aria-pressed="') && wb.includes("data-act=\"set-engine\""), '引擎三卡可选');
ok(wb.includes('免费 · 用你的 X 账号') && wb.includes('每日 100 次托管出稿') && !wb.includes('免费 · 暂未开通'), '引擎卡文案无暂未开通');
ok(wb.includes('normalizeEngine(v)') && wb.includes('warmupGrok()'), 'set-engine 归一+warmup');

// translate/x-rank 分组带 settings.js
for (const f of ['src/translate.js', 'src/x-rank.js']) {
  const grp = manifest.content_scripts.find((cs) => (cs.js || []).includes(f));
  ok(grp && grp.js.includes('src/settings.js') && grp.js.indexOf('src/settings.js') < grp.js.indexOf(f), f + ' 分组带 settings');
}

// 保存假成功查 lastError
ok(wb.includes("showFlash(setErr ? t('保存失败，请重试') : t('已保存为默认写法'))"), 'savePersonaPreset 查 lastError');
ok(wb.includes('function savePatrolSettings(done)') && wb.includes('if (err) { fail(err); return; }'), 'savePatrolSettings 查 err');
ok(wb.includes('persistStudio((ok) =>'), 'persistStudio 成功提示等落盘');

// 导入非账号域 sanitize + safeHttpsUrl 渲染
ok(options.includes('else extra[k] = sanitizeImportValue(j.extra[k]'), '导入非账号域 sanitize');
ok(!/esc\([a-zA-Z_][\w]*\.(url|avatar|thumb)\)/.test(wb.replace(/C\.safeHttpsUrl\([^)]*\)/g, '')), '渲染链接走 safeHttpsUrl');

// 导出补漏键
const settingsJs = read('src/settings.js');
ok(settingsJs.includes("'xam_celebrate_v1'") && settingsJs.includes("'xam_mut_autodeep_v1'"), '导出补 celebrate/autodeep');
ok(read('src/workbench-core.js').includes("'xam_celebrate_v1'") && options.includes("'xam_celebrate_v1'"), 'celebrate 三清单一致');

// 黑气泡三套统一：方向/延迟/字号/圆角/箭头
const tt = read('src/tooltip-core.js'), tipJs = read('src/tip.js'), tipCss = read('src/tip.css');
for (const [nm, src] of [['tooltip-core', tt], ['tip', tipJs], ['workbench', wb]]) {
  ok(src.includes('showDelay: 160') && src.includes('hideDelay: 120'), nm + ' 延迟160/120');
}
ok(tt.includes('background:rgba(15,20,25,.92)') && tipCss.includes('background: rgba(15, 20, 25, .92)') &&
   wbCss.includes('background:rgba(15,20,25,.92)'), '三套黑底');
ok(tt.includes('border-radius:8px') && tipCss.includes('border-radius: 8px') &&
   wbCss.includes('.xwb-tip-layer.narrow{min-width:0;max-width:min(280px,calc(100vw - 16px));padding:6px 10px;border-radius:8px;font-size:12px;line-height:1.45'), '三套圆角8/字号12');
ok(wbCss.includes('.xwb-tip-layer{color:#0f1419;background:rgba(255,255,255,.94)'), '富卡深色整层反白(U22)');
ok(tipJs.includes("const side = above ? 'top' : 'bottom'"), 'tip 优先上方');

// 今日曝光气泡贴面板旁精灵处
ok(wb.includes("root.querySelector('.xwb-sprite-inline')"), '气泡锚精灵本体');
ok(wbCss.includes('.xwb-metric-notice[data-side="right"] .xwb-metric-spirit'), '精灵随侧探头');
ok(C.metricPlacement({ left: 1000, right: 1340 }, 300, 258, 90, 1400, 900).side === 'left', '气泡贴面板左侧');

// 今日实时数字变化动效
ok(wb.includes('is-tick-up') && wb.includes('prevLiveTotal'), '今日实时动效接线');
ok(wbCss.includes('@keyframes xwb-live-tick-up') && wbCss.includes('prefers-reduced-motion'), '今日实时动效样式+减动效');

ok(read('src/reply-review.js').includes('xam-rv-peek-why') && read('src/reply-review.css').includes('.xam-rv-peek-sub>span'), '巡检探头标题+纯文本 handles');
console.log('audit-round2: ' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
