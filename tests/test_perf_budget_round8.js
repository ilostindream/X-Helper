'use strict';
/* 第八轮 B 路：性能预算（2026-12-22）。
 * 量化（Node 模拟，满配上限数据，修复前→后 ms/call）：
 *   buildRadar 500 池 35.7→4.9（重复渲染）/ 冷 21→17.6（300 池）
 *   studioRank 满配 79.4→5.3（重复）/ 冷 29.5
 *   normalizeLibrary 满配 30.3→2.7；learningWeek 33.0→3.4
 *   proofTerms 3000 帖 16.8→0.3（重复）
 * 根因：graphemes/tokenizeWords 逐次 new Intl.Segmenter（构造
 * 0.01-0.03ms/次，热点页单次 render 逾 2000 次分词）+ 草稿条目
 * 逐条全量 graphemes 分词只为封顶 8000/24000。
 * 修复：Segmenter 单例（同 ai-sprite-core 先例）、capGraphemes
 * 长度短路、tokenizeWords 有界备忘（≤640 字、1024 条 FIFO、副本
 * 返回）、firstGrapheme 只取首簇、备注列表 DocumentFragment 批量
 * 挂载、备注/学习记录行 content-visibility（同 .xwb-row 口径）。
 * 本测试以构造计数+行为等价锁定，不用墙钟阈值（防 CI 抖动误报）。 */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

/* ---- Segmenter 构造计数：热路径调用再多也只建单例 ---- */
{
  let constructions = 0;
  const RealSegmenter = Intl.Segmenter;
  class CountingSegmenter extends RealSegmenter {
    constructor(...args) { super(...args); constructions++; }
  }
  const sb = { console, Intl: Object.assign(Object.create(Intl), { Segmenter: CountingSegmenter }) };
  sb.globalThis = sb; sb.window = sb;
  vm.createContext(sb);
  vm.runInContext(read('src/workbench-core.js'), sb);
  const C = sb.XAM.WorkbenchCore;
  const txt = '人工智能工具实测分享，效率提升三倍的真实经验与踩坑记录，附完整步骤。';
  for (let i = 0; i < 500; i++) {
    C.tokenizeWords(txt + i);
    C.graphemes(txt + i);
    C.firstGrapheme(txt + i);
    C.truncateText(txt + i, 160);
  }
  ok(constructions <= 2, 'grapheme+word Segmenter 各只建一次，实际 ' + constructions);
  ok(C.firstGrapheme('👨‍👩‍👧‍👦家庭') === '👨‍👩‍👧‍👦', 'firstGrapheme ZWJ 整簇');
  ok(C.firstGrapheme('') === '' && C.firstGrapheme(null) === '', 'firstGrapheme 空值');
}

/* ---- tokenizeWords 备忘：同文恒定、副本防污染、长文不备忘仍正确 ---- */
{
  const C = require(path.join(ROOT, 'src/workbench-core.js'));
  const txt = '人工智能工具实测分享，效率提升三倍的真实经验与踩坑记录。';
  const a = C.tokenizeWords(txt);
  a.push('污染词');
  ok(!C.tokenizeWords(txt).includes('污染词'), '备忘命中返回副本，调用方改数组不污染');
  assert.deepStrictEqual(C.tokenizeWords(txt), C.tokenizeWords(txt)); n++;
  const long = '人工智能'.repeat(300); // 1200 字 > 640 不进备忘
  ok(Array.isArray(C.tokenizeWords(long)), '超长文本不备忘照常分词');
  ok(C.tokenizeWords(null).length === 0 && C.tokenizeWords(undefined).length === 0, '非字符串入参不抛错');
}

