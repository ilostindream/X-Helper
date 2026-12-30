'use strict';
/* gapfill22：文档与实现一致性机械守卫。
 * 背景：README/STORE/privacy 曾落后实现多轮——巡检 mentions、对标拉取、
 * 热点/收益主动同步未披露，「绝不自动发送/默认全部本地」与代码矛盾，
 * GEN 生成段（功能目录/设置分组/文件树）长期未刷新。
 * 本测试把三组网络口径、过期表述黑名单、GEN 段新鲜度、manifest
 * 最低版本/注入段数与文档对齐全部转为机器强制。 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const R = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); console.log('  ✓ ' + name); pass++; } catch (e) { console.log('  ✗ ' + name + ' → ' + e.message); fail++; } }

const readme = R('README.md');
const store = R('LISTING.md');
const privacy = R('docs/privacy.html');
const manifest = JSON.parse(R('manifest.json'));
const docs = [['README', readme], ['STORE', store], ['privacy', privacy]];

console.log('文档一致性 gapfill22');

t('三组网络口径三处齐全（默认开/手动/默认关）', () => {
  for (const [name, text] of docs) {
    for (const kw of ['默认开启、可关闭', '手动触发', '默认关闭']) {
      assert.ok(text.includes(kw), name + ' 缺口径组：' + kw);
    }
  }
});

t('主动请求链三处点名（mentions/对标/热点/收益/文章图）', () => {
  for (const [name, text] of docs) {
    for (const kw of ['All+Mentions', '对标', 'HomeTimeline', 'contentPageQuery', '文章导入']) {
      assert.ok(text.includes(kw), name + ' 未披露：' + kw);
    }
  }
});

t('发送与会话口径如实（批量发送需点击、ct0 仅内存）', () => {
  for (const [name, text] of docs) {
    assert.ok(text.includes('随机间隔 2.5–4.5 秒'), name + ' 缺批量发送间隔口径');
    assert.ok(text.includes('ct0'), name + ' 缺 ct0 会话口径');
  }
});

t('过期绝对表述清零', () => {
  const stale = ['巫师小猫', '飞行时叠加扫把', '绝不自动发送', '默认全部本地',
    '除这八类外', 'fetch` 用于八类', 'hkhelp.pages.dev', 'minimum_chrome_version: 111'];
  for (const [name, text] of docs) {
    for (const kw of stale) assert.ok(!text.includes(kw), name + ' 残留过期表述：' + kw);
  }
  const appDesc = JSON.parse(R('_locales/zh_CN/messages.json')).appDesc.message;
  assert.ok(!appDesc.includes('默认全部本地'), 'manifest description 残留默认全部本地');
  assert.ok(appDesc.length <= 132, 'manifest description 超 132 字：' + appDesc.length);
});

t('最低版本与注入段数与 manifest 一致', () => {
  assert.strictEqual(manifest.minimum_chrome_version, '112');
  assert.strictEqual(manifest.minimum_edge_version, '112');
  assert.ok(store.includes('minimum_chrome_version: 112'), 'STORE 最低版本未更新');
  assert.ok(store.includes('minimum_edge_version: 112'), 'STORE 缺 Edge 最低版本');
  const seg = manifest.content_scripts.length;
  const segCn = ['零','一','二','三','四','五','六'][seg] || String(seg);
  assert.ok(store.includes('content_scripts`（' + segCn + '段') || store.includes('content_scripts`（' + seg + '段'), 'STORE 注入段数与 manifest 不符：' + seg);
  assert.ok(store.includes('web_accessible_resources'), 'STORE 缺 web_accessible_resources 理由');
});

t('README GEN 生成段新鲜（features/settings/tree 与生成器输出一致）', () => {
  const gen = require(path.join(ROOT, 'tools', 'generate-readme-sections.js'));
  for (const [marker, out] of [['features', gen.genFeatures()], ['settings', gen.genSettings()], ['tree', gen.genTree()]]) {
    assert.ok(readme.includes(out), 'README GEN:' + marker + ' 已过期，跑 node tools/generate-readme-sections.js');
  }
});

t('GEN:tree 不含本地独有文件（防本地过、克隆挂连坑）', () => {
  const gen = require(path.join(ROOT, 'tools', 'generate-readme-sections.js'));
  const tree = gen.genTree();
  // 本地独有文件即使存在于本地目录，也不得进 tree/README：
  // 仓库克隆没有它，生成结果必然与 README 对不上。
  for (const rel of gen.LOCAL_ONLY) {
    const base = rel.split('/').pop();
    assert.ok(!tree.includes(base), 'genTree 混入本地独有文件：' + rel);
    assert.ok(!readme.includes('  ' + base), 'README GEN:tree 混入本地独有文件：' + rel);
  }
  assert.ok(!/\.zip/.test(tree), 'genTree 混入 *.zip（.gitignore 不入仓）');
  const fileLines = tree.split('\n').filter((l) => /^  [^ ].*[^/]$/.test(l)).map((l) => l.slice(2));
  assert.strictEqual(new Set(fileLines).size, fileLines.length, 'genTree 出现重复文件行');
  // 排序须为码点序而非 localeCompare（跨机器 locale/ICU 漂移曾是嫌疑项）
  const genSrc = R('tools/generate-readme-sections.js');
  assert.ok(!genSrc.includes('.localeCompare('), 'genTree 排序不得用 localeCompare');
});

t('功能清单含工作台/对标/会员定价', () => {
  for (const [name, text] of [['README', readme], ['STORE', store]]) {
    for (const kw of ['工作台', '对标', '¥18', '¥45', '¥128']) {
      assert.ok(text.includes(kw), name + ' 功能清单缺：' + kw);
    }
  }
});

t('隐私生效日期已随实质变更更新', () => {
  assert.ok(privacy.includes('生效日期：2026-12-24'), 'privacy 生效日期未更新');
  assert.ok(store.includes('生效日期：2026-12-24'), 'STORE 内嵌隐私生效日期与 privacy 同步');
  assert.ok(!store.includes('生效日期：2026-12-15'), 'STORE 无旧日期残留');
});

console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
if (fail) process.exitCode = 1;
