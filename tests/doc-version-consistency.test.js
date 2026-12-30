'use strict';
/* v1.9.202 · 上下文审计 R4 落地：文档里的版本号/体积不得写死，必须与 manifest 一致。
 * 背景：listing-assets/SUBMISSION-CHECKLIST.md 曾长期写死 v1.9.127 与「30 个文件、369 KB」，
 * 升到 1.9.x 后全部失效（审计报告 01-inventory §5 / 03-ablation-report §5）。
 * 本测试把「文档版本号 == manifest.version」从文字约束转为机器强制，
 * 防止再靠人工记「改的时候别忘了改这里」。
 *
 * 规则：
 *  1. SUBMISSION-CHECKLIST.md 允许 {版本} 占位；若出现具体 x-helper-vX.Y.Z.zip，必须等于 manifest。
 *  2. SUBMISSION-CHECKLIST.md 不得再出现写死的包体积/文件数（如「30 个文件」「369 KB」）。
 *  3. LISTING.md 的包名版本由 release-sync.checkStore 守护（此处交叉验证一次）。
 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const R = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');

let pass = 0, fail = 0;
function t(name, fn) { try { fn(); console.log('  ✓ ' + name); pass++; } catch (e) { console.log('  ✗ ' + name + ' → ' + e.message); fail++; } }

const CHECKLIST = 'listing-assets/SUBMISSION-CHECKLIST.md';
const hasChecklist = fs.existsSync(path.join(ROOT, CHECKLIST));
if (!hasChecklist) console.log('  skip: listing-assets/ 未入仓，跳过 CHECKLIST 断言');
const manifest = JSON.parse(R('manifest.json'));
const V = manifest.version;

console.log('文档版本一致性（v1.9.202 R4 落地）');

t('CHECKLIST 里具体包名版本 == manifest.version', () => {
  if (!hasChecklist) { console.log('  skip: ' + CHECKLIST); return; }
  const text = R('listing-assets/SUBMISSION-CHECKLIST.md');
  const names = text.match(/x-helper-v(\d+\.\d+\.\d+)\.zip/g) || [];
  const bad = names.filter((n) => !n.includes('v' + V + '.zip'));
  assert.deepStrictEqual(bad, [], '包名版本漂移：' + bad.join(', '));
});

t('CHECKLIST 允许 {版本} 占位（不强制写死版本）', () => {
  if (!hasChecklist) { console.log('  skip: ' + CHECKLIST); return; }
  const text = R('listing-assets/SUBMISSION-CHECKLIST.md');
  // 至少应有一处占位或正确版本，二者其一即可；此断言防「全删成空」
  assert.ok(/\{版本\}/.test(text) || text.includes('v' + V + '.zip'), 'CHECKLIST 既无占位也无正确版本串');
});

t('CHECKLIST 不含写死的包体积/文件数', () => {
  if (!hasChecklist) { console.log('  skip: ' + CHECKLIST); return; }
  const text = R('listing-assets/SUBMISSION-CHECKLIST.md');
  const hits = text.match(/\d+\s*个文件|\d+\s*KB\b|\d+\s*MB\b/gi) || [];
  // 只允许描述性文字（如「文件数与体积以实际打包为准」），不允许具体数字
  assert.deepStrictEqual(hits, [], '残留写死体积/文件数：' + hits.join(', '));
});

t('LISTING.md 包名版本与 manifest 一致（交叉验证 checkStore）', () => {
  const rs = require(path.join(ROOT, 'tools', 'release-sync.js'));
  const err = rs.checkStore(R('LISTING.md'), V);
  assert.strictEqual(err, null, err || '');
});

/* 第二十轮 C 路：定版功能（动态速览六项/0.1.42/0.1.45）须在 README/STORE/
 * CHANGELOG 定版段同步出现，防文档落后于定版包；已删功能不得写成现行。
 * S5-02 相对定位：不写死定版版本号，CHANGELOG 段按标题顺序定位。 */
t('README/STORE 同步定版口径（六项设置/0.1.45 老帖新互动）', () => {
  for (const f of ['README.md', 'LISTING.md']) {
    const text = R(f);
    for (const kw of ['动态速览', '生效范围', '最低浏览量', '¥18/$3.9', 'AGPL-3.0-only']) {
      assert.ok(text.includes(kw), f + ' 缺口径词：' + kw);
    }
  }
});

t('CHANGELOG 首段为当前定版且不宣称隐私 6 项已修', () => {
  const text = R('CHANGELOG.md');
  const heads = [...text.matchAll(/^## v(\d+\.\d+\.\d+) —/gm)];
  assert.ok(heads.length >= 2, 'CHANGELOG 段标题不足');
  assert.strictEqual(heads[0][1], V, 'CHANGELOG 首段须为当前定版（manifest.version）');
  // 动态速览六项定版段按口径词相对定位（不写死其版本号），该段须标注隐私待放行
  const segIdx = heads.findIndex((h, i) => {
    const end = i + 1 < heads.length ? heads[i + 1].index : text.length;
    const seg = text.slice(h.index, end); return seg.includes('动态速览续进') || seg.includes('整合面板续进'); // 历史段标题保留旧名
  });
  assert.ok(segIdx >= 0, 'CHANGELOG 缺动态速览六项定版段');
  const segEnd = segIdx + 1 < heads.length ? heads[segIdx + 1].index : text.length;
  assert.ok(text.slice(heads[segIdx].index, segEnd).includes('待 Stone 放行'), '定版段须标注隐私 6 项待放行');
  assert.ok(!text.includes('未定版（试用中'), 'CHANGELOG 不得残留未定版段标题');
});

t('STORE 详细描述不把已删功能写成现行功能', () => {
  const text = R('LISTING.md');
  const desc = text.slice(text.indexOf('**详细描述**'), text.indexOf('## 二、'));
  for (const line of desc.split('\n')) {
    if (/XBTI|年度报告|发薪庆祝|loading-dance|分享得试用|媒体备份/.test(line)) {
      assert.ok(/已移除|已删|不跟|不恢复|移除/.test(line), '已删功能残留宣称：' + line.slice(0, 80));
    }
  }
});

console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
if (fail) process.exitCode = 1;
