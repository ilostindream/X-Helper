/* v1.9.260：全部鼠标悬浮窗口对齐原版 XGuru 回归断言 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); }
};
const wb = read('src/workbench.js');
const css = read('src/workbench.css');
const tt = read('src/tooltip-core.js');
const ct = read('src/content.js');
const sp = read('src/ai-sprite-front.js');
const rv = read('src/reply-review.js');
const rvc = read('src/reply-review.css');
const core = read('src/workbench-core.js');
const mf = JSON.parse(read('manifest.json'));

ok('版本不低于 1.9.260（hover 对齐自该版起）', () => {
  const v = mf.version.split('.').map(Number);
  assert.ok(v[0] > 1 || (v[0] === 1 && (v[1] > 9 || (v[1] === 9 && v[2] >= 260))), mf.version);
  assert.ok(read('CHANGELOG.md').includes('## v1.9.260'));
});

ok('机制：即时显示/隐藏 + 滚动隐藏 + wide 只留 est', () => {
  assert.ok(!wb.includes('showDelay: 160') && !wb.includes('TIP_SPEC'), 'workbench 无 160/120 延迟');
  assert.ok(wb.includes("root.addEventListener('scroll', (ev) => {") && wb.includes("strip.classList.toggle('at-end'") && wb.includes('hideTip();\n      scheduleMetricPos();') && wb.includes('scheduleSpotlight();') && wb.includes('    }, true);'), '滚动隐藏+洞察条 at-end+metric/spotlight 调度（商店版 shadow scroll 0.1.26）');
  assert.ok(wb.includes("'expo-total','expo-verified','expo-share','live-today-wide'"), 'wide 只留 ?');
  assert.ok(!css.includes('.xwb-tip-layer.narrow'), '无 narrow 档');
  assert.ok(!tt.includes('convertTitle') && !tt.includes('targetOrTitle'), '无 title 自动转换');
  assert.ok(tt.includes('showDelay: 0'), 'tooltip 即时');
  assert.ok(tt.includes("window.addEventListener('scroll', (e) => { if (e.isTrusted !== false) hide(); }") && tt.includes("window.addEventListener('resize', (e) => { if (e.isTrusted !== false) hide(); }"), 'scroll/resize 隐藏（第33轮加合成守卫）');
  assert.ok(tt.includes('closeDelay: 260') && tt.includes('switchDelay: 140'), 'hover-intent 260/140（0.1.24）');
});

ok('头部/迷你卡/底栏原生 title', () => {
  for (const k of ['点击展开', '分享数据卡片', '评论区巡检 · 批量起草回复', 'Pro 会员权益', '返回面板', '在 X 上关注作者 @lostindream', 'GitHub 已开源', 'ilostindream/X-Helper', '曝光同步于 ', '收益同步于 ']) {
    assert.ok(wb.includes(k), k);
  }
  assert.ok(wb.includes('title="\' + t(\'立即同步\')'), '同步 title');
  assert.ok(wb.includes('title="\' + t(\'收起\')'), '收起 title');
  assert.ok(!wb.includes('data-xwb-tip="icon"'), '无 icon 气泡');
});

ok('tip-layer 数值对齐原版', () => {
  assert.ok(css.includes('.xwb-calc-f{margin-top:2px') && css.includes('background:rgba(29,155,240,.16);color:#6cc4ff;font-size:12px;font-weight:700'), 'calc-f');
  assert.ok(css.includes('.xwb-calc-t em{') && css.includes('background:var(--blue);color:#fff'), '序号蓝底白字');
  assert.ok(/\.xwb-tip-tn\{[^}]*line-height:1\.5/.test(css), 'tn 行高 1.5');
  assert.ok(css.includes('font:12px/1.5 -apple-system,BlinkMacSystemFont,"PingFang SC","Segoe UI",Roboto,"Helvetica Neue",sans-serif'), '字体栈');
  assert.ok(!css.includes('xwb-est-amt') && !wb.includes('xwb-est-head'), '无 21px 大数字头');
  assert.ok(css.includes('.xwb-barcol[data-xwb-tip]:hover .xwb-bartrack i{filter:brightness(1.06);box-shadow:0 0 0 2px rgba(29,155,240,.18)}'), '柱 hover 高亮');
});

ok('数据区 tip 字段对齐原版', () => {
  for (const k of ['下次收益是怎么估出来的', '算单价：最近 ', '相乘得出预估', '其中目前已赚',
    '整期预估', '目前已赚', '预计整期蓝V曝光', '目前累计', '按已统计的曝光估算',
    '今日实时曝光 · ', '今日蓝V曝光预估', '昨日同期', '下下期累计（']) {
    assert.ok(wb.includes(k), k);
  }
  assert.ok(wb.includes('今日发布 · 共') && wb.includes('live-est'), '今日发布列表+约蓝V独立 tip（原版）');
  assert.ok(wb.includes('data-xwb-tip="expo-total"') && wb.includes('data-xwb-tip="expo-share"'), '逐元素 tip');
  assert.ok(!wb.includes('data-xwb-tip="earned"'), '已赚无 tip');
  assert.ok(core.includes("kind: 'accrual'") && wb.includes('renderAccrualTip'), '累计中柱');
  assert.ok(css.includes('background:rgba(245,179,1,.14);border:1.5px dashed #d97706'), '累计柱虚线框（0.1.24）');
  assert.ok(wb.includes('renderEstBasis()') && wb.includes('xwb-paycal'), '日历贴纸 tip 估算依据');
});

ok('曝光弹窗曲线 tip + 竖线 + 海报 hover', () => {
  assert.ok(wb.includes('xexp-chart-vline') && wb.includes('蓝V占比'), '竖线+占比注脚 (原版 comparisonTip)');
  assert.ok(wb.includes('expComparisonTip') && wb.includes("t('蓝V曝光')"), '对比 tip+蓝V');
  const poster = read('src/share-poster.css');
  assert.ok(poster.includes('.xsp-tpl:hover{background:#f7f9f9}') && poster.includes('.xsp-btn:active{transform:scale(.97)}'), '海报 hover/active');
});

ok('热点/公式/对标 title', () => {
  assert.ok(wb.includes("title: L3('曝光流速'") && wb.includes('tweetTitleAttr') && wb.includes('原文：'), 'vel/正文 title'); // round5 velTitle 死函数已删
  assert.ok(!css.includes('.xwb-velocity:hover svg'), 'vel 无 hover 放大');
  assert.ok(css.includes('.xwb-vel-calm{color:#0f6b32}'), '深色字色回原版');
  assert.ok(wb.includes('用 AI 重新提炼（') && wb.includes('用 AI 提炼爆款公式'), '公式刷新动态');
  assert.ok(wb.includes('的风格写一条') && wb.includes('收起推荐博主') && wb.includes('展开推荐博主'), '对标写/推荐');
  assert.ok(wb.includes('刷新该账号') && wb.includes('移出对标'), '详情刷新/移除');
  assert.ok(wb.includes('同频高爆款博主 · 最高曝光 ') && wb.includes('忽略推荐'), '候选卡');
  assert.ok(!wb.includes("tipAttr(t('借势写一条'))") && !wb.includes("t('只隐藏这一条，不影响该作者其他帖子')"), '热点按钮只留 +对标');
});

ok('精灵/设置/Pro/庆祝/引导', () => {
  assert.ok(sp.includes('用 2–3 句话快速接住原帖亮点并补上一手视角'), '风格 desc 全文');
  assert.ok(sp.includes('接到夸奖或反馈时，用真实不客套的口吻回应并顺带补充一句'), 'warm 全文');
  assert.ok(!sp.includes('data-xf-avatar="mine" title='), '我的风格无 title');
  assert.ok(!sp.includes('data-xf-task="\' + id + \'" aria-pressed="\' + (id === activeTask) + \'" title='), '任务按钮无 title');
  assert.ok(sp.includes('id="xfClose" title="'), '面板关闭 title');
  assert.ok(sp.includes('function syncSourceCard') && sp.includes('richSourceCard(src)'), '来源富卡（取代单行来源条 title）');
  assert.ok(css.includes('.xwb-set-engine:hover{border-color:#b9cad3}'), '引擎卡 hover 边框');
  assert.ok(wb.includes('data-act="refresh-grok-quota" title="'), '额度刷新 title');
  assert.ok(wb.includes('xwb-pay-badge') && wb.includes('title="支付宝"') && wb.includes('title="微信支付"') && wb.includes('title="银行卡"'), '支付徽章');
  assert.ok(css.includes('.xwb-cloud-strip:hover{background:rgba(29,155,240,.12)'), '云同步 hover');
  assert.ok(wb.includes('data-act="celebrate-persona-chip" data-v="\' + esc(val) + \'" title="\' + esc(val)'), '庆祝 chip title=val');
  assert.ok(wb.includes('data-act="dismiss-onboard"') && wb.includes('稍后再说'), '引导关闭钮');
  assert.ok(!wb.includes('扫码打开官网'), '二维码无 title');
});

ok('巡查 title/黑名单/风险标签', () => {
  assert.ok(!rv.includes('选中后点底部按钮批量发送') && !rv.includes('风险提示仅供参考，最终决定在你。'), '多余 title 移除');
  assert.ok(!rv.includes('rg-chip is-bl" title='), '黑名单汇总无 title');
  assert.ok(wb.includes('移出黑名单') && wb.includes('blReason'), '黑名单 chip 原因+删除 title');
  assert.ok(rv.includes('rg-risk-chip is-' + "' + esc(risk)") && rvc.includes('.rg-risk-chip.is-ai{ background: rgba(14, 165, 233, .13); color: #0369a1; }') && rvc.includes('.rg-risk-chip.is-ai{color:#7dd3fc}'), 'ai 档独立天蓝样式（商店版 styles.js:4636-4637）');
  assert.ok(rv.includes('⚠️ 广告/引流'), '风险标签原版文案');
});

ok('时间线流速徽章卡', () => {
  assert.ok(ct.includes('v >= 10000') && ct.includes('v >= 1000') && !ct.includes('S.heatRise'), '阈值固定');
  assert.ok(ct.includes('rgba(22,163,74,.25)') && ct.includes('rgba(234,88,12,.25)') && ct.includes('rgba(220,38,38,.25)'), '三档底 alpha .25');
  assert.ok(ct.includes('height:20px;padding:2px 7px 2px 6px') && ct.includes('font-size:12px;font-weight:700'), '徽章尺寸');
  assert.ok(ct.includes('cursor:pointer') && ct.includes('.xam-heat:hover{transform:translateY(-1px);filter:brightness(1.06)}'), 'hover');
  assert.ok(ct.includes('tt.leave(ev)') && ct.includes('isShownFor'), '速度徽章 hover-intent leave + click 切换');
  assert.ok(ct.includes('formula:') && ct.includes('eng: {'), '卡含公式/互动拆解（Stone 补回原版新版三块）');
  assert.ok(ct.includes('rows: []') && ct.includes('bookmarks excluded'), '六格标签');
  assert.ok(ct.includes('发布初期 · 观察首波势能') && ct.includes('自然扩散 · 势能平稳'), '归因兜底');
  assert.ok(ct.includes('pillTone: tier.key') && ct.includes('footTip:'), '胶囊着色+完整时间');
  assert.ok(ct.includes("'✦ ' + t('拆解这条')"), '拆解按钮');
  assert.ok(!ct.includes('feedQuoteMenu') && !ct.includes('showFeedQuoteMenu'), '无引用悬停菜单');
  assert.ok(ct.includes('.xam-feed-write-btn:hover{background:rgba(29,155,240,.10);color:#1d9bf0}'), 'feed 按钮 hover');
  assert.ok(!ct.includes('母语化改写：改写成母语者会发的推文'), 'composer 提示移除');
});

console.log('\nv1.9.260 hover align: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
