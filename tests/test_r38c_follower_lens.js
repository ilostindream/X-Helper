/* 第三十八轮 C：账号情报（follower-lens + follower-lens-parse）换角度深挖守卫。
 * 此前该模块只有零散断言、从未单独深挖。探针实证问题：
 *  1. follower-lens.js 观察器回调残留裸标识符「分配」（r54a 引入），
 *     每批非自有 mutation 必抛 ReferenceError，scheduleRender 到不了，
 *     DOM 新增推文/用户行不触发徽标装饰（只剩数据包/路由触发）。
 *  2. domainHits 用 \S+ 剥 URL，中文推文链接后紧跟汉字时整句后文被吞，
 *     方向关键词全丢；全角＠提及不剥、ai+空格拼词不认假名/谚文。
 *  3. 自定义方向与内置同名时 pickDomains 两行同名并列（悬停卡重复显示）。
 *  4. readUser core 畸形真值（数字/对象）遮蔽 legacy 有效值：整条丢弃或
 *     昵称/简介/注册时间变空；扁平旧版 user 对象不认；裸 https:// 与带
 *     空格引号的头像 URL 直达悬停卡。
 *  5. readTweet 对象/布尔/数组 id 被 String() 成 "[object Object]" 等冒充
 *     id 去重互覆；full_text 非字符串遮蔽 text 回退；extract 无 __typename
 *     的 id+legacy 推文漏采、带 screen_name 的用户节点冒充推文、无
 *     __typename 用户节点不采（纯提及实体仍不收）。
 *  6. 秒级 createdAt 在 tags 落 1970 误标「老号」、accountAge 显示 56 年；
 *     无效注册时间悬停卡推空行；无名方向 text=undefined 渲染成字面量。
 *  7. tier(Infinity)=最高档、fmtRatio(1e21)="1e+21"、9.96 显示 "10.0"。
 *  8. 摄入层 NaN/负数计数与缺 id 推文毒化 stats/去重表（源码断言锁定）。 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let n = 0;
const ok = (c, m) => { n++; assert.ok(c, m); };
const eq = (a, b, m) => { n++; assert.deepStrictEqual(a, b, m); };

const P = require(path.join(root, 'src/follower-lens-parse.js'));
const lensSrc = read('src/follower-lens.js');

/* ---- 1. 观察器残字 ---- */
ok(!/\}[\u4e00-\u9fff]{2,}\s*$/m.test(lensSrc), 'follower-lens 无裸 CJK 标识符残字（分配 ReferenceError）');
// 全仓同类扫描：代码行以 } 或 ; + 裸中文结尾且不含引号/注释（字符串文案不误报）
const stray = [];
for (const f of fs.readdirSync(path.join(root, 'src')).filter((x) => x.endsWith('.js'))) {
  read('src/' + f).split('\n').forEach((line, i) => {
    const s = line.trim();
    if (/[};]\s*[\u4e00-\u9fff]{2,}\s*$/.test(s) && !s.includes("'") && !s.includes('"') && !s.includes('//')) stray.push(f + ':' + (i + 1));
  });
}
eq(stray, [], 'src 全仓无裸 CJK 表达式残字: ' + stray.join(','));
ok(lensSrc.includes('if (hit) { scheduleRender('), '观察器命中后 scheduleRender 可达');

/* ---- 2. 方向判定 ---- */
eq(P.tweetDomains('看这个 https://example.com/a看看AI编程和程序员的故事'), ['code', 'ai'], 'URL 后紧跟中文不吞后文');
eq(P.tweetDomains('链接 https://example.com/path 好用工具'), ['tools'], 'URL 后空格正文照常判定');
ok(P.tweetDomains('＠cursor 我是程序员做AI编程').includes('code'), '全角＠提及剥除后正文判定');
ok(P.tweetDomains('ai 動画', '方向=ai動画').includes('custom0'), 'ai+空格+假名拼词');
ok(P.tweetDomains('ai 영상', '方向=ai영상').includes('custom0'), 'ai+空格+谚文拼词');
eq(P.pickDomains('AI编程 程序员 开发者', {}, 'AI编程=编程,程序员').map((d) => d.name), ['AI编程'], '自定义与内置同名只留一行');

/* ---- 3. readUser 畸形遮蔽与扁平形状 ---- */
const u1 = P.readUser({ core: { screen_name: 123, name: 456 }, legacy: { screen_name: 'alice', name: 'Alice', description: 'bio text', followers_count: 10 } });
ok(u1 && u1.handle === 'alice' && u1.name === 'Alice' && u1.bio === 'bio text' && u1.followers === 10, 'core 畸形真值不遮蔽 legacy');
eq(P.readUser({ core: { screen_name: 'alice' }, profile_bio: { description: 789 }, legacy: { description: 'real bio' } }).bio, 'real bio', 'profile_bio 畸形回退 legacy 简介');
eq(P.readUser({ core: { screen_name: 'alice', created_at: { x: 1 } }, legacy: { created_at: '2020-01-01T00:00:00.000Z' } }).createdAt, '2020-01-01T00:00:00.000Z', 'created_at 对象回退 legacy');
const flat = P.readUser({ screen_name: 'carol', name: 'Carol', followers_count: 8, description: 'flat bio', created_at: 'Wed Oct 10 20:19:24 +0000 2018' });
ok(flat && flat.handle === 'carol' && flat.name === 'Carol' && flat.bio === 'flat bio' && flat.followers === 8, '扁平旧版 user 对象可读');
eq(P.readUser({ core: { screen_name: 'alice' }, avatar: { image_url: 'https://' } }).avatar, '', '裸 https:// 头像拒绝');
eq(P.readUser({ core: { screen_name: 'alice' }, avatar: { image_url: 'https://x.com/a b".png' } }).avatar, '', '带空格引号头像拒绝');
eq(P.readUser({ core: { screen_name: 'alice' }, avatar: { image_url: 'https://pbs.twimg.com/a_normal.jpg' } }).avatar, 'https://pbs.twimg.com/a_normal.jpg', '正常头像保留');

