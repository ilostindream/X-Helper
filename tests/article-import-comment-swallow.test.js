'use strict';
/* 回归：未闭合块注释吞函数定义（2026-12-29 导入 No.14 真机
 * 「blockDiag is not defined」）。article-import.js 原 921 行
 * 「/* v1.9.120：…新开的」块注释没有闭合，一直吞到下一个注释的
 * 星号斜杠，blockDiag / blockIsEmpty / fireInsertParagraph 三个
 * 函数定义全在注释里，运行时引用即 ReferenceError，导入在第一张
 * 图字幕保存后中断。旧版同位置同 bug（潜伏）。
 * 本测试：剥注释后三函数定义必须在场且 blockDiag 可真实执行；
 * 并全仓扫描 src/*.js，禁止「定义只在注释里、代码里却在调用」。 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); console.log('  ✓ ' + name); pass++; } catch (e) { console.log('  ✗ ' + name + ' → ' + e.message); fail++; } }
function ok(c, m) { if (!c) throw new Error(m || 'assert'); }

// 状态机剥离注释与字符串：code 保留代码（注释变空格），com 只留注释文本
function strip(src) {
  let code = '', com = '', i = 0, st = 'code', q = '';
  while (i < src.length) {
    const c = src[i], n = src[i + 1] || '';
    if (st === 'code') {
      if (c === '/' && n === '*') { st = 'block'; code += '  '; com += '  '; i += 2; continue; }
      if (c === '/' && n === '/') { st = 'line'; code += '  '; com += '  '; i += 2; continue; }
      if (c === '"' || c === "'" || c === '`') { st = 'str'; q = c; code += c; com += ' '; i++; continue; }
      code += c; com += ' '; i++; continue;
    }
    if (st === 'block') {
      if (c === '*' && n === '/') { st = 'code'; code += '  '; com += '  '; i += 2; continue; }
      code += (c === '\n' ? '\n' : ' '); com += c; i++; continue;
    }
    if (st === 'line') {
      if (c === '\n') { st = 'code'; code += '\n'; com += '\n'; i++; continue; }
      code += ' '; com += c; i++; continue;
    }
    // str
    code += c; com += ' ';
    if (c === '\\') { code += n; com += ' '; i += 2; continue; }
    if (c === q) st = 'code';
    i++;
  }
  return { code, com };
}

console.log('文章导入未闭合注释吞函数回归');

const art = fs.readFileSync(path.join(ROOT, 'src/article-import.js'), 'utf8');
const { code } = strip(art);
for (const name of ['blockDiag', 'blockIsEmpty', 'fireInsertParagraph']) {
  t(name + ' 定义在剥注释后的代码里（不在注释中）', () => {
    ok(new RegExp('(?:async\\s+)?function\\s+' + name + '\\s*\\(').test(code), name + ' 定义被注释吞掉');
  });
}
t('blockDiag 可真实执行（模拟注入后调用）', () => {
  const m = code.match(/function blockDiag\(blk\) \{[\s\S]*?\n  \}/);
  ok(m, '抽不到 blockDiag 函数体');
  const blockDiag = eval('(' + m[0] + ')');
  ok(blockDiag(null) === '无选区', 'null 分支');
  const fake = { tagName: 'P', isContentEditable: true, textContent: '你好 世界', querySelector: () => null };
  ok(blockDiag(fake).includes('<p>') && blockDiag(fake).includes('你好'), '正常块诊断: ' + blockDiag(fake));
});
t('article-import.js 整体语法可编译', () => { new Function(art); });

t('全仓 src/*.js 无「定义只在注释、代码在调用」', () => {
  const bad = [];
  for (const f of fs.readdirSync(path.join(ROOT, 'src')).filter((x) => x.endsWith('.js'))) {
    const src = fs.readFileSync(path.join(ROOT, 'src', f), 'utf8');
    const s = strip(src);
    const defs = new Set([...s.code.matchAll(/(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/g)].map((m) => m[1]));
    const cdef = new Set([...s.com.matchAll(/(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/g)].map((m) => m[1]));
    for (const name of cdef) {
      if (defs.has(name)) continue;
      const refs = (s.code.match(new RegExp('\\b' + name + '\\s*\\(', 'g')) || []).length;
      if (refs) bad.push(f + ':' + name + '×' + refs);
    }
  }
  ok(!bad.length, '被注释吞掉仍被调用: ' + bad.join(', '));
});

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
