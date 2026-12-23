'use strict';
/* 第十轮 B 路：与原版 0.1.38 全量数值/文案对照终检。
 * 真漂移两处：①自有开关（workbench/options/popup）关态/开态/深色关态/焦点环
 * 与原版 styles.js:137-150 不符（旧注释引老版 var(--ok)/box-shadow 口径）；
 * ②ins-bars 柱动画缺 var(--ins-delay) 相位延迟（styles.js:668-670）。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' → ' + (e && e.message)); }
}

t('开关数值对齐原版 0.1.38 styles.js:137-150（三处自有开关）', () => {
  const wb = read('src/workbench.css');
  assert.ok(wb.includes('background:#a4a8ad'), 'workbench 关态 #a4a8ad');
  assert.ok(wb.includes('html[data-xam-theme="dark"] .xwb-switch{background:#62666b}'), 'workbench 深色关态');
  assert.ok(wb.includes('.xwb-switch.on,html[data-xam-theme="dark"] .xwb-switch.on{background:#008f5d}'), 'workbench 开态');
  assert.ok(wb.includes('.xwb-switch:focus-visible{outline:2px solid #1d9bf0;outline-offset:2px}'), 'workbench 焦点环');
  for (const f of ['src/options.css', 'src/popup.css']) {
    const s = read(f);
    assert.ok(/background: #a4a8ad;\s*transition: background \.18s ease;/.test(s), f + ' 关态');
    assert.ok(s.includes('.sw input:checked + i { background: #008f5d; }'), f + ' 开态');
    assert.ok(s.includes('.sw i { background: #62666b; }'), f + ' 深色关态');
    assert.ok(s.includes('.sw input:focus-visible + i { outline: 2px solid #1d9bf0; outline-offset: 2px; }'), f + ' 焦点环');
    assert.ok(!s.includes('.sw input:checked + i { background: #00ba7c; }'), f + ' 无旧开态色');
  }
});

t('ins-bars 相位延迟对齐原版 styles.js:668-670', () => {
  const wb = read('src/workbench.css');
  assert.ok(wb.includes('.xwb-ins-bars rect{animation:ins-rise 1.5s ease-in-out var(--xwb-ins-delay,0ms) infinite}'));
  assert.ok(wb.includes('.xwb-ins-bars rect:nth-child(2){animation-delay:calc(var(--xwb-ins-delay,0ms) + .14s)}'));
  assert.ok(wb.includes('.xwb-ins-bars rect:last-child{animation-delay:calc(var(--xwb-ins-delay,0ms) + .28s)}'));
});

t('定规不跟项未被改回（抽查）', () => {
  const all = ['src/workbench.css', 'src/options.css', 'src/popup.css'].map(read).join('\n');
  assert.ok(!all.includes('xguru.org'), '不接 xguru.org');
});

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
