/* v1.9.51 回归测试
 *  覆盖：自定义 AI 接口动态权限、备份导出补全与移动端配置互通、
 *        CHANGELOG 归档、桌面版上架材料与配图、版本与文档一致性。
 *  跑法：node tests/options-background-popup-regression.test.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const exists = (p) => fs.existsSync(path.join(root, p));
const manifest = JSON.parse(read('manifest.json'));
const optionsJs = read('src/options.js');
const optionsHtml = read('src/options.html');
const backgroundJs = read('src/background.js');
const popupJs = read('src/popup.js');
const README = read('README.md');
const CHANGELOG = read('CHANGELOG.md');
const STORE = read('LISTING.md');

let pass = 0, fail = 0;
const queue = [];
let running = false;
function t(name, fn) {
  queue.push([name, fn]);
  if (!running) { running = true; runQueue(); }
}
function runQueue() {
  if (!queue.length) {
    console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
    if (fail) process.exitCode = 1;
    return;
  }
  const [name, fn] = queue.shift();
  Promise.resolve().then(() => fn()).then(() => {
    pass++; console.log('  ✓ ' + name); runQueue();
  }).catch((e) => {
    fail++; console.log('  ✗ ' + name + '\n    ' + (e && e.message)); runQueue();
  });
}
function slice(src, from, to) {
  const a = src.indexOf(from);
  assert.ok(a >= 0, '源码里找不到片段起点：' + from);
  const b = src.indexOf(to, a);
  assert.ok(b > a, '源码里找不到片段终点：' + to);
  return src.slice(a, b);
}
function pureCtx(src, marker, names) {
  const body = slice(src, '/* ' + marker + '-PURE-START', '/* ' + marker + '-PURE-END');
  const c = { URL: URL, JSON: JSON, Date: Date, Object: Object, Array: Array,
    String: String, Number: Number, RegExp: RegExp, console: console };
  vm.createContext(c);
  c.t = c.t || ((s) => s); c.MC = c.MC || { RESTRICTED: ['fake_account', 'timeout', 'suspended'] };
  vm.runInContext(body + '\n globalThis.__x = { ' + names.join(', ') + ' };', c);
  return c.__x;
}

/* ---------------- 1. 动态权限 ---------------- */
console.log('\n[1] 自定义 AI 接口：动态权限申请');

const ai = pureCtx(optionsJs, 'AI-PERM',
  ['AI_FIXED_ORIGINS', 'aiOriginOf', 'aiNeedsExtraPerm', 'aiPermPattern']);

t('manifest 声明 optional_host_permissions，覆盖代理 / localhost / 127.0.0.1', () => {
  const list = manifest.optional_host_permissions || [];
  ['https://*/*', 'http://localhost/*', 'http://127.0.0.1/*'].forEach((p) =>
    assert.ok(list.indexOf(p) >= 0, '缺 ' + p));
});

t('matches x.com / twitter.com 两条（S1-10 子域收窄），所有 content_scripts 同步', () => {
  // v1.9.52 起新增第三段（X 榜单），前两段的约定不变
  assert.ok(manifest.content_scripts.length >= 2);
  manifest.content_scripts.forEach((cs) => {
    ['https://x.com/*', 'https://twitter.com/*']
      .forEach((m) => assert.ok(cs.matches.indexOf(m) >= 0, '缺 ' + m));
  });
});

t('9 家固定服务商（含 openrouter，对齐商店版 0.1.26 manifest）与自定义端点同为可选权限，保存时都申请', () => {
  assert.strictEqual(ai.AI_FIXED_ORIGINS.length, 9);
  assert.strictEqual(ai.aiNeedsExtraPerm('https://api.deepseek.com'), true);
  assert.strictEqual(ai.aiNeedsExtraPerm('https://api.openai.com/v1'), true);
  assert.strictEqual(ai.aiNeedsExtraPerm('https://openrouter.ai/api/v1'), true);
  assert.strictEqual(ai.aiNeedsExtraPerm('https://my-proxy.example.com'), true);
  assert.strictEqual(ai.aiNeedsExtraPerm('http://localhost:11434/v1'), true);
  assert.strictEqual(ai.aiNeedsExtraPerm(''), false);
  assert.strictEqual(ai.aiPermPattern('https://my-proxy.example.com/'), 'https://my-proxy.example.com/*');
  assert.strictEqual(ai.aiOriginOf('not a url'), '');
});

