// 第二十九轮 E 区：设置/i18n/文档/background 全量扫
// 出处：原版商店 0.1.26 core/benchmarks.js normalizeHandle(49-55)、
// background.js grok-text/grok-cancel sender 校验；其余为咱们既有口径收口。
const fs = require('fs'); const path = require('path'); const vm = require('vm');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); };

global.window = global; require(path.join(root, 'src/settings.js'));
const { DEFAULTS, normSettings: norm } = global.XAM.settings;

// selfHandle：照原版 normalizeHandle，非法整串作废不洗假 handle
ok(norm({ selfHandle: 'elon@musk' }).selfHandle === '', 'selfHandle 内部 @ 作废');
ok(norm({ selfHandle: 'x.com/jack' }).selfHandle === '', 'selfHandle 无协议域名不洗成 xcom');
ok(norm({ selfHandle: 'jack smith' }).selfHandle === '', 'selfHandle 空格作废');
ok(norm({ selfHandle: '@Jack' }).selfHandle === 'jack', 'selfHandle @+大小写');
ok(norm({ selfHandle: 'https://x.com/@jack' }).selfHandle === 'jack', 'selfHandle 主页 URL');
ok(norm({ selfHandle: 'https://mobile.twitter.com/jack?x=1' }).selfHandle === 'jack', 'selfHandle mobile URL');
ok(norm({ selfHandle: 'a'.repeat(16) }).selfHandle === '', 'selfHandle 超 15 位作废不截断');
ok(read('src/options.js').includes('非法整串作废，同原版 normalizeHandle'), 'options 回填注释同口径');

// 默认关布尔只认 true：导入字符串 'false' 不得开启（含敏感内容 bkNsfw）
for (const k of Object.keys(DEFAULTS).filter(k => DEFAULTS[k] === false))
  ok(norm({ [k]: 'false' })[k] === false, '默认关 ' + k + " 'false' 不开启");
for (const k of ['badgeShowRt', 'badgeShowFans', 'hideAds', 'bkNsfw', 'debug'])
  ok(norm({ [k]: true })[k] === true && norm({ [k]: 1 })[k] === false, k + ' 只认布尔 true');

// _rev 封顶取整：乐观锁 _rev+1 恒可推进
ok(norm({ _rev: 1e18 })._rev === 2147483647, '_rev 超大封顶');
ok(norm({ _rev: -5 })._rev === 0 && norm({ _rev: 2.7 })._rev === 2, '_rev 负/小数归一');
ok(norm({})._rev === undefined, '无 _rev 不虚构');

// norm 幂等（脏值全字段轮转）
const junk = {}; const vals = ['x', 0, 1, -1, 1e18, NaN, Infinity, null, {}, [], true, false, 'false'];
Object.keys(DEFAULTS).forEach((k, i) => { junk[k] = vals[i % vals.length]; });
ok(JSON.stringify(norm(junk)) === JSON.stringify(norm(norm(junk))), 'norm 脏值幂等');

// background：AI 两处 fetch 显式不带 Cookie + 回包封顶（同 bridge/pro/xrank 口径）
const bg = read('src/background.js');
ok((bg.match(/credentials: 'omit', (redirect: 'error', )?referrerPolicy: 'no-referrer'/g) || []).length >= 4, 'AI fetch omit/no-referrer'); // 0.1.30 第六轮 bridge/pro 两处插入 redirect:'error'
ok(bg.includes("fetch(base + '/models'") && bg.includes("credentials: 'omit', referrerPolicy: 'no-referrer', signal: ctl.signal"), 'testLLM omit');
ok(bg.includes('err.body = raw.slice(0, 8192)'), 'AI 错误体封顶');
ok(bg.includes(')).slice(0, 2000000)'), 'AI 非流式回包封顶 2M');
ok(bg.includes('parser.result().text.length > 1000000') && bg.includes('await reader.cancel()'), 'AI 流式文本封顶 1M 并取消读流');
// 门禁回归（28 轮口径不回退）
ok(bg.includes("msg.type === 'xam_ai_test' && (isXSender(sender) || isOptionsSender(sender))"), 'ai_test 双发送方');
ok(bg.includes("port.name !== 'xam_ai_stream' || !isXSender(port.sender)"), 'ai_stream 限 X 页');

