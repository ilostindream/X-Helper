/* v1.9.25 回归：面板暖沙视觉 / 徽章阈值与样式 / 弹窗五个页签 / 附加功能
 * 只做静态与纯函数级验证（不需要浏览器），跑法：node tests/test_v1_9_25.js
 */
'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'src/content.js'), 'utf8').replace(/\r\n/g, '\n');
const settingsSrc = fs.readFileSync(path.join(ROOT, 'src/settings.js'), 'utf8').replace(/\r\n/g, '\n');
const popupHtml = fs.readFileSync(path.join(ROOT, 'src/popup.html'), 'utf8').replace(/\r\n/g, '\n');
const popupJs = fs.readFileSync(path.join(ROOT, 'src/popup.js'), 'utf8').replace(/\r\n/g, '\n');
const popupCss = fs.readFileSync(path.join(ROOT, 'src/popup.css'), 'utf8').replace(/\r\n/g, '\n');
const optionsHtml = fs.readFileSync(path.join(ROOT, 'src/options.html'), 'utf8').replace(/\r\n/g, '\n');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n      ' + e.message); }
}

// 在沙箱里求值真实的 settings.js
function normSettings(raw) {
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(settingsSrc, ctx);
  const json = JSON.stringify(raw === undefined ? {} : raw);
  return vm.runInContext('window.XAM.settings.normSettings(' + json + ')', ctx);
}

/* ---------------- 1. 面板视觉（暖沙色） ---------------- */
console.log('\n[1] 两个浮动面板的暖沙视觉');

t('RANK_CSS 用暖沙底 #fffcf6 / 14px 圆角 / 暖棕描边', () => {
  assert.ok(src.includes("const PANEL_BG = '#fffcf6'"), '缺少 PANEL_BG 常量');
  const m = src.match(/const RANK_CSS = `([\s\S]*?)`;/);
  assert.ok(m, '找不到 RANK_CSS');
  assert.ok(m[1].includes('background: ${PANEL_BG}'), '榜单未用暖沙底');
  assert.ok(m[1].includes('border-radius: 14px'), '榜单圆角不是 14px');
  assert.ok(m[1].includes('border: 1px solid ${PANEL_BORDER}'), '榜单描边未用暖棕');
});

t('RANK_CSS 行高 24px / 字号 12px / 标题 11px（高密度）', () => {
  const m = src.match(/const RANK_CSS = `([\s\S]*?)`;/)[1];
  assert.ok(/\.row \{[^}]*height: 24px/.test(m), '行高不是 24px');
  assert.ok(m.includes('font-size: 12px; line-height: 1.35'), '面板字号不是 12px');
  assert.ok(/\.ttl \{[^}]*font-size: 11px/.test(m), '标题字号不是 11px');
  // v1.9.31 起列表高度由 JS 固定套用，CSS 不再有 max-height
  assert.ok(src.includes('rankListEl.style.height = listH + \'px\';'), '列表固定高度未由 JS 套用');
});

t('RANK_CSS 图标按钮 22px + 暖橙悬停', () => {
  const m = src.match(/const RANK_CSS = `([\s\S]*?)`;/)[1];
  assert.ok(/button\.act \{[^}]*width: 22px; height: 22px/.test(m), '按钮不是 22px');
  assert.ok(m.includes('button.act:hover { background: rgba(191,90,42,.14)'), '悬停底色不是暖橙');
});

t('榜单标题栏有 ⋮⋮ 握把 + 🔥 标题', () => {
  assert.ok(src.includes('<span class="grip">⋮⋮</span>'), '缺少握把');
  // v1.9.31 标题改为「本页热点」，并去掉折叠按钮
  assert.ok(src.includes('🔥 本页热点'), '标题未改');
  assert.ok(!src.includes('data-act="fold"'), '折叠按钮应已移除');
});

t('今日活跃面板同样换暖沙底，且暗色分支已移除', () => {
  const m = src.match(/const PANEL_CSS = `([\s\S]*?)`;/);
  assert.ok(m, '找不到 PANEL_CSS');
  assert.ok(m[1].includes('background: ${PANEL_BG}'), '今日活跃未用暖沙底');
  assert.ok(!/\.wrap\[data-theme="dark"\]/.test(m[1]), '今日活跃仍有暗色覆盖');
  assert.ok(!/\.rk\[data-theme="dark"\]/.test(src), '榜单仍有暗色覆盖');
});

