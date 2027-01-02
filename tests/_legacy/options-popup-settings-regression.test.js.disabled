// 第二十三轮 E 区：manifest/options/popup/i18n/_locales/文档（vs 商店版 0.1.26）
// 媒体备份不恢复（仅「已移除」说明）、post-markdown 不做、服务端不假造；品牌 X助手；不升版 1.9.277。
const fs = require('fs'); const path = require('path'); const assert = require('assert'); const vm = require('vm');
const R = path.join(__dirname, '..'); const rd = (p) => fs.readFileSync(path.join(R, p), 'utf8');
let pass = 0, fail = 0;
const check = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

check('options 手动巡检 #原帖摘要前缀行不再 const 重赋值抛错', () => {
  const op = rd('src/options.js');
  assert.ok(op.includes('let s=line.trim(); if(!s)return;'), 'parseLines s 可重赋值');
  assert.ok(!op.includes('const s=line.trim();'), '无 const s 残留');
});

check('options AI 测试 Key 与保存同封顶 500、收益数字钳 0..1e9、引导备注 maxlength', () => {
  const op = rd('src/options.js');
  assert.ok(op.includes("const key = $('aiKey').value.trim().slice(0, 500);"), 'aiTest key 封顶');
  assert.ok(op.includes('Math.min(1000000000,Math.max(0,v))'), 'earn num 上下钳');
  assert.ok(op.includes('id="obNotes" rows="3" maxlength="2000"'), 'obNotes maxlength 与 persona 2000 同口径');
  const html = rd('src/options.html');
  for (const id of ['earnVf', 'earnVi', 'earnDaily', 'earnCurViews', 'earnTotalViews']) {
    assert.ok(new RegExp('id="' + id + '" min="0" max="1000000000" step="1"').test(html), id + ' min/max/step');
  }
});

check('popup 互关标记补本尊行：与设置页七种同序同色、REL_DEFS 接线', () => {
  const html = rd('src/popup.html');
  const order = ['mutual', 'nofb', 'followme', 'none', 'self', 'partial', 'unknown']
    .map((k) => html.indexOf('data-k="' + k + '"'));
  assert.ok(order.every((v) => v >= 0), '七行齐全');
  assert.deepStrictEqual(order, order.slice().sort((a, b) => a - b), '顺序与 options 一致');
  assert.ok(html.includes('data-k="self"') && html.includes('background:#f7b500'), '本尊金色与 settings relItems.self 一致');
  assert.ok(html.includes('你自己的推文（金色标出，不参与关系判定）'), '文案与 options 同句（i18n 既有键）');
  assert.ok(rd('src/popup.js').includes("{ k: 'self', label: '本尊' }"), 'REL_DEFS 含 self');
});

