/* 回归 gapfill54：悬浮/点击遗漏三项 + 爆款拆解核验补漏（2026-12-15）
 * 1) 面板头 Pro 账号下拉（已开通点徽章展开，未开通直达会员页）
 * 2) 大精灵 away 悬浮菜单「写稿中 · 点此收回」+ 点占位收回
 * 3) 分析对话历史悬浮菜单（悬停最近5条/查看全部/键盘/Esc）
 * 4) 拆解重新拆解失败保留上一版四段+错误横幅；空结果不启用复制/写稿 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const js = fs.readFileSync(path.join(__dirname, '..', 'src', 'workbench.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'workbench.css'), 'utf8');
const front = fs.readFileSync(path.join(__dirname, '..', 'src', 'ai-sprite-front.js'), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

ok('账号下拉：Pro 点徽章展开菜单，未开通直达会员页', () => {
  assert.ok(js.includes("function onProBadge() { if (isProNow()) setAcctMenu(!acctMenuOpen); else openMembership(); }"));
  assert.ok(js.includes('class="xwb-pro-wrap"') && js.includes('id="xwbAcctPop"'));
  // 0.1.30 第六轮对齐 view.js:485：已开通只有 aria-expanded、未开通 haspopup=dialog（原 menu 口径作废）
  assert.ok(js.includes("['aria-haspopup', 'dialog']"));
  assert.ok(!js.includes("el.setAttribute('aria-haspopup', 'menu')"));
  assert.ok(js.includes("['aria-expanded', String(acctMenuOpen)]"));
});

ok('账号下拉内容：会员档位/到期/会员中心/同步状态/清除许可，全部真实状态不编造邮箱', () => {
  assert.ok(js.includes("L3('Pro 会员', 'Pro member', 'Pro 会員')"));
  assert.ok(js.includes("L3('会员中心', 'Membership', '会員センター')"));
  assert.ok(js.includes("L3('立即同步', 'Sync now', '今すぐ同期')"));
  assert.ok(js.includes("data-acct=\"exit\"") && js.includes("esc(t('清除注册许可'))"));
  assert.ok(js.includes('LIC.state()') && js.includes('st.kind') && js.includes('st.exp'));
  assert.ok(!js.includes('maskedEmail') && !/proEmail:\s*'[^']+'/.test(js), 'no fabricated cloud account email'); // 0.1.30 proEmail 空供给
  assert.ok(css.includes('.xwb-acct-pop{position:absolute;top:calc(100% + 6px);right:0'));
  assert.ok(css.includes('.xwb-acct-pop[hidden]{display:none}'));
});

ok('账号下拉关闭：外部点击/Esc/菜单项动作后收起，键盘上下移动', () => {
  assert.ok(js.includes("if (wrap && !wrap.contains(e.target)) setAcctMenu(false);"));
  assert.ok(js.includes("if (e.key === 'Escape' && acctMenuOpen)"));
  assert.ok(js.includes("if (a === 'member') openMembership();"));
  assert.ok(js.includes("else if (a === 'exit') clearLicense();"));
  assert.ok(js.includes("e.key === 'ArrowDown' && isProNow()"));
});

ok('大精灵 away 悬浮菜单：只剩写稿中收回项，气泡隐藏，普通态不显示召回', () => {
  assert.ok(js.includes('class="xwb-spirit-recall" data-act="sprite-recall"'));
  assert.ok(js.includes("L3('写稿中 · 点此收回', 'Drafting · recall', '執筆中 · クリックで戻す')"));
  assert.ok(js.includes("away !== isRecall"), 'away 克隆期只留收回项（第五轮D）');
  assert.ok(js.includes('<template><span class="xwb-spirit-menu"'), '菜单 template 克隆（第五轮D）');
  assert.ok(css.includes('.xwb-sprite-wrap.xf-away .xwb-scribe-bubble{display:none!important}'));
  assert.ok(css.includes('.xwb-sprite-wrap.xf-away .xwb-scribe-bubble{display:none!important}'));
  // 原有悬浮菜单两项与想法气泡保留不删
  assert.ok(js.includes("t('帮我写稿')") && js.includes("t('帮我分析')") && js.includes("t('今天发一条？')"));
});

ok('大精灵召回真接线：closeWriting 暴露、菜单与占位点击都收回', () => {
  assert.ok(front.includes('G.XAM.workbench.closeWriting = closePanel;'));
  assert.ok(js.includes("else if (a === 'sprite-recall') recallSprite();"));
  assert.ok(js.includes("act.closest('.xwb-sprite-wrap.xf-away')) recallSprite();"));
  assert.ok(js.includes('if (W && W.closeWriting) W.closeWriting();'));
});

ok('分析历史悬浮：悬停展开、移开260ms收起（hover-intent）、悬停中点击不收起', () => {
  assert.ok(js.includes("histBtn.addEventListener('mouseenter'"));
  assert.ok(js.includes("histBtn.addEventListener('mouseleave', scheduleHistClose)"));
  assert.ok(js.includes("histMenu.addEventListener('mouseenter', keepHist)"));
  assert.ok(js.includes('closeDelay: 260'));
  assert.ok(js.includes("if (analysisHistOpen && ev.detail && el.matches(':hover')) return;"));
  assert.ok(js.includes("menu.querySelector(':focus-visible')"), 'keyboard focus keeps menu open');
});

ok('分析历史最近5条+查看全部：标题截断/当前条勾/全量话题时间删除预览/返回', () => {
  assert.ok(js.includes('askHistory.slice(0, 5)'));
  assert.ok(js.includes('class="xwb-ask-recent"'));
  assert.ok(js.includes('xwb-ask-check'));
  assert.ok(js.includes("L3('查看全部记录', 'View all history', 'すべての記録を見る')"));
  assert.ok(js.includes("act === 'hist-all'") && js.includes("act === 'hist-back'"));
  assert.ok(js.includes('histMeta(h)'));
  assert.ok(js.includes("topic: topicAtStart, at: Date.now()"), 'new entries carry topic/time');
  assert.ok(css.includes('.xwb-ask-recent span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis'));
});

ok('分析历史键盘：ArrowDown 展开聚焦、菜单内上下移动、Esc 先关菜单', () => {
  assert.ok(js.includes("histBtn.addEventListener('keydown'"));
  assert.ok(js.includes("if (analysisHistOpen) { analysisHistOpen = false; analysisHistAll = false; renderAnalysis();"));
  assert.ok(js.includes("e.target.classList.contains('xwb-ask-hist')"), 'Enter restores from full list');
});

ok('拆解核验补漏：重新拆解失败保留上一版四段+错误横幅', () => {
  assert.ok(js.includes('const prevInsight = bmInsight[id]'));
  assert.ok(js.includes('if (prevInsight) bmInsight[id] = prevInsight; else delete bmInsight[id];'));
  assert.ok(js.includes("bmBreak.state = 'done'; bmBreak.error = true;"));
  assert.ok(js.includes('bmBreak.error && cards'));
  assert.ok(!js.includes("if (act === 'retry') { delete bmInsight"), 'retry no longer deletes result upfront');
});

ok('拆解核验补漏：空结果显示暂无拆解结果且复制/写稿禁用，空复制不误报', () => {
  assert.ok(js.includes("L3('暂无拆解结果', 'No breakdown yet', '分解結果はまだありません')"));
  assert.ok(js.includes("const done = bmBreak.state === 'done' && hasBd;"));
  assert.ok(js.includes("(done ? '' : ' disabled')"), 'footer gating preserved');
  assert.ok(js.includes('if (!text) return;'), 'copyInsight empty guard');
});

ok('拆解既有规格未被覆盖：点阵加载/四段/底栏四钮仍在', () => {
  assert.ok(js.includes('xwb-break-stage') && js.includes("t('小推正在拆解爆款结构…')"));
  assert.ok(js.includes('function breakdownSecs()') && js.includes("['hook', t('开头钩子'), 'quote']") && js.includes("['why', t('爆点归因'), 'hot']") && js.includes("['formula', t('结构公式'), 'tplList']") && js.includes("['reuse', t('可复用切入'), 'sparkle']"));
  ['topic', 'copy', 'borrow', 'retry'].forEach((a) => assert.ok(js.includes('data-break="' + a + '"'), a));
  assert.ok(css.includes('radial-gradient(circle,rgba(255,255,255,.5) 1px'));
});

ok('红线：本分区改动不引入抓凭据/伪造签名/模拟点击/遥测', () => {
  const seg = js.slice(js.indexOf('function setAcctMenu'), js.indexOf('function openMembership'));
  assert.ok(!/Bearer|ct0|transaction-id|grok/i.test(seg));
  assert.ok(!/\.click\(\)/.test(js.slice(js.indexOf('function recallSprite'), js.indexOf('function openInsight'))));
});

ok('收益柱 flex:1 铺满宽度', () => {
  assert.ok(css.includes('.xwb-bars{display:flex;align-items:flex-end;gap:9px;min-width:100%') && css.includes('.xwb-barcol{flex:1;min-width:0'));
});

ok('本期曝光贴纸压卡片右上角边缘', () => {
  assert.ok(css.includes('.xwb-paycal{position:absolute;top:0;right:11px'));
  assert.ok(css.includes('transform:rotate(14deg)'));
  assert.ok(css.includes('.xwb-rbar-wrap{position:relative;flex:1;min-width:0;padding-top:14px'));
  assert.ok(css.includes('.xwb-expo-grid b{font-size:20px'));
});

ok('贴纸悬浮提示为估算依据字段（无图标，原版）', () => {
  assert.ok(!js.includes('function renderEstBasis()'));
});

console.log('gapfill54: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
