// 第二十轮 E 区：manifest/设置/i18n/popup-options 对齐（vs 商店版 0.1.26）
// 媒体备份不恢复；品牌 X助手；不升版 1.9.277。run_all.js 自动收集 test_*.js。
const fs = require('fs'); const path = require('path'); const assert = require('assert'); const vm = require('vm');
const R = path.join(__dirname, '..'); const rd = (p) => fs.readFileSync(path.join(R, p), 'utf8');
let pass = 0, fail = 0;
const check = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

function loadSettings() {
  const ctx = { console, setTimeout, clearTimeout, Intl, navigator: { language: 'zh-CN', languages: ['zh-CN'] },
    chrome: { storage: { local: { get: (k, cb) => cb({}), set: (o, cb) => cb && cb() }, onChanged: { addListener() {} } }, runtime: {} } };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(rd('src/settings.js'), ctx);
  return ctx.XAM.settings;
}
function loadI18n() {
  const ctx = { console, navigator: { language: 'en', languages: ['en'] } };
  ctx.window = ctx; vm.createContext(ctx);
  require('./helpers/i18n.js').loadInto(ctx);
  return ctx.XAM.I18n;
}

check('manifest 不升版、权限与原版 optional 域名齐、无媒体备份/蓝V大神', () => {
  const man = JSON.parse(rd('manifest.json'));
  assert.strictEqual(man.version, '1.9.283');
  assert.deepStrictEqual(man.permissions.slice().sort(), ['alarms', 'storage', 'unlimitedStorage']);
  // 商店版 0.1.26 optional_host_permissions 九项全含（咱们另加 bigmodel/lkeap/xhelper/xarticle/https://*/* 自建域名）
  for (const h of ['https://api.openai.com/*', 'https://api.deepseek.com/*', 'https://openrouter.ai/*',
    'https://api.moonshot.ai/*', 'https://api.moonshot.cn/*', 'https://dashscope.aliyuncs.com/*',
    'https://api.siliconflow.cn/*', 'http://localhost/*', 'http://127.0.0.1/*']) {
    assert.ok(man.optional_host_permissions.includes(h), 'optional 含原版 ' + h);
  }
  assert.ok(!JSON.stringify(man).match(/downloads|twimg|media[-_]?backup|xguru\.org/i));
  // manifest 引用的文件全存在
  const refs = [];
  man.content_scripts.forEach((cs) => refs.push(...(cs.js || []), ...(cs.css || [])));
  refs.push(...Object.values(man.icons), man.action.default_popup, man.options_page, man.background.service_worker);
  man.web_accessible_resources.forEach((w) => refs.push(...w.resources));
  refs.forEach((r) => assert.ok((r.includes('*') ? fs.readdirSync(path.join(R, path.dirname(r))).length > 0 : fs.existsSync(path.join(R, r))), '引用存在 ' + r));
});

check('settings norm 丢弃非法正则自定义规则（iu 口径），合法规则保留', () => {
  const S = loadSettings();
  const cf = S.normSettings({ contentFilter: { customRules: [
    { type: 'regex', value: '([' },            // 语法非法
    { type: 'regex', value: '\\a' },           // 无旗合法、u 模式非法
    { type: 'regex', value: '加群|私信' },      // 合法
    { type: 'keyword', value: '([' },          // 关键词不按正则校验
  ] } }).contentFilter;
  assert.deepStrictEqual(JSON.parse(JSON.stringify(cf.customRules.map((r) => r.type + ':' + r.value))),
    ['regex:加群|私信', 'keyword:([']);
});

check('popup 正则校验与 options/content 同用 iu 旗', () => {
  assert.ok(rd('src/popup.js').includes("new RegExp(value, 'iu')"), 'popup iu');
  assert.ok(rd('src/options.js').includes("new RegExp(value, 'iu')"), 'options iu');
  assert.ok(rd('src/settings.js').includes("new RegExp(value, 'iu')"), 'settings norm iu');
});

check('_locales 三语键齐平、描述内容对齐且 en 不超 132 字', () => {
  const locs = {};
  for (const loc of ['zh_CN', 'en', 'ja']) locs[loc] = JSON.parse(rd('_locales/' + loc + '/messages.json'));
  const keys = Object.keys(locs.zh_CN).sort();
  for (const loc of ['en', 'ja']) assert.deepStrictEqual(Object.keys(locs[loc]).sort(), keys, loc + ' 键齐平');
  assert.strictEqual(locs.zh_CN.appName.message, 'X助手');
  assert.ok(!JSON.stringify(locs).includes('蓝V大神'), '品牌不用蓝V大神');
  assert.ok(locs.en.appDesc.message.length <= 132, 'en 描述 ≤132，实际 ' + locs.en.appDesc.message.length);
  assert.ok(/[Cc]reator earnings/.test(locs.en.appDesc.message) && /AI writing\/replies/.test(locs.en.appDesc.message), 'en 描述含收益/AI回复'); // 第二十二轮 E：en 描述句首大写 Creator
  assert.ok(locs.ja.appDesc.message.includes('ベンチマーク'), 'ja 描述含对标');
  assert.ok(locs.zh_CN.appDesc.message.includes('热点与对标'), 'zh 描述含对标');
});

