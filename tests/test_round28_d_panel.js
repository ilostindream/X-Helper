'use strict';
/* 第二十八轮 D 区（主面板）对齐商店版 0.1.26：文案逐字/空态/busy/悬浮/数值拼接。
 * 出处：原版 src/content/view.js、studio-view.js、studio-actions.js 对应行（见各断言注释）。
 * 只改 src/workbench.js；earnings-ui/benchmarks-ui 扫过无新增差异（见报告残差）。 */
const fs = require('fs');
const assert = require('assert');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
let pass = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); pass++; };
const has = (s, msg) => ok(wb.includes(s), msg + ' :: ' + s.slice(0, 70));

// 日期引用三态 view.js:902-906（词典未收录，英/日不裸露中文）
has("'Dates selected and Verified turned on.'", '已选日期+蓝V筛选英文');
has("'Check the dates and Verified filter in Overview. The selection could not be confirmed.'", '未能确认英文');
has("'Selecting dates and turning on Verified…'", '正在选择英文');
ok(!wb.includes("t(range.kind === 'verified' ? '已选好日期"), '日期引用不再走词典');
// 转粉率 view.js:1598
has("L3('转粉率', 'Follow rate'", '转粉率英文');
// 底栏 view.js:715 + ago 后缀防双重
has("hotTotalCount + (hotTotalCount === 1 ? ' post' : ' posts')", '热帖数英文单复数');
has("L3(agoTxt + '已同步', agoTxt, agoTxt + 'に同期')", '底栏 ja 后缀');
ok(!wb.includes("C.ago(lastSyncAt, Date.now(), lang()) + t('已同步')"), '账号菜单 ago 不双后缀');
// 庆祝 view.js:3711/3732/3736/3741/3753/3754/3774/3786
has("'Welcome to X-Helper!'", '庆祝标题品牌英文');
ok(!wb.includes("t('恭喜成为蓝V大神')"), '庆祝标题不再蓝V大神');
has("'These preferences apply to My Voice.'", '庆祝 speech 英文');
has("'Quick style cards'", '风格 chip aria 英文');
has("'e.g. Short punchy lines, concrete takeaways…'", 'persona 占位英文');
has("'Uses your X Grok account by default'", '信任行首行英文');
has("L3('稍后再设', 'Later'", '稍后再设英文');
has("L3('保存并回主页', 'Save & start'", '保存并回主页英文');
// 引导 view.js:3660
has("'X-Helper setup guide'", '新手引导 aria 英文');
// 巡检 view.js:6310/6314/6337/6362
has("L3('移出黑名单', 'Remove'", '黑名单移除 title 英文');
has("(patrolBlacklist.length ? '' : '<span>'", '黑名单空态只在空时');
has("data-patrol=\"close\"", '巡检关闭钮');
has("L3('立即巡检 →', 'Scan now →'", '立即巡检英文');
has('aria-pressed="\' + (String(patrolDraft[key])', '巡检分段 aria-pressed');
// 热点 view.js:4152/4154/4220/4276
has("'Try again in about ' + wait + ' min'", '趋势冷却英文');
has("'Refresh trend insight (updated '", '趋势刷新悬浮英文');
has("'Updated ' + C.ago(hotAt", '热点更新状态英文');
ok(wb.includes('xwb-radar-view-count') && wb.includes("L3('互动率', 'Engagement rate'"), 'radar 浏览量徽章+互动率悬停（0.1.45 取代互动 Eng 行）');
// 爆款 view.js:2308/2354
has("days came from replies, which don't count toward rewards.", '回复占比英文整句');
// 对标 view.js:4336/4396/4400/4629/4660/4673/4702/4709
ok((wb.match(/'Draft in ' \+ \(b\.name/g) || []).length === 3, '写一条 title 英文三处');
has("b.posts + ' archived'", '已存条数英文');
has("'Updated ' + Math.round(sec / 60) + 'm ago'", '详情更新英文');
has("'Drafted ' + perf.count + ' post'", '分身战绩英文');
has("' persona' + (benchmarks.length === 1 ? '' : 's') + ' · auto-fresh'", '已关注英文单复数');
has("selN + ' selected'", '导入已选英文');
has("n + ' selected'", '分享已选英文');
has("b.posts + ' posts'", '已存徽章英文');
has('XGURU-PACK:v1:...', '分享码兼容明示');
has("'Found ' + pv.total + ' creator' + (pv.total > 1 ? 's' : '')", '导入预览单复数');
// studio studio-view.js:130/139-140/168/172/186/199-204/217-219
has("Number(d.key.slice(-2))", '学习周显日期数');
has("L3('参考选题库和已发布作品', 'Topics & posts'", '学习日历说明');
has("L3('恢复学习', 'Resume'", '恢复学习英文');
has("L3('导入说明', 'Import details'", '导入说明 aria');
has("'File and content checks complete.", '技能预览检查说明英文');
has("L3('确认替换', 'Replace'", '确认替换英文');
has('id="xwbCompareTopic" class="xwb-libtopic" maxlength="120"', '对比选题 maxlength 120');
has("L3('对比试写 · 1 次生成', 'Compare · 1 generation'", '对比试写按钮英文');
has("L3('A 当前 · B 装配后', 'A Current · B With skill'", '对比结果标签英文');
has("data-act=\"article-copy\"' + (!(studioDraftInputs.xwbArticleMaterial || '').trim() ? ' disabled' : '')", '文章复制空正文禁用（第31轮照 studio-view.js:218 busy 不禁用）');
// studio-actions.js:258/292/303/537-551
has("'Learning history reset. Preferences, skills and work are unchanged'", '重置学习提示英文');
has("L3('最多保留 5 条原文写法', 'Choose up to 5 lines'", '原文写法上限提示');
has("L3('先填一个选题', 'Enter a topic first'", '先填选题提示');
has("'Unsupported files or instructions. Use a text-only writing pack'", '导入 script 错误英文');
has("'Reduce the file size or number of entries'", '导入 size 错误英文');
has("'No supported writing techniques found'", '导入 purpose 错误英文');
has("'Check your skill format'", '导入 format 错误英文');

console.log('round28-d-panel: ' + pass + ' passed');