/* ---- capGraphemes 短路等价：封顶结果与全量分词口径一致 ---- */
{
  const C = require(path.join(ROOT, 'src/workbench-core.js'));
  const now = Date.now();
  // 草稿超 8000 字素须截断、未超原样（emoji 多码元不误截）
  const over = C.libraryAdd(null, 'draft', { id: 'x1', title: 't', text: '草'.repeat(9000) }, now);
  ok(over.truncated === true && [...over.entry.text].length === 8000, '草稿超限截 8000 字素');
  const emoji = C.libraryAdd(null, 'draft', { id: 'x2', title: 't', text: '😀'.repeat(5000) }, now);
  ok(emoji.truncated === false && emoji.entry.text === '😀'.repeat(5000), 'emoji 5000 字素（10000 码元）不误判超限');
  const lib = {
    draft: Array.from({ length: 200 }, (_, i) => ({ id: 'd' + i, title: '草稿' + i, text: '人工智能工具实测分享。'.repeat(50), at: now - i * 1000 })),
    topic: [], work: [], signals: [],
  };
  const out = C.normalizeLibrary(lib, 'me');
  ok(out.draft.length === 200 && out.draft[0].text === lib.draft[0].text, 'normalizeLibrary 满配草稿原文不走样');
  ok(C.truncateText('短文本', 160) === '短文本', 'truncateText 短路原样');
  ok(C.truncateText('草'.repeat(200), 160) === '草'.repeat(160) + '…', 'truncateText 超长截断加省略号');
}

/* ---- 静态锁：单例/备忘/短路/批量挂载/content-visibility 不回退 ---- */
{
  const wc = read('src/workbench-core.js');
  ok((wc.match(/new Intl\.Segmenter/g) || []).length === 3, 'workbench-core Segmenter 构造只剩单例三处（字素/zh 分词/ja 分词，第三十一轮 A 日文分词）');
  ok(wc.includes('const tokenMemo = new Map();') && wc.includes('tokenMemo.size >= 1024'), 'tokenizeWords 备忘有界 1024');
  ok(wc.includes('function capGraphemes(s, cap)') && wc.includes('if (str.length <= cap) return str;'), 'capGraphemes 长度短路');
  ok(!wc.includes('graphemes(raw).slice(0, cap)'), 'cleanLibText 不再逐条全量分词封顶');
  const tc = read('src/text-core.js');
  ok((tc.match(/new Intl\.Segmenter/g) || []).length === 1, 'text-core Segmenter 单例');
  const sp = read('src/share-poster.js');
  ok((sp.match(/new Intl\.Segmenter/g) || []).length === 1, 'share-poster Segmenter 单例');
  const opt = read('src/options.js');
  ok(opt.includes('document.createDocumentFragment ? document.createDocumentFragment() : null') &&
    opt.includes('if (frag) box.appendChild(frag);'),
    '备注列表 DocumentFragment 批量挂载（上限 5000 条，无 fragment 宿主回退直挂）');
  ok(!opt.includes('box.appendChild(item);'), '备注列表无逐行 appendChild 进活 DOM');
  ok(read('src/options.css').includes('.note-item {') &&
    /content-visibility: auto; contain-intrinsic-size: auto 34px;/.test(read('src/options.css')),
    '备注行 content-visibility');
  ok(read('src/workbench.css').includes('.xwb-learn-row{display:flex;gap:8px;padding:3px 0;content-visibility:auto'),
    '学习记录行 content-visibility（上限 500 行）');
}

/* ---- 长列表上限口径不回退（预算表依据） ---- */
{
  const wc = read('src/workbench.js');
  ok(wc.includes('items = items.slice(0, 15);'), '热点列表渲染封顶 15');
  ok(read('src/store/follower-insights/index.js').includes('.slice(0,300)'), '粉丝洞察名单封顶 300');
  ok(read('src/pro/post-deep-read/index.js').includes('const HISTORY_PAGE = 20;'), '深度解读历史分页 20');
  ok(read('src/options.js').includes('const PAGE_SIZE = 50;'), '互关列表分页 50');
  ok(read('src/benchmarks-core.js').includes('MAX_BENCHMARKS = 100'), '对标名单封顶 100');
}

console.log('perf_budget_round8: ' + n + ' assertions ok');
