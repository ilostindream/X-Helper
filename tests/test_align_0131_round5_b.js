/* 0.1.31 第五轮 B 区锁定（2026-12-21）：share-trial revoked 弹窗键盘语义。
 * XBTI 模块已完整移除（src/store/xbti/ 整目录删除），原 xbti 产品管理
 * 编辑/view HTML 语义断言随之删除，本文件只保留 workbench share-trial
 * 入口/会员页/feedback 断言与原版 share-trial panel 对照。
 * 对照原版 ~/workspace/xguru-store/0.1.31_0 share-trial/panel.js：
 * 入口条 button、revoked alertdialog+Esc dismiss+开弹窗焦「知道了」+
 * dismiss 回焦入口条、链接框 Enter 核验（:433-435）、st-feedback
 * role=alert（:135）、st-warn role=status。share-trial 全流程未移植
 * （服务端未上线、不接 xguru.org）：咱们 revoked/expired 只在会员页
 * trialTxt/wbLicMsg 诚实降级，无独立弹窗/入口条状态，不补流程。
 * 本轮真问题修复（内部一致性补齐，宿主已有同口径，文件内已标注）：
 * 会员页分享帖链接框 Enter 无动作：补 Enter 提交审核，busy 时与提交钮
 * disabled 一致不重复（panel.js:433-435 同口径）。
 * 清册（原版亦无/未移植，不擅加）：revoked alertdialog/入口条撤销态/
 * 精灵图随 share-trial 全流程未移植；wbLicMsg 为 polite status
 * （原版 revoked 为 assertive alertdialog，弹窗未移植前不改口径）。
 * 原版树缺席时跳过原版对照段，结构/行为断言照跑。 */
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const ORIG = path.join(os.homedir(), 'workspace', 'xguru-store', '0.1.31_0');
const hasOrig = fs.existsSync(path.join(ORIG, 'src/store/share-trial/panel.js'));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const readOrig = (p) => fs.readFileSync(path.join(ORIG, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

ok(JSON.parse(read('manifest.json')).version === '1.9.281', '未升版');

/* ---- workbench share-trial 入口/会员页/feedback ---- */
{
  const s = read('src/workbench.js');
  ok(s.includes('<button type="button" class="xwb-share-banner" id="xwbShareBanner" hidden>'),
    '分享入口条原生 button（Enter/Space 可达）');
  ok(s.includes("shareBanner.addEventListener('click'"), '入口条 click 接线');
  ok(s.includes("if (e.target.id === 'xwbTrialUrl' && e.key === 'Enter')"), '试用链接框 Enter 提交');
  ok(s.includes('if (!proBusy) { proTrialUrlDraft = e.target.value; proTrialSubmit(); }'),
    'Enter 提交 busy 守卫与提交钮 disabled 一致');
  ok(s.includes('aria-label="\' + esc(L3(\'分享帖链接\''), '试用链接框 aria-label');
  ok(s.includes("proTrial.status === 'revoked'") && s.includes('3 天 Pro 试用已撤销'), 'revoked 状态文案在册');
  ok(s.includes("proTrial.status === 'expired'") && s.includes('3 天 Pro 试用已到期'), 'expired 状态文案在册');
  ok(s.includes('wbLicMsg ? \'<div class="xwb-set-note" role="status" aria-live="polite">\''),
    '会员 feedback live 区（polite，清册注 assertive 差异）');
  ok(s.includes('(wbSetOpen || wbMemberOpen) && root && (focusLost || root.contains(document.activeElement))'),
    '会员页 Esc 关闭焦点条件（既有）');
  ok(s.includes("const back = $(wasMember ? 'xwbPro' : 'xwbSetup')"), '会员页 Esc 回焦 Pro 徽章（既有）');
  ok(!s.includes('xguru.org'), 'workbench 不接 xguru.org');
}

/* ---- 原版对照（清册依据） ---- */
if (hasOrig) {
  const panel = readOrig('src/store/share-trial/panel.js');
  ok(panel.includes("revoked?'role=\"alertdialog\"':''"), '原版 revoked alertdialog（未移植，清册）');
  ok(panel.includes("if(e.key==='Escape')dismiss();"), '原版弹窗 Esc dismiss');
  ok(panel.includes("if(state.phase==='revoked')row?.focus();"), '原版 dismiss 回焦入口条');
  ok(panel.includes("if(phase==='revoked') box?.querySelector('.st-btn')?.focus();"),
    '原版 revoked 开弹窗焦知道了钮');
  ok(panel.includes("e.key==='Enter' && e.target.tagName==='INPUT'"), '原版链接框 Enter 核验（咱们 Enter 提交出处）');
  ok(panel.includes('class="st-feedback" role="alert"'), '原版 invalid feedback role=alert');
  ok(panel.includes('class="st-warn" role="status" hidden'), '原版 warn role=status');
  ok(panel.includes("row=document.createElement('button')"), '原版入口条原生 button');
}

console.log('align 0.1.31 round5 b ok', n, 'assertions', hasOrig ? '(orig dual-check)' : '(orig absent)');