/* ---------------- 2. 徽章阈值与样式 ---------------- */
console.log('\n[2] 流速勋章阈值 / 徽章样式');

t('heatTier 读设置、三档图标（v1.9.28 对调）', () => {
  assert.ok(src.includes('const rise = (typeof S.heatRise === \'number\''), '未读 heatRise');
  assert.ok(src.includes('let hot = (typeof S.heatHot === \'number\''), '未读 heatHot');
  assert.ok(src.includes("if (vph >= hot) return { icon: '🔥'"), '爆款档不是 🔥');
  assert.ok(src.includes("if (vph >= rise) return { icon: '🚀'"), '飙升档不是 🚀');
});

t('爆款阈值必须高于飙升阈值（运行期兜底）', () => {
  assert.ok(src.includes('if (hot <= rise) hot = rise * 10;'), '缺少运行期兜底');
  assert.strictEqual(normSettings({ heatRise: 500, heatHot: 100 }).heatHot, 5000);
  assert.strictEqual(normSettings({ heatRise: 500, heatHot: 100 }).heatRise, 500);
});

t('默认阈值 100 / 1000，非法值回落', () => {
  const s = normSettings({});
  assert.strictEqual(s.heatRise, 100);
  assert.strictEqual(s.heatHot, 1000);
  const s2 = normSettings({ heatRise: -5, heatHot: 'x' });
  assert.strictEqual(s2.heatRise, 1);
  assert.strictEqual(s2.heatHot, 1000);
});

t('徽章样式只有 pill / classic，默认 pill', () => {
  assert.strictEqual(normSettings({}).badgeStyle, 'pill');
  assert.strictEqual(normSettings({ badgeStyle: 'classic' }).badgeStyle, 'classic');
  assert.strictEqual(normSettings({ badgeStyle: 'whatever' }).badgeStyle, 'pill');
  assert.ok(src.includes("if (S.badgeStyle === 'classic')"), 'heatMarker 未分支 classic');
  assert.ok(src.includes('background:transparent;border-radius:0;'), 'classic 未去底色');
});

t('徽章 key 含档位与样式，设置改动会刷新已渲染徽章', () => {
  assert.ok(src.includes("+ '|' + (S.badgeStyle || 'pill')"), 'key 未含样式');
  assert.ok(src.includes("id + '|' + tier.icon + '|' + txt"), 'key 未含档位');
});

/* ---------------- 3. 列的显示与排序 ---------------- */
console.log('\n[3] 流速榜显示列（勾选 + 拖拽排序）');

t('rankColOrder 归一化：去非法、去重、缺失补末尾', () => {
  const s = normSettings({ rankColOrder: ['vel', 'bogus', 'rank', 'vel'] });
  assert.strictEqual(JSON.stringify(s.rankColOrder), JSON.stringify(['vel', 'rank', 'icon', 'user', 'preview', 'views']));
});

t('rankColOrder 默认完整六列', () => {
  assert.strictEqual(JSON.stringify(normSettings({}).rankColOrder),
    JSON.stringify(['rank', 'icon', 'user', 'preview', 'views', 'vel']));
});

t('renderRank 按 rankColOrder 遍历，且列开关照样生效', () => {
  assert.ok(src.includes('order.forEach((col) => {'), '未见按顺序渲染');
  assert.ok(src.includes('if (C[col] === false) return;'), '未见列开关判断');
});

t('流速颜色改按档位名判定（tier.min 已不存在）', () => {
  assert.ok(!src.includes('tier.min'), '仍残留 tier.min 判断');
  assert.ok(src.includes("tier.name === '爆款' ? 't1'"), '未按档位名判色');
});

