'use strict';
// 评论 AI 回复末尾围栏残留（```json）回归：中央净化 + 巡检解析全链
const T = require('../src/text-core.js');
globalThis.XAM = globalThis.XAM || {};
globalThis.XAM.Text = T;
const RR = require('../src/reply-review-core.js');
let pass = 0, fail = 0;
const eq = (name, got, want) => { if (got === want) pass++; else { fail++; console.log('FAIL', name, JSON.stringify(got), '!=', JSON.stringify(want)); } };

const body = '延迟降下来那一下手感最明显，之前卡半秒现在基本感觉不到。就是不知道高负载时还稳不稳。';
eq('截图原样', T.sanitizeDraft(body + '\n\n```json'), body);
eq('大写JSON', T.sanitizeDraft('正文\n```JSON  '), '正文');
eq('粘连尾', T.sanitizeDraft('正文```json'), '正文');
eq('波浪围栏', T.sanitizeDraft('正文\n~~~json'), '正文');
eq('四反引号', T.sanitizeDraft('正文\n````json'), '正文');
eq('围栏加meta对象', T.sanitizeDraft('正文\n```json\n{"risk":"none"}'), '正文');
eq('围栏加截断碎片', T.sanitizeDraft('正文\n```json\n[{"id":"123"'), '正文');
eq('围栏加risk行', T.sanitizeDraft('正文\n```json\nrisk: none'), '正文');
eq('risk行加围栏', T.sanitizeDraft('正文 risk: none\n```json'), '正文');
eq('行尾空格risk', T.sanitizeDraft('好用，省事。 risk: none'), '好用，省事。');
eq('正文中间不误删', T.sanitizeDraft('正文里提到 ```json 是格式，别删'), '正文里提到 ```json 是格式，别删');
eq('正文中间risk不误删', T.sanitizeDraft('他说 risk: none 是什么意思'), '他说 risk: none 是什么意思');
eq('合法JSON示例保留', T.sanitizeDraft('示例：\n```json\n{"a":1}\n```'), '示例：\n```json\n{"a":1}');
eq('巡检解析全链', RR.parseDraftResponse(JSON.stringify([{ id: '1', reply: '手感丝滑多了。\n\n```json', risk: 'none' }]), [{ id: '1' }])[0].draft, '手感丝滑多了。');
eq('巡检净化委托', RR.sanitizeDraft(body + '\n\n```json'), body);

console.log(`gapfill40: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