/* ---- 4. readTweet / extract ---- */
eq(P.readTweet({ rest_id: { a: 1 }, legacy: { full_text: 'hi' } }, 'alice'), null, '对象 id 不冒充推文 id');
eq(P.readTweet({ rest_id: true, legacy: { full_text: 'hi' } }, 'alice'), null, '布尔 id 拒绝');
eq(P.readTweet({ rest_id: ['1', '2'], legacy: { full_text: 'hi' } }, 'alice'), null, '数组 id 拒绝');
eq(P.readTweet({ rest_id: ' 123 ', legacy: { full_text: 'hi' } }, 'alice').id, '123', '数字串 id 去空白');
eq(P.readTweet({ rest_id: '1', legacy: { full_text: 123 }, text: 'fallback' }, 'alice').text, 'fallback', 'full_text 畸形回退 text');
eq(P.readTweet({ rest_id: '1', legacy: { full_text: ' RT @bob: hello' } }, 'alice').text, '', '前导空格转推正文不算作者的');
eq(P.readTweet({ rest_id: '1', legacy: { full_text: 'rt @bob: hello' } }, 'alice').text, 'rt @bob: hello', '小写 rt @ 本人手写不误杀');
const ex1 = P.extract({ a: { id: '98', legacy: { full_text: 'hello world' } } });
eq(ex1.tweets.map((t) => t.id), ['98'], '无 __typename 的 id+legacy 推文采到');
const ex2 = P.extract({ a: { rest_id: '42', legacy: { screen_name: 'alice', followers_count: 5 } } });
eq([ex2.users.map((u) => u.handle), ex2.tweets.length], [['alice'], 0], '无 __typename 用户节点入 users 不冒充推文');
const ex3 = P.extract({ t: { __typename: 'Tweet', rest_id: '9', legacy: { full_text: 'hi @bob', entities: { user_mentions: [{ screen_name: 'bob', name: 'Bob' }] }, user: { screen_name: 'alice', name: 'Alice', followers_count: 3 } } } });
eq([ex3.users.map((u) => u.handle), ex3.tweets[0].author], [['alice'], 'alice'], '扁平作者入 users 且推文作者回填，纯提及实体不收');

/* ---- 5. 时间与标签 ---- */
const now2026 = Date.UTC(2026, 0, 1);
eq(P.tags({ followers: 100, following: 10, createdAt: 1700000000 }, null, now2026, null, null).map((t) => t.key), [], '秒级 createdAt 不误标老号');
eq(P.tags({ followers: 100, following: 10, createdAt: '1700000000' }, null, now2026, null, null).map((t) => t.key), [], '秒级数字串 createdAt 同口径');
ok(P.tags({ followers: 100, following: 10, createdAt: Date.UTC(2010, 0, 1) }, null, now2026, null, null).some((t) => t.key === 'oldAcct'), '真老号仍标老号');
eq(P.tags({ followers: 1, following: 1 }, null, now2026, null, { domain: { key: 'code' } }), [], '无名方向不推 undefined 标签');
const ageSrc = lensSrc.slice(lensSrc.indexOf('function accountAge'), lensSrc.indexOf('function tipHtml'));
const ageCtx = { t: (s) => s };
vm.createContext(ageCtx);
vm.runInContext(ageSrc + ';this.accountAge = accountAge;', ageCtx);
ok(ageCtx.accountAge(1700000000, now2026).startsWith('2023-'), 'accountAge 秒级换算: ' + ageCtx.accountAge(1700000000, now2026));
eq(ageCtx.accountAge('garbage', now2026), '', 'accountAge 无效日期为空');
eq(ageCtx.accountAge(now2026 + 30 * 86400000, now2026), '', 'accountAge 未来注册为空');
ok(lensSrc.includes('if (age) rows.push'), '悬停卡注册行空值不推');

/* ---- 6. tier / fmtRatio ---- */
eq([P.tier(Infinity), P.tier(NaN), P.tier(1500), P.tier(2000000)], [0, 0, 1, 4], 'tier 非有限归 0 档');
eq(P.fmtRatio(1e21), '1,000,000,000,000,000,000,000', 'fmtRatio 超大不显示科学计数');
eq([P.fmtRatio(9.96), P.fmtRatio(10), P.fmtRatio(99.96), P.fmtRatio(1234.5)], ['10', '10', '100', '1,235'], 'fmtRatio 进位写法一致');

/* ---- 7. 摄入守卫（源码锁定） ---- */
ok(lensSrc.includes('Number.isFinite(u.fc) && u.fc >= 0'), 'mergeUser 粉丝数有限守卫');
ok(lensSrc.includes("typeof t.id !== 'string' && typeof t.id !== 'number'"), 'handleItems 缺 id 不撞去重键');
ok(lensSrc.includes('Number.isFinite(t.views) && t.views >= 0'), 'handleItems NaN 浏览量不毒化 stats');
ok(lensSrc.includes('Number.isFinite(v) && v > 0 ? v : 0'), '互动计数有限守卫');

console.log('test_r38c_follower_lens: ' + n + ' passed, 0 failed');
