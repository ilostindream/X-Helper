// 第十二轮 E 区：manifest/background/设置/i18n 文案遗漏
// （vs 商店版 0.1.26；媒体备份不恢复，只清残留文案/死词条，不升版）
const fs = require('fs'); const path = require('path'); const assert = require('assert'); const vm = require('vm');
const R = path.join(__dirname, '..'); const rd = (p) => fs.readFileSync(path.join(R, p), 'utf8');
let pass = 0, fail = 0;
const check = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

check('manifest 不升版、无媒体备份权限残留、xhelper 双声明与文档口径一致', () => {
  const man = JSON.parse(rd('manifest.json'));
  assert.strictEqual(man.version, '1.9.280');
  assert.ok(!man.permissions.includes('downloads'));
  assert.ok(!JSON.stringify(man).match(/twimg|media[-_]?backup/i));
  // xhelper：host（版本检查/桥接）+ optional（设置页统一申请流程）双声明为既定
  assert.ok(man.host_permissions.includes('https://xhelper.pages.dev/*'));
  assert.ok(!man.optional_host_permissions.includes('https://xhelper.pages.dev/*')); // 第八轮审计去重
  for (const doc of ['STORE.md', 'docs/privacy.html']) {
    const s = rd(doc);
    assert.ok(!s.includes('未配对零请求') && !s.includes('未配对时对该域名不发任何请求'), doc + ' 不再谎称未配对零请求');
    assert.ok(s.includes('version.json'), doc + ' 披露版本检查');
  }
  assert.ok(!rd('src/update-check-background.js').includes('仅在 optional_host_permissions'));
  assert.ok(rd('STORE.md').includes('72 文件'), 'STORE content_scripts 文件数与 manifest 一致');
  assert.strictEqual(man.content_scripts[1].js.length, 72);
  assert.strictEqual(man.content_scripts[0].js.length, 5);
});

check('媒体收集残留文案清零（确认框改推文归档，三语同步）', () => {
  for (const f of ['src/options.js', 'src/background.js'])
    assert.ok(!rd(f).includes('媒体收集') && !rd(f).includes('移除媒体'), f);
  assert.ok(rd('src/options.js').includes('备注与推文归档不受影响'));
  const i18n = require('./helpers/i18n.js').virtualSource();
  assert.ok(!i18n.includes('媒体收集') && !i18n.includes('media collection'));
  assert.strictEqual((i18n.match(/备注与推文归档不受影响/g) || []).length, 2, 'EN+JA 两词典键齐');
});

check('i18n 媒体备份死词条已删（EN/JA 对称），键集仍一致', () => {
  const s = require('./helpers/i18n.js').virtualSource();
  const pair = /"((?:[^"\\]|\\.)*)"\s*:\s*"((?:[^"\\]|\\.)*)"/g;
  const parse = (x) => { const d = {}; for (const m of x.matchAll(pair)) d[JSON.parse('"' + m[1] + '"')] = JSON.parse('"' + m[2] + '"'); return d; };
  const en = parse(s.slice(s.indexOf('var EN'), s.indexOf('var JA')));
  const ja = parse(s.slice(s.indexOf('var JA'), s.indexOf('function resolveLang')));
  assert.deepStrictEqual(Object.keys(en).filter((k) => !(k in ja)), []);
  assert.deepStrictEqual(Object.keys(ja).filter((k) => !(k in en)), []);
  for (const dead of ['下载历史', '媒体地址', '媒体数量', 'zip 打包中', '点一下备份该推文的全部图片原图 + 最高码率视频',
    '还没有收集到媒体。在 x.com 刷包含图片/视频的时间线，地址会自动出现在这里。', '单卷体积超过 600MB 上限，请减少每卷文件数或改用逐个下载'])
    assert.ok(!(dead in en) && !(dead in ja), '死词条已删 ' + dead);
  assert.ok(!Object.keys(en).some((k) => /id="bk(Pause|Stop|N|From|View|Like|Rt|Kw)"/.test(k)), 'bk 面板死词条已删');
  // 归档相关活词条保留
  assert.ok('开始收集' in en || rd('src/options.html').includes('开始收集'));
});

check('popup 图例静态阈值对齐默认 heatRise/heatHot=1000/10000', () => {
  const html = rd('src/popup.html');
  assert.ok(html.includes('id="lgNormal">&lt; 1k/h<'));
  assert.ok(html.includes('id="lgRise">1k ~ 10k/h<'));
  assert.ok(html.includes('id="lgHot">≥ 10k/h<'));
  const ctx = { window: {}, console }; vm.createContext(ctx);
  vm.runInContext(rd('src/settings.js'), ctx);
  const d = ctx.window.XAM.settings.normSettings(null);
  assert.strictEqual(d.heatRise, 1000); assert.strictEqual(d.heatHot, 10000);
});

check('options autoGap 滑杆下限与 normSettings clamp 一致（2 秒/2000ms）', () => {
  assert.ok(rd('src/options.html').includes('<input type="range" id="autoGap" min="2" max="60" step="1">'));
  const ctx = { window: {}, console }; vm.createContext(ctx);
  vm.runInContext(rd('src/settings.js'), ctx);
  const S = ctx.window.XAM.settings;
  assert.strictEqual(S.normSettings({ autoGap: 1000 }).autoGap, 2000);
  assert.strictEqual(S.normSettings({ autoGap: 2000 }).autoGap, 2000);
});

check('E 区 t() 中文串仍全在 EN 词典（删词条未误伤活键）', () => {
  const s = require('./helpers/i18n.js').virtualSource();
  const pair = /"((?:[^"\\]|\\.)*)"\s*:\s*"((?:[^"\\]|\\.)*)"/g;
  const EN = new Set([...s.slice(s.indexOf('var EN'), s.indexOf('var JA')).matchAll(pair)].map((m) => JSON.parse('"' + m[1] + '"')));
  for (const f of ['src/options.js', 'src/popup.js', 'src/background.js']) {
    const miss = [];
    for (const m of rd(f).matchAll(/\bt\(\s*'((?:[^'\\]|\\.)*)'\s*\)/g)) {
      const key = m[1].replace(/\\n/g, '\n').replace(/\\'/g, "'");
      if (/[一-鿿]/.test(key) && !EN.has(key)) miss.push(key);
    }
    assert.deepStrictEqual(miss, [], f + ' 漏译 ' + miss.slice(0, 5).join(' | '));
  }
});

console.log('\n第十二轮 E 区：' + pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
