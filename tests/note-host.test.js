/* v1.9.165 账号备注宿主修复：禁止备注被挂到整页/右栏大容器。 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');
const content = read('src/content.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; } else { fail++; console.log('  ✗ ' + m); } };

const start = content.indexOf('function hexA(');
const end = content.indexOf('// ② 流速勋章', start);
const seg = content.slice(start, end);
const inserted = [];
const link = {
  nextSibling: { name: 'handle-next' },
  getAttribute: () => '/chainepic',
  parentElement: { insertBefore: (el, ref) => inserted.push({ el, ref }) },
  appendChild: (el) => inserted.push({ el, ref: null }),
  closest: () => { throw new Error('不应上溯到大型 dir 容器'); }
};
const art = {
  matches: () => false,
  querySelector: (s) => s === '.xam-note' ? null : null,
  querySelectorAll: (s) => s === 'a[href^="/"]' ? [link] : []
};
const ctx = {
  S: { showNotes: true },
  meta: { notes: { chainepic: { t: '大胡子', c: '#7b61ff' } } },
  document: { createElement: () => ({ style: {}, dataset: {}, setAttribute() {}, className: '' }) },
  t: (s) => s,
  handleFromHref: (h) => h.replace(/^\/+/, '').split('/')[0]
};
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(seg + '\nthis.noteMarker = noteMarker;', ctx);
ctx.noteMarker(art, '@ChainePic');
ok(inserted.length === 1 && inserted[0].ref === link.nextSibling, '备注只紧贴 handle 链接插入，不挂到大型 dir 容器');
ok(inserted[0] && inserted[0].el.textContent === '📝 大胡子', '备注内容与颜色账号匹配');
ok(inserted[0] && inserted[0].el.style.cssText.includes('height:16px'), '备注固定高度，避免被网格/弹性容器拉成大片色块');
ok(!content.includes("links[i].closest('[dir=\"ltr\"]')"), '不再使用可能选中整页容器的 closest 宿主');
ok(content.includes("un.closest('[data-testid=\"primaryColumn\"]') && seg"), '无链接 UserName 只在主页主列内按当前账号补备注');
ok(content.includes("if (un.closest('article')) return;"), '推文内名字仍由推文扫描处理，避免重复装饰');

console.log('v1.9.165 账号备注宿主: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