// i18n 三语：EN/JA 键集完全一致、无空译（量词空译为既定）、占位符不丢
const ctx = { window: {}, console }; ctx.globalThis = ctx.window; vm.createContext(ctx);
require('./helpers/i18n.js').loadInto(ctx);
const { EN, JA } = ctx.window.XAM.I18n;
ok(Object.keys(EN).length === Object.keys(JA).length &&
   Object.keys(EN).every(k => k in JA), 'EN/JA 键集一致 ' + Object.keys(EN).length);
const ph = s => ((s.match(/\{[^}]+\}|%[sd]/g) || []).sort().join(','));
for (const [n, D] of [['EN', EN], ['JA', JA]])
  ok(Object.keys(D).every(k => ph(k) === ph(D[k])), n + ' 占位符不丢');
// options/popup 静态文本与 t() 字面量全有译文（实体解码后口径）
for (const f of ['src/options.js', 'src/popup.js', 'src/background.js']) {
  const lits = new Set();
  for (const m of read(f).matchAll(/\bt\('((?:[^'\\]|\\.)*)'\)/g)) {
    try { lits.add(JSON.parse('"' + m[1].replace(/"/g, '\\"') + '"')); } catch (e) {}
  }
  ok([...lits].filter(s => /[\u4e00-\u9fff]/.test(s) && !(s in EN)).length === 0, f + ' t() 全有 EN 译文');
}

// html 结构：id 不重复、label for 有目标；bio/low 下拉不加（16 轮定案）
for (const f of ['src/options.html', 'src/popup.html']) {
  const h = read(f);
  const ids = [...h.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
  ok(new Set(ids).size === ids.length, f + ' id 不重复');
  ok([...h.matchAll(/<label[^>]* for="([^"]+)"/g)].every(m => ids.includes(m[1])), f + ' label for 有目标');
  const cf = h.slice(h.indexOf('cfRuleField') >= 0 ? h.indexOf('cfRuleField') : h.indexOf('qCfField'));
  const seg = cf.slice(0, cf.indexOf('</select>', cf.indexOf('</select>') + 1));
  ok(!seg.includes('value="bio"') && !seg.includes('value="low"'), f + ' 内容屏蔽无 bio/low 下拉');
}

// manifest/文档口径：权限与 STORE 逐条说明对得上、content_scripts 四段（round11 去重）
const man = JSON.parse(read('manifest.json'));
ok(man.version === '1.9.283', '不升版');
ok(man.content_scripts.length === 6 && man.content_scripts[1].js.length === 33 && man.content_scripts[2].js.length === 35, 'manifest 六段/33+35 文件同 STORE（第十九轮 A resurface 两件入 end；r23d 作者主页洞察 +1）');
const store = read('STORE.md');
for (const p of man.permissions) ok(store.includes('`' + p + '`'), 'STORE 权限说明含 ' + p);
for (const hst of man.host_permissions) ok(store.includes(hst.replace('https://', '').replace('/*', '')), 'STORE host 说明含 ' + hst);
for (const f of ['README.md', 'STORE.md', 'docs/privacy.html']) {
  const t = read(f);
  ok(t.includes('服务端尚未上线') || t.includes('服务端未上线'), f + ' Pro 服务端未上线');
  ok(!t.includes('媒体备份') || /媒体备份已移除|媒体备份摘除/.test(t), f + ' 媒体备份不宣称现行');
}
ok(read('README.md').includes('仅文本对话') || store.includes('仅文本对话，不提供 Grok 生图'), 'Grok 生图未移植口径（待拍板）');
// monetization 33 项 id 唯一、层级计数与 README 生成段一致
const mon = require(path.join(root, 'src/monetization-config.js'));
ok(mon.FEATURES.length === 33 && new Set(mon.FEATURES.map(x => x.id)).size === 33, 'monetization 33 项唯一');
ok(mon.countByTier('free') + mon.countByTier('limited') + mon.countByTier("pro") === 33, 'monetization 层级计数');

console.log(`round29_e_settings: ${pass} pass ${fail} fail`);
process.exit(fail ? 1 : 0);
