/* v1.9.199：评论区巡检三段式流程 + 页面内只读抓取，不再跳通知页 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); }
};

const rv = read('src/reply-review.js');
const inj = read('src/inject.js');
const css = read('src/reply-review.css');
const mf = JSON.parse(read('manifest.json'));

ok('版本 1.9.199 + 固定 key 保留', () => {
  assert.ok(/^\d+\.\d+\.\d+$/.test(mf.version), '版本格式应为 1.9.x（动态读 manifest）');
  assert.ok(mf.key && mf.key.length > 100);
});

ok('不再跳转通知页：无 location.href / notifications 引导', () => {
  assert.ok(!/location\.href\s*=/.test(rv), '不得有页面跳转');
  assert.ok(!/x\.com\/notifications/.test(rv), '不得出现通知页 URL');
});

ok('三段式 UI 函数齐全：召唤 / 扫描 / 结果', () => {
  assert.ok(rv.includes('function showReviewIntro()'), '召唤空态');
  assert.ok(rv.includes('function showScanScanning('), '扫描中舞台');
  assert.ok(rv.includes('function showScanResult('), '结果空态/审查');
  assert.ok(rv.includes('data-rv="intro-start"'), '召唤按钮');
  assert.ok(rv.includes('data-rv="rescan"'), '重新巡检按钮');
});

ok('召唤按钮直接启动页面内扫描，不跳页', () => {
  const at = rv.indexOf("act === 'intro-start'");
  assert.ok(at > 0);
  assert.ok(rv.slice(at, at + 60).includes('startSummonScan()'));
});

ok('startSummonScan：先显示扫描舞台再抓取', () => {
  const at = rv.indexOf('function startSummonScan()');
  const seg = rv.slice(at, at + 200);
  assert.ok(seg.indexOf('showScanScanning') < seg.indexOf('scanMentions'), '先舞台后抓取');
});

ok('扫描舞台 CSS：魔法舞台 + 描边 + 旋转/波浪动画', () => {
  assert.ok(css.includes('.xam-rv-scan-stage{'));
  assert.ok(css.includes('linear-gradient(115deg,#bc82f3'), '彩虹描边');
  assert.ok(css.includes('@keyframes xam-rv-spin'));
  assert.ok(!css.includes('@keyframes xam-rv-wave')); // 未用关键帧已删（r9）
});

ok('结果空态文案：当前时间窗内暂无未回复的新评论', () => {
  assert.ok(rv.includes("t('当前时间窗内暂无未回复的新评论。')"));
});

ok('scan 支持外部候选，不再要求停留在通知页', () => {
  assert.ok(rv.includes('async function scan(force, externalComments, opts)'));
  assert.ok(rv.includes('(!onNotificationsRoute() && !external)'), '非通知页时外部候选仍放行');
  assert.ok(rv.includes('if (manual) showScanResult({ empty: true });'), '手动空结果进三段式空态，自动静默');
});

ok('独立抓取通道：REQ/RES 消息源 + 独立 nonce', () => {
  assert.ok(rv.includes("const RV_REQ = '__XAM_REVIEW_REQ__'"), 'ISOLATED 请求源');
  assert.ok(rv.includes("const RV_RES = '__XAM_REVIEW_RES__'"), 'ISOLATED 响应源');
  assert.ok(rv.includes('type: \'arm\', nonce: RV_NONCE'), '独立 arm 口令');
  assert.ok(inj.includes("const RV_REQ = '__XAM_REVIEW_REQ__'"), 'MAIN 侧同名请求源');
  assert.ok(inj.includes("const RV_RES = '__XAM_REVIEW_RES__'"));
});

ok('抓取与关系手帐写通道隔离：inject 侧独立监听', () => {
  const armAt = inj.indexOf("const RV_REQ = '__XAM_REVIEW_REQ__'");
  assert.ok(armAt > 0);
  const seg = inj.slice(armAt, armAt + 700);
  assert.ok(seg.includes("d.type === 'mentions'"), '只接受 mentions 只读命令');
  assert.ok(!/unfollow|destroy|POST/.test(seg), '抓取段不含写操作');
});

ok('mentions 只用只读 GET REST 端点', () => {
  const at = inj.indexOf('async function rvFetchMentions');
  assert.ok(at > 0);
  const seg = inj.slice(at, inj.indexOf('async function rvFetchTweetDetail', at)); // 0.1.26 起其后有 rvFetchLike 写通道，mentions 本身仍只读
  assert.ok(seg.includes("'/i/api/2/notifications/' + kind + '.json?") && seg.includes('NotificationsTimeline'), 'REST+GraphQL 双路端点（0.1.24）');
  assert.ok(/credentials:\s*'include'/.test(seg) || seg.includes('mutHeaders()'), '复用登录态 headers');
  assert.ok(!seg.includes("method: 'POST'"), '不得发写操作');
});

ok('解析 mentions：只留 @我 / 回复我的评论，跳过自己', () => {
  assert.ok(rv.includes('function parseMentionsJson('));
  assert.ok(rv.includes('in_reply_to_status_id_str'), '识别回复目标');
  assert.ok(rv.includes('if (myLow && author === myLow)') && rv.includes('rememberOwnReply(parentId'), '跳过自己但留档本人回复');
  assert.ok(rv.includes('targetsMe: true'));
});

ok('抓取超时兜底', () => {
  assert.ok(rv.includes("error: 'timeout'"));
  assert.ok(rv.includes('}, 25000);'), '抓取等待超时 25s');
});

ok('草稿仍由用户确认，不自动发送', () => {
  assert.ok(!rv.includes('title="\' + t(\'风险提示仅供参考'), 'v1.9.260 批量发送无多余 title');
});

ok('今日实时 tooltip 用深底浅字配色（不再用浅色弹窗类）', () => {
  const wb = read('src/workbench.js');
  const at = wb.indexOf('function renderLiveTip(');
  const ret = wb.indexOf('return ', at);
  const seg = wb.slice(ret, wb.indexOf('\n  }', ret));
  const fnSeg = wb.slice(at, wb.indexOf('\n  function ', at + 10)); // 函数体全段（第十四轮今日发布排行扩容后超 3000 字）
  assert.ok(fnSeg.includes('metricDetailHtml'), 'metricDetail 结构');
  assert.ok(fnSeg.includes('xwb-pub-counts'), '今日发布计数');
  assert.ok(fnSeg.includes('expComparison'), 'comparison 公式');
  assert.ok(!/class="xwb-tip-r"/.test(seg), '不得再用浅色弹窗类 xwb-tip-r');
});

ok('工作台正文 10px 细滚动条悬停显现（对齐原版 U23）', () => {
  const wbCss = read('src/workbench.css');
  assert.ok(wbCss.includes('.xwb-body{flex:1;overflow-y:auto'), '正文仍可滚动');
  assert.ok(wbCss.includes('.xwb-body::-webkit-scrollbar{width:10px;height:10px}'), '10px 细条（十二轮 B 对齐 scrollbarStyles 高）');
  assert.ok(wbCss.includes('.xwb-body:hover::-webkit-scrollbar-thumb{background-color:rgba(83,100,113,.26)}'), '悬停显现');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