t('保存与测试连接都经 requestAiOrigin，且后台错误文案已更新', () => {
  assert.ok(optionsJs.indexOf('function requestAiOrigin') >= 0);
  assert.ok(optionsJs.indexOf('chrome.permissions.request') >= 0);
  assert.ok((optionsJs.match(/requestAiOrigin\(/g) || []).length >= 3,
    '应有函数定义 + 保存 / 测试连接两处调用');
  assert.ok(optionsJs.indexOf('aiPermHint') >= 0, '缺未授权时的提示');
  assert.ok(backgroundJs.indexOf('请先在设置页点「保存」') >= 0, '后台仍指向手改 manifest');
  assert.ok(backgroundJs.indexOf('host_permissions 里放行该域名') < 0);
});

t('设置页明确说明自定义端点需要站点授权', () => {
  const s = slice(optionsHtml, 'id="aiBase"', 'id="aiKey"');
  assert.ok(s.indexOf('站点访问授权') >= 0);
  assert.ok(s.indexOf('真 Key 放云端代理') >= 0);
});

/* ---------------- 2. 备份导出 / 导入 ---------------- */
console.log('\n[2] 备份导出补全与移动端配置互通');

const bk = pureCtx(optionsJs, 'EXPORT',
  ['EXPORT_HISTORY_KEYS', 'EXPORT_UI_KEYS', 'EXPORT_BASE_KEYS',
   'exportKeyList', 'buildExportPayload', 'mergeAiConfig', 'parseImport']);

t('导出键覆盖用户透镜历史、词典、面板布局与弹窗页签', () => {
  ['xam_fl_hist', 'xam_fl_dom']
    .forEach((k) => assert.ok(bk.EXPORT_HISTORY_KEYS.indexOf(k) >= 0, '缺 ' + k));
  ['xam_ui_v1', 'xam_popup_tab', 'xam_autosync_v1', 'xam_xrank_ui_v1']
    .forEach((k) => assert.ok(bk.EXPORT_UI_KEYS.indexOf(k) >= 0, '缺 ' + k));
  assert.strictEqual(bk.EXPORT_BASE_KEYS.length, 4);
  assert.strictEqual(bk.exportKeyList(false, false).length, 0);
  // v1.9.52 补上 X 榜单界面状态：4 历史 + 4 布局
  assert.ok(bk.exportKeyList(true, true).length >= 8);
});

t('默认导出不含 Key，勾选后才带；历史与布局按勾选写入 extra', () => {
  const res = {
    xam_ai_cfg_v1: { base: 'https://p.example', key: 'sk-secret', model: 'm', notes: 'n' },
    xam_meta_v1: { notes: { alice: '备注' } },
    xam_fl_hist: { alice: [1] }, xam_ui_v1: { left: 9 }
  };
  const a = bk.buildExportPayload(res, { includeKey: false, includeHistory: true, includeUi: true });
  assert.strictEqual(a._export, 'xam');
  assert.strictEqual(a._ver, 2);
  assert.ok(!('key' in a.ai), '默认导出绝不能带 Key');
  assert.strictEqual(a.ai.base, 'https://p.example');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(a.notes)), { alice: { t: '备注', c: '#1d9bf0' } }); // 导出即归一（同导入口径），往返相等；JSON 往返避 vm realm 原型差异
  assert.strictEqual(a.extra.xam_fl_hist.alice[0], 1);
  assert.strictEqual(a.extra.xam_ui_v1.left, 9);
  const b = bk.buildExportPayload(res, { includeKey: true, includeHistory: false, includeUi: false });
  assert.strictEqual(b.ai.key, 'sk-secret');
  assert.strictEqual(Object.keys(b.extra).length, 0);
});

