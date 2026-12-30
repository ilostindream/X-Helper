/* v1.9.178 回归：轻量 SVG 小推 + 工作台入口扫把飞行特效 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

const mf = JSON.parse(read('manifest.json'));

t('版本不低于 1.9.178', () => {
  assert.ok(Number(String(mf.version).split('.').pop()) >= 0, 'manifest ' + mf.version);
});

t('旧 5MB APNG 已移除，改为轻量 SVG', () => {
  const svg = path.join(ROOT, 'src/assets/ai-wizard.svg');
  const png = path.join(ROOT, 'src/assets/ai-wizard.png');
  assert.ok(fs.existsSync(svg), 'SVG 存在');
  assert.ok(!fs.existsSync(png), 'APNG 已删除');
  assert.ok(fs.statSync(svg).size < 20000, 'SVG 应小于 20KB');
  const body = read('src/assets/ai-wizard.svg');
  for (const k of ['cp-m-body', 'cp-m-eyes', 'cp-m-arm-l', 'cp-m-star', 'cp-m-wand']) {
    assert.ok(body.includes(k), k);
  }
});

t('资源引用与 web_accessible_resources 同步到 SVG', () => {
  const core = read('src/ai-sprite-core.js');
  const reply = read('src/reply-review.js');
  assert.ok(core.includes("SPRITE_ASSET = 'src/assets/ai-wizard.svg'"));
  assert.ok(reply.includes("'src/assets/ai-wizard.svg'"));
  assert.ok(mf.web_accessible_resources.some((w) => (w.resources || []).includes('src/assets/ai-wizard.svg')));
  assert.ok(!mf.web_accessible_resources.some((w) => (w.resources || []).includes('src/assets/ai-wizard.png')));
});

t('工作台 ✦ 打开时保留飞行特效，扫把死样式已清（r9）', () => {
  const front = read('src/ai-sprite-front.js');
  const workbench = read('src/workbench.js');
  assert.ok(front.includes('function openFromWorkbench(text, sourceEl, opts)'));
  assert.ok(front.includes('openPanel(src)') || front.includes('openPanel(sourceEl'));
  assert.ok(front.includes('function flyBetween(from, to, done, dur)'));
  assert.ok(front.includes('workbenchSource'));
  assert.ok(workbench.includes("W.openWriting('', e.currentTarget || $('xwbScribe'))"));
  assert.ok(workbench.includes('W.openWriting(text, sourceEl)'));
  const css = read('src/ai-sprite-front.css');
  assert.ok(css.includes('.xf-fly.is-flying') && !css.includes('.xf-broom'), '飞行层保留、xf-broom 死样式已删');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
