/* v1.9.68 修订 3 —— 日文语言识别回归
 *
 * BUG（用户反馈）：点时间线推文「🌐 译」后提示「原文看起来已是简体中文，无需翻译」，
 * 日文推文完全不翻译。根因是 looksTarget() 的 zh 分支只查汉字 \u3400-\u9fff，
 * 而日文汉字与中文汉字共用 CJK 统一表意文字区间，于是整条日文被当成中文早退。
 * 同文件的 detectLang() 本来就能靠假名正确返回 'ja'，两套启发式没打通。
 *
 * 修法：语言特征收成 RE_KANA / RE_HANGUL / RE_HAN 一份真源，
 * looksTarget 的 zh / ja / ko 分支统一复用 detectLang；en 分支保留保守判定
 * （detectLang 会把法/德/西等归为 en，复用反而会误判「已是英文」）。
 *
 * 本测试把两份 translate.js 的「语言判断」区块切进 vm 真执行，断言的是行为，
 * 不是源码字符串 —— 避免「改了源码却没修好」或「只修了桌面忘了手机」。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const desktopSrc = read('src/translate.js');
const mobileSrc = read('mobile-ai/src/translate.js');

const queue = [];
let pass = 0, fail = 0, running = false;
function t(name, fn) { queue.push([name, fn]); if (!running) { running = true; runQueue(); } }
function runQueue() {
  if (!queue.length) {
    console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
    if (fail) process.exitCode = 1;
    return;
  }
  const [name, fn] = queue.shift();
  Promise.resolve().then(() => fn()).then(() => {
    pass++; console.log('  ✓ ' + name); runQueue();
  }, (e) => {
    fail++; console.log('  ✗ ' + name + '\n      ' + e.message); runQueue();
  });
}

/* 切出「语言判断」区块（含 hasOnlyLatn），在 vm 里真跑并导出函数 */
function loadLang(src, label) {
  const a = src.indexOf('/* ---------- 语言判断');
  const b = src.indexOf('/* ---------- 引擎 1', a);
  assert.ok(a >= 0 && b > a, label + ' 找不到语言判断区块');
  const ctx = { console };
  vm.createContext(ctx);
  vm.runInContext(
    src.slice(a, b) + '\nthis.__L = { detectLang: detectLang, looksTarget: looksTarget };',
    ctx, { filename: label }
  );
  assert.strictEqual(typeof ctx.__L.detectLang, 'function', label + ' 未导出 detectLang');
  assert.strictEqual(typeof ctx.__L.looksTarget, 'function', label + ' 未导出 looksTarget');
  return ctx.__L;
}

const targets = [
  ['桌面 translate.js', loadLang(desktopSrc, 'desktop/translate.js'), desktopSrc],
  ['手机 translate.js', loadLang(mobileSrc, 'mobile/translate.js'), mobileSrc]
];

/* 用户反馈截图里的原文：Muse AI 招待码日文推文（含大量汉字 + 假名） */
const JP_TWEET =
  '🎁 Muse AI 招待コードを探している方、ぜひこの投稿をチェック！\n' +
  '使わずに残っているコードがあれば、ぜひコメント欄でシェアしてください！\n' +
  'これからMuse AIを試してみたい方にとって、きっと嬉しいチャンスになるはずです✨\n' +
  'コードを譲りたい方も、受け取りたい方も大歓迎！\n' +
  '1つからでも気軽に参加してください🙌\n' +
  'みんなで情報を共有して、Muse AIの輪を広げていきましょう！🚀👏\n' +
  '#MuseAI #Muse #AI #招待コード #生成AI #AIツール';

const ZH_TWEET = '今天天气真好，这个 AI 工具的邀请码很好用 #MuseAI';
const KO_TEXT = '안녕하세요 반갑습니다 오래간만이에요';

/* ---------- ① 核心回归：日文不能再被判成「已是中文」 ---------- */

