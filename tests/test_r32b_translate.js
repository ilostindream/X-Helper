/* 第三十二轮 B：推文内联翻译链路深挖（桌面 src/translate.js + 手机 mobile-ai/src/translate.js）
 * 探针实证的问题：
 *  1) 缓存哈希的是点击时 innerText 原样，扫描拿 textContent 比对——多行
 *     推文 <br> 在 textContent 里无换行、NBSP/首尾空白不同，哈希必不等，
 *     缓存译文永远不能自动回显（点一下才命中）。改全文去空白哈希，
 *     旧记录走 normSrc 前 400 字兼容；400 字后编辑新记录可检出。
 *  2) detectLang「出现一个字符就定性」：英文长推带一句谢谢/ありがとう/
 *     감사합니다 被判 zh/ja/ko（目标 ja 早退不译、目标 zh 内置引擎
 *     源=目标报错）；无重音法/德/西文被 looksTarget(en) 误判已是英文。
 *     改文字占比 + 拉丁停用词强信号。
 *  3) AI 译文预算封死 1200 token，长帖译文截断半句还入缓存。放宽到
 *     后台同封顶 4096，短文本公式不变。
 *  4) target='constructor' 等原型键冒充语言（LANG_NAME[target] 为真值）。
 * 跑法：node tests/test_r32b_translate.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const FILES = ['src/translate.js', 'mobile-ai/src/translate.js'];

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + '\n      ' + e.message); }
}

function mkCacheApi(file) {
  const src = read(file);
  const a = src.indexOf('const CACHE_KEY');
  const b = src.indexOf('/* ---------- DOM 读取', a);
  assert.ok(a >= 0 && b > a, file + ' 缓存切片定位失败');
  let hidden = 0;
  const ctx = {
    console,
    setTimeout: () => 0,
    clearTimeout: () => {},
    chrome: {
      runtime: {},
      storage: {
        local: { get: (keys, cb) => cb({}), set: (o, cb) => { if (cb) cb(); } },
        onChanged: { addListener: () => {} }
      }
    },
    hideBody: () => { hidden++; }
  };
  vm.createContext(ctx);
  vm.runInContext(src.slice(a, b) +
    '\nthis.__api = { memCache, cachePut, cacheHit, reconcileWrap, normSrc, srcHash, srcMatches' +
    (file.indexOf('mobile') < 0 ? ', engineFp, CACHE_VER' : '') + ' };', ctx);
  return { api: ctx.__api, hidden: () => hidden, desktop: file.indexOf('mobile') < 0 };
}

function mkLang(file) {
  const src = read(file);
  const a = src.indexOf('const RE_KANA');
  const b = src.indexOf('/* ---------- 引擎 1', a);
  assert.ok(a >= 0 && b > a, file + ' 语言切片定位失败');
  const ctx = { console };
  vm.createContext(ctx);
  vm.runInContext(src.slice(a, b) + '\nthis.__L = { detectLang, looksTarget, latinLang };', ctx);
  return ctx.__L;
}

// 旧版原样哈希（第三十二轮 B 之前桌面端写法），造存量缓存记录
function oldHash(text) {
  let h = 5381; const s = String(text || '');
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36) + ':' + s.length;
}

for (const f of FILES) {
  const tag = f.indexOf('mobile') >= 0 ? '手机端' : '桌面端';
  const E = mkCacheApi(f);
  const A = E.api;
  const rec = (text, dst) => E.desktop
    ? { ver: A.CACHE_VER, fp: A.engineFp(), hash: A.srcHash(text), src: text.slice(0, 400), dst, by: 'AI', ts: 1 }
    : { hash: A.srcHash(text), src: text.slice(0, 400), dst, by: 'AI', ts: 1 };

  t(tag + '：多行推文缓存扫描自动回显（textContent 无换行也命中）', () => {
    const inner = 'First line here\nSecond line with @someone\nThird line';
    const cheap = 'First line hereSecond line with @someoneThird line';
    A.cachePut('1|zh-Hans', rec(inner, '译文'));
    assert.ok(A.cacheHit('1|zh-Hans', cheap, false), '扫描廉价文本应命中');
    assert.ok(A.cacheHit('1|zh-Hans', inner, true), '点击精确文本应命中');
  });

  t(tag + '：NBSP/首尾空白差异不误判失效', () => {
    A.cachePut('2|zh-Hans', rec('Hello\u00a0world this is a test', 'x'));
    assert.ok(A.cacheHit('2|zh-Hans', 'Hello world this is a test ', false));
  });

  t(tag + '：存量旧记录（旧哈希/无哈希）仍可自动回显，不强制重译', () => {
    const inner = 'Old line one\nOld line two';
    const legacy = E.desktop
      ? { ver: A.CACHE_VER, fp: A.engineFp(), hash: oldHash(inner), src: inner, dst: '旧译文', ts: 1 }
      : { src: inner, dst: '旧译文', ts: 1 };
    A.cachePut('3|zh-Hans', legacy);
    assert.ok(A.cacheHit('3|zh-Hans', 'Old line oneOld line two', false), '旧记录扫描应命中');
  });

  t(tag + '：400 字之后编辑被检出（点击失效 + 已显示译文收起）', () => {
    const long = 'A'.repeat(500);
    const edited = 'A'.repeat(450) + 'B'.repeat(50);
    A.cachePut('4|zh-Hans', rec(long, '长译文'));
    const wrap = {
      getAttribute: () => '4',
      querySelector: () => ({ style: { display: '' } })
    };
    A.reconcileWrap(wrap, long);
    assert.strictEqual(E.hidden(), 0, '未编辑不误收起');
    A.reconcileWrap(wrap, edited);
    assert.strictEqual(E.hidden(), 1, '400 字后编辑必须收起旧译文');
    assert.strictEqual(A.cacheHit('4|zh-Hans', edited, true), null, '点击不得命中已编辑原文的旧译文');
    assert.ok(!A.memCache.has('4|zh-Hans'), 'strict 失效删缓存');
  });

  t(tag + '：原文真变（换词）扫描不回显', () => {
    A.cachePut('5|zh-Hans', rec('Hello world today', 'x'));
    assert.strictEqual(A.cacheHit('5|zh-Hans', 'Hello world tomorrow', false), null);
    assert.ok(A.memCache.has('5|zh-Hans'), '扫描不误删');
  });

  const L = mkLang(f);
  t(tag + '：英文长推带一句中/日/韩问候不再被夺判定', () => {
    const base = 'This is a really great update, thank you everyone for all the support and feedback ';
    assert.strictEqual(L.detectLang(base + '谢谢'), 'en');
    assert.strictEqual(L.detectLang(base + 'ありがとう'), 'en');
    assert.strictEqual(L.detectLang(base + '감사합니다'), 'en');
    assert.strictEqual(L.looksTarget(base + 'ありがとう', 'ja'), false, '目标 ja 不得早退');
  });

  t(tag + '：真中/日/韩文本判定不回归', () => {
    assert.strictEqual(L.detectLang('今天天气真好，这个 AI 工具的邀请码很好用 #MuseAI'), 'zh');
    assert.strictEqual(L.looksTarget('Muse AI 的邀请码真好用', 'zh-Hans'), true);
    assert.strictEqual(L.detectLang('ありがとう'), 'ja');
    assert.strictEqual(L.detectLang('招待コード'), 'ja');
    assert.strictEqual(L.detectLang('人々'), 'ja');
    assert.strictEqual(L.detectLang('時々'), 'ja');
    assert.strictEqual(L.detectLang('東京は今日も暑いですね'), 'ja');
    assert.strictEqual(L.detectLang('안녕하세요 반갑습니다 오래간만이에요'), 'ko');
    assert.strictEqual(L.detectLang('สวัสดีชาวโลก วันนี้เป็นอย่างไรบ้าง'), 'th');
    // 中文引用一句日文仍是中文
    assert.strictEqual(L.detectLang('这是一条中文推文，引用了一句日文：ありがとうございます，然后继续用中文说很多很多话，真的说了很多话'), 'zh');
  });

  t(tag + '：无重音法/德/西/葡/意文不再误判已是英文', () => {
    const cases = [
      ['fr', 'Bonjour tout le monde, merci beaucoup pour votre soutien et vos messages'],
      ['de', 'Guten Morgen zusammen, vielen Dank fuer eure Unterstuetzung und Nachrichten'],
      ['es', 'Hola a todos, muchas gracias por vuestro apoyo y por los mensajes de hoy'],
      ['pt', 'Obrigado a todos pelo apoio, muito obrigado por todas as mensagens de hoje'],
      ['it', 'Grazie a tutti per il vostro sostegno, grazie mille per tutti i messaggi']
    ];
    for (const [lang, s] of cases) {
      assert.strictEqual(L.detectLang(s), lang, s);
      assert.strictEqual(L.looksTarget(s, 'en'), false, lang + ' 不得早退');
    }
    assert.strictEqual(L.detectLang('Hello world, this is a tweet about the new update and what it means for you'), 'en');
    assert.strictEqual(L.looksTarget('Hello world', 'en'), true);
    // 英文夹一句外文问候不误判
    assert.strictEqual(L.detectLang('Thank you so much everyone, merci beaucoup and gracias for all the support today'), 'en');
  });

  t(tag + '：AI 预算上限放宽到 4096 且无 1200 封顶残留', () => {
    const src = read(f);
    assert.ok(src.indexOf('Math.min(4096, Math.max(192,') >= 0, 'translateAI 预算未放宽');
    assert.ok(src.indexOf('Math.min(1200') < 0, '仍有 1200 封顶');
  });

  t(tag + '：target 白名单直列，原型键不冒充语言', () => {
    const src = read(f);
    assert.ok(src.indexOf("['zh-Hans', 'zh-Hant', 'en', 'ja', 'ko'].indexOf(target) >= 0") >= 0);
    if (!E.desktop) assert.ok(src.indexOf('hasOwnProperty.call(LANG_NAME, v.trTarget)') >= 0, '手机设置归一未防原型键');
  });
}

console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
if (fail) process.exitCode = 1;
