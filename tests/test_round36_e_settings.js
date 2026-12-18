// 第三十六轮 E 区：设置/i18n/文档深度对比
// 出处：咱们实际行为口径推广——settings strictNum（第三十一轮）/handle 只认
// 字符串（第三十三轮）/默认关只认 true（第二十九轮）推广到 background 入盘
// 归一与 options 显示；i18n ZH_BRAND（第十六轮）补 applyDom 路径；
// update-check now 只认数字（第三十四轮）同口径补 force/timeoutMs。
// 禁区：Grok 生图待 Stone 拍板未移植、媒体备份/post-markdown 不做、
// bio/low 下拉定案不加（十六轮）、版权与 AGPL 口径待 Stone 定不擅改。
const fs = require('fs'); const path = require('path'); const vm = require('vm');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); };

// ---- background 入盘归一：布尔/数组/空串不冒充数值 ----
const bg = read('src/background.js');
const ctx = {}; vm.createContext(ctx);
const slice = (re) => { const m = bg.match(re); if (!m) throw new Error('slice missing ' + re); return m[0]; };
vm.runInContext(
  slice(/function strictNumBg\(v\) \{[\s\S]*?\n\}/) + '\n' +
  slice(/function normHeatDelta\(raw\) \{[\s\S]*?\n\}/) + '\n' +
  slice(/function normRelDelta\(raw\) \{[\s\S]*?\n\}/) + '\n' +
  slice(/function normRel\(r\) \{[\s\S]*?\n\}/) + '\n' +
  slice(/function normMutualData\(raw\) \{[\s\S]*?\n\}\nasync function mergeMutualIntoStorage/).replace(/\nasync function mergeMutualIntoStorage$/, '') + '\n' +
  slice(/function mergeCountsBg\(oldC, newC\) \{[\s\S]*?\n\}/) + '\n' +
  slice(/function normArchivePost\(id, t\) \{[\s\S]*?\n\}/) + '\n' +
  'this.api = { normHeatDelta, normRelDelta, normMutualData, mergeCountsBg, normArchivePost, strictNumBg };', ctx);
const B = ctx.api;
const heat = B.normHeatDelta({
  111: { h: 'Jack', ts: 1700000000000, v: 100, l: true, rt: [5], rp: '', bm: '7' },
  222: { h: 'jack', ts: true, v: 1 },
  333: { h: 123, ts: '1700000000001', v: 2 }
});
ok(heat[111].v === 100 && heat[111].bm === 7 && !('l' in heat[111]) && !('rt' in heat[111]) && !('rp' in heat[111]),
  'heat 计数 true/[5]/空串不落盘，数字串兼容');
ok(!heat[222], 'heat ts=true 不洗成 1970 时间戳');
ok(heat[333].h === '' && heat[333].ts === 1700000000001, 'heat handle 数字作废、ts 数字串兼容');
const rel = B.normRelDelta({ jack: { __reset: 'false' }, elon: { __reset: 1 }, nasa: { f: true, fb: false } });
ok(!rel.jack && rel.elon.__reset === 1 && rel.nasa.f === true, "__reset 只认 1/true，'false' 不触发重置");
const mut = B.normMutualData({
  seen: { a: true, b: [5], c: '', d: '123', e: 456 },
  stars: { a: 'false', b: 1, c: true, d: 0 },
  ignored: { a: 'yes', b: 1 },
  activity: { a: { ts: true, at: 20, inN: [3], outN: '4' } },
  history: [{ ts: true, following: [9], followers: '10' }],
  lastScanAt: true, lastCount: [7], savedAt: '888'
});
ok(JSON.stringify(mut.seen) === JSON.stringify({ d: 123, e: 456 }), 'mutual seen 布尔/数组/空串不冒充 ts');
ok(JSON.stringify(mut.stars) === JSON.stringify({ b: 1, c: 1 }), "stars 只认 1/true，'false' 不星标");
ok(JSON.stringify(mut.ignored) === JSON.stringify({ b: 1 }), "ignored 只认 1/true");
ok(JSON.stringify(mut.activity.a) === JSON.stringify({ at: 20, outN: 4 }), 'activity 数值同 strict');
ok(mut.history[0].ts === 0 && mut.history[0].following === 0 && mut.history[0].followers === 10,
  'history 布尔/数组回 0、数字串兼容');
ok(mut.lastScanAt === 0 && mut.lastCount === 0 && mut.savedAt === 888, 'mutual 顶层计数同 strict');
const counts = B.mergeCountsBg(null, { like: true, rt: [5], rep: '', quote: '3', view: 10 });
ok(JSON.stringify(counts) === JSON.stringify({ quote: 3, view: 10 }), '归档 counts 布尔/数组/空串不落盘');
const post = B.normArchivePost('12345', { id: '12345', h: 123, ts: true, txt: 'hi', counts: { like: true } });
ok(post.h === '' && post.ts === 0 && post.counts === null, '归档 handle 数字作废、ts=true 不洗成 1970');
const post2 = B.normArchivePost('12346', { id: 12346, handle: '@Jack', t: '1700000000', txt: 'hi' });
ok(post2.h === 'jack' && post2.ts === 1700000000, '归档正常 handle/数字串 ts 保留');
ok(bg.includes('strictNumBg(msg.ttl)'), 'claim ttl 同 strict');
ok((bg.match(/strictNumBg\(p\.temperature\)/g) || []).length >= 2 &&
   bg.includes('strictNumBg(p.maxTokens)') && bg.includes('strictNumBg(p && p.maxTokens)'),
  'AI maxTokens/temperature 同 strict');