check('popup 更新说明只留最近三版（r9 瘦身，旧版历史在 CHANGELOG.md；S5-02 相对定位）', () => {
  const pop = rd('src/popup.js');
  const head = pop.slice(pop.indexOf("const CHANGELOG = ["), pop.indexOf("].join"));
  const vers = [...head.matchAll(/'(v\d+\.\d+\.\d+)'/g)].map((m) => m[1]);
  const cur = JSON.parse(rd('manifest.json')).version.split('.').map(Number);
  assert.strictEqual(vers.length, 3, '只留最近三版');
  assert.strictEqual(vers[0], 'v' + cur.join('.'), '首条为当前版本');
  // 定版口径词（动态速览六项/0.1.45）由 doc-version-consistency.test.js 守 README/STORE/CHANGELOG，此处只守三版结构
  assert.strictEqual((head.match(/'· /g) || []).length >= 3, true, '每版至少一条说明行');
});

check('i18n 新更新说明行 en/ja 可译且 EN/JA 键集仍齐平、品牌 X助手', () => {
  const ctx = { console, navigator: { language: 'en', languages: ['en'] } }; ctx.window = ctx; vm.createContext(ctx);
  require('./helpers/i18n.js').loadInto(ctx);
  const tr = ctx.XAM.I18n.translate;
  for (const line of ['· 动态速览六项设置：生效范围/热点门槛/配色透明度/自动收起/快捷键/定时刷新，贴边按就近边隐藏',
    '你自己的推文（金色标出，不参与关系判定）']) { // 277 更新说明行随 popup 旧条目删除，孤儿词条已清（r9）
    assert.notStrictEqual(tr('en', line), line, 'en 可译 ' + line);
    assert.notStrictEqual(tr('ja', line), line, 'ja 可译 ' + line);
  }
  assert.deepStrictEqual(Object.keys(ctx.XAM.I18n.EN).sort(), Object.keys(ctx.XAM.I18n.JA).sort(), 'EN/JA 键集一致');
  assert.strictEqual(tr('zh', '蓝V大神'), 'X助手');
});

check('文档口径：无复制为 Markdown/自绘13形象/旧页签旧间隔残留，设置页 13 组表', () => {
  const readme = rd('README.md'); const store = rd('LISTING.md');
  for (const [name, doc] of [['README', readme], ['STORE', store]]) {
    assert.ok(!doc.includes('复制为 Markdown'), name + ' 无 post-markdown 卖点');
    assert.ok(!doc.includes('自绘云朵小推家族（13') && !doc.includes('自绘云朵小推家族 13'), name + ' 小推形象口径已更新');
    assert.ok(doc.includes('五款皮肤可换') && doc.includes('自定义上传 SVG'), name + ' 五款皮肤+自定义口径');
    assert.ok(!doc.includes('云朵') && !doc.includes('14 个变装'), name + ' 无云朵旧称呼');
  }
  assert.ok(readme.includes('关注 / 粉丝 / 互相关注 / **对方未回关我**'), '关系梳理六页签现行口径');
  assert.ok(!readme.includes('特别关注（本地星标）'), '无已删特别关注页签');
  assert.ok(readme.includes('每次间隔 5–15 秒随机（温和模式 8–20 秒）'), '批量取关间隔现行口径');
  assert.ok(!readme.includes('每次间隔 3.5 秒'), '无旧固定间隔');
  assert.ok(readme.includes('两侧都缺时显示灰色「未识别」'), '互关未知口径现行');
  for (const g of ['时间线', '推流雷达', '关系梳理', '发帖工具', '推文归档', 'AI 助手', '评论巡检',
    '推文翻译', '数据管理', '其他设置', '创作者收益', '注册许可', '关于']) {
    assert.ok(readme.includes('| ' + g + ' |'), '设置页表含 ' + g);
  }
  assert.ok(readme.includes('七种关系独立开关与配色'), '互关七种口径');
});

check('manifest 不升版、原版 optional 九域名齐、无媒体备份/服务端/post-markdown 引入、引用齐全', () => {
  const man = JSON.parse(rd('manifest.json'));
  assert.strictEqual(man.version, require('./helpers/version').EXPECTED_VERSION);
  // 商店版 0.1.26 manifest optional_host_permissions 九项（咱们另加 bigmodel/lkeap/xhelper/xarticle/https://*/*）
  for (const h of ['https://api.openai.com/*', 'https://api.deepseek.com/*', 'https://openrouter.ai/*',
    'https://api.moonshot.ai/*', 'https://api.moonshot.cn/*', 'https://dashscope.aliyuncs.com/*',
    'https://api.siliconflow.cn/*', 'http://localhost/*', 'http://127.0.0.1/*']) {
    assert.ok(man.optional_host_permissions.includes(h), 'optional 含原版 ' + h);
  }
  assert.deepStrictEqual(man.permissions.slice().sort(), ['storage', 'unlimitedStorage'],
    'permissions = storage + unlimitedStorage（归档配额，更新提示已删 alarms）');
  assert.ok(!JSON.stringify(man).match(/downloads|twimg|media[-_]?backup|upstream\.org|post-markdown|grok-image|nativeMessaging/i));
  const files = [];
  man.content_scripts.forEach((cs) => files.push(...(cs.js || []), ...(cs.css || [])));
  files.push(...Object.values(man.icons), man.action.default_popup, man.options_page, man.background.service_worker);
  man.web_accessible_resources.forEach((w) => files.push(...w.resources));
  for (const f of files) assert.ok((f.includes('*') ? fs.readdirSync(path.join(R, path.dirname(f))).length > 0 : fs.existsSync(path.join(R, f))), '引用存在 ' + f);
  // STORE content_scripts 文件数与 manifest 实数一致
  const n = man.content_scripts[1].js.length;
  assert.strictEqual(n, 34, 'document_start 文件数 ' + n + '（LISTING 计数待文档同步）');
});

check('_locales 三语键齐平、品牌与描述口径、CHANGELOG 首版 277', () => {
  const locs = {};
  for (const loc of ['zh_CN', 'en', 'ja']) locs[loc] = JSON.parse(rd('_locales/' + loc + '/messages.json'));
  const keys = Object.keys(locs.zh_CN).sort();
  for (const loc of ['en', 'ja']) assert.deepStrictEqual(Object.keys(locs[loc]).sort(), keys, loc + ' 键齐平');
  assert.strictEqual(locs.zh_CN.appName.message, 'X助手');
  assert.ok(!/蓝V大神|上游/.test(JSON.stringify(locs)), '无原版品牌');
  for (const loc of ['zh_CN', 'en', 'ja']) assert.ok(locs[loc].appDesc.message.length <= 132, loc + ' appDesc <=132');
  const cl = rd('CHANGELOG.md');
  assert.ok(cl.indexOf('## v1.9.277') < cl.indexOf('## v1.9.276'), 'CHANGELOG 277 在 276 前');
  assert.ok(cl.includes('媒体备份不恢复'), 'CHANGELOG 媒体备份口径');
});

console.log('\n第二十三轮 E 区：' + pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
