'use strict';
/* 第三十轮 D 区（主面板）对齐商店版 0.1.26：文案逐字三语/悬浮/空态/数值口径。
 * 出处：原版 src/content/view.js、core/radar.js 对应行（见各断言注释）。
 * 只改 src/workbench.js、benchmarks-ui.js、earnings-ui.js、share-poster.js、post-export.js；
 * payout-celebration 与原版 diff 仅 ja 补译+命名空间+严格 fmtMoney（view.js:74），无改。
 * 保留项未动：迷你卡三格（今日实时/本期蓝V曝光/本期预估）、分享横幅点击开海报、比例条去灰。 */
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
const sp = fs.readFileSync('src/share-poster.js', 'utf8');
const bm = fs.readFileSync('src/benchmarks-ui.js', 'utf8');
const eu = fs.readFileSync('src/earnings-ui.js', 'utf8');
const pe = fs.readFileSync('src/post-export.js', 'utf8');
let pass = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); pass++; };
const has = (src, s, msg) => ok(src.includes(s), msg + ' :: ' + s.slice(0, 70));

// --- workbench 英文逐字（t 词典同中文多义，定点 L3 照原版上下文） ---
has(wb, "L3('上升', 'Up', '上昇')", '涨跌 aria Up view.js:850');
has(wb, "L3('下降', 'Down', '低下')", '涨跌 aria Down view.js:850');
ok(!wb.includes("aria-label=\"' + (dir === 'up' ? t('上升')"), 'aria 上升不再走带前导空格词典（6664 拼句处保留）');
has(wb, "'Payout ' + md", '迷你副标题 Payout 前置 view.js:618');
has(wb, "'in ' + days + 'd'", '迷你副标题 in Nd view.js:617');
has(wb, "days === 0 ? 'today'", '迷你副标题 today 小写 view.js:617');
has(wb, "stat(t('今日实时')", '迷你卡三格保留-今日实时');
has(wb, "stat(t('本期预估')", '迷你卡三格保留-本期预估');
has(wb, "L3('总曝光', 'Views', '総インプレッション')", '7天图悬浮标题 Views view.js:5884');
has(wb, "L3('蓝V曝光', 'Verified', '認証インプレッション')", '蓝V曝光 Verified view.js:5884/5900/1829');
has(wb, "esc(L3('总曝光', 'Total', '総インプレッション'))", '7天图 seg Total view.js:5901');
has(wb, "L3('今日实时总曝光', 'Today live total'", '今日实时悬浮标题 view.js:6059');
has(wb, "L3('计费中', 'New', '集計中')", 'accrual 柱值 New view.js:2135');
has(wb, "'<span class=\"lg-gray\">' + L3('总曝光', 'Total'", 'since-wave 图例 Total view.js:1571');
has(wb, "L3('累计收益', 'total earned', '累計収益')", '累计收益 cap 小写 view.js:2155');

// --- share-poster ja 补译/去混中文（原版 share.js 仅中英，ja 为扩展） ---
ok(!sp.includes('曝光明細をシェア'), 'share ja 不混中文曝光明細');
ok(!sp.includes("'X-Helper-今日曝光')") && !sp.includes("'X-Helper-直近7日曝光')"), 'share ja 文件名不混中文');
has(sp, "'本日の表示明細をシェア'", '今日明细 ja');
has(sp, "L('🔥 近期最爆', topPosts.length > 1 ? '🔥 Top posts' : '🔥 Top post', '🔥 直近のトップ')", '近期最爆 ja');
ok((sp.match(/本日の増加推移/g) || []).length === 2, '今日增长趋势 ja 两处');
has(sp, "L('今日总曝光', \"Today's views\", '本日の総表示')", '今日总曝光 ja');
has(sp, "'直近7日 · ' + dateRange", '近7天徽章 ja');
has(sp, '🔥 直近7日の増加 Top', '近7天新增 ja');
has(sp, '🔥 直近7日の投稿 Top', '近7天发布 ja');

// --- benchmarks-ui 数值/媒体口径（真函数） ---
has(bm, 'mediaList.some(', '媒体 some 全扫 radar.js:211');
const bmSandbox = { console, setTimeout, clearTimeout };
bmSandbox.window = bmSandbox;
bmSandbox.location = { origin: 'https://x.com' };
bmSandbox.addEventListener = () => {};
bmSandbox.postMessage = () => {};
vm.createContext(bmSandbox);
vm.runInContext(bm, bmSandbox);
const parse = bmSandbox.XAM.benchmarks.parseTimeline;
const mk = (media, counts) => JSON.stringify({ t: { legacy: Object.assign({
  full_text: 'hi', created_at: 'Wed Dec 17 00:00:00 +0000 2026', id_str: '1',
  entities: { media }, extended_entities: { media },
  user: { legacy: { screen_name: 'a', name: 'A', followers_count: 3 } },
}, counts || {}) } });
ok(parse(mk([{ type: 'photo' }, { type: 'video' }]), 'a').posts[0].media === 'video', '图+视频混排判 video');
ok(parse(mk([{ type: 'photo' }]), 'a').posts[0].media === 'photo', '纯图判 photo');
ok(parse(mk([]), 'a').posts[0].media === 'none', '无媒体判 none');
const neg = parse(mk([], { favorite_count: -5, retweet_count: -1, reply_count: 'x', bookmark_count: 7 }), 'a').posts[0];
ok(neg.likes === 0 && neg.retweets === 0 && neg.replies === 0 && neg.bookmarks === 7, '计数负数/非数钳 0 radar.js:532');

// --- earnings-ui 校准行数值口径 ---
has(eu, 'const impV = val && Number(val.impV)', '校准 impV 严格数值不拼串');
has(eu, 'Number.isFinite(Number(p.amount))', '校准 amount 无效不写行');

// --- post-export 空态/lang/gif/NaN（真函数） ---
let curLang = 'zh';
const peSandbox = { console };
peSandbox.window = peSandbox;
peSandbox.XAM = { t: (s) => s, I18n: { getLang: () => curLang } };
vm.createContext(peSandbox);
vm.runInContext(pe, peSandbox);
const PX = peSandbox.XAMPostExport;
ok(PX.buildMd([], { handle: 'a' }).includes('没有符合条件的原创推文。'), 'MD 空态中文');
curLang = 'en';
ok(PX.buildMd([], { handle: 'a' }).includes('No original posts match the filters.'), 'MD 空态英文');
ok(PX.buildHtml([], { handle: 'a' }).includes('<html lang="en">'), 'HTML lang=en');
curLang = 'ja';
ok(PX.buildHtml([], { handle: 'a' }).includes('<html lang="ja">'), 'HTML lang=ja');
curLang = 'zh';
ok(PX.buildHtml([], { handle: 'a' }).includes('<html lang="zh-CN">'), 'HTML lang=zh-CN');
const csv = PX.buildCsv([{ id: '1', ts: 1765939200000, txt: 'x', handle: 'a', media: [{ t: 'gif', u: 'https://e/g.gif' }], counts: {} }]);
ok(csv.includes('图片') && !csv.includes('视频'), 'CSV gif 计图片同 HTML/MD 口径');
ok(PX.statsText({ counts: { like: NaN, rt: Infinity, rep: '', view: 5 } }) === '👁 5', 'statsText 非有限不显 NaN');
has(pe, "const L3 = (zh, en, ja)", 'post-export 本地三语 helper');

console.log('round30-d-panel: ' + pass + ' passed');
