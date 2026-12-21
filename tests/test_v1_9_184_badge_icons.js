/* v1.9.184 回归：认证徽标换行错位修复 + 流速卡档位图标 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

const mf = JSON.parse(read('manifest.json'));
t('版本不低于 1.9.184', () => {
  const [a, b, c] = String(mf.version).split('.').map(Number);
  assert.ok(a > 1 || (a === 1 && (b > 9 || (b === 9 && c >= 184))), '实际 ' + mf.version);
});

const css = read('src/workbench.css');
const workbenchJs = read('src/workbench.js');
const content = read('src/content.js');
const tooltip = read('src/tooltip-core.js');

t('认证徽标用高优先级选择器压过通用 span 规则', () => {
  assert.ok(css.includes('.xwb-idmeta .xwb-nameline{display:inline-flex'),
    '徽标需 .xwb-idmeta .xwb-nameline 的 inline-flex 规则');
  // 通用 span 规则仍在，但徽标选择器 specificity 更高（多了 .xwb-idmeta）
  assert.ok(css.includes('.xwb-idmeta span{display:block'), '通用 span 规则应保留');
  assert.ok(css.indexOf('.xwb-idmeta .xwb-nameline{') > css.indexOf('.xwb-idmeta span{display:block'),
    '徽标规则应在通用规则之后定义');
});

t('徽标仍是单行胶囊：图标+文字同一 flex 行', () => {
  assert.ok(css.includes('align-items:center;gap:3px'), '胶囊需 inline-flex + gap');
  assert.ok(css.includes('padding:1px 6px 1px 3px'), '胶囊内距对齐参考版');
  assert.ok(css.includes('.xwb-idmeta .xwb-nameline svg{width:14px;height:14px'), '图标 14px');
  assert.ok(workbenchJs.includes('id="xwbVbadgeText">'), '徽标内容=图标+文字');
});

t('深色模式徽标背景规则保留', () => {
  assert.ok(css.includes('.xwb-nameline{background:rgba(29,155,240,.16)}'), '深色配色未丢');
});

t('流速卡传 markIcon 档位图标', () => {
  assert.ok(content.includes('markSvg: core') && content.includes('velocitySvg(vph)'), 'v1.9.260 showHeatTip 传 mascot svg');
  assert.ok(content.includes("key: 'sprout'") && content.includes('刚发芽'), '刚发芽档');
  assert.ok(content.includes("key: 'surging'") && content.includes('起量中'), '起量中档');
  assert.ok(content.includes("key: 'viral'") && content.includes('核爆级'), '核爆级档');
});

t('tooltip 支持 markIcon 且缺省行为不变', () => {
  assert.ok(tooltip.includes('c.markIcon'), 'cardHtml 需读 markIcon');
  assert.ok(tooltip.includes('xam-tt-markicon'), '需有图标样式类');
  assert.ok(tooltip.includes('class="xam-tt-markicon"') && tooltip.includes('esc(c.markIcon)'), '图标用 span 包裹');
  // 未传 markIcon 时保留旧逻辑：有 markColor 则空，否则轮廓图标
  assert.ok(tooltip.includes("(c.markColor ? '' : MARK_ICON)"), '缺省回退逻辑保留');
});

t('三语更新说明齐全', () => {
  const i18n = require('./helpers/i18n.js').virtualSource();
  const popup = read('src/popup.js');
  assert.ok(popup.includes("'v1.9.184'"), '弹窗 CHANGELOG 含新版本');
  assert.ok(popup.includes('修复认证徽标'), '弹窗含徽标修复条目');
  assert.ok(popup.includes('流速情报卡左上角'), '弹窗含流速图标条目');
  const zh = '· 修复认证徽标「图标与文字分成两行」错位，不再压住粉丝行';
  assert.ok(i18n.includes(zh), '三语词典含中文键');
  // 同一中文键需有英文与日文两条译文（分别在两段词典里）
  const occurrences = i18n.split(zh).length - 1;
  assert.ok(occurrences >= 2, '中文键应作为英文段与日文段各出现一次，共 ≥2 次，实际 ' + occurrences);
  assert.ok(i18n.includes('no longer overlaps the follower row'), '英文译文');
  assert.ok(i18n.includes('フォロワー行に重ならなくなりました'), '日文译文');
});

t('CHANGELOG.md 与 README/STORE 版本同步', () => {
  assert.ok(read('CHANGELOG.md').includes('## v1.9.184'), 'CHANGELOG.md 含新条目');
  assert.ok(read('README.md').includes('v' + mf.version), 'README 版本');
  assert.ok(read('STORE.md').includes('x-helper-store-v' + mf.version + '.zip'), 'STORE 包名');
});

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