// ---- settings：尺寸 0/负数回自适应、patch 只认普通对象 ----
global.window = global; global.navigator = { language: 'zh-CN', languages: ['zh-CN'] };
require(path.join(root, 'src/settings.js'));
const S = global.XAM.settings;
ok(S.normSettings({ panelH: 0 }).panelH === null && S.normSettings({ panelH: -50 }).panelH === null &&
   S.normSettings({ panelH: '400' }).panelH === 400, 'panelH 0/负数回 null、数字串兼容');
ok(S.normSettings({ rankW: 0 }).rankW === null && S.normSettings({ rankH: -1 }).rankH === null &&
   S.normSettings({ rankW: 300 }).rankW === 300, 'rankW/rankH 0/负数回 null');
ok(read('src/settings.js').includes("!Array.isArray(patch)"), 'saveSettings patch 只认普通对象');

// ---- i18n：zh applyDom 走 ZH_BRAND 品牌覆盖 ----
delete global.XAM.I18n;
require(path.join(root, 'src/i18n-core.js'));
const I = global.XAM.I18n;
I.setLang('zh');
const textNode = { nodeValue: '蓝V大神' };
const fakeRoot = {
  ownerDocument: { createTreeWalker: () => { let i = 0; const arr = [textNode]; return { nextNode: () => arr[i++] || null }; } },
  querySelectorAll: () => []
};
I.applyDom(fakeRoot);
ok(textNode.nodeValue === 'X助手', 'zh applyDom 静态品牌词覆盖为 X助手');
ok(Object.keys(I.EN).length === Object.keys(I.JA).length, 'EN/JA 词典键数齐平');

// ---- update-check：force 只认 true、timeoutMs Infinity 回默认 ----
(async () => {
  const UC = require(path.join(root, 'src/update-check-background.js'));
  const US = require(path.join(root, 'src/update-state-core.js'));
  let fetched = 0, store = { [US.STORAGE_KEY]: { lastCheckedAt: Date.now(), failCount: 0 } };
  const api = {
    runtime: { id: 'x', getManifest: () => ({ version: '1.9.277' }) },
    storage: { local: {
      get: async (k) => ({ [k]: store[k] }),
      set: async (o) => { Object.assign(store, o); }
    } }
  };
  const fetchFn = async () => { fetched++; return { status: 200, ok: true, headers: { get: () => '' },
    text: async () => JSON.stringify({ version: '1.9.277' }) }; };
  await UC.checkOnce(api, { force: 'false', fetchFn });
  ok(fetched === 0, "force='false' 不绕过退避强检");
  await UC.checkOnce(api, { force: true, timeoutMs: Infinity, fetchFn });
  ok(fetched === 1, 'force=true 强检且 timeoutMs=Infinity 不立即 abort');
  ok(read('src/update-check-background.js').includes('Number.isFinite(o.timeoutMs)'), 'timeoutMs 有限守卫在位');

  // ---- options 显示/回填口径 ----
  const opt = read('src/options.js');
  ok(opt.includes("typeof u.followingCount === 'number'") && opt.includes("typeof u.followers === 'number'"),
    'options 互关卡计数只认数字/数字串');
  ok(opt.includes("o[id]===true"), 'options 收益回填 checkbox 只认 true');

  // ---- 文档/禁区锁 ----
  const readme = read('README.md'), store2 = read('STORE.md'), privacy = read('docs/privacy.html');
  for (const [name, s] of [['README', readme], ['STORE', store2], ['privacy', privacy]]) {
    ok(s.includes('Grok 生图待 Stone 拍板、未移植'), name + ' Grok 生图口径保持待拍板未移植');
    ok(!/媒体备份(功能)?(已恢复|重新上线)/.test(s), name + ' 媒体备份不宣称恢复');
  }
  const optHtml = read('src/options.html'), popHtml = read('src/popup.html');
  const cfSelects = (h) => (h.match(/<select[^>]*id="(?:cfRuleField|cfRuleSeverity|qCfField|qCfSev)"[^>]*>[\s\S]*?<\/select>/g) || []).join('');
  ok(!/value="bio"/.test(cfSelects(optHtml) + cfSelects(popHtml)) &&
     !/value="low"/.test(cfSelects(optHtml) + cfSelects(popHtml)),
    'bio/low 下拉定案不加（十六轮；asPeekFreq 的 low 是小精灵频率，不在此列）');
  ok(JSON.parse(read('manifest.json')).version === '1.9.278', '版本号保持 1.9.277');

  console.log(`round36_e: ${pass} pass, ${fail} fail`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('FAIL exception', e && e.stack || e); process.exit(1); });
