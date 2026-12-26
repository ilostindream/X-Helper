// 第二十五轮 E 区深度对比排查：manifest/background/设置/i18n/文档（不升版 1.9.277）
// 对照商店版 0.1.26 manifest/_locales/background/update-check 与咱们 E 区文件。
'use strict';
const fs = require('fs'); const path = require('path'); const vm = require('vm'); const assert = require('assert');
const R = path.join(__dirname, '..'); const rd = (p) => fs.readFileSync(path.join(R, p), 'utf8');
let pass = 0, fail = 0;
const check = (name, fn) => { try { fn(); pass++; console.log(' ✓ ' + name);} catch (e) { fail++; console.log(' ✗ ' + name + ' — ' + e.message);}};

const manifest = JSON.parse(rd('manifest.json'));

check('manifest 权限口径：storage/unlimitedStorage/alarms，无 downloads/nativeMessaging（媒体备份清零）', () => {
assert.deepStrictEqual(manifest.permissions.slice().sort(), ['alarms', 'storage', 'unlimitedStorage']);
assert.ok(!manifest.optional_permissions, '无 optional_permissions（原版 nativeMessaging 不移植）');
assert.ok(!JSON.stringify(manifest).includes('twimg'), '无媒体域名权限');
assert.ok(!JSON.stringify(manifest).includes('xguru.org'), '无原版服务端域名');
});

check('manifest 引用文件全部存在，content_scripts 六段与 STORE 计数一致（round11 去重注入/第五轮 B document_end）', () => {
const refs = [];
manifest.content_scripts.forEach((cs) => { refs.push(...cs.js,...(cs.css || []));});
manifest.web_accessible_resources.forEach((w) => refs.push(...w.resources));
refs.push(...Object.values(manifest.icons), manifest.background.service_worker,
manifest.action.default_popup, manifest.options_page);
refs.forEach((p) => assert.ok((p.includes('*') ? fs.readdirSync(path.join(R, path.dirname(p))).length > 0 : fs.existsSync(path.join(R, p))), '缺失 ' + p));
assert.strictEqual(manifest.content_scripts.length, 6); // 第五轮 B 新增 document_end 段
assert.strictEqual(manifest.content_scripts[1].js.length, 33); // loading-dance/payout-feedback 注入已摘
assert.ok(rd('STORE.md').includes('33 文件'), 'STORE 计数同步');
assert.ok(!refs.some((p) => /post-markdown|grok-image|media-backup/.test(p)), 'post-markdown/Grok生图/媒体备份不进包');
});

check('manifest optional_host 与 STORE 逐条说明对齐（9 服务商+xhelper+xarticle+通配+回环）', () => {
assert.strictEqual(manifest.optional_host_permissions.length, 14); // 第十八轮 B 补 http://[::1]/* 回环候选
const store = rd('STORE.md');
manifest.optional_host_permissions.forEach((h) => {
const host = h.replace('https://', '').replace('http://', '').replace('/*', '');
assert.ok(store.includes(host), 'STORE 未说明 ' + h);
});
manifest.host_permissions.forEach((h) => {
assert.ok(store.includes(h.replace('https://', '').replace('/*', '')), 'STORE 未说明 host ' + h);
});
});

check('_locales 三语键齐、品牌 X助手、描述不超 Chrome 132 字上限', () => {
const loc = {};
['en', 'ja', 'zh_CN'].forEach((l) => { loc[l] = JSON.parse(rd('_locales/' + l + '/messages.json'));});
const keys = Object.keys(loc.zh_CN).sort();
assert.deepStrictEqual(Object.keys(loc.en).sort(), keys);
assert.deepStrictEqual(Object.keys(loc.ja).sort(), keys);
assert.strictEqual(loc.zh_CN.appName.message, 'X助手');
assert.strictEqual(manifest.default_locale, 'zh_CN');
Object.values(loc).forEach((m) => Object.values(m).forEach((v) => {
assert.ok(v.message.length <= 132, '超长 ' + v.message);
assert.ok(!/XGuru|蓝V大神|媒体备份/.test(v.message), '品牌/残留 ' + v.message);
}));
});

