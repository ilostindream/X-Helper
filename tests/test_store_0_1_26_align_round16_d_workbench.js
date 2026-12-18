'use strict';
/* 第十六轮 D 区：主面板 workbench 遗漏文案/悬浮/点击/空态/徽章/同步态对商店版 0.1.26。
 * 出处见 src/workbench.js 各注释（view.js/main.js 行号）。比例条去灰保留。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const wb = fs.readFileSync(path.join(__dirname, '..', 'src', 'workbench.js'), 'utf8');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('ok -', name); };

// main.js:802-865 showSyncNote/finishSync/triggerSync + view.js:692-729 renderFoot
t('手动同步三态与 syncNote 持久化', () => {
  assert.ok(wb.includes('function showSyncNote(msg)') && wb.includes('syncNoteTimer = setTimeout'));
  assert.ok(wb.includes('请先打开一次「分析」页以建立自动同步'));
  assert.ok(wb.includes('自动同步暂未成功，打开分析页可重新同步'));
  assert.ok(wb.includes('已同步曝光；打开一次「收益」页后可同步收益'));
  assert.ok(!wb.includes("finish(t('同步完成'))") && !wb.includes("finish(t('已刷新本地数据'))"));
  assert.ok(wb.includes('syncNote && msg === syncNote ? syncNote'));
  assert.ok(wb.includes('setSyncText(hotTxt, hotTotalCount > 0'));
});

// view.js:4365-4471 对标详情未找到/拉取态/风格卡/排行空态/省略号
t('对标详情空态与风格卡文案', () => {
  assert.ok(wb.includes('未找到该对标账号') && wb.includes('data-act="bench-back"'));
  assert.ok(wb.includes('正在从 X 网页拉取该账号近期推文…'));
  assert.ok(wb.includes('天暂无归档推文，可点右上角刷新按钮同步。'));
  assert.ok(wb.includes('TA 的风格卡') && wb.includes('写稿时与近期推文共同生效，支持手动微调'));
  assert.ok(wb.includes("length > 44 ? '…' : ''"));
  assert.ok(wb.includes("bmLoading[String(b.handle).toLowerCase()] || Date.now() < bmRateLimitedUntil ? ' disabled'"));
});

// view.js:4651-4702 分享包文案/列表空态二分/徽章优先/近7天暂无记录；main.js:1238 lastError
t('对标列表徽章与空态', () => {
  assert.ok(wb.includes('分享写作分身包') && wb.includes('附带自制风格卡'));
  assert.ok(wb.includes('当前分组下暂无对标账号，点上方预设或手动添加即可。'));
  assert.ok(wb.includes('从上方一键导入预设赛道，或输入任意 @handle 开始追踪对标近期爆款。'));
  assert.ok(wb.includes('近7天暂无记录') && wb.includes('风格卡已生成'));
  assert.ok(wb.includes('function bmErrorText(err)') && wb.includes('已触发 X 限流保护，稍后将自动恢复同步'));
  assert.ok(wb.includes('未识别到有效的分身分享码'));
});

// view.js:1397-1478 波形 delta 空/无数据对比行；4302 热点 warn；3761-3806 庆祝首步
t('波形空对比/热点 warn/庆祝文案', () => {
  assert.ok(wb.includes('weekRow.views == null || weekRow.verified == null')); // 第21轮
  assert.ok(wb.includes('day.pending || noCmp || delta == null'));
  assert.ok(wb.includes("hotSt.kind === 'cooldown' || hotNotice"));
  assert.ok(wb.includes('数据已同步，创作副驾已就绪') && wb.includes('收益门槛与进度已同步'));
  assert.ok(wb.includes('下一步：设置写作偏好 →') && wb.includes('先跳过，回到主页'));
});

// 比例条去灰保留
t('比例条保留', () => {
  assert.ok(wb.includes('function ratioBarHtml(ratio, verifiedOk, fromLabel, toLabel)'));
});

console.log(`round16_d_workbench: ${n} passed`);
