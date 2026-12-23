'use strict';
/* 第二十九轮 D 区（主面板）对齐商店版 0.1.26：文案逐字/空态/悬浮/点击/英文。
 * 出处：原版 src/content/studio-view.js、studio-actions.js、view.js、share.js
 * 对应行（见各断言注释）。只改 src/workbench.js、src/share-poster.js；
 * payout-celebration 与原版逐字一致（仅 ja 补译+命名空间，diff 核过）；
 * earnings-ui/benchmarks-ui/follower-lens 扫过无用户文案差异（见报告残差）。 */
const fs = require('fs');
const assert = require('assert');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
const sp = fs.readFileSync('src/share-poster.js', 'utf8');
let pass = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); pass++; };
const has = (src, s, msg) => ok(src.includes(s), msg + ' :: ' + s.slice(0, 70));

// 重置学习二次确认 studio-view.js:147-148：确认态先显保留说明，按钮「确认重置」
has(wb, "L3('只清除学习记录，保留分身设定、技能和作品', 'Only learning history will be cleared. Your preferences, skill and work will stay'", '重置保留说明逐字');
has(wb, "resetArm ? L3('确认重置', 'Confirm reset'", '确认重置按钮逐字');
has(wb, "L3('重置学习记录', 'Reset learning history'", '重置学习记录英文');
ok(!wb.includes("t('确认重置学习记录？')"), '旧确认文案已退役');

// 分身设定合计上限 studio-actions.js:236 + core/studio.js:57-64 + copilot.js:19
has(wb, 'if (profText.length > 2500)', '偏好合计 2500 门槛');
has(wb, "L3('写作偏好合计最多 2500 字，请精简后再保存', 'Keep all preferences within 2500 characters'", '偏好超限提示逐字');

// 写文章门槛 studio-actions.js:425/434 + studio-view.js:219
has(wb, "L3('请先装配文章技能', 'Equip an article skill first'", '文章技能门槛逐字');
has(wb, 'C.hasUnsupportedExperience(result, topic', '未确认经历拦截接线');
has(wb, "'The article included unconfirmed personal experiences. Add your own details or generate again.'", '未确认经历英文逐字');
has(wb, '文章中有未经确认的个人经历。请补充真实经历或重新生成。', '未确认经历中文逐字');

// 关联已发布 studio-actions.js:372-375
has(wb, "L3('找不到这条本人帖子，请先同步 X 发帖数据', 'Sync your own posts first, then check the link'", '关联找不到提示逐字');
has(wb, "p.kind !== 'reply' && !p.isReply", '关联排除回复帖');

// 命名分身保留名 studio-actions.js:196-198
has(wb, "['我的风格', 'my voice'].indexOf(name.toLowerCase())", '保留名校验');
has(wb, "L3('请换一个分身名称', 'Choose a different name'", '换名提示逐字');

// 对标添加输入 view.js:4512 原版无 maxlength（长主页链接不截断）
ok(!wb.includes('id="xwbBenchInput" maxlength'), '对标输入无 maxlength');
has(wb, 'id="xwbBenchInput" placeholder=', '对标输入仍在');

// share-poster ja 不裸露中文：全部 L 定义 ja 缺译回退英文，原版 share.js 仅中英
ok(!sp.includes('ja || zh'), 'share ja 不回退中文');
ok(!sp.includes('const L = (zh, e) =>'), 'share 无两参 L 定义');
ok((sp.match(/ja \|\| e/g) || []).length >= 7, 'share L 定义 ja 回退英文七处（payout 模板已删）');
// 海报画布文案 ja 补译（原版 share.js 对应 zh/en 逐字保留）
has(sp, "L('累计内容奖励收益', 'Total Creator Rewards earned', 'コンテンツ収益の累計')", '累计收益 ja');
has(sp, "L('本期蓝V曝光', 'Verified views', '今期の認証表示')", '本期蓝V ja');
has(sp, "L('蓝V占比', 'Verified share', '認証比率')", '蓝V占比 ja');
has(sp, "L('今日实时总曝光', 'Today live total views', '本日のリアルタイム総表示')", '今日实时 ja');
has(sp, "L('X-Helper · X 创作者收益助手', 'X-Helper · X creator earnings tracker', 'X-Helper · Xクリエイター収益トラッカー')", '页脚品牌 ja');
has(sp, "L('xhelper.yoxp.com · 扫码访问官网', 'xhelper.yoxp.com · Scan to visit', 'xhelper.yoxp.com · QRで公式サイトへ')", '扫码 ja');
has(sp, "'🔥 直近' + data.range + '日のトップ'", '最爆标题 ja');
has(sp, "`🔥 本日の貢献 Top ${pm.items.length}`", '今日贡献 ja');
// 两参 L('中文','English') 不再残留（拼接型除外，靠回退英文兜底）
const twoArg = sp.match(/\bL\('(?:\\.|[^'\\])*'\s*,\s*'(?:\\.|[^'\\])*'\)/g) || [];
ok(twoArg.length === 0, 'share 无两参 L 调用，残留 ' + twoArg.length);

console.log('round29-d-panel: ' + pass + ' passed');
