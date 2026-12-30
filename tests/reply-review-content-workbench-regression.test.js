'use strict';
/* gapfill59：审查扫描舞台两阶段动态 + 生成海报彻底移除 */
const fs = require('fs'); const assert = require('assert');
const rr = fs.readFileSync('src/reply-review.js', 'utf8');
const css = fs.readFileSync('src/reply-review.css', 'utf8');
const i18n = require('./helpers/i18n.js').virtualSource();
const ct = fs.readFileSync('src/content.js', 'utf8');
const wb = fs.readFileSync('src/workbench.js', 'utf8');
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
// 两阶段：扫描→起草，文案与姿态同步切换，背景不重启
ok(rr.includes("showScanScanning('scanning')") && rr.includes("showScanScanning('drafting')"), '两阶段调用');
ok(rr.includes('正在批量起草回复并识别 AI 机器人') && rr.includes('未回复评论并过滤黑名单'), '两阶段文案');
ok(rr.includes("magic.classList.toggle('is-scout'") && rr.includes("magic.classList.toggle('is-reply'"), '姿态切换');
ok(rr.includes("stage.getAttribute('data-phase')") && rr.includes('is-swap'), '原地切换不重建舞台');
ok(css.includes('xam-rv-search 3s') && css.includes('xam-rv-listen 1.5s'), '侦察/回复姿态动画');
ok(css.includes('xam-rv-glint 1.5s') && css.includes('#1dcaa4'), '闪光星阶段色');
ok(css.includes('background:#16181c') && css.includes('linear-gradient(115deg,#bc82f3'), '舞台底色与彩虹描边');
ok(rr.includes('Math.hypot(u - 0.35, v - 0.45) * 24') && rr.includes("ctx.fillStyle = '#6184c4'"), '点阵波浪+光晕层');
ok(rr.includes('先核对你已有的回复，再为未回复的评论起草。') && rr.includes('xam-rv-scan-subbar') && rr.includes('is-brain'), '头部副标题与chips');
ok(rr.includes('data-rv="rescan" disabled') && rr.includes('xam-rv-scan-head-mascot'), '忙碌禁用重新巡检+头图');
ok(i18n.includes('"先核对你已有的回复，再为未回复的评论起草。": "Check for existing replies') &&
   i18n.includes('既存の返信を確認してから'), '副标题三语');
ok(i18n.includes('") is drafting replies & checking bots…"') && i18n.includes('AIボットを判定中'), '起草文案三语');
// 海报彻底移除
ok(!ct.includes('makePoster') && !ct.includes('生成海报') && !wb.includes('sprite-poster'), '海报入口与代码移除');
ok(!fs.existsSync('src/poster-core.js'), 'poster-core 已删');
const cfg = fs.readFileSync('src/monetization-config.js', 'utf8');
ok(!cfg.includes("id: 'poster'"), '定价功能表无海报');
console.log('gapfill59 ' + n + '/' + n);
// 立即同步：间隔下限3/设置开关/同步中文字动效
const wb2 = fs.readFileSync('src/workbench.js', 'utf8');
const eu = fs.readFileSync('src/earnings-ui.js', 'utf8');
const st = fs.readFileSync('src/settings.js', 'utf8');
const oh = fs.readFileSync('src/options.html', 'utf8');
const wcss = fs.readFileSync('src/workbench.css', 'utf8');
ok(st.includes('[3, 5, 10, 15, 30]') && !oh.includes('<option value="1">1</option>'), '间隔下限3分钟');
ok(eu.includes('Math.max(3, Number(st.earnSyncIntervalMin)') && eu.includes('}, 30000)'), '自动同步30秒检查+下限3');
ok(wb2.includes("setToggle('earnAutoSync'") && wb2.includes("intervalRow('set-syncmin', d.earnSyncIntervalMin, [3, 5, 10, 15, 30])"), '面板自动同步开关+间隔档');
ok(wb2.includes('function setSyncBtnState') && wb2.includes("t('同步中…') : t('立即同步')") && wb2.includes('aria-busy'), '同步中文字+禁用');
ok(wb2.includes('500 - (Date.now() - startedAt)'), '同步中最短显示500ms');
ok(eu.includes('xam_sync_state') && wb2.includes('d.auto'), '自动同步亮同步中');
ok(wcss.includes('.xwb-ico.is-syncing svg{animation:xwb-spin .9s'), '同步图标旋转.9s');
console.log('gapfill59-sync ok');
