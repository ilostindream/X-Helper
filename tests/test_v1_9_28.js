/* v1.9.28 回归测试：流速勋章并入流速榜页签（照 XVM 双卡片）+ 四边拉伸 + 底部小条
 * 1) 弹窗：单页签双卡片、图例框、保存按钮、旧页签记忆迁移
 * 2) 档位图标照 XVM：🌱 正常 / 🚀 飙升 / 🔥 爆款
 * 3) 面板拉伸：rankW/rankH 设置、四边热区、底部小条、尺寸记忆
 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');
const content = fs.readFileSync(path.join(ROOT, 'src/content.js'), 'utf8');
const settings = fs.readFileSync(path.join(ROOT, 'src/settings.js'), 'utf8');
const popupHtml = fs.readFileSync(path.join(ROOT, 'src/popup.html'), 'utf8');
const popupJs = fs.readFileSync(path.join(ROOT, 'src/popup.js'), 'utf8');
const popupCss = fs.readFileSync(path.join(ROOT, 'src/popup.css'), 'utf8');
const optionsHtml = fs.readFileSync(path.join(ROOT, 'src/options.html'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n      ' + e.message); }
}

/* ---------------- 1. 弹窗合并页签 ---------------- */
console.log('\n[1] 流速榜页签双卡片（照 XVM）');

t('rank 面板含「徽章阈值与样式」「流速榜详情」两张卡片', () => {
  const m = popupHtml.match(/data-tab-panel="rank"[\s\S]*?<\/section>/);
  assert.ok(m, '找不到 rank 面板');
  const panel = m[0];
  assert.ok(panel.includes('徽章阈值与样式'), '缺卡片一标题');
  assert.ok(panel.includes('流速榜详情'), '缺卡片二标题');
  assert.ok(panel.includes('class="legend"'), '缺档位图例框');
  ['lgNormal', 'lgRise', 'lgHot'].forEach((id) => assert.ok(panel.includes('id="' + id + '"'), '缺图例 ' + id));
  // 流速勋章与流速榜的控件都收进这一个面板
  ['qShowHeat', 'qHeatRise', 'qHeatHot', 'qBadgeStyle', 'qHeatReset', 'qHeatSave',
   'qShowRank', 'qRankLimit', 'qRankEdgeHide', 'qColList', 'qRankResetPos'].forEach((id) => {
    assert.ok(panel.includes('id="' + id + '"'), 'rank 面板缺 ' + id);
  });
});

t('保存按钮 + 图例动态阈值逻辑', () => {
  assert.ok(popupJs.includes("$('#qHeatSave')"), '缺保存按钮绑定');
  assert.ok(popupJs.includes('function renderHeatLegend'), '缺图例渲染');
  assert.ok(popupJs.includes("$('#lgNormal').textContent = '< ' + fmtTh(rise) + '/h'"), '图例文案格式不对');
  assert.ok(popupJs.includes("if (t === 'heat') t = 'rank';"), '旧页签记忆未迁移');
});

t('卡片样式与实心保存按钮（浅色 + 深色）', () => {
  ['.card', '.card-t', '.legend', '.lg-row', '.btn.primary'].forEach((c) => {
    assert.ok(popupCss.includes(c), '缺样式 ' + c);
  });
  assert.ok(popupCss.includes('body[data-theme="dark"] .card'), '深色主题缺卡片适配');
});

/* ---------------- 2. 档位图标照 XVM ---------------- */
console.log('\n[2] 档位图标（🌱 正常 / 🚀 飙升 / 🔥 爆款）');

t('heatTier：爆款 🔥 红 / 飙升 🚀 橙 / 正常 🌱 灰', () => {
  assert.ok(content.includes("return { icon: '🔥', color: '#f4212e', name: '爆款' }"), '爆款档应为 🔥');
  assert.ok(content.includes("return { icon: '🚀', color: '#f7931a', name: '飙升' }"), '飙升档应为 🚀');
  assert.ok(content.includes("return { icon: '🌱', color: '#536471', name: '正常' }"), '正常档应为 🌱');
  assert.ok(content.includes("tier.name === '飙升' ? 't2'"), '.vel 颜色映射未同步');
  assert.ok(!content.includes("'上升'") && !content.includes("'平稳'"), '旧档位名残留');
});

