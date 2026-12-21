/* v1.9.185 回归：评论巡检就地一键回复（不再新开窗口、不再发成主帖） */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('  ✓ ' + name); } catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); } };

const mf = JSON.parse(read('manifest.json'));
t('版本不低于 1.9.185', () => {
  const [a, b, c] = String(mf.version).split('.').map(Number);
  assert.ok(a > 1 || (a === 1 && (b > 9 || (b === 9 && c >= 185))), '实际 ' + mf.version);
});

const content = read('src/content.js');
const review = read('src/reply-review.js');
const i18n = require('./helpers/i18n.js').virtualSource();
const change = read('CHANGELOG.md');
const store = read('STORE.md');
const readme = read('README.md');

t('content.js 暴露就地回复接口 inlineReply', () => {
  assert.ok(content.includes('function inlineReply(id, text, autoSend, cb)'), '需有 inlineReply 定义');
  assert.ok(content.includes('window.XAM.replyReview.inlineReply = inlineReply'), '需挂到 window.XAM');
});

t('就地回复走 findArticleById 定位评论卡片', () => {
  assert.ok(content.includes('waitForFn(() => findArticleById(id), 3000'), '按评论 id 定位卡片');
  assert.ok(content.includes('art.querySelector(\'[data-testid="reply"]\')'), '点该卡片自己的回复按钮');
});

t('就地回复复用 insertReply 填入 + publishReply 自动发送', () => {
  assert.ok(content.includes('insertReply(toolbar, clean, (filled)'), '复用粘贴通道填入');
  assert.ok(content.includes('autoSend) {') && content.includes('pb.click()'), '自动发送需点发布按钮');
  assert.ok(content.includes('findPublishBtn(toolbar)'), '发送前确认发布按钮可点');
});

t('reply-review.js 批量回复逐条调就地接口', () => {
  assert.ok(review.includes('window.XAM.replyReview.inlineReply'), '需调用就地接口');
  assert.ok(review.includes('R.sanitizeDraft(item.draft)') && review.includes('true, done)'), 'autoSend=true');
  assert.ok(review.includes('async function sendBatch()'), '需有批量发送入口');
  assert.ok(review.includes('randomReplyDelayMs'), '逐条发送需随机间隔');
});

t('不再用旧 intent/post 端点发主帖', () => {
  assert.ok(!review.includes("https://x.com/intent/post?in_reply_to="), '不得再用 intent/post 旧端点');
});

t('发送失败保留官方 intent/tweet 手动收尾入口', () => {
  assert.ok(review.includes('https://x.com/intent/tweet?in_reply_to='), '手动收尾端点应为 intent/tweet');
  assert.ok(review.includes('去 X 手动回 ↗'), '失败卡片需提示用户');
});

t('副标题对齐原版巡检说明', () => {
  assert.ok(review.includes('先核对你已有的回复，再为未回复的评论起草。'), '副标题对齐商店版（round11 渲染实证）');
});

t('三语词条齐全：新提示文案', () => {
  const keys = [
    '可修改草稿；一键回复会在当前页面就地填入并直接发送',
    '组件未就绪，请刷新页面后重试',
    '已就地回复并发送 ✅',
    '就地回复未完成，草稿已复制，请在打开的窗口手动发送',
    '· 评论巡检「一键回复」改为就地回复：当前页面填入草稿并直接发送，不再新开窗口、不再发成主帖',
    '· 填入失败自动退到剪贴板+官方回复端点，由你手动收尾',
  ];
  for (const k of keys) {
    const n = i18n.split(k).length - 1;
    assert.ok(n >= 2, '三语键应至少出现 2 次（英文段 key + 日文段 key）：' + k + ' → ' + n);
  }
});

t('CHANGELOG / STORE / README 版本同步', () => {
  assert.ok(change.includes('## v1.9.185'), 'CHANGELOG 需有 185 条目');
  assert.ok(store.includes('x-helper-store-v' + mf.version + '.zip'), 'STORE 版本号');
  assert.ok(readme.includes('v' + mf.version), 'README 版本号');
});

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
