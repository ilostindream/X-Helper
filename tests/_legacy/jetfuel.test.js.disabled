/* v1.9.158 收益页 Jetfuel 二进制解码 + 捕获通路测试 */
'use strict';
const assert = require('assert');
const path = require('path');
const vm = require('vm');
const fs = require('fs');
const ROOT = path.join(__dirname, '..');
const sandbox = {
  module: { exports: {} }, console, Date, Math, Number, Object, Array, String, JSON, Set, Map,
  Uint8Array, ArrayBuffer, DataView, TextDecoder, Buffer,
  atob: (s) => Buffer.from(s, 'base64').toString('binary'),
  btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/earnings-jetfuel-core.js'), 'utf8'), sandbox);
const J = sandbox.module.exports;

let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };
const eq = (a, b, m) => assert.strictEqual(a, b, m + ' (got ' + JSON.stringify(a) + ')');

// 构造 X Jetfuel 帧：0x00 + LEB128 长度 + UTF-8 字节
function frames(lines) {
  const parts = [];
  for (const s of lines) {
    const b = Buffer.from(s, 'utf8');
    let len = b.length, v = [];
    do { let x = len & 0x7f; len >>>= 7; if (len) x |= 0x80; v.push(x); } while (len);
    parts.push(Buffer.from([0x00]), Buffer.from(v), b);
  }
  return Buffer.concat(parts);
}
const b64 = (buf) => buf.toString('base64');
const LINES = [
  '原创内容奖励', '$321.96', '累计收益发放', '付款',
  '下次发放日期', 'Dec 18, 2026',
  '$68.02', 'Dec 4, 2026', '$253.94', 'Nov 20, 2026',
];

t('导出齐全', () => {
  for (const f of ['parseMoney', 'parseDate', 'decodeBase64Bytes', 'extractJetfuelStrings', 'parseOcrLines', 'parseOcrJetfuel'])
    eq(typeof J[f], 'function', 'export ' + f);
});
t('parseMoney 金额', () => {
  eq(J.parseMoney('$321.96'), 321.96, 'decimal');
  eq(J.parseMoney('$1,234.5'), 1234.5, 'comma');
  eq(J.parseMoney('321.96'), null, 'no dollar');
});
t('parseDate 三种格式', () => {
  eq(J.parseDate('Dec 18, 2026'), '2026-12-18', 'en');
  eq(J.parseDate('Nov 20, 2026'), '2026-11-20', 'en2');
  eq(J.parseDate('2026年12月18日'), '2026-12-18', 'zh');
  eq(J.parseDate('2026-12-18'), '2026-12-18', 'iso');
  eq(J.parseDate('付款'), null, 'non-date');
});
t('extractJetfuelStrings 抽出全部行（含中文）', () => {
  const got = J.extractJetfuelStrings(new Uint8Array(frames(LINES)));
  eq(got.length, LINES.length, 'line count');
  eq(got[0], '原创内容奖励', 'first');
  eq(got[1], '$321.96', 'money');
  eq(got[5], 'Dec 18, 2026', 'date');
});
t('HTML 壳页不误判', () => {
  eq(J.extractJetfuelStrings(new Uint8Array(Buffer.from('<!DOCTYPE html><html>...'))).length, 0, 'html');
});
t('parseOcrLines 累计/下次/发放记录', () => {
  const o = J.parseOcrLines(LINES);
  eq(o.status, 'enrolled', 'status');
  eq(o.total, 321.96, 'total');
  eq(o.nextPayoutDate, '2026-12-18', 'next');
  eq(o.payouts.length, 2, 'payout count');
  eq(o.payouts[0].date, '2026-12-04', 'payout1 date');
  eq(o.payouts[0].amount, 68.02, 'payout1 amount');
  eq(o.payouts[1].date, '2026-11-20', 'payout2 date');
  eq(o.payouts[1].amount, 253.94, 'payout2 amount');
});
t('parseOcrLines 无累计标签时用发放记录求和', () => {
  const o = J.parseOcrLines(['付款', '下次发放日期', 'Dec 18, 2026', '$10.00', 'Dec 4, 2026', '$5.50', 'Nov 20, 2026']);
  eq(o.total, 15.5, 'sum');
});
t('parseOcrJetfuel 端到端（base64）', () => {
  const o = J.parseOcrJetfuel(b64(frames(LINES)));
  eq(o.status, 'enrolled', 'status');
  eq(o.total, 321.96, 'total');
  eq(o.payouts.length, 2, 'payouts');
  eq(o.payouts[0].amount, 68.02, 'amount');
});
t('parseOcrJetfuel 支持 Uint8Array', () => {
  const o = J.parseOcrJetfuel(new Uint8Array(frames(LINES)));
  eq(o.payouts.length, 2, 'payouts');
});
t('非法输入返回空结果，不猜数', () => {
  for (const x of ['', 'not-base64!!!', null]) {
    const o = J.parseOcrJetfuel(x);
    eq(o.status, 'unknown', 'status ' + String(x));
    eq(o.payouts.length, 0, 'payouts ' + String(x));
  }
  eq(J.parseOcrJetfuel(b64(frames(['无金额', '随便一行']))).payouts.length, 0, 'no money');
});
t('长帧（>127 字节）LEB128 长度正确', () => {
  const long = 'A'.repeat(300);
  const got = J.extractJetfuelStrings(new Uint8Array(frames([long, '$1.00', 'Jan 1, 2026'])));
  eq(got.length, 3, '3 lines');
  eq(got[0].length, 300, 'long line intact');
});
t('捕获层对收益接口改用 arrayBuffer/base64', () => {
  const tap = fs.readFileSync(path.join(ROOT, 'src/earnings-tap.js'), 'utf8');
  assert.ok(/arrayBuffer\(\)/.test(tap), 'arrayBuffer');
  assert.ok(/'base64'/.test(tap), 'base64 encoding');
  assert.ok(/encoding:\s*encoding/.test(tap), 'emit carries encoding');
  assert.ok(/JFAPI_RE/.test(tap), 'jfapi path match');
  assert.ok(!/type: 'sync'|sync-done/.test(tap), 'no replay');
});
t('接收层按 encoding 分派 Jetfuel 解析', () => {
  const ui = fs.readFileSync(path.join(ROOT, 'src/earnings-ui.js'), 'utf8');
  assert.ok(/encoding === 'base64'/.test(ui), 'base64 branch');
  assert.ok(/JetfuelCore/.test(ui) && /parseOcrJetfuel/.test(ui), 'jetfuel parse');
  assert.ok(/onCapture\(d\.kind, d\.text, d\.encoding(?:, d\.verifiedOnly)?\)/.test(ui), 'pass encoding');
  assert.ok(/writeHistory\(r\.payouts, captureOwner\)/.test(ui), 'history wiring'); // r22b 带捕获账号盖章防晚到串号
});
t('manifest 加载顺序：jetfuel-core 在 earnings-ui 之前', () => {
  const mf = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  const iso = mf.content_scripts.find((c) => c.world === 'ISOLATED' && c.js.includes('src/earnings-ui.js'));
  assert.ok(iso, 'isolated group');
  const i = iso.js.indexOf('src/earnings-jetfuel-core.js');
  assert.ok(i >= 0, 'jetfuel core loaded');
  assert.ok(i < iso.js.indexOf('src/earnings-ui.js'), 'loaded before ui');
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
