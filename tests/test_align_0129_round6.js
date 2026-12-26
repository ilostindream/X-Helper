'use strict';
/* 0.1.29 第六轮锁定：状态机、迁移/导入、options/popup、通知/license。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const wb = read('src/workbench.js'), opt = read('src/options.js'), bg = read('src/background.js');
ok(JSON.parse(read('manifest.json')).version === '1.9.283', '未升版');

// A onboarding 状态机
ok(wb.includes('xam_onboard_started_v1') && wb.includes('if (!onboardStartedMap[oh]) return'), '庆祝须曾未齐才弹');
ok(wb.includes('isAnalyticsLocked(e)) return'), '庆祝 locked 门');
ok(wb.includes('byAccount: spotlightDismissedMap') && wb.includes('byAccount: homeHintMap'), '聚光灯/homeHint 按账号分账');
ok(read('src/onboarding-core.js').includes('s.ocrPending') && read('src/onboarding-core.js').includes('s.homeReady !== false'), 'spotlight ocr/homeReady 门');
// A Pro 状态
ok(wb.includes("(isPro ? '' : '<div class=\"xwb-mem-plans\">'"), '已开通隐藏购买计划');
ok(wb.includes('st.exp <= Date.now()') && wb.includes('记得续费'), '跨到期文案+临期提示');
ok(wb.includes("r.reason === 'storage'") && wb.includes('未能保存会员状态'), '激活保存失败分型');
ok(wb.includes('r.persisted === false'), '清除失败如实报错');
// A 巡检/精灵/分析
ok(read('src/reply-review.js').includes("(postScope ? '' : muteMenuHtml())"), '单帖审查不挂免打扰');
ok(read('src/reply-review.js').includes('减少巡检提醒'), '频率项文案（0.1.30 mute menu 改版，原副文案退役）');
const sprite = read('src/ai-sprite-front.js');
ok(sprite.includes('unsupportedExp') && sprite.includes('草稿中有未经确认的个人经历'), '草稿终检分型');
ok(sprite.includes('drafts = []; draftAngles = []; draftReason'), '终检失败清预览残留');
ok(wb.includes("data-analysis=\"stop\"") && wb.includes("data-analysis=\"retry\"") && wb.includes('analysisGen'), '分析停止/重试/代际守卫');

// B 导入导出
ok(opt.includes('metaExtra') && opt.includes('notesTomb') && opt.includes('stripTplCreds'), '墓碑导出+模板凭据剥离');
ok(bg.includes('跨账号导入') && bg.includes('vault.set(curAcct, stash)'), '跨账号 stash 入 vault（round9 搬 background 串行段）');
ok(opt.includes('合并导入：备注合并保留') && opt.includes('备份将开启'), '确认框披露+合并语义');
ok(opt.includes('Date.now() + 30 * 60000') && opt.includes('Date.now() + 7 * 86400000'), '闸门/静默导入钳制');
ok(read('src/settings.js').includes('xam_workbench_pos_v1'), '面板位置随 UI 导出');
ok(read('src/settings.js').includes('相邻宽泛量词'), 'ReDoS 相邻量词拒绝');
ok(wb.includes('benchEmpty') && wb.includes('非空迁移状态不自动注入'), '预设不复活');
const WC = require(path.join(ROOT, 'src/workbench-core.js'));
ok(WC.rateGateUntil(1000000, 4102444800000, 0, 0) === 1000000 + 30 * 60000, 'rateGate 远未来钳 30min');
const SET = (() => { const src = read('src/settings.js'); return src; })();
ok(SET.includes('xam_onboard_started_v1'), 'started 键入账号域清单');
// B options/popup 死控件与完整性
ok(!read('src/options.html').includes('badgeStyle') && !read('src/popup.html').includes('qBadgeStyle'), 'badgeStyle 死控件删除');
ok(!read('src/options.html').includes('value="bio"') && !read('src/popup.html').includes('value="bio"'), 'bio/low 维持十六轮定案不加');
ok(read('src/options.html').includes('&lt;1k'), '流速预览阈值一致');
ok(opt.includes('Object.assign({},cur,o)'), '收益计算器合并写');

// C 通知/license
ok(wb.includes('settings.aiSpriteQuotes !== false') && wb.includes('metricMutedUntil'), '数据提醒受开关/免打扰约束');
ok(wb.includes("['xwbPolishText', 'xwbAskText']") && wb.includes('!e.repeat'), 'Ctrl+Enter 限定输入框防重复');
ok(wb.includes('服务端上线后启用，当前不计入已解锁权益'), '未上线权益诚实标注');
ok(!wb.includes('7 天无理由退款；开通后可随时取消自动续费'), '不宣称退款/自动续费');
ok(!wb.includes('试用激活码'), '分享得试用已删，无试用发放文案');
ok(bg.includes('verifyLicenseKey') && bg.includes('过期/无效钥不作 Authorization'), '过期钥不外发');
ok(wb.includes('spotlightStepShown ||') && wb.includes('xam-rv-overlay'), '更新挂件弹窗占用隐藏');

console.log('align-0129-round6: ' + n + ' passed, 0 failed');
