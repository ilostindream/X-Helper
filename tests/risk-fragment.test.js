'use strict';
/* 第二十二轮 D：极简回复正文后带 {"risk 残片（Stone 实测截图）。
 * 根因链：aiGenerate 先 fitMaxChars(14) 截断、后 insertReply 才 cleanDraft，
 * 完整 {"risk":"none"} 被切成 {"risk 后旧净化认不出；且 sanitizeDraft 本身
 * 只认换行后的完整元数据，同行/截断/JSON 在正文前等变体全漏。 */
const fs = require('fs'); const path = require('path');
const T = require('../src/text-core.js');
require('../src/text-core.js');
const R = require('../src/reply-review-core.js');
let pass = 0, fail = 0;
const eq = (name, got, want) => { if (got === want) pass++; else { fail++; console.log('FAIL', name, JSON.stringify(got), '!=', JSON.stringify(want)); } };
const S = (x) => T.sanitizeDraft(x);

// —— 正文后带 JSON：完整 / 同行 / 无空格 / 截断各阶段 ——
eq('截图原样截断残片', S('说得对，确实如此 {"risk'), '说得对，确实如此');
eq('同行完整JSON', S('说得对 {"risk":"none"}'), '说得对');
eq('无空格完整JSON', S('说得对{"risk":"none","riskNote":""}'), '说得对');
eq('换行截断无闭合', S('说得对\n{"risk":"none","riskNote":"无"'), '说得对');
eq('截断到冒号', S('说得对 {"risk":'), '说得对');
eq('截断到值中段', S('说得对 {"risk":"no'), '说得对');
eq('截断到键中段', S('说得对 {"riskN'), '说得对');
eq('截断risk_note键', S('说得对 {"risk_no'), '说得对');
eq('字段序id在前', S('说得对 {"id":"123456","risk":"review","riskNote":"需核实"}'), '说得对');
eq('字段序riskNote在前', S('说得对 {"riskNote":"","risk":"none"}'), '说得对');
eq('无大括号碎片', S('说得对, "risk": "none"}'), '说得对');
eq('单引号碎片', S("说得对 {'risk': 'none'}"), '说得对');
eq('数组包裹尾', S('说得对 [{"id":"1","reply":"说得对","risk":"none"}]'), '说得对');
eq('尾随逗号截断', S('说得对 {"risk":"none",'), '说得对');
eq('尾随半个reply键', S('说得对 {"id":"123456","risk":"none","rep'), '说得对');
eq('附加未知字段', S('说得对 {"risk":"none","confidence":0.9}'), '说得对');
eq('嵌套值变体', S('说得对 {"risk":"none","meta":{"src":"ai"}}'), '说得对');

// —— JSON 后带正文 / 完整 JSON / 字段顺序 ——
eq('risk对象在正文前', S('{"risk":"none"}说得对'), '说得对');
eq('risk对象换行正文', S('{"risk":"none","riskNote":""}\n说得对'), '说得对');
eq('id+risk在正文前', S('{"id":"123456","risk":"none"} 说得对'), '说得对');
eq('完整JSON', S('{"id":"1","reply":"说得对","risk":"none","riskNote":""}'), '说得对');
eq('risk在reply前完整', S('{"risk":"none","reply":"说得对"}'), '说得对');
eq('risk在reply前截断reply', S('{"risk":"none","reply":"说得对'), '说得对');
eq('reply后截断risk', S('{"reply":"说得对","risk":"no'), '说得对');
eq('无大括号字段串', S('"reply":"说得对","risk":"none"'), '说得对');
eq('纯risk对象为空', S('{"risk":"none","riskNote":""}'), '');

// —— 围栏包裹 / 围栏残留 ——
eq('围栏包JSON', S('```json\n{"risk":"none","reply":"说得对"}\n```'), '说得对');
eq('围栏包正文加尾JSON', S('```\n说得对 {"risk":"none"}\n```'), '说得对');
eq('未闭合围栏正文加尾', S('```json\n说得对 {"risk":"none"}'), '说得对');
eq('同行围栏尾', S('说得对 ```json {"risk":"none"}'), '说得对');
eq('换行围栏截断尾', S('说得对\n```json\n{"risk'), '说得对');
eq('围栏尾带闭合围栏', S('说得对\n```json\n"risk":"none"\n```'), '说得对');

// —— 正常正文不误伤 ——
eq('正文中间risk', S('他说 risk: none 是什么意思'), '他说 risk: none 是什么意思');
eq('讨论risk字段非枚举值', S('这个字段叫 {"risk": "high"}'), '这个字段叫 {"risk": "high"}');
eq('合法代码示例尾', S('示例代码：{"id": 123, "text": "hi"}'), '示例代码：{"id": 123, "text": "hi"}');
eq('正文中间JSON后有话', S('字段 {"risk":"none"} 是这样写的，你看'), '字段 {"risk":"none"} 是这样写的，你看');
eq('普通正文', S('说得对，确实如此。'), '说得对，确实如此。');
eq('大括号表情尾', S('哈哈哈 {笑}'), '哈哈哈 {笑}');
eq('英文正文', S('Exactly, well said.'), 'Exactly, well said.');

// —— 巡检批量解析：字段顺序变化 / 截断 / reply 内带残片 ——
const cand = [{ id: '111', text: '原评论' }, { id: '222', text: '另一条' }];
const drafts = (raw) => R.parseDraftResponse(raw, cand).map((x) => x.draft);
eq('巡检正常', drafts('[{"id":"111","reply":"说得对","risk":"none","riskNote":""}]')[0], '说得对');
eq('巡检risk在前', drafts('[{"risk":"none","reply":"说得对","id":"111"}]')[0], '说得对');
eq('巡检reply内带残片', drafts('[{"id":"111","reply":"说得对 {\\"risk\\":\\"none\\"}","risk":"none"}]')[0], '说得对');
eq('巡检reply内截断残片', drafts('[{"id":"111","reply":"说得对 {\\"risk","risk":"none"}]')[0], '说得对');
eq('巡检截断risk在前', drafts('[{"risk":"none","id":"111","reply":"说得对')[0], '说得对');
eq('巡检围栏截断', drafts('```json\n[{"id":"111","reply":"说得对","risk":"no')[0], '说得对');

// —— reply-review-core 回退净化（text-core 缺席时同口径） ——
{
  const saved = globalThis.XAM.Text;
  delete globalThis.XAM.Text;
  try {
    eq('回退截断残片', R.sanitizeDraft('说得对，确实如此 {"risk'), '说得对，确实如此');
    eq('回退同行完整', R.sanitizeDraft('说得对 {"risk":"none","riskNote":""}'), '说得对');
    eq('回退JSON在前', R.sanitizeDraft('{"risk":"none"}说得对'), '说得对');
    eq('回退截断reply', R.sanitizeDraft('{"risk":"none","reply":"说得对'), '说得对');
    eq('回退不误伤', R.sanitizeDraft('这个字段叫 {"risk": "high"}'), '这个字段叫 {"risk": "high"}');
  } finally { globalThis.XAM.Text = saved; }
}

// —— 极简回复链路：先净化后截字数（源码守卫） ——
const content = fs.readFileSync(path.join(__dirname, '..', 'src', 'content.js'), 'utf8');
eq('极简先净化后截断', content.includes('fitMaxChars(cleanDraft(res.text), st.maxChars)'), true);

console.log(`round22d: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