t('弹窗列列表可拖拽：握把 draggable + drop 后保存顺序（v1.9.25b 整行 draggable 会吞复选框点击，改为只握把可拖）', () => {
  assert.ok(popupHtml.includes('<ul class="col-list" id="qColList"></ul>'), '缺少列列表容器');
  assert.ok(popupJs.includes('grip.draggable = true'), '握把不可拖拽');
  assert.ok(!popupJs.includes('li.draggable = true'), '整行 draggable 会吞掉复选框点击');
  assert.ok(popupJs.includes("lbl.setAttribute('for', cb.id)"), '文字未绑定 label，点文字无法切换');
  assert.ok(popupJs.includes('saveSettings({ rankColOrder: arr }'), '拖拽后未保存顺序');
});

/* ---------------- 4. 弹窗五个页签 ---------------- */
console.log('\n[4] 弹窗页签与内容');

t('四个页签：互关标记 / 流速榜 / 过滤 / 关于（v1.9.28 流速勋章并入流速榜）', () => {
  ['rel', 'rank', 'filter', 'about'].forEach((k) => {
    assert.ok(popupHtml.includes('data-tab="' + k + '"'), '缺页签 ' + k);
    assert.ok(popupHtml.includes('data-tab-panel="' + k + '"'), '缺面板 ' + k);
  });
  assert.ok(!popupHtml.includes('data-tab="heat"'), '流速勋章独立页签应已移除');
});

t('流速勋章页签：显示开关 / 双阈值 / 徽章样式 / 恢复默认', () => {
  ['qShowHeat', 'qHeatRise', 'qHeatHot', 'qBadgeStyle', 'qHeatReset'].forEach((id) => {
    assert.ok(popupHtml.includes('id="' + id + '"'), '缺 ' + id);
    assert.ok(popupJs.includes("$('#" + id + "')"), '缺绑定 ' + id);
  });
});

t('流速榜页签：开关 / 条数 / 贴边 / 重置位置', () => {
  ['qShowRank', 'qRankLimit', 'qRankEdgeHide', 'qRankResetPos'].forEach((id) => {
    assert.ok(popupHtml.includes('id="' + id + '"'), '缺 ' + id);
  });
  assert.ok(popupJs.includes('rankPosFree: null, rankHiddenEdge: null'), '重置位置未清两项');
});

t('过滤页签：短推/长文子页签 + 双阈值 + 四作用域 + 恢复默认', () => {
  ['rfSubtab', 'qRfRate', 'qRfAbs', 'qRfHome', 'qRfList', 'qRfProfile', 'qRfDetail', 'qRfReset'].forEach((id) => {
    assert.ok(popupHtml.includes('id="' + id + '"'), '缺 ' + id);
  });
  assert.ok(popupHtml.includes('data-rf="short"') && popupHtml.includes('data-rf="long"'), '缺短推/长文子页签');
  assert.ok(popupJs.includes("rfSide === 'short'"), '阈值未按子页签分流');
  assert.ok(popupJs.includes('shortRate: 1000, shortAbs: 10000'), '恢复默认值不全');
});

t('过滤页签：内容屏蔽强度 / 白名单 / 黑名单 / 自定义规则', () => {
  ['cfLevelBar', 'qCfWlFollowing', 'qCfWl', 'qCfBl', 'qCfType', 'qCfField', 'qCfSev', 'qCfValue', 'qCfAdd', 'qCfRules'].forEach((id) => {
    assert.ok(popupHtml.includes('id="' + id + '"'), '缺 ' + id);
  });
  assert.ok(popupJs.includes("saveSettings({ contentFilter: { customRules: list } }"), '规则未保存');
  assert.ok(popupJs.includes('new RegExp(value)'), '正则规则未校验');
});

t('关于页签：主题 / 三个附加功能 / 更新说明 / 版本号', () => {
  ['qThemeSeg', 'qCopyMd', 'qBmCount', 'qEnterReply', 'qChangelogBtn', 'qChangelog', 'qVer'].forEach((id) => {
    assert.ok(popupHtml.includes('id="' + id + '"'), '缺 ' + id);
  });
  assert.ok(popupJs.includes('chrome.runtime.getManifest().version'), '未填版本号');
  assert.ok(popupCss.includes('body[data-theme="dark"]'), '缺深色弹窗样式');
});

/* ---------------- 5. 附加功能（页面侧实现） ---------------- */
console.log('\n[5] 附加功能页面实现');

