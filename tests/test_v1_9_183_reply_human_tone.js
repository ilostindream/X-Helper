/* v1.9.183 回归：时间线回复移植巡检审查的「活人感」提示词与父帖上下文 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

const mf = JSON.parse(read('manifest.json'));
t('版本不低于 1.9.183', () => {
  const [a, b, c] = String(mf.version).split('.').map(Number);
  assert.ok(a > 1 || (a === 1 && (b > 9 || (b === 9 && c >= 183))), '实际 ' + mf.version);
});

const content = read('src/content.js');
const core = read('src/reply-review-core.js');

t('审查链路原提示词保持独立不被改写', () => {
  assert.ok(core.includes('结合原帖语境与对方评论'));
  assert.ok(core.includes('像真人聊天的回复'));
  assert.ok(core.includes('避免空洞客套或说教')); // 第二十三轮 B 区：默认模板正文对齐商店版 reply-guard.js 原文
  assert.ok(core.includes('DRAFT_SYSTEM'));
});

t('时间线提示词移植「接话 / 同语言 / 1~2 句 / 不说教」', () => {
  assert.ok(content.includes('像接对方刚说的话，不要像另起一段发帖'));
  assert.ok(content.includes('结合原帖语境与对方这条内容，用与对方相同的语言'));
  assert.ok(content.includes('1~2 句自然、像真人聊天的回复'));
  assert.ok(content.includes('不空洞客套、不说教、不复述对方原话、不泛泛而谈'));
  assert.ok(content.includes('长度 1~2 句'));
});

t('父级原帖从已渲染 DOM 读取，不新增请求', () => {
  assert.ok(content.includes('function aiParentText(toolbar)'));
  assert.ok(content.includes('[data-testid="replying-to"], [data-testid="replyContext"]'));
  assert.ok(content.includes("replace(/\\s+/g, ' ').trim().slice(0, 200)"));
  assert.ok(content.includes('parentText: aiParentText(toolbar)'));
});

t('user 消息带原帖语境与对方原话，且保留换一条去重', () => {
  assert.ok(content.includes("wrapU('PARENT', ctx.parentText)"));
  assert.ok(content.includes("t('对方刚说：')"));
  assert.ok(content.includes('新回复必须在观点、切入角度或句式上明显不同'));
});

t('极简回复字数硬约束仍在且优先级最高', () => {
  assert.ok(content.includes('【字数硬约束·最终校验，高于以上全部风格设定】'));
  assert.ok(content.includes('function fitMaxChars(text, max)'));
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
if (fail) process.exit(1);