targets.forEach(([label, L]) => {
  t(label + '：整条日文推文识别为 ja', () => {
    assert.strictEqual(L.detectLang(JP_TWEET), 'ja');
  });

  t(label + '：默认目标 zh-Hans 下日文不再触发「无需翻译」早退（BUG 主断言）', () => {
    assert.strictEqual(L.looksTarget(JP_TWEET, 'zh-Hans'), false,
      '日文含汉字不等于中文，必须进入翻译流程');
  });

  t(label + '：日文对全部非日文目标都不早退', () => {
    ['zh-Hans', 'zh-Hant', 'en', 'ko'].forEach((lang) => {
      assert.strictEqual(L.looksTarget(JP_TWEET, lang), false, '目标 ' + lang + ' 被误拦');
    });
  });

  t(label + '：目标本身是 ja 时，日文仍合理早退', () => {
    assert.strictEqual(L.looksTarget(JP_TWEET, 'ja'), true);
  });

  t(label + '：短日文 / 片假名 / 半角片假名 / 叠字均识别为 ja', () => {
    ['ありがとう', '招待コード', 'ｺｰﾄﾞ', '人々', '時々'].forEach((s) => {
      assert.strictEqual(L.detectLang(s), 'ja', s + ' 未识别为日文');
      assert.strictEqual(L.looksTarget(s, 'zh-Hans'), false, s + ' 被误判中文');
    });
  });
});

/* ---------- ② 中文回归：不能误伤原有「已是中文」早退 ---------- */

targets.forEach(([label, L]) => {
  t(label + '：中文识别为 zh，默认目标下正常早退', () => {
    assert.strictEqual(L.detectLang(ZH_TWEET), 'zh');
    assert.strictEqual(L.looksTarget(ZH_TWEET, 'zh-Hans'), true,
      '中文推文仍应跳过翻译（缓存作废链路依赖这条早退）');
    assert.strictEqual(L.looksTarget('这是一条纯中文推文', 'zh-Hant'), true);
  });

  t(label + '：中文夹英文品牌名仍算中文（hasOnlyLatn 宽松语义不变）', () => {
    assert.strictEqual(L.looksTarget('Muse AI 的邀请码真好用', 'zh-Hans'), true);
    assert.strictEqual(L.looksTarget('这是一条中文推文', 'en'), false);
  });

  t(label + '：纯英文 / 空串判定不变', () => {
    assert.strictEqual(L.detectLang('Hello world, this is a tweet'), 'en');
    assert.strictEqual(L.looksTarget('Hello world', 'en'), true);
    assert.strictEqual(L.looksTarget('Hello world', 'zh-Hans'), false);
    assert.strictEqual(L.looksTarget('', 'zh-Hans'), false);
    assert.strictEqual(L.looksTarget('AI Muse Code ABCDEFG', 'zh-Hans'), false);
  });

  t(label + '：韩文不被误判中文', () => {
    assert.strictEqual(L.detectLang(KO_TEXT), 'ko');
    assert.strictEqual(L.looksTarget(KO_TEXT, 'zh-Hans'), false);
    assert.strictEqual(L.looksTarget(KO_TEXT, 'ko'), true);
  });

  t(label + '：俄文 / 阿拉伯文等非汉字语言不被误判中文', () => {
    assert.strictEqual(L.looksTarget('Привет мир', 'zh-Hans'), false);
    assert.strictEqual(L.looksTarget('مرحبا بالعالم', 'zh-Hans'), false);
  });
});

/* ---------- ③ 链路完整性：两份文件都改了，且早退链路没被拆掉 ---------- */

targets.forEach(([label, , src]) => {
  t(label + '：语言判定统一走 detectLang 真源', () => {
    assert.ok(src.indexOf("return detectLang(t) === 'zh' && !hasOnlyLatn(t);") >= 0,
      'zh 分支未复用 detectLang');
    assert.ok(src.indexOf("if (lang === 'ja') return detectLang(t) === 'ja';") >= 0);
    assert.ok(src.indexOf("if (lang === 'ko') return detectLang(t) === 'ko';") >= 0);
    assert.ok(src.indexOf('\\u3040-\\u30ff') >= 0, '缺日文假名特征（RE_* 死常量已删 r9，detectLang 内联正则）');
  });

  t(label + '：旧的错误写法（只查汉字）已移除', () => {
    assert.ok(src.indexOf("if (lang.indexOf('zh') === 0) return /[") < 0,
      '仍残留「有汉字就算中文」的旧判定');
  });

  t(label + '：doTranslate 的早退与缓存作废链路仍完整', () => {
    assert.ok(src.indexOf('if (looksTarget(text, target))') >= 0, '早退判断丢了');
    assert.ok(src.indexOf('cacheInvalidate(key);') >= 0, '早退未清陈旧缓存');
    assert.ok(src.indexOf("showNote(wrap, t('原文看起来已是')") >= 0 || src.indexOf("showNote(wrap, '原文看起来已是'") >= 0, '提示文案丢了');
  });
});