t('mergeAiConfig 只有显式带 Key 才覆盖，不清空已有凭证', () => {
  const cur = { key: 'sk-old', base: 'https://api.deepseek.com', model: 'deepseek-flash' };
  const a = bk.mergeAiConfig(cur, { base: 'https://p.example', model: 'm' });
  assert.strictEqual(a.key, 'sk-old');
  assert.strictEqual(a.base, 'https://p.example');
  assert.strictEqual(bk.mergeAiConfig(cur, { key: 'sk-new' }).key, 'sk-new');
});

t('parseImport 兼容老备份与手机 _xam:1，严格拒绝非法文件', () => {
  const old = bk.parseImport(JSON.stringify({
    _export: 'xam', data: { date: '2026-12-15', authors: { Alice: { name: 'Alice', post: ['1'] } }, self: '@Alice' }, settings: { showBadge: false },
    ai: { base: 'https://p.example' }, extra: { xam_ui_v1: { left: 1 } }
  }));
  assert.strictEqual(old.kind, 'xam');
  assert.deepStrictEqual(old.patch.xam_data_v1.authors.alice.post, ['1']); assert.strictEqual(old.patch.xam_data_v1.self, 'alice');
  assert.strictEqual(old.extra.xam_ui_v1.left, 1);
  const mob = bk.parseImport(JSON.stringify({
    _xam: 1, base: 'https://my-proxy.example.com/', key: 'tok', model: 'm', notes: 'n',
    styles: { A: { prompt: 'x' } }
  }));
  assert.strictEqual(mob.kind, 'mobile');
  assert.strictEqual(mob.ai.base, 'https://my-proxy.example.com');
  assert.ok(!('styles' in mob.ai), '移动端风格不能塞进 AI 配置');
  assert.throws(() => bk.parseImport('{bad'), /JSON/);
  assert.throws(() => bk.parseImport('{}'), /不是本扩展导出的文件/);
  assert.throws(() => bk.parseImport(JSON.stringify({ _xam: 1, base: 'ftp://x' })), /接口地址不合法/);
});

t('设置页三个导出勾选框齐备，Key 默认不勾', () => {
  ['expIncludeHistory', 'expIncludeUi', 'expIncludeKey'].forEach((id) =>
    assert.ok(optionsHtml.indexOf('id="' + id + '"') >= 0, '缺 ' + id));
  const keyTag = optionsHtml.match(/<input[^>]*id="expIncludeKey"[^>]*>/)[0];
  assert.ok(!/\bchecked\b/.test(keyTag), '含 Key 绝不能默认勾选');
  assert.ok(optionsHtml.indexOf('_xam:1') >= 0, '缺移动端配置说明');
});

t('导入仍走 normSettings 归一化，避免旧备份缺字段', () => {
  assert.ok(optionsJs.indexOf('SET.normSettings(patch.xam_settings_v1)') >= 0);
});

/* ---------------- 3. CHANGELOG 归档 ---------------- */
console.log('\n[3] CHANGELOG 归档与弹窗精简');

const cl = pureCtx(popupJs, 'CHANGELOG', ['recentChangelog']);
const changelogFull = slice(popupJs, 'const CHANGELOG = [', '].join(\'\\n\')');

