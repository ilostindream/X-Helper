'use strict';
/* 通知人物卡/父帖/流速已删减；保留 manifest 权限、三类提醒开关、
 * inject 通知事件透传、一键暂停门控与保留文案三语。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b, m); n++; };

const manifest = JSON.parse(read('manifest.json'));
eq(manifest.permissions, ['storage', 'unlimitedStorage'], '权限未扩大');
ok(manifest.version === require('./helpers/version').EXPECTED_VERSION, '未升版');
const js = manifest.content_scripts.flatMap((c) => c.js || []);
ok(!js.some((p) => p.includes('notification-people') || p.includes('notification-parent')), '通知人物卡/父帖注入已删');

const setCtx = { console, setTimeout, clearTimeout, chrome: { storage: { local: {}, onChanged: { addListener() {} } }, runtime: {} } };
setCtx.globalThis = setCtx; setCtx.window = setCtx; setCtx.self = setCtx;
vm.createContext(setCtx);
vm.runInContext(read('src/settings.js'), setCtx);
const SET = setCtx.XAM.settings;
const dflt = SET.normSettings({});
ok(dflt.copilotAutoPeek && dflt.metricAutoPeek && dflt.replyGuardAutoPeek, '三类提醒默认开');
eq(SET.normSettings({ metricAutoPeek: false }).metricAutoPeek, false, '数据变化可独立关');

const inject = read('src/inject.js');
ok(inject.includes('captureNotificationEvents') && inject.includes("type: 'notifications'"),
  'inject 通知事件透传');
const wb = read('src/workbench.js');
ok(wb.includes("setToggle('metricAutoPeek'") && wb.includes('settings.metricAutoPeek !== false'),
  '数据变化提醒开关 UI+门控');
ok(wb.includes('__xamSpiritPause'), '一键暂停门控在位');
const en = JSON.parse(read('src/i18n-en.json')), ja = JSON.parse(read('src/i18n-ja.json'));
for (const k of ['数据变化']) ok(en[k] && ja[k], 'i18n 三语 ' + k);
console.log('align notification (subtractive) ok ' + n + ' assertions');
