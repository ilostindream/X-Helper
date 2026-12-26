// 第二十二轮 E 区：manifest/background/设置/i18n/文档（vs 商店版 0.1.26）
// 媒体备份不恢复、post-markdown 不做、服务端/Grok 生图不做；品牌 X助手；不升版 1.9.277。
const fs = require('fs'); const path = require('path'); const assert = require('assert'); const vm = require('vm');
const R = path.join(__dirname, '..'); const rd = (p) => fs.readFileSync(path.join(R, p), 'utf8');
let pass = 0, fail = 0;
const check = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

check('background mutual 整包入盘归一（原版 core/store.js 落盘前 sanitize 口径）', () => {
  const bg = rd('src/background.js');
  const m = bg.match(/function normMutualData\(raw\) \{[\s\S]*?\n\}\nasync function mergeMutualIntoStorage/);
  assert.ok(m, 'normMutualData 存在');
  const ctx = {}; vm.createContext(ctx);
  vm.runInContext(m[0].replace(/\nasync function mergeMutualIntoStorage$/, '') + '\nthis.normMutualData = normMutualData;', ctx);
  const big = {}; for (let i = 0; i < 60000; i++) big['u' + i] = { id: 'u' + i, name: 'n' };
  const out = ctx.normMutualData({
    following: Object.assign(big, { __proto__: { id: 'x' }, huge: { id: 'huge', bio: 'x'.repeat(5000) }, bad: 'str' }),
    followers: { a1: { id: 'a1', handle: 'a', followedBy: true } },
    seen: { a1: 123, a2: -5, a3: 'x' },
    everMutual: { a1: 456 },
    stars: { a1: 1, a2: 0 },
    ignored: { a9: true },
    activity: { a1: { ts: 10, at: 20, inN: 3, outOk: true, hasRep: false, evil: 'x'.repeat(100) } },
    history: Array.from({ length: 2000 }, (_, i) => ({ ts: i, following: 1, followers: 2, extra: 'drop' })),
    lastScanAt: '999', lastCount: -1, complete: 'yes',
    uiStatus: 's'.repeat(900), scanning: 1, bulking: true, deep: false, savedAt: 777,
    unfollowers: { a1: 1 }, arbitrary: 'drop-me'
  });
  assert.strictEqual(Object.keys(out.following).length, 50000, 'following 条数封 50000');
  assert.ok(!('huge' in out.following) && !('bad' in out.following), '单条超体积/非对象丢弃');
  assert.deepStrictEqual(out.followers.a1.followedBy, true, '正常用户字段保留');
  assert.strictEqual(JSON.stringify(out.seen), JSON.stringify({ a1: 123 }), 'seen 只留合法 ts');
  assert.strictEqual(JSON.stringify(out.stars), JSON.stringify({ a1: 1 }), 'stars 归一 {id:1}');
  assert.strictEqual(JSON.stringify(out.activity.a1), JSON.stringify({ ts: 10, at: 20, inN: 3, outOk: true, hasRep: false }), 'activity 白名单字段');
  assert.strictEqual(out.history.length, 1000, 'history 封 1000');
  assert.strictEqual(JSON.stringify(out.history[0]), JSON.stringify({ ts: 0, following: 1, followers: 2 }), 'history 条目归一');
  assert.strictEqual(out.lastScanAt, 999); assert.strictEqual(out.lastCount, 0);
  assert.strictEqual(out.complete, false, 'complete 只认 true');
  assert.strictEqual(out.uiStatus.length, 500, 'uiStatus 截 500');
  assert.strictEqual(out.scanning, false); assert.strictEqual(out.bulking, true);
  assert.ok(!('unfollowers' in out) && !('arbitrary' in out), '死字段/任意键不入盘');
  assert.ok(bg.includes('data = normMutualData(data);'), 'mergeMutualIntoStorage 入口归一');
});

check('background claim 拒原型名、AI payload 体积闸', () => {
  const bg = rd('src/background.js');
  assert.strictEqual((bg.match(/msg\.key !== '__proto__'/g) || []).length, 2, 'claim+release 双拒原型名');
  assert.ok(bg.includes("msg.type === 'xam_ai' && (isXSender(sender) || isOptionsSender(sender)) && msg.payload && typeof msg.payload === 'object' && !Array.isArray(msg.payload) && JSON.stringify(msg.payload).length <= 200000"), 'xam_ai 体积闸+数组 payload 拒');
  assert.ok(bg.includes('JSON.stringify(msg.payload).length > 200000) return;'), '流式通道同闸');
});

