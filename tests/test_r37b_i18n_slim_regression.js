'use strict';
/* 第三十七轮 B 路：瘦身专项回归守卫。
 * 背景：HEAD 0b9db2a 删孤儿 i18n 词条 678 个（en/ja 4789→4111）+ mood 两图原图。
 * 本轮探针实证（删键逐个反查源码精确串/HTML 实体/空白折叠、动态模板与
 * concat 生成段、options/popup/workbench 界面、错误/空态、标签表 t(变量)、
 * L/L3 内联三语）未发现真实缺失；本测试把探针面固化为守卫，防后续瘦身
 * 误删仍在用的键、或新增文案漏登记三语：
 *  1) en/ja 键集全等；空译文/en 同文只许既有白名单（量词/提示词标记）；
 *  2) 全 src 的 t()/tt() 字面量键（含三元分支内字面量）⊆ en/ja 词典
 *     （既有覆盖审计只扫 options/popup/mutual；payout-history 的 t 是
 *     本地三参 (zh,en,ja) 内联函数，不查词典，跳过）；
 *  3) t() 禁模板字符串/拼接生成键（动态拼接键词典查不到，须用碎片键
 *     或 L3；payout 本地三参 t 除外）；
 *  4) i18n-core STATUS_FRAGMENTS（inject 状态串碎片重译）⊆ 词典；
 *  5) t(变量) 标签表值 ⊆ 词典：LANE/SRC/GLOBAL_CAT/GLOBAL_SORT/
 *     COL_LABELS/GROUP_NAMES/TABS/TZ_ALIASES(label+region)/ASK_SUGGESTIONS；
 *  6) L3 恒三参、L 恒两/三参；空英文只许量词碎片（zh 长 ≤3）；
 *  7) options/popup 静态 HTML 的 alt/data-notice-label/<title> 与
 *     placeholder 实体（&#10; 解码为 \n 后精确命中词典键）；
 *  8) mood 海报内嵌图：shock/flex 两份 data URI 为有效 128×128 PNG，
 *     icons/mood-*.png 原图与 WAR 引用均已删净（只留内嵌单份）。
 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const EN = JSON.parse(read('src/i18n-en.json'));
const JA = JSON.parse(read('src/i18n-ja.json'));
const CJK = /[\u4e00-\u9fff]/;
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' → ' + (e && e.message)); }
}
function walkJs(dir) {
  const out = [];
  for (const name of fs.readdirSync(dir).sort()) {
    const p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) out.push(...walkJs(p));
    else if (name.endsWith('.js')) out.push(p);
  }
  return out;
}
const SRC_JS = walkJs(path.join(ROOT, 'src'));
// 平衡括号切出 name(...) 的实参原文（字符串/模板感知）
function callBodies(src, name) {
  const out = [];
  const re = new RegExp('(?<![\\w$.])' + name + '\\s*\\(', 'g');
  let m;
  while ((m = re.exec(src))) {
    let i = m.index + m[0].length, depth = 1, inS = null, esc = false;
    const start = i;
    while (i < src.length && depth > 0) {
      const c = src[i];
      if (inS) {
        if (esc) esc = false;
        else if (c === '\\') esc = true;
        else if (c === inS) inS = null;
      } else {
        if (c === "'" || c === '"' || c === '`') inS = c;
        else if (c === '(' || c === '[' || c === '{') depth++;
        else if (c === ')' || c === ']' || c === '}') depth--;
      }
      i++;
    }
    out.push(src.slice(start, i - 1));
  }
  return out;
}
function topArgs(s) {
  const args = [];
  let depth = 0, inS = null, esc = false, cur = '';
  for (const c of s) {
    if (inS) {
      cur += c;
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === inS) inS = null;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') { inS = c; cur += c; continue; }
    if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') depth--;
    if (c === ',' && depth === 0) { args.push(cur); cur = ''; }
    else cur += c;
  }
  if (cur.trim()) args.push(cur);
  return args;
}
const LIT_RE = /'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/g;
function litValue(lit) {
  // 只处理探针需要的转义（\' \" \\ \n \t），其余原样
  return lit.slice(1, -1).replace(/\\'/g, "'").replace(/\\"/g, '"')
    .replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\\\/g, '\\');
}
function assertInDicts(values, what) {
  const uniq = [...new Set(values.filter((v) => CJK.test(v)))];
  assert.ok(uniq.length > 0, what + ' 扫描为空');
  assert.deepStrictEqual(uniq.filter((v) => !(v in EN)), [], what + ' 缺 en 键');
  assert.deepStrictEqual(uniq.filter((v) => !(v in JA)), [], what + ' 缺 ja 键');
  return uniq.length;
}

t('en/ja 键集全等且词条数未再异常缩水', () => {
  assert.deepStrictEqual(Object.keys(EN).filter((k) => !(k in JA)), []);
  assert.deepStrictEqual(Object.keys(JA).filter((k) => !(k in EN)), []);
  assert.ok(Object.keys(EN).length >= 4111, 'en 词条数 ' + Object.keys(EN).length + ' < 瘦身后 4111');
});

t('空译文/en 同文只许既有白名单（量词碎片/提示词标记）', () => {
  const emptyEn = Object.keys(EN).filter((k) => !String(EN[k]).trim());
  const emptyJa = Object.keys(JA).filter((k) => !String(JA[k]).trim());
  assert.deepStrictEqual(emptyEn.sort(), [' 个', ' 个 ', ' 人', ' 张', ' 条', '位', '月'].sort(), 'en 新增空译文: ' + emptyEn.join('/'));
  assert.deepStrictEqual(emptyJa.sort(), ['有 ', '第 '].sort(), 'ja 新增空译文: ' + emptyJa.join('/'));
  const sameEn = Object.keys(EN).filter((k) => EN[k] === k && CJK.test(k));
  assert.deepStrictEqual(sameEn.sort(),
    ['【备选 A】', '【备选 B】', '【优化版】', '【说话风格·最高优先级】', '【诊断】'].sort(),
    'en 新增同文未译: ' + sameEn.join('/'));
});

t('全 src t()/tt() 字面量键（含三元分支）⊆ en/ja 词典', () => {
  let total = 0;
  const missing = [];
  for (const file of SRC_JS) {
    const rel = path.relative(ROOT, file);
    if (rel === 'src/payout-history.js') continue; // 本地三参 t(zh,en,ja)，不查词典
    if (rel === 'src/i18n-core.js' || rel === 'src/i18n-sw.js') continue;
    const src = fs.readFileSync(file, 'utf8');
    for (const name of ['t', 'tt']) {
      for (const body of callBodies(src, name)) {
        for (const m of body.matchAll(LIT_RE)) {
          if (m[0].includes('${')) continue;
          const v = litValue(m[0]);
          if (!CJK.test(v)) continue;
          total++;
          if (!(v in EN) || !(v in JA)) missing.push(rel + ': ' + v.slice(0, 40));
        }
      }
    }
  }
  assert.ok(total > 3000, 't() 字面量扫描过少: ' + total);
  assert.deepStrictEqual([...new Set(missing)], [], 't() 键缺词典');
});

t('t() 禁模板/拼接生成键（payout 本地三参 t 除外）', () => {
  const bad = [];
  for (const file of SRC_JS) {
    const rel = path.relative(ROOT, file);
    if (rel === 'src/payout-history.js') continue;
    const src = fs.readFileSync(file, 'utf8');
    if (/(?<![\w$.])t\(\s*`/.test(src)) bad.push(rel + ' t(`…`)');
    if (/(?<![\w$.])t\(\s*'[^']*'\s*\+/.test(src)) bad.push(rel + " t('…'+…)");
    if (/(?<![\w$.])t\(\s*"[^"]*"\s*\+/.test(src)) bad.push(rel + ' t("…"+…)');
  }
  assert.deepStrictEqual(bad, [], '动态生成键词典查不到，改碎片键或 L3');
});

t('STATUS_FRAGMENTS 碎片 ⊆ en/ja 词典', () => {
  const core = read('src/i18n-core.js');
  const m = core.match(/STATUS_FRAGMENTS = \[([\s\S]*?)\];/);
  assert.ok(m, '未找到 STATUS_FRAGMENTS');
  const frags = JSON.parse('[' + m[1] + ']');
  assert.ok(frags.length >= 71, '碎片数异常: ' + frags.length);
  assertInDicts(frags, 'STATUS_FRAGMENTS');
});

function tableLiterals(file, startRe, endRe) {
  const src = read(file);
  const m = src.match(startRe);
  assert.ok(m, file + ' 未找到 ' + startRe);
  const rest = src.slice(m.index);
  const e = rest.match(endRe);
  const block = e ? rest.slice(0, e.index + e[0].length) : rest.slice(0, 3000);
  return [...block.matchAll(/'((?:\\.|[^'\\])*)'/g)].map((x) => x[1]);
}
t('t(变量) 标签表值 ⊆ en/ja 词典（x-rank/popup/options/workbench-core）', () => {
  assertInDicts(tableLiterals('src/x-rank.js', /var LANE_LABEL/, /\};/), 'LANE_LABEL');
  assertInDicts(tableLiterals('src/x-rank.js', /var SRC_LABEL/, /\};/), 'SRC_LABEL');
  assertInDicts(tableLiterals('src/x-rank-parse.js', /var GLOBAL_CAT_LABEL/, /\};/), 'GLOBAL_CAT_LABEL');
  assertInDicts(tableLiterals('src/x-rank-parse.js', /var GLOBAL_SORT_LABEL/, /\};/), 'GLOBAL_SORT_LABEL');
  assertInDicts(tableLiterals('src/popup.js', /const COL_LABELS/, /\};/), 'COL_LABELS');
  assertInDicts(tableLiterals('src/options.js', /const TABS =/, /\};/), 'TABS');
  const groupLine = read('src/options.js').split('\n').find((l) => l.includes('const GROUP_NAMES'));
  assert.ok(groupLine, '未找到 GROUP_NAMES');
  assertInDicts([...groupLine.split('//')[0].matchAll(/'([^']*)'/g)].map((x) => x[1]), 'GROUP_NAMES');
  const C = require(path.join(ROOT, 'src/workbench-core.js'));
  assertInDicts(C.TZ_ALIASES.flatMap((r) => [r[1], r[4]]), 'TZ_ALIASES label+region');
  assertInDicts(C.ASK_SUGGESTIONS.map((g) => g.label), 'ASK_SUGGESTIONS label');
});

t('L3 恒三参、L 恒两/三参，空英文只许量词碎片', () => {
  let l3 = 0, l = 0;
  const bad = [];
  for (const file of SRC_JS) {
    const rel = path.relative(ROOT, file);
    const src = fs.readFileSync(file, 'utf8');
    for (const body of callBodies(src, 'L3')) {
      if (/^\s*(zh|en|ja)\b[\s\S]*=>/.test(body)) continue; // 定义处
      const a = topArgs(body);
      l3++;
      if (a.length !== 3) bad.push(rel + ' L3 参数数 ' + a.length + ': ' + body.slice(0, 60));
      else if (/^\s*(''|""|``)\s*$/.test(a[1]) && litValue(a[0].trim()).length > 3) {
        bad.push(rel + ' L3 英文为空且非量词: ' + body.slice(0, 60));
      }
    }
    for (const body of callBodies(src, 'L')) {
      if (/^\s*(zh|en|ja)\b[\s\S]*=>/.test(body)) continue;
      const a = topArgs(body);
      if (a.length === 0) continue; // 注释里的 L()
      l++;
      if (a.length < 2 || a.length > 3) bad.push(rel + ' L 参数数 ' + a.length + ': ' + body.slice(0, 60));
      else if (/^\s*(''|""|``)\s*$/.test(a[1]) && /^['"`]/.test(a[0].trim()) && litValue(a[0].trim()).length > 3) {
        bad.push(rel + ' L 英文为空且非量词: ' + body.slice(0, 60));
      }
    }
  }
  assert.ok(l3 > 900 && l > 500, 'L3/L 扫描过少: ' + l3 + '/' + l);
  assert.deepStrictEqual(bad, [], 'L/L3 三语参数不完整');
});

t('options/popup 静态 HTML：title/alt/data-notice-label/placeholder 实体键 ⊆ 词典', () => {
  const decode = (s) => s.replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n))
    .replace(/&#x([0-9a-fA-F]+);/g, (m, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&nbsp;/g, ' ').replace(/&middot;/g, '·')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
  for (const f of ['src/options.html', 'src/popup.html']) {
    const h = read(f).replace(/<!--[\s\S]*?-->/g, '');
    const vals = [];
    for (const m of h.matchAll(/<title>([^<]*)<\/title>/gi)) vals.push(decode(m[1]).trim());
    for (const m of h.matchAll(/(?:placeholder|title|aria-label|alt|data-xam-tip|data-xam-tt|data-xam-tt-note|data-notice-label)="([^"]*)"/g)) {
      // applyDom 口径：先精确（trim）命中，含 &#10; 的多行 placeholder 键带真实 \n
      vals.push(decode(m[1]).trim());
    }
    const cjk = vals.filter((v) => CJK.test(v));
    assert.ok(cjk.length > 10, f + ' 属性扫描过少: ' + cjk.length);
    const missing = [...new Set(cjk.filter((v) => !(v in EN) || !(v in JA)))];
    assert.deepStrictEqual(missing, [], f + ' 属性文案缺词典');
  }
});

t('mood 海报内嵌图可用且原图/WAR 引用删净', () => {
  const poster = read('src/share-poster.js');
  const uris = [...poster.matchAll(/data:image\/png;base64,([A-Za-z0-9+/=]+)/g)];
  assert.strictEqual(uris.length, 2, 'MOOD_ICONS 应恰两份内嵌图: ' + uris.length);
  for (const u of uris) {
    const buf = Buffer.from(u[1], 'base64');
    assert.ok(buf.length > 10000, '内嵌图过小: ' + buf.length);
    assert.deepStrictEqual([...buf.slice(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'PNG 签名');
    assert.strictEqual(buf.readUInt32BE(16), 128, 'PNG 宽');
    assert.strictEqual(buf.readUInt32BE(20), 128, 'PNG 高');
  }
  assert.ok(/shock:\s*'data:image\/png/.test(poster) && /flex:\s*'data:image\/png/.test(poster), 'shock/flex 均内嵌');
  assert.ok(!fs.existsSync(path.join(ROOT, 'icons/mood-shock.png')), 'mood-shock 原图已删');
  assert.ok(!fs.existsSync(path.join(ROOT, 'icons/mood-flex.png')), 'mood-flex 原图已删');
  assert.ok(!read('manifest.json').includes('mood-'), 'manifest/WAR 无 mood 引用');
  assert.ok(!/['"]icons\/mood/.test(poster), '海报无 icons/mood 文件引用（只留内嵌）');
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
