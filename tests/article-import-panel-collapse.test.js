// 回归：文章导入面板收起/展开（2026-12-21 Stone 实机要求，面板挡正文）。
// 钉住：标题栏有收起按钮、主体包在 .xam-art-body、收起态 CSS 只藏主体、
// 切换逻辑同步文案与 aria-expanded、点按钮不触发标题拖动、i18n 键三语齐全。
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'src/article-import.js'), 'utf8');

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); }
  catch (e) { fail++; console.log('  FAIL ' + name + ' :: ' + e.message); }
}

console.log('\n== 文章导入面板收起/展开 ==');
t('标题栏有收起按钮（aria-expanded 初始 true）', () => {
  assert.ok(src.includes('id="xam-art-toggle"'), '缺 xam-art-toggle 按钮');
  assert.ok(src.includes('aria-expanded="true"'), '缺 aria-expanded 初始值');
  assert.ok(src.includes("t('收起')"), '按钮文案未走 i18n 收起键');
});
t('面板主体包在 .xam-art-body 内（说明/输入/按钮/日志全在里面）', () => {
  const htmlAt = src.indexOf('panel.innerHTML =');
  const seg = src.slice(htmlAt, src.indexOf('document.body.appendChild(panel);', htmlAt));
  const bodyAt = seg.indexOf('<div class="xam-art-body"');
  assert.ok(bodyAt > 0, '缺 .xam-art-body 包裹');
  for (const id of ['xam-art-url', 'xam-art-go-url', 'xam-art-go-file', 'xam-art-copy-log', 'xam-art-stop', 'xam-art-log']) {
    assert.ok(seg.indexOf(id) > bodyAt, id + ' 不在 .xam-art-body 内');
  }
});
t('收起态 CSS 只藏主体、标题栏保留', () => {
  assert.ok(src.includes('#xam-art-panel.xam-art-collapsed .xam-art-body{display:none}'), '缺收起态藏主体 CSS');
  assert.ok(src.includes('#xam-art-panel.xam-art-collapsed{min-height:0;min-width:0;width:196px'), '收起态未解除 min-height/min-width 或未缩窄条');
});
t('切换逻辑：class 切换 + 文案/aria 同步 + 高度存恢复', () => {
  assert.ok(src.includes("panel.classList.toggle('xam-art-collapsed')"), '缺 class 切换');
  assert.ok(src.includes("collapsed ? t('展开') : t('收起')"), '文案未随状态切换');
  assert.ok(src.includes("setAttribute('aria-expanded', collapsed ? 'false' : 'true')"), 'aria-expanded 未同步');
  assert.ok(src.includes('artExpandedHeight = panel.style.height'), '收起未存 inline 高度');
});
t('点收起按钮不触发标题拖动', () => {
  assert.ok(src.includes("e.target.closest('#xam-art-toggle')"), '拖动未排除收起按钮');
});
t('i18n 收起/展开键 en/ja 齐全', () => {
  for (const f of ['src/i18n-en.json', 'src/i18n-ja.json']) {
    const d = JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
    assert.ok(d['收起'] && d['展开'], f + ' 缺收起/展开键');
  }
});

console.log(`\n结果：${pass} 通过, ${fail} 失败`);
process.exit(fail ? 1 : 0);
