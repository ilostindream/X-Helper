'use strict';
/* 第二十三轮 D 区（主面板/UI JS）对齐商店版 0.1.26：文案/空态/数值显示/键盘可达。
 * 出处：原版 src/content/main.js、view.js 对应行（见各断言注释）。 */
const fs = require('fs');
const assert = require('assert');
const read = (f) => fs.readFileSync(f, 'utf8');
let pass = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); pass++; };
const has = (src, s, msg) => ok(src.includes(s), msg + ' :: ' + s.slice(0, 40));

const wb = read('src/workbench.js');
const front = read('src/ai-sprite-front.js');
const rr = read('src/reply-review.js');
const tr = read('src/translate.js');

// workbench：热帖空态全句 main.js:8383 / 频率提示 main.js:8896
has(wb, '暂时没有更多热帖候选，继续刷一会儿时间线或去「热点」页刷新', '热帖空态');
has(wb, '已降低自动弹出频率（每天最多 1 次，仅大爆点提醒）', '低频提示');
has(wb, '已恢复小精灵正常提醒频率', '恢复频率提示');
// 相关性条 view.js:3868-3903
has(wb, '你在选题库里存过与「', '相关性-选题库');
has(wb, '你用「', '相关性-草稿素材');
has(wb, '来自热点列表', '相关性-无流速空态');
has(wb, '的帖子，曝光高于平均水平', '相关性-证明帖');
// 复制拆解/分身包 main.js:8499/8210
has(wb, '已复制爆款拆解', '复制拆解成功');
has(wb, '位分身包，可直接发给好友或微信群', '分身包复制');
// 拆解失败/解析失败分开 main.js:2182/2188
has(wb, '拆解失败，请稍后重试', '拆解失败');
has(wb, '未能解析出拆解内容，请点重试', '拆解解析失败');
has(wb, 'failInsight(true)', '解析空结果走 parseFail');
// 诊断导出 main.js:7413/7884
has(wb, '诊断日志已导出', '诊断导出成功');
has(wb, '未能导出，请重试', '诊断导出失败有提示');

// ai-sprite-front：存草稿失败 main.js:1924 / 拆解 main.js:2182 / 偏好 main.js:8615
has(front, '未能保存草稿，请检查剩余空间或移除旧草稿。', '存草稿失败');
has(front, '已保存这个分身的写作偏好', '偏好已保存');
has(front, '已降低自动弹出频率（每天最多 1 次，仅大爆点提醒）', 'front 低频提示');
// headline 状态机 view.js:5138-5211
has(front, '正在引用 {h} 原帖写稿：', 'loading 引用');
has(front, '正在基于 {h} 写稿：', 'loading 基于');
has(front, '已用「{n}」的近期口吻草拟好回复：', 'done 回复');
has(front, '已用「{n}」风格草拟好 3 条引用贴：', 'done 引用');
has(front, '结合你的历史爆款风格，围绕你的选题写好 3 个方向：', 'done 无分身自由写');
has(front, '选好回复风格并输入思路，让小精灵帮你想几条：', 'idle 回复无来源');
has(front, '基于引用原帖写一条，选风格并给个思路：', 'idle 引用无来源');
// 右滑提示 view.js:5393 / 回复思路 view.js:5328 / 填入忙碌 view.js:5509
has(front, '个方向 · 切换分身保留草稿', '右滑提示');
has(front, '回复思路已更新，点击重新生成', '回复思路更新');
has(front, '正在定位原帖…', '填入忙碌-定位');
has(front, '正在填入…', '填入忙碌-填入');

// reply-review：winText view.js:6441 / summon 动态 view.js:6522
has(rr, "return L3('近 ' + h + 'h'", 'winText 近Nh');
ok(!rr.includes("t('近 3 天')"), 'winText 不再近3天');
has(rr, '单批最多 ', 'summon 动态单批');
has(rr, 'settings.replyReviewBatchLimit || 10', 'summon 读设置批量（round11 回退对齐10）');
// 错误文案 main.js:6747/6788/6893/6982/2441/9107
has(rr, '未能读取评论，请重新扫描', '扫描失败');
has(rr, 'AI 批量起草失败，请稍后重试', '批量起草失败');
has(rr, '单条重写失败，请重试', '单条重写失败');
has(rr, '未确认发送成功，请到 X 查看', '发送未确认');
has(rr, '请先确认当前 X 账号，再试一次。', '账号确认');
has(rr, '巡检提醒间隔已调为 4 小时', '巡检低频提示');
has(rr, '已恢复评论巡检正常频率', '巡检恢复频率提示');

// translate 键盘/读屏可达
has(tr, "btn.setAttribute('aria-label'", '翻译钮 aria-label');
has(tr, "btn.setAttribute('aria-busy'", '翻译钮 aria-busy');
has(tr, "note.setAttribute('role', 'status')", '翻译提示 role=status');

// 旧文案已清（防回滚）
ok(!wb.includes("t('暂时没有更多热帖候选')"), '旧热帖空态已清');
ok(!wb.includes("t('已复制拆解')"), '旧复制拆解已清');
ok(!front.includes('保存失败，请检查剩余空间或移除旧草稿'), '旧存草稿失败已清');
ok(!rr.includes("t('请确认当前 X 账号后重试。')"), '旧账号确认已清');

console.log('round23-d-panel: ' + pass + ' passed');
