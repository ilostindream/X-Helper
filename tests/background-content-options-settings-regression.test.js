// 第二十八轮 E 区：设置/i18n/文档 + 第27轮残差候选核实落地
const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)); };

// 三语商店描述：键一致、≤132、en/ja 与 zh 口径对齐（主要存本机，非绝对本地）
const locs = {};
for (const l of ['zh_CN', 'en', 'ja']) locs[l] = JSON.parse(read('_locales/' + l + '/messages.json'));
for (const l of ['zh_CN', 'en', 'ja']) {
  ok(Object.keys(locs[l]).sort().join() === 'actionTitle,appDesc,appName,appShortName', l + ' 四键');
  ok(locs[l].appDesc.message.length <= 132, l + ' appDesc ≤132');
}
// 第三十一轮 E：EN 描述改 some sync on by default，补同步可关闭与 zh/ja 同口径
ok(locs.en.appDesc.message.includes('follow markers') && locs.en.appDesc.message.includes('intel cards')
  && locs.en.appDesc.message.includes('some sync on by default') && !locs.en.appDesc.message.includes('Data stays local'),
  'en appDesc 补互关/情报卡+主要存本机');
ok(locs.ja.appDesc.message.includes('AI XBot') && locs.ja.appDesc.message.includes('既定でオン'),
  'ja appDesc 补小推+联网同步可关');

// background 门禁：按调用链（ai_test 双发送方，不限 options）
const bg = read('src/background.js');
ok(bg.includes('function isOptionsSender(sender)') && bg.includes('function isXSender(sender)'), '门禁 helper');
ok(bg.includes("msg.type === 'xam_ai_test' && (isXSender(sender) || isOptionsSender(sender))"), 'ai_test 设置页或 X 页');
ok(read('src/content.js').includes("type: 'xam_ai_test'") && read('src/options.js').includes("type: 'xam_ai_test'"),
  'ai_test 双调用方证据（content aiSetup + options 测试连接）');
ok(bg.includes("msg.type === 'xam_meta_replace' && isOptionsSender(sender)"), 'meta_replace 限设置页');
ok(bg.includes("msg.type === 'xam_xrank_clear_cache' && isOptionsSender(sender)"), 'xrank_clear 限设置页');
for (const ty of ['xam_merge', 'xam_meta_merge', 'xam_account_swap', 'xam_archive', 'xam_xrank_get', 'xam_mutual_get', 'xam_mutual_set'])
  ok(bg.includes("msg.type === '" + ty + "' && isXSender(sender)"), ty + ' 限 X 页');
ok(bg.includes("msg.type === 'xam_ai' && (isXSender(sender) || isOptionsSender(sender))"), 'xam_ai 设置页或 X 页');
ok(bg.includes('if (!isXSender(sender)) { sendResponse({ ok: false, code: \'forbidden-sender\''), 'pro 系列限 X 页');
ok(bg.includes("port.name !== 'xam_ai_stream' || !isXSender(port.sender)"), 'ai_stream 限 X 页');
ok(!bg.includes("'unfollowers', 'activity'") && bg.includes('delete out.unfollowers'), 'mutual 死字段不复活');
ok(bg.includes('const legacyRel = plainObjBg(base.rel) ? base.rel : null'), 'meta 替换白名单+legacy rel 迁移'); // 第十七轮 C

// settings 归一：内部 @ 不洗假 handle；自定义规则 id 唯一（popup 无 id 不再同 id 被 content 去重）
global.window = global; require(path.join(root, 'src/settings.js'));
const norm = global.XAM.settings.normSettings;
const s = norm({ contentFilter: { whitelistHandles: ['elon@musk', '@naval', 'https://x.com/@jack'],
  customRules: [{ type: 'keyword', value: 'a' }, { type: 'keyword', value: 'b' },
    { id: 'x', type: 'keyword', value: 'c' }, { id: 'x', type: 'keyword', value: 'd' }] } });
ok(JSON.stringify(s.contentFilter.whitelistHandles) === JSON.stringify(['naval', 'jack']), 'cfList 内部 @ 整串丢弃');
const ids = s.contentFilter.customRules.map(r => r.id);
ok(new Set(ids).size === 4, 'customRules id 唯一: ' + ids.join(','));
ok(JSON.stringify(norm(s).contentFilter.customRules.map(r => r.id)) === JSON.stringify(ids), 'customRules id 归一幂等');
for (const f of ['src/options.js', 'src/popup.js'])
  ok(!read(f).includes('replace(/@+/g'), f + ' 无内部 @ 剥除');
ok(read('src/popup.js').includes("id: 'c' + Date.now()"), 'popup 规则带 id');
// bio/low 下拉不加（既定定案）
for (const f of ['src/options.html', 'src/popup.html']) {
  const h = read(f);
  const cf = h.slice(h.indexOf('cfRuleField') >= 0 ? h.indexOf('cfRuleField') : h.indexOf('qCfField'));
  const seg = cf.slice(0, cf.indexOf('</select>', cf.indexOf('</select>') + 1));
  ok(!seg.includes('value="bio"') && !seg.includes('value="low"'), f + ' 内容屏蔽无 bio/low 下拉');
}

// 文档口径
const readme = read('README.md'), store = read('LISTING.md'), priv = read('docs/privacy.html');
ok(!readme.includes('四种关系的开关与配色') && readme.includes('七种关系的开关与配色'), 'README 七种关系');
ok(!readme.includes('设置页「时间线增强'), 'README 无过期分组名');
ok(readme.includes('设置页「推流雷达 → X 榜单」') && readme.includes('设置页「发帖工具」'), 'README 分组名现行');
for (const [name, t] of [['STORE', store], ['privacy', priv]]) {
  ok(t.includes('设置页「数据管理」导出') && !t.includes('设置页「数据」导出'), name + ' 数据管理组名');
  ok(t.includes('后台缓存 10 分钟') && !t.includes('每 10 分钟向'), name + ' X 榜单缓存口径（无后台定时）');
  ok(t.includes('配对本身不同步任何数据'), name + ' 配对手动同步');
  ok(t.includes('仅文本对话，不提供 Grok 生图'), name + ' Grok 私密文本/生图未移植');
  ok(t.includes('服务端尚未上线'), name + ' Pro 服务端未上线');
}
ok(priv.includes('90 天曝光补齐') && priv.includes('accountOverviewDailyQuery'), 'privacy 补 90 天补齐明细');
ok(store.includes('接收方（网站联动部分）'), 'STORE 接收方限定网站联动');
ok(!read('src/monetization-config.js').includes('docs/MONETI'+'ZATION.md §1'), 'monetization 仓内口径指 README');
ok(JSON.parse(read('manifest.json')).version === require('./helpers/version').EXPECTED_VERSION, '不升版');

console.log(`round28_e_settings: ${pass} pass ${fail} fail`);
process.exit(fail ? 1 : 0);
