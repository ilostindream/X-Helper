// 第二十一轮 E 区：manifest/设置/i18n/background 对齐（vs 商店版 0.1.26）
// 媒体备份不恢复；品牌 X助手；不升版 1.9.277。run_all.js 自动收集 test_*.js。
const fs = require('fs'); const path = require('path'); const assert = require('assert'); const vm = require('vm');
const R = path.join(__dirname, '..'); const rd = (p) => fs.readFileSync(path.join(R, p), 'utf8');
let pass = 0, fail = 0;
const check = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

check('background 回环 Ollama 无 Key 可生成（原版 byok apiKey 可选），非回环仍要求 Key', () => {
  const bg = rd('src/background.js');
  assert.ok(bg.includes('loopbackBase'), '回环判定');
  assert.ok(bg.includes("if (!cfg.key && !loopbackBase) throw new Error(L3('未设置 API Key"), '仅非回环拦空 Key（第九轮 D 文案带下一步，前缀不变）');
  assert.ok(!bg.includes("'Authorization': 'Bearer ' + cfg.key,\n            'Accept'"), '不再无条件发空 Bearer');
  assert.ok(bg.includes("headers: key ? { 'Authorization': 'Bearer ' + key } : {}"), 'testLLM 同口径');
  // options 保存提示不误报回环不可用
  assert.ok(rd('src/options.js').includes('cfg.key || /^https?:\\/\\/(localhost|127\\.0\\.0\\.1'), 'options 回环不误报');
});

check('background claim 续租 rid 与落盘/release 同截 128', () => {
  const bg = rd('src/background.js');
  assert.ok(bg.includes("all[msg.key].rid !== String(msg.rid || '').slice(0, 128)"), 'renew 截断比对');
  assert.ok(!bg.includes('all[msg.key].rid !== msg.rid'), '无未截断比对残留');
});

check('options 流速过滤数字回填钳制值、手机导入 trim/CRLF 同口径', () => {
  const op = rd('src/options.js');
  assert.ok(op.includes("$('rfShortRate').value = rf.shortRate"), 'rf 回填');
  assert.ok(op.includes("String(j.notes || '').replace(/\\r\\n?/g, '\\n').trim().slice(0, 2000)"), 'mobile notes 归一');
  assert.ok(op.includes("String(j.key || '').trim().slice(0, 500)"), 'mobile key trim');
});

check('options 权限说明 alarms 明示版本检查 GET 且 en/ja 可译', () => {
  const line = 'alarms：每 6 小时向 xhelper.pages.dev/version.json 只读 GET 最新版本号（不带 Cookie、不含账号与本机数据，未配对网站联动也会发）。';
  assert.ok(rd('src/options.html').includes(line), 'options 含披露');
  const ctx = { console, navigator: { language: 'en', languages: ['en'] } }; ctx.window = ctx; vm.createContext(ctx);
  require('./helpers/i18n.js').loadInto(ctx);
  assert.notStrictEqual(ctx.XAM.I18n.translate('en', line), line, 'en 可译');
  assert.notStrictEqual(ctx.XAM.I18n.translate('ja', line), line, 'ja 可译');
});

check('文档口径：README 热度默认阈值、STORE 资产、清单 9 域名/版本检查/关系梳理', () => {
  const readme = rd('README.md');
  assert.ok(readme.includes('默认 10k') && readme.includes('默认 1k'), 'heat 默认 10000/1000');
  assert.ok(!readme.includes('也无需 Pro 门控'), '流速过滤不再宣称无 Pro 门控');
  assert.ok(rd('STORE.md').includes('不在仓库内'), 'STORE 资产不在仓库明示');
  const clPath = path.join(R, 'store-assets/SUBMISSION-CHECKLIST.md');
  if (!fs.existsSync(clPath)) { console.log('  skip store-assets 未入仓'); return; }
  const cl = fs.readFileSync(clPath, 'utf8');
  assert.ok(cl.includes('9 个 AI 服务商域名'), '清单 9 域名');
  assert.ok(cl.includes('除每 6 小时一次版本检查只读 GET 外'), '清单未配对口径');
  assert.ok(!cl.includes('关系手帐'), '清单旧名已改关系梳理');
});

check('manifest 不升版、无媒体备份/服务端/Grok 生图/post-markdown 引入', () => {
  const man = JSON.parse(rd('manifest.json'));
  assert.strictEqual(man.version, '1.9.283');
  assert.ok(!JSON.stringify(man).match(/downloads|twimg|media[-_]?backup|xguru\.org|post-markdown|grok-image/i));
});

console.log('\n第二十一轮 E 区：' + pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
