// 智能匹配人味儿（Stone 2026-12-28）：只改智能匹配一条路。
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'content.js'), 'utf8');

let n = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); n++; };

// 智能匹配口语指令 + smart 标记
ok(/label: '智能匹配', smart: true/.test(src), 'smart flag');
ok(src.includes('只接对方说的具体词或具体事往下聊'), 'hook specific words');
ok(src.includes('半截话、只表态都行'), 'fragments allowed');
// 多样化硬规则覆盖此路
ok(src.includes('人味儿硬规则'), 'diversity hard rules');
ok(src.includes('禁止「结论+理由」') && src.includes('禁止总结升华'), 'no list no summary');
ok(src.includes('只借语气用词'), 'tone only');
// 角度轮换
ok(src.includes('本次写法角度'), 'angle rotation');
// 温度显式 0.9 仅智能匹配
ok(src.includes('temperature: st && st.smart ? 0.9 : undefined'), 'temperature 0.9 smart only');
// 其余风格不动
for (const label of ['极简回复', '补充观点', '友好提问', '专业分析', '幽默轻松', '礼貌反驳', '赞同共鸣']) {
  ok(src.includes("label: '" + label + "', prompt:"), label + ' unchanged shape');
}
ok(!/label: '(极简回复|补充观点|友好提问|专业分析|幽默轻松|礼貌反驳|赞同共鸣)', smart/.test(src), 'others no smart flag');

console.log('smart_match_human: ' + n + ' passed');