t('弹窗与设置页说明同步新图标', () => {
  assert.ok(popupHtml.includes('🚀 飙升阈值') && popupHtml.includes('🔥 爆款阈值'), '弹窗阈值标签未换图标');
  assert.ok(optionsHtml.includes('🚀<b>230</b>/h 飙升（橙）'), '设置页预览未同步');
  assert.ok(optionsHtml.includes('飙升阈值'), '设置页阈值名未改');
});

/* ---------------- 3. 面板四边拉伸 + 底部小条 ---------------- */
console.log('\n[3] 面板拉伸（扒 XVM）');

t('设置：rankW/rankH 默认 null，越界夹紧', () => {
  assert.ok(settings.includes('rankW: null') && settings.includes('rankH: null'), '缺默认值');
  assert.ok(settings.includes("Math.min(560, Math.max(240, Math.round(raw.rankW)))"), '宽度夹紧缺失');
  assert.ok(settings.includes("Math.min(800, Math.max(170, Math.round(raw.rankH)))"), '高度夹紧缺失');
});

t('content.js：四边热区 + 底部小条 + 尺寸应用', () => {
  assert.ok(content.includes("['l', 'r', 't', 'b'].forEach"), '缺四边热区');
  assert.ok(content.includes("className = 'rbar'"), '缺底部小条');
  assert.ok(content.includes('function installRankResize'), '缺拉伸安装');
  assert.ok(content.includes('function applyRankSize'), '缺尺寸应用');
  assert.ok(content.includes('function syncRankBar'), '缺小条跟随');
  assert.ok(content.includes('rankWrap.style.width = S.rankW ? S.rankW + \'px\' : \'\''), '宽度未作用到面板');
  assert.ok(content.includes('SET.saveSettings({ rankW: S.rankW, rankH: S.rankH })'), '拉伸结束未保存尺寸');
  // placeRank / applyRankLayout / renderRank / applyRankFold 都要跟小条联动
  assert.ok(content.includes("rankHost.style.cssText = RANK_BASE_CSS + 'left:' + Math.round(left) + 'px;top:' + Math.round(top) + 'px;';\n    syncRankBar();"), 'placeRank 未同步小条');
  assert.ok(content.includes('syncRankBar();   // 行数变化会改面板高度'), 'renderRank 未同步小条');
  assert.ok(content.includes('syncRankBar();   // 内联 display 会盖过 CSS 兄弟选择器'), 'fold 未同步小条');
  assert.ok(content.includes('rankRszEl = null; rankResize = null;'), 'dropRank 未清理拉伸状态');
});

t('CSS：热区光标 / 小条外观 / 贴边与折叠时隐藏', () => {
  assert.ok(content.includes('.rsz-l { left: 0; top: 10px; bottom: 10px; width: 6px; cursor: ew-resize; }'), '左热区缺失');
  assert.ok(content.includes('.rsz-t { top: 0; left: 10px; right: 10px; height: 6px; cursor: ns-resize; }'), '上热区缺失');
  assert.ok(content.includes('.rk.docked .rsz { display: none; }'), '贴边态热区未隐藏');
  assert.ok(content.includes('.rk.fold ~ .rbar, .rk.dragging ~ .rbar, .rk.docked ~ .rbar { display: none; }'), '小条隐藏规则缺失');
});

/* ---------------- 4. 版本 ---------------- */
console.log('\n[4] 版本');

t('manifest 版本不低于 1.9.28，弹窗 CHANGELOG 有条目', () => {
  const cmp = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) { if (x[i] !== y[i]) return x[i] - y[i]; } return 0; };
  assert.ok(cmp(manifest.version, '1.9.28') >= 0, '实际 ' + manifest.version);
  assert.ok(popupJs.includes("'v1.9.28'"), 'CHANGELOG 缺 v1.9.28');
});

console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
