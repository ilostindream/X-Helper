/* v1.9.148 账号备注修复回归
 * 根因：备注只挂推文 article 且排在自动徽标之后（名字行拥挤被 overflow 裁掉），
 * 主页头部/UserCell 不渲染；旧导入的 '@Handle'/纯字符串备注与小写 {t,c} 查表对不上。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; } else { fail++; console.log('  ✗ ' + m); } };

const content = read('src/content.js');
const options = read('src/options.js');
const manifest = JSON.parse(read('manifest.json'));
ok(/^\d+\.\d+\.\d+$/.test(manifest.version), 'manifest 版本格式');

// normalizeNotes 行为：抽函数实测
const seg = content.slice(content.indexOf('function normalizeNotes'), content.indexOf('let metaSaveTimer'));
const normalizeNotes = eval('(' + seg.replace('function normalizeNotes', 'function') + ')');
const norm = normalizeNotes({
  '@ChainePic': { t: '大胡子', c: '#7b61ff' },
  alice: '量化大佬',
  BOB: { text: '旧格式', c: 'red' },
  empty: { t: '  ' },
  junk: 42,
});
ok(norm.chainepic && norm.chainepic.t === '大胡子' && norm.chainepic.c === '#7b61ff', '@大小写键归一到小写 chainepic');
ok(norm.alice && norm.alice.t === '量化大佬', '纯字符串旧值归一为 {t,c}');
ok(norm.bob && norm.bob.t === '旧格式' && norm.bob.c === '#1d9bf0', 'text 字段与非法颜色兜底');
ok(!norm.empty && !norm.junk, '空/垃圾条目丢弃');
ok(Object.keys(normalizeNotes(null)).length === 0, 'null 输入返回空对象');

// 加载与变更都走归一
ok(content.includes('notes: normalizeNotes(nv.notes)'), 'storage onChanged 归一备注');
ok(content.includes('notes: normalizeNotes(m && m.notes)'), '首屏加载归一备注');
ok(options.includes('metaNotes = normalizeNotes(m.notes)'), '设置页加载归一备注');

// 渲染优先级与宿主覆盖
const noteSeg = content.slice(content.indexOf('function noteMarker'), content.indexOf('// ② 流速勋章'));
ok(noteSeg.includes("un.querySelector('.xam-badge, .xam-rel, .xamfl-badge')") && noteSeg.includes('insertBefore(el, firstBadge)'),
  '备注插到自动徽标之前，不被名字行裁掉');
ok(noteSeg.includes('[data-testid="UserName"]'), '主页头部 UserName 宿主');
ok(content.includes('function decorateNoteHosts()') && content.includes('[data-testid="UserCell"]'),
  '主页/UserCell 备注渲染 decorateNoteHosts');
ok(content.includes('decorateNoteHosts();'), 'scan 调用 decorateNoteHosts');
ok(!content.includes("if (!un) continue;\n          badge"), 'User-Name 缺失不再整条跳过扫描');
ok(noteSeg.includes('el.dataset.xamOwned'), '备注带 owned 标记防观察器自激');

console.log('v1.9.148 账号备注: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
