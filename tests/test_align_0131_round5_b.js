'use strict';
/* 0.1.31 第五轮 B 区锁定（2026-12-21）：产品管理编辑与 share-trial
 * revoked 弹窗键盘语义。
 * 对照原版 ~/workspace/xguru-store/0.1.31_0：
 * - xbti/view.js 产品横轨/编辑页/feedback 与 index.js:194-232 弹窗
 *   Esc/Tab 陷阱/returnFocus/alert 落焦，咱们 HTML 逐字同口径
 *   （双跑见 test_align_0131_a，本文件只锁键盘/aria 语义面）；
 * - share-trial/panel.js 入口条 button、revoked alertdialog+Esc
 *   dismiss+开弹窗焦「知道了」+dismiss 回焦入口条、链接框 Enter
 *   核验（:433-435）、st-feedback role=alert（:135）、st-warn
 *   role=status。share-trial 全流程未移植（服务端未上线、不接
 *   xguru.org）：咱们 revoked/expired 只在会员页 trialTxt/wbLicMsg
 *   诚实降级，无独立弹窗/入口条状态，不补流程。
 * 本轮真问题修复（内部一致性补齐，宿主已有同口径，文件内已标注）：
 * 1) xbti Esc 原版一律关整弹窗：产品表单/标签选择器打开时 Esc 丢
 *    编辑上下文。补 Esc 分层 表单→选择器→弹窗+回焦触发钮
 *    （workbench 时区/语音/分析历史同口径）；
 * 2) xbti IME 组词中 Esc 关弹窗（宿主全局守卫明确跳过 shadow 层，
 *    无人兜底）：补 isComposing/keyCode 229 守卫；
 * 3) 产品表单名称/链接框 Enter 无动作：补 Enter 提交 applyitem
 *    （share-trial/panel.js Enter 核验、workbench 激活码 Enter 同口径）；
 * 4) 表单打开落焦「完成」钮、取消/完成/移除后落焦保存钮丢位置：
 *    补打开落名称框、回焦对应 manage-i/newitem、选标签回添加钮；
 * 5) Tab 陷阱选择器漏 a[href] 产品链接：补齐并排除 disabled 输入
 *    （workbench 弹窗陷阱选择器同口径）；
 * 6) 会员页分享帖链接框 Enter 无动作：补 Enter 提交审核，busy 时
 *    与提交钮 disabled 一致不重复（panel.js:433-435 同口径）。
 * 清册（原版亦无/未移植，不擅加）：manage 编辑钮/移除/上移无产品名
 * aria-label（原版同，勾选框已有 aria-label=产品名）；横轨 prev/next
 * 钮 hidden（原版同，链接 Tab 可达）；feedback 非 error 为
 * role=status 不抢焦（原版同）；revoked alertdialog/入口条撤销态/
 * 精灵图随 share-trial 全流程未移植；wbLicMsg 为 polite status
 * （原版 revoked 为 assertive alertdialog，弹窗未移植前不改口径）。
 * 原版树缺席时跳过原版对照段，结构/行为断言照跑。 */
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const ORIG = path.join(os.homedir(), 'workspace', 'xguru-store', '0.1.31_0');
const hasOrig = fs.existsSync(path.join(ORIG, 'src/store/share-trial/panel.js'));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const readOrig = (p) => fs.readFileSync(path.join(ORIG, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

ok(JSON.parse(read('manifest.json')).version === '1.9.280', '未升版');

/* ---- xbti index.js 键盘修复锁 ---- */
{
  const s = read('src/store/xbti/index.js');
  ok(s.includes('if (e.isComposing || e.keyCode===229)'), 'IME 组词守卫');
  ok(s.includes("if (s?.form) { action(s,'cancelitem')"), 'Esc 分层：表单先取消');
  ok(s.includes("if (s?.picker) { s.picker=false; s.query=''; s.focusXb='picker'; render(s); return; }"),
    'Esc 分层：选择器先关并回焦添加钮');
  ok(s.includes('close(state);'), 'Esc 分层：无内层才关弹窗');
  ok(s.includes("if (e.key==='Enter' && s?.form && e.target.dataset?.field)"), '产品表单 Enter 提交守卫');
  ok(s.includes("action(s,'applyitem')"), '产品表单 Enter 走 applyitem');
  ok(s.includes("querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),textarea:not(:disabled)')"),
    'Tab 陷阱含产品链接并排除 disabled 输入');
  ok(s.includes("s.focusField='name'"), '表单打开落焦名称框');
  ok(s.includes("s.focusXb=s.form?.i>=0?'manage-'+s.form.i:'newitem'"), '取消回焦触发钮');
  ok(s.includes("op==='delitem'?Math.min(i,s.items.length-1)"), '移除回焦相邻产品编辑钮');
  ok(s.includes("s.focusXb='picker'"), '选标签后回焦添加钮');
  ok(s.includes('s.focusXb=s.focusField=null;'), '焦点提示一次性消费/关弹窗清除');
  ok(s.includes('returnFocus?.focus?.({preventScroll:true})'), '关弹窗回焦触发点（原版口径保留）');
  ok(s.includes("const alert=sh.querySelector('[role=\"alert\"]')"), 'error feedback 落焦（原版口径保留）');
  ok(!/xguru\.org/.test(s), '不接 xguru.org');
}

/* ---- xbti view.js HTML 语义（vm 实跑 ui） ---- */
{
  const ctx = { console, URL, TextEncoder, setTimeout, clearTimeout,
    chrome: { runtime: { getURL: (p) => 'chrome-extension://x/' + p, id: 'x' } } };
  ctx.globalThis = ctx; ctx.window = ctx; ctx.XAM = {};
  ctx.XAM.share = { saveLabel: () => 'DL', fillLabel: () => 'X', postToX: async () => ({ ok: true }) };
  ctx.XAM.view = { ICONS: { xLogo: '<svg/>' }, STORE_ID: '' };
  vm.createContext(ctx);
  for (const f of ['collect', 'recommend', 'art', 'posts', 'hover', 'view', 'index'])
    vm.runInContext(read('src/store/xbti/' + f + '.js'), ctx, { filename: f });
  const x = ctx.XAM.xbti;
  const api = { lang: () => 'zh', isDark: () => false, profile: () => ({ name: '某人' }),
    current: () => ({ acct: { displayName: '某人' } }) };
  const products = [{ name: '甲产品', url: 'https://example.com/', roles: ['开发者'] },
    { name: '乙产品', url: 'https://example.org/', roles: ['维护者'] }];
  const state = { owner: 'someone', profile: { handle: 'someone', typeId: 'P07', type: '造物者',
      tags: ['AI 编程'], products, confirmed: true, goal: 'followers', summary: '简介', productIds: [0] },
    screen: 'edit', detail: true, tags: ['AI 编程'], catalog: ['AI 编程'], catalogEn: [],
    goals: ['followers'], items: products.map((p, i) => ({ ...p, index: i, custom: '' })),
    productIds: [0], notes: '', notice: '', tone: 'info', busy: false };
  const edit = x.ui(state, api).modal();
  ok(edit.includes('role="dialog" aria-modal="true" aria-label="XBTI"'), '编辑弹窗 dialog 语义');
  ok(edit.includes('data-xb="close" aria-label="关闭"'), '关闭钮 aria-label');
  ok(edit.includes('data-xb="product-0" role="checkbox" aria-checked="true" aria-label="甲产品"'),
    '产品勾选框 checkbox+aria-checked+产品名');
  ok(edit.includes('data-xb="product-1" role="checkbox" aria-checked="false"'), '未选产品 aria-checked=false');
  ok(edit.includes('data-xb="manage-0"') && edit.includes('data-xb="manage-1"'), '每产品编辑钮');
  ok(edit.includes('data-xb="newitem"'), '添加产品钮');
  ok(edit.indexOf('data-xb="product-0"') < edit.indexOf('data-xb="manage-0"') &&
     edit.indexOf('data-xb="manage-0"') < edit.indexOf('data-xb="newitem"'), '产品区 Tab 序随 DOM');
  const form = x.ui({ ...state, form: { i: 1, name: '乙产品', url: 'https://example.org/', custom: '' },
    notice: '请检查产品名称和 HTTPS 链接，名称不能重复。', tone: 'error' }, api).modal();
  ok(form.includes('<label>产品名称<input data-field="name"'), '名称框 label 包裹');
  ok(form.includes('<label>官网或应用商店链接<input data-field="url" type="url"'), '链接框 label+type=url');
  ok(form.includes('data-xb="cancelitem"') && form.includes('data-xb="upitem"') &&
     form.includes('data-xb="delitem"') && form.includes('data-xb="applyitem"'), '取消/上移/移除/完成钮齐');
  ok(form.indexOf('data-field="name"') < form.indexOf('data-field="url"') &&
     form.indexOf('data-field="url"') < form.indexOf('data-xb="cancelitem"') &&
     form.indexOf('data-xb="cancelitem"') < form.indexOf('data-xb="applyitem"'), '表单 Tab 序 名称→链接→取消→完成');
  ok(form.includes('class="feedback error" role="alert" tabindex="-1"'), 'error feedback alert+可编程落焦');
  const info = x.ui({ ...state, notice: '提示', tone: 'info' }, api).modal();
  ok(info.includes('class="feedback info" role="status" tabindex="-1"'), 'info feedback status 不抢焦');
  const rail = x.hoverCard(state.profile, false, false);
  ok(rail.includes('代表产品') && rail.includes('class="rail"'), '代表产品横轨');
  ok(rail.includes('href="https://example.com/" target="_blank" rel="noopener noreferrer"'),
    '横轨产品链接新开+noopener（Tab 可达）');
  ok(rail.includes('<span hidden><button aria-label="上一个">'), '横轨 prev/next hidden（原版同，清册）');
}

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
  const idx = readOrig('src/store/xbti/index.js');
  ok(idx.includes("if (e.key==='Escape') close(state);") && !idx.includes('isComposing'),
    '原版 xbti Esc 无分层/无 IME 守卫（本轮补齐偏离依据）');
  ok(idx.includes("querySelectorAll('button:not(:disabled),input,textarea')"),
    '原版 Tab 陷阱漏 a[href]（本轮补齐偏离依据）');
}

console.log('align 0.1.31 round5 b ok', n, 'assertions', hasOrig ? '(orig dual-check)' : '(orig absent)');