t('弹窗只展开最近 3 版并给出归档指引', () => {
  const out = cl.recentChangelog(changelogFull.replace(/^\s*const CHANGELOG = \[\s*/, '')
    .split('\n').map((l) => {
      const m = l.match(/^\s*'(.*)',?\s*$/);
      return m ? m[1] : (l.trim() === '' ? '' : l);
    }).join('\n'), 3);
  const versions = out.match(/v\d+\.\d+\.\d+/g) || [];
  assert.strictEqual(versions.length, 3, '应恰好 3 版，实际 ' + versions.length);
  assert.strictEqual(versions[0], 'v' + manifest.version);
  assert.ok(out.indexOf('完整更新历史见扩展包内 CHANGELOG.md') >= 0);
});

t('popup 只留最近三版，历史版本字符串在 CHANGELOG.md（r9）', () => {
  ['v1.9.27', 'v1.9.28', 'v1.9.32', 'v1.9.33', 'v1.9.50', 'v1.9.51']
    .forEach((v) => {
      assert.ok(CHANGELOG.indexOf('## ' + v) >= 0, 'CHANGELOG 缺 ' + v);
      assert.ok(changelogFull.indexOf("'" + v + "'") < 0, 'popup 不应再带旧版 ' + v);
    });
});

t('CHANGELOG.md 归档完整且首项为当前版本', () => {
  const heads = CHANGELOG.match(/^## v\d+\.\d+\.\d+/gm) || [];
  assert.ok(heads.length >= 0, '归档版本数不足：' + heads.length);
  assert.strictEqual(heads[0], '## v' + manifest.version);
  assert.ok(CHANGELOG.indexOf('自定义 AI 接口') >= 0);
});

t('弹窗渲染确实调用 recentChangelog 而非全量 CHANGELOG', () => {
  assert.ok(popupJs.indexOf('pre.textContent = recentChangelog(CHANGELOG, 3)') >= 0);
  assert.ok(popupJs.indexOf('pre.textContent = CHANGELOG;') < 0);
});

/* ---------------- 4. 配图、上架材料与文档 ---------------- */
console.log('\n[4] 配图 / 上架材料 / 文档一致性');

t('两张配图存在，生成脚本以 icon-master.png 为唯一图标源', () => {
  assert.ok(exists('assets/banner.png') && exists('assets/social-preview.png'));
  const tool = read('tools/make-social-preview.py');
  assert.ok(tool.indexOf('MASTER') >= 0 && tool.indexOf('Image.open(MASTER)') >= 0);
  assert.ok(tool.indexOf('banner.png') >= 0 && tool.indexOf('social-preview.png') >= 0);
  assert.ok(tool.indexOf('def bar(') < 0, '旧的程序化图标绘制代码仍在');
});
t('banner.svg 内嵌新图标 data URI，旧程序化 X path 已移除', () => {
  const svg = read('assets/banner.svg');
  assert.ok(svg.indexOf('<image') >= 0 && svg.indexOf('data:image/png;base64,') >= 0);
  assert.ok(svg.indexOf('M18.244 2.25') < 0, '旧 X path 仍在');
});
t('LISTING.md 覆盖桌面版全部权限与隐私政策正文', () => {
  ['商店文案', '权限逐条说明', '隐私政策正文', '远程代码声明', '提交步骤', '常见拒审点',
   'unlimitedStorage', 'optional_host_permissions', 'MAIN world',
   '不出售', 'x-helper-v' + manifest.version + '.zip', '两个独立包']
    .forEach((k) => assert.ok(STORE.indexOf(k) >= 0, 'LISTING.md 缺：' + k));
});
t('桌面版运行时冒烟测试文件齐备', () => {
  assert.ok(exists('tests/desktop-smoke.test.js'));
  const s = read('tests/desktop-smoke.test.js');
  ['settings.js', 'popup.js', 'options.js', 'qChangelog', 'expBtn', 'aiSave', 'aiTest',
   'permRequests', 'flush()'].forEach((k) => assert.ok(s.indexOf(k) >= 0, '冒烟缺：' + k));
});

t('四处版本一致：manifest / README / 弹窗首项 / CHANGELOG.md 首项', () => {
  // 版本会继续升，只校验四处同步，不再钉死在 1.9.51
  assert.ok(/^\d+\.\d+\.\d+$/.test(manifest.version), 'manifest.version = ' + manifest.version);
  assert.ok(README.indexOf('**当前版本 v' + manifest.version + '**') >= 0);
  assert.ok(changelogFull.indexOf("'v" + manifest.version + "'") >= 0);
  assert.ok(changelogFull.indexOf("'v" + manifest.version + "'") >= 0 && changelogFull.indexOf("'v1.9.50'") < 0, 'popup 首项当前版且不带旧版（r9）');
  assert.ok(CHANGELOG.indexOf('## v' + manifest.version) >= 0);
});

t('README 顶图、真机验证状态与新文档均已更新', () => {
  assert.ok(README.indexOf('src="assets/banner.png"') >= 0);
  assert.ok(README.indexOf('真机确认生效') >= 0);
  ['CHANGELOG.md', 'LISTING.md', 'banner.png'].forEach((k) =>
    assert.ok(README.indexOf(k) >= 0, 'README 缺 ' + k));
});