t('复制为 Markdown：挂到分享菜单并复制正文/图片/链接', () => {
  assert.ok(src.includes('function markdownMenuHook()'), '缺 markdownMenuHook');
  assert.ok(src.includes('📋 复制为 Markdown'), '缺菜单项文案');
  assert.ok(src.includes("document.querySelectorAll('[role=\"menu\"]')"), '未定位分享菜单');
  assert.ok(src.includes('function tweetMarkdown(art)'), '缺 markdown 生成');
  assert.ok(src.includes("'![](' + u + ')'"), '图片未按 markdown 输出');
});

t('显示书签数：挂在书签按钮上，数据取自 meta.heat.bm', () => {
  assert.ok(src.includes('function bookmarkCountMark(art, id)'), '缺 bookmarkCountMark');
  assert.ok(src.includes("'[data-testid=\"bookmark\"], [data-testid=\"removeBookmark\"]'"), '未定位书签按钮');
  assert.ok(src.includes('typeof d.bm === \'number\''), '未用 bm 数据');
});

t('回车发送回复：仅无修饰键、仅回复框内、点原生发送按钮', () => {
  assert.ok(src.includes("if (!S.enterReply || e.key !== 'Enter') return;"), '未受开关控制');
  assert.ok(src.includes('if (e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;'), '未排除修饰键');
  assert.ok(src.includes("'[data-testid=\"tweetButton\"], [data-testid=\"tweetButtonInline\"]'"), '未找发送按钮');
});

t('附加功能默认全关，且在 boot 里只绑一次', () => {
  const s = normSettings({});
  assert.strictEqual(s.copyMd, false);
  assert.strictEqual(s.bookmarkCount, false);
  assert.strictEqual(s.enterReply, false);
  assert.ok(src.includes('if (extraBound) return;'), '缺防重入');
  assert.ok(src.includes('bindExtraFeatures();'), '未在启动时绑定');
});

t('新增 DOM 类进入观察器忽略列表（避免自激扫描）', () => {
  assert.ok(src.includes('.xam-bm-count, .xam-md-item'), '观察器忽略列表未补');
});

/* ---------------- 6. 既有功能未被破坏 ---------------- */
console.log('\n[6] 既有功能回归');

t('AI 回复 8 风格与顺序未动', () => {
  assert.ok(src.includes("'智能匹配'") && src.includes("'极简回复'") && src.includes("'赞同共鸣'"));
  assert.ok(src.includes('maxChars: 14'), '极简回复字数约束丢失');
});

t('贴边模型、连线、拖动仍在', () => {
  ['function installRankDrag(', 'function dockRank(', 'function updateRankLinkGeo(', 'function rankDockOpenPos('].forEach((fn) => {
    assert.ok(src.includes(fn), '缺 ' + fn);
  });
});

t('设置页仍保留流速勋章 / 速度榜 / 内容屏蔽 / 流速过滤卡片', () => {
  ['showHeat', 'heatRise', 'heatHot', 'badgeStyle', 'showRank', 'copyMd', 'bookmarkCount', 'enterReply'].forEach((id) => {
    assert.ok(optionsHtml.includes('id="' + id + '"'), '设置页缺 ' + id);
  });
});

t('设置页 AI 卡片补服务商预设（不动生成链路）', () => {
  assert.ok(optionsHtml.includes('id="aiPreset"'), '缺服务商预设下拉');
  const optionsJs = fs.readFileSync(path.join(ROOT, 'src/options.js'), 'utf8').replace(/\r\n/g, '\n');
  assert.ok(optionsJs.includes('AI_PRESETS'), '缺预设表');
  assert.ok(optionsJs.includes('https://api.deepseek.com'), '缺 DeepSeek 预设');
  assert.ok(optionsJs.includes('http://localhost:11434/v1'), '缺 Ollama 预设');
  assert.ok(optionsJs.includes("'xam_ai_test'"), '测试连接仍在');
});

t('版本号不低于 1.9.25', () => {
  const m = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  const p = m.version.split('.').map((x) => parseInt(x, 10));
  assert.ok(p[0] > 1 || (p[0] === 1 && (p[1] > 9 || (p[1] === 9 && p[2] >= 25))), '当前 ' + m.version);
});

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
