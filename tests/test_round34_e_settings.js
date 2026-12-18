// 第三十四轮 E 区：设置/i18n/文档深度对比
// 出处：原版商店 0.1.26 core/store.js 落盘前逐字段 sanitize 口径 +
// 第三十一轮 settings strictNum 全串解析推广到 popup/options 数值控件；
// 其余为咱们既有非字符串不 String() 冒充口径与文案实际行为对齐。
const fs = require('fs'); const path = require('path'); const vm = require('vm');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); };

// popup/options 数值控件全串解析：1e6 不再 parseInt 洗成 1
const pop = read('src/popup.js'), opt = read('src/options.js');
ok(!pop.includes("parseInt($('#qHeatRise')") && pop.includes('heatNum'), 'popup heat 全串解析');
ok(!pop.includes('parseInt(e.target.value') && pop.includes('Math.round(rn)'), 'popup rankLimit 全串解析');
ok(pop.includes("String(v).trim() !== ''") && pop.includes('Math.round(n)'), 'popup rfNum 全串解析+取整+空回默认');
ok(!opt.includes('const n = parseInt(v, 10);') && opt.includes("trim() === '') return def"), 'options rfRead 全串解析+空回默认');

// options 错误文案与实际操作对齐：导出/清空/换仓门控不再报「导入失败」
ok((opt.match(/t\('导入失败：'\)/g) || []).length === 5, '导入失败只剩导入通道 5 处');
ok((opt.match(/t\('操作失败：'\)/g) || []).length === 3, '导出/清空/门控改操作失败（三语键已在词典）');

// options 导入归一（EXPORT 纯区切片）
const pure = opt.slice(opt.indexOf('/* EXPORT-PURE-START'), opt.indexOf('/* EXPORT-PURE-END'));
const ctx = { console, window: global, t: s => s };
ctx.globalThis = ctx; vm.createContext(ctx);
vm.runInContext(pure + '\nglobalThis.__p = { parseImport };', ctx);
const P = ctx.__p;
const imp = P.parseImport(JSON.stringify({
  _export: 'xam', _ver: 2,
  extra: { xam_reply_review_v1: { handledIds: [{ x: 1 }, 'abc', 123, null, true], repliedIds: [], unknownIds: [] } },
}));
ok(imp.extra.xam_reply_review_v1.handledIds.join() === 'abc,123',
  '导入巡检 id 对象/布尔不洗成 [object Object]/true');
for (const v of [true, '2', [], null, 3]) {
  let threw = false;
  try { P.parseImport(JSON.stringify({ _export: 'xam', _ver: v })); } catch (e) { threw = true; }
  ok(threw, '导入 _ver 非数字/过新拒绝: ' + JSON.stringify(v));
}
ok(!!P.parseImport(JSON.stringify({ _export: 'xam', _ver: 2 })), '导入 _ver=2 正常');

// background 归档 media 归一：alt 只认字符串，尺寸只认数字
const bg = read('src/background.js');
ok(bg.includes("alt: (typeof m.alt === 'string' ? m.alt : '')"), 'background alt 非字符串作废');
ok(bg.includes("typeof m.w === 'number'") && bg.includes("typeof m.dur === 'number'"),
  'background media 尺寸/时长只认数字');

// update-check opts 守卫
const uc = read('src/update-check-background.js');
ok(uc.includes("typeof o.now === 'number'"), 'update-check now 只认数字（null 不洗 0）');
ok(uc.includes('o.timeoutMs > 0'), 'update-check 负超时回默认');

// i18n 三语 _locales 齐平 + 描述 ≤132（Chrome 上限）
const locs = {};
for (const l of ['en', 'zh_CN', 'ja']) locs[l] = JSON.parse(read('_locales/' + l + '/messages.json'));
const keys = l => Object.keys(locs[l]).sort().join();
ok(keys('en') === keys('zh_CN') && keys('en') === keys('ja'), '_locales 三语键齐平');
for (const l of ['en', 'zh_CN', 'ja']) ok(locs[l].appDesc.message.length <= 132, l + ' appDesc ≤132');

// 文档口径：README 本页热点重复句去重；禁区口径保持
const readme = read('README.md');
ok((readme.match(/点任意一行滚动到该推文并画一条橙色连线/g) || []).length === 1, 'README 重复句去重');
for (const f of ['README.md', 'STORE.md', 'docs/privacy.html']) {
  const s = read(f);
  ok(s.includes('Grok 生图待 Stone 拍板、未移植'), f + ' Grok 生图口径保持待拍板未移植');
  ok(!/媒体备份(功能)?(已恢复|重新上线)/.test(s), f + ' 媒体备份不宣称恢复');
}

console.log(`round34_e: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
