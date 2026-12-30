/* v1.9.137 「用户透镜」改名「账号情报」+ 质量标签判定说明回归测试
 * 设置页/弹窗/tooltip/i18n 三语/README/STORE/monetization 功能名全量改名；
 * 内部文件名 follower-lens、功能 id lens-* 不变；质量标签加新号/老号口径说明。
 */
'use strict';
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); }
}

const manifest = JSON.parse(read('manifest.json'));
ok(manifest.version === CUR_VER, 'manifest 版本');
ok(read('README.md').includes('v' + CUR_VER), 'README 版本');
ok(read('LISTING.md').includes('x-helper-v' + CUR_VER + '.zip'), 'STORE 包名');
ok(read('src/popup.js').includes("'v" + CUR_VER + "'"), 'popup 更新说明');
ok(read('CHANGELOG.md').includes('## v' + CUR_VER), 'CHANGELOG 条目');

// 用户可见面旧名清除、新名就位
const userFacing = ['src/options.html', 'src/options.js', 'src/popup.js', 'src/popup.html',
  'src/content.js', 'src/settings.js', 'src/follower-lens.js', 'src/follower-lens-parse.js',
  'src/tooltip-core.js', 'src/monetization-config.js', 'src/i18n-core.js',
  'README.md', 'LISTING.md', 'docs/privacy.html'];
for (const f of userFacing) ok(!(f === 'src/i18n-core.js' ? require('./helpers/i18n.js').virtualSource() : read(f)).includes('用户透镜'), f + ' 无旧名');
for (const f of ['src/options.html', 'README.md', 'LISTING.md']) // popup.js 旧更新说明已删（r9）
  ok(read(f).includes('账号情报'), f + ' 有新名');
ok(read('src/options.html').includes('<b>账号情报</b>'), '设置页卡标题新名');
ok(read('src/options.html').includes('启用账号情报'), '总开关新名');
ok(read('src/monetization-config.js').includes("name: '账号情报 · 基础'"), 'monetization 基础名');
ok(read('src/monetization-config.js').includes("name: '账号情报 · 高级'"), 'monetization 高级名');

// i18n 三语
const i18n = require('./helpers/i18n.js').virtualSource();
ok(i18n.includes('"启用账号情报": "Enable Account Intel"'), 'en 启用账号情报');
ok(i18n.includes('"启用账号情报": "アカウント情報を有効化"'), 'ja 启用账号情报');
ok(!i18n.includes('User Lens') && !i18n.includes('ユーザーレンズ'), 'i18n 无旧译名');

// 内部标识不变（行为/数据不受影响）
ok(JSON.stringify(manifest).includes('follower-lens'), 'manifest 内部文件名不变');
ok(read('src/monetization-config.js').includes("id: 'lens-advanced'"), '功能 id 不变');
ok(read('src/options.html').includes('id="flTag-newAcct"'), '开关 id 不变');

// 质量标签判定说明（三语 + 与判定阈值一致）
ok(read('src/options.html').includes('<span>注册不足 90 天</span>'), '设置页新号判定说明');
ok(read('src/options.html').includes('<span>注册超过 8 年</span>'), '设置页老号判定说明');
ok(i18n.includes('"注册不足 90 天": "Account created less than 90 days ago"'), 'en 新号判定说明');
ok(i18n.includes('"注册超过 8 年": "登録から8年超"'), 'ja 老号判定说明');
const parse = read('src/follower-lens-parse.js');
ok(parse.includes('days < 90'), '新号阈值 90 天');
ok(parse.includes('days > 365 * 8'), '老号阈值 8 年');

// 卡片字段开关：设置页 chips + 渲染过滤 + 三语
const KEYS = ['followers', 'following', 'ratio', 'tweets', 'created', 'engagement', 'delta', 'domain'];
for (const k of KEYS) ok(read('src/options.html').includes('id="flCard-' + k + '"'), 'chip flCard-' + k);
ok(read('src/options.html').includes('<b>卡片显示字段</b>'), '字段开关标题');
ok(i18n.includes('"卡片显示字段": "Card fields"'), 'en 卡片显示字段');
ok(i18n.includes('"卡片显示字段": "カード表示項目"'), 'ja 卡片显示字段');
ok(i18n.includes('"近1天（粉丝变化）": "Last 1 day (follower change)"'), 'en 近1天');
ok(i18n.includes('"近1天（粉丝变化）": "過去1日（フォロワー変化）"'), 'ja 近1天');
const lens = read('src/follower-lens.js');
for (const k of KEYS) ok(lens.includes("on('" + k + "')"), '渲染过滤 ' + k);
ok(read('src/options.js').includes("flCardFields: { [k]: e.target.checked }"), 'options 保存字段开关');
ok(read('src/settings.js').includes("'flCardFields'"), 'settings 深合并含 flCardFields');

// 行为级：默认全开、关掉的持久化且不洗掉其他字段
const vm = require('vm');
function mkCtx() {
  const store = {}; const listeners = [];
  const ctx = { window: {}, console, setTimeout, clearTimeout,
    chrome: { storage: { local: {
      get(keys, cb) { const out = {}; (Array.isArray(keys) ? keys : [keys]).forEach((k) => { if (k in store) out[k] = JSON.parse(JSON.stringify(store[k])); }); setTimeout(() => cb(out), 0); },
      set(obj, cb) { Object.assign(store, JSON.parse(JSON.stringify(obj))); const ch = {}; for (const k in obj) ch[k] = { newValue: obj[k] }; setTimeout(() => { listeners.forEach((fn) => fn(ch, 'local')); if (cb) cb(); }, 0); },
    }, onChanged: { addListener(fn) { listeners.push(fn); } } } } };
  vm.createContext(ctx);
  vm.runInContext(read('src/settings.js'), ctx);
  return { SET: ctx.window.XAM.settings, store };
}
(async () => {
  const { SET } = mkCtx();
  const get = () => new Promise((r) => SET.getSettings(r));
  let s = await get();
  ok(KEYS.every((k) => s.flCardFields[k] === true), '默认全开');
  await new Promise((r) => SET.saveSettings({ flCardFields: { ratio: false, delta: false } }, r));
  s = await get();
  ok(s.flCardFields.ratio === false && s.flCardFields.delta === false, '关掉的持久化');
  ok(KEYS.filter((k) => k !== 'ratio' && k !== 'delta').every((k) => s.flCardFields[k] === true), '其他字段不被洗掉');
  console.log('v1.9.137 账号情报改名: ' + pass + ' pass, ' + fail + ' fail');
  process.exit(fail ? 1 : 0);
})();