check('i18n 品牌与权限行：ZH_BRAND 补蓝V小精灵、JA 口座修正、xhelper 行口径 en/ja 可译', () => {
  const ctx = { console, navigator: { language: 'en', languages: ['en'] } }; ctx.window = ctx; vm.createContext(ctx);
  require('./helpers/i18n.js').loadInto(ctx);
  const tr = ctx.XAM.I18n.translate;
  assert.strictEqual(tr('zh', '蓝V大神'), 'X助手');
  assert.strictEqual(tr('zh', '蓝V小精灵草稿建议'), 'X助手草稿建议');
  assert.strictEqual(tr('zh', '用蓝V小精灵帮我评价'), '用X助手帮我评价');
  const line = 'xhelper.pages.dev：网站联动、版本检查与 Pro 云端功能；网站联动数据只有你点配对/同步时才发送，版本检查为上行 alarms 的只读 GET；开通 Pro 后，对标库、风格卡、persona 与偏好（引擎/语言/时区）会在改动后约 4 秒自动云同步到该域名，许可密钥作为鉴权（Authorization）随请求发送（服务端未上线时请求失败降级，本地数据不受影响）。';
  assert.ok(rd('src/options.html').includes(line), 'options 含新口径');
  assert.notStrictEqual(tr('en', line), line, 'en 可译');
  assert.notStrictEqual(tr('ja', line), line, 'ja 可译');
  assert.ok(!require('./helpers/i18n.js').virtualSource().includes('口座'), 'JA 无口座误译');
  assert.deepStrictEqual(Object.keys(ctx.XAM.I18n.EN).sort(), Object.keys(ctx.XAM.I18n.JA).sort(), 'EN/JA 键集一致');
});

check('options 无 maxlength 输入补齐', () => {
  const html = rd('src/options.html');
  for (const frag of ['aria-label="搜索全部设置" maxlength="200"', 'id="mutCustomDays" maxlength="10"', 'id="mutQuery" maxlength="200"', 'id="asOutput" rows="7" maxlength="30000"']) {
    assert.ok(html.includes(frag), frag);
  }
});

check('文档口径：README 版本检查三组同步、STORE 远程代码声明/媒体池旧词、_locales 描述', () => {
  const readme = rd('README.md');
  assert.ok(readme.includes('版本更新检查（每 6 小时向 xhelper.pages.dev/version.json 只读 GET'), 'README 默认开启组含版本检查');
  assert.ok(readme.includes('网站联动（未配对时除版本检查 GET、以及你手动触发的帖子追踪/Pro 云端功能请求外零请求）'), 'README 未配对口径'); // round13 同步现行 README（round8 文档诚实性后口径，旧断言已脱节）
  assert.ok(!readme.includes('网站联动（未配对零请求）'), 'README 无旧口径');
  const store = rd('STORE.md');
  assert.ok(store.includes('版本更新检查每 6 小时只读 GET 版本号、无独立开关'), 'STORE 远程代码声明含版本检查');
  assert.ok(!store.includes('媒体池'), 'STORE 无媒体池旧词');
  for (const lang of ['en', 'ja', 'zh_CN']) {
    const d = JSON.parse(rd('_locales/' + lang + '/messages.json'));
    assert.ok(d.appDesc.message.length <= 132, lang + ' appDesc <=132');
    assert.ok(!/蓝V大神|XGuru/.test(JSON.stringify(d)), lang + ' 无原版品牌');
  }
  assert.ok(JSON.parse(rd('_locales/en/messages.json')).appDesc.message.includes('some sync on by default'), 'en desc 主要存本机+同步可关闭口径（第三十一轮 E 与 zh/ja 对齐）');
});

check('manifest 不升版、无媒体备份/服务端/Grok 生图/post-markdown 引入、引用文件齐全', () => {
  const man = JSON.parse(rd('manifest.json'));
  assert.strictEqual(man.version, '1.9.283');
  assert.ok(!JSON.stringify(man).match(/downloads|twimg|media[-_]?backup|xguru\.org|post-markdown|grok-image|nativeMessaging/i));
  const files = [];
  man.content_scripts.forEach((cs) => files.push(...(cs.js || []), ...(cs.css || [])));
  files.push(...Object.values(man.icons), man.action.default_popup, man.options_page, man.background.service_worker);
  man.web_accessible_resources.forEach((w) => files.push(...w.resources));
  for (const f of files) assert.ok((f.includes('*') ? fs.readdirSync(path.join(R, path.dirname(f))).length > 0 : fs.existsSync(path.join(R, f))), '引用存在 ' + f);
});

console.log('\n第二十二轮 E 区：' + pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