check('popup 页脚不再宣称不上传任何服务器（与 appDesc 外发口径一致）', () => {
  const html = rd('src/popup.html').replace(/<!--[\s\S]*?-->/g, '');
  assert.ok(!html.includes('不上传任何服务器'));
  assert.ok(html.includes('数据主要存本机，AI/网站联动按配置外发'));
  // C路A组：绝对化孤儿键已删，诚实口径句 en/ja 可译
  const I = loadI18n();
  assert.strictEqual(I.translate('en', '所有数据仅存本机浏览器'), '所有数据仅存本机浏览器');
  assert.notStrictEqual(I.translate('en', '数据主要存本机，AI/网站联动按配置外发'), '数据主要存本机，AI/网站联动按配置外发');
  assert.notStrictEqual(I.translate('ja', '数据主要存本机，AI/网站联动按配置外发'), '数据主要存本机，AI/网站联动按配置外发');
});

check('options 权限说明覆盖自建代理可选域名（https://*/*），且为 i18n 既有句', () => {
  const html = rd('src/options.html');
  const line = 'AI 接口域名（含预置服务商与自建代理）为可选权限：点「保存」会弹出一次该域名的站点访问授权，允许后即可直连；不授权则请求会被浏览器拦截。推荐把真 Key 放云端代理、本机只存令牌。';
  assert.ok(html.split(line).length - 1 >= 1 && html.includes('https://*/* 候选池'), 'AI 区既有句 + 权限说明候选池口径（33轮E）');
  const I = loadI18n();
  assert.notStrictEqual(I.translate('en', line), line, 'en 可译');
  assert.notStrictEqual(I.translate('ja', line), line, 'ja 可译');
  // 权限说明逐项对应 manifest：storage/unlimitedStorage/alarms/host/optional
  for (const k of ['storage：', 'unlimitedStorage：', 'alarms：', 'raw.githubusercontent.com', 'xhelper.pages.dev：', '可选权限']) {
    assert.ok(html.includes(k), '权限说明含 ' + k);
  }
});

check('popup/options 静态中文文案 en/ja 全可译（文本节点口径）', () => {
  const I = loadI18n();
  for (const f of ['src/popup.html', 'src/options.html']) {
    const s = rd(f).replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '')
      .replace(/<!--[\s\S]*?-->/g, '');
    const texts = [...s.matchAll(/>([^<]+)</g)].map((m) => m[1].trim().replace(/\s+/g, ' '))
      .filter((x) => /[\u4e00-\u9fff]/.test(x) && !/&(?:nbsp|lt|gt|amp);/.test(x));
    // ja 同形汉字（日本語/保存/中/高）译文与原文相同属正常，只以 en 未译判定漏译
    const miss = [...new Set(texts)].filter((x) => I.translate('en', x) === x);
    assert.deepStrictEqual(miss, [], f + ' 未译片段: ' + miss.slice(0, 5).join(' | '));
  }
});

check('settings 默认值与商店版 store.js 对应项一致', () => {
  const S = loadSettings(); const D = S.DEFAULTS;
  // 商店版 0.1.26 src/core/store.js DEFAULT_SETTINGS 对应口径
  assert.strictEqual(D.followerRange, 30);
  assert.strictEqual(D.lang, 'auto');
  assert.strictEqual(D.timezone, 'auto');
  assert.strictEqual(D.workbenchHotFilter, 'match');   // radarFilter
  assert.strictEqual(D.feedViewsCount, true);
  assert.strictEqual(D.showHeat, true);                // feedVelocityBadge
  assert.strictEqual(D.replyReviewWindowHours, 12);    // replyGuard DEFAULT_WINDOW_HOURS
  assert.strictEqual(D.replyReviewBatchLimit, 10);     // replyGuard DEFAULT_BATCH_LIMIT
  assert.strictEqual(D.replyReviewFreq, 'normal');     // replyGuardPeekFreq
  assert.strictEqual(D.aiSpritePeekFreq, 'normal');    // copilotPeekFreq（仅 low/normal）
  assert.strictEqual(D.wbDisplayMode, 'dock');         // embedSidebar
  assert.strictEqual(D.earnSyncIntervalMin, 3);        // syncIntervalMin
  assert.strictEqual(S.normSettings({ aiSpritePeekFreq: 'high' }).aiSpritePeekFreq, 'normal');
  assert.strictEqual(S.normSettings({ followerRange: 28 }).followerRange, 30);
});

console.log('\n第二十轮 E 区：' + pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