check('i18n 词典 en/ja 键数一致，协议标记恒等不被 t() 洗空', () => {
const core = require('./helpers/i18n.js').virtualSource();
const pure = core.slice(core.indexOf('/* PURE:BEGIN */'), core.indexOf('/* PURE:END */'));
const ctx = {}; vm.createContext(ctx);
vm.runInContext(pure + ';this.EN=EN;this.JA=JA;', ctx);
assert.strictEqual(Object.keys(ctx.EN).length, Object.keys(ctx.JA).length);
['【优化版】', '【备选 A】', '【备选 B】', '【诊断】', '【说话风格·最高优先级】'].forEach((k) => {
assert.strictEqual(ctx.EN[k], k, 'EN ' + k);
assert.strictEqual(ctx.JA[k], k, 'JA ' + k);
});
});

check('background 无 Grok 生图/post-markdown/媒体备份处理器，服务端未上线如实标注', () => {
const bg = rd('src/background.js');
assert.ok(!bg.includes("msg.type === 'xam_grok_image'"), '无生图入口');
assert.ok(!/post-markdown|mediaBackup|媒体备份功能/.test(bg), '无残留功能');
assert.ok(bg.includes('待 Stone 拍板、未移植'), '生图待拍板未移植');
assert.ok(rd('src/update-check-background.js').includes('服务端尚未上线'), 'version.json 未上线标注');
});

check('background bridge/pro 请求显式不带 Cookie（与 xrFetch/update-check 同口径）', () => {
const bg = rd('src/background.js');
assert.ok(bg.includes("Object.assign({ signal: ctl.signal, credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' }"), 'bridgeFetchJson'); // 0.1.30 第六轮固定域带令牌不跟跳转
assert.ok(/PRO_API_BASE[\s\S]{0,200}credentials: 'omit'/.test(bg), 'proFetch');
});

check('设置/弹窗文案与现行口径一致（巡检 mentions+代点发送、弹窗副标题、Key 去向）', () => {
const opt = rd('src/options.html'), pop = rd('src/popup.html');
assert.ok(opt.includes('只读抓取通知 All+Mentions 双路接口'), '巡检主动抓取如实');
assert.ok(!opt.includes('自动巡检只读页面自己加载的响应，零额外请求'), '旧零请求表述清除');
assert.ok(!pop.includes('只读取页面已加载的数据'), '弹窗副标题更新');
assert.ok(opt.includes('只随请求发往你填写的接口，不经过开发者服务器'), 'Key 去向如实');
assert.ok(opt.includes('版本更新检查的只读 GET 除外'), '网站联动例外标注');
});

check('privacy.html 无未渲染 Markdown，STORE 隐私正文与 privacy.html 同口径', () => {
const priv = rd('docs/privacy.html'), store = rd('STORE.md');
assert.ok(!priv.includes('**'), 'privacy 无 ** 残留');
assert.ok(!priv.includes('现行默认；'), '无杂散分号');
['服务端尚未上线', '许可与配对令牌永不导出', '不提供 Grok 生图', '页面 localStorage'].forEach((s) => {
assert.ok(priv.includes(s), 'privacy 缺 ' + s);
assert.ok(store.includes(s), 'STORE 缺 ' + s);
});
});

check('文档版本与定版口径：280、媒体备份不恢复、post-markdown 不做、Pro 未上线', () => {
assert.strictEqual(manifest.version, '1.9.283');
const readme = rd('README.md'), store = rd('STORE.md'), log = rd('CHANGELOG.md');
[readme, store].forEach((d) => assert.ok(d.includes('1.9.283')));
assert.ok(log.includes('媒体备份不恢复') && log.includes('post-markdown、媒体备份按定不做'));
assert.ok(log.includes('Grok 生图待 Stone 拍板未移植'));
assert.ok(readme.includes('Pro 服务端未上线') && store.includes('服务端未上线'));
assert.ok(!/媒体备份(功能)?(已恢复|重新上线)/.test(readme + store), '不宣称恢复');
});

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail? 1: 0);
