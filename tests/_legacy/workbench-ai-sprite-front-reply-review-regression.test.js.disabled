/* 上游 v0.1.21 二轮复查补齐回归（干净室自写）
 * 覆盖：创作台资料库/学习日历/技能解析/文章提示、热点结构标签与匹配理由、
 * 分享文案 8 语气、加权字数、分析建议问与多轮历史、时区模糊匹配，
 * 以及 UI 接线（创作页签/加入选题/回复风格/待核实/导入预览/72 小时档）。 */
'use strict';
const fs = require('fs');
const assert = require('assert');
const C = require('../src/workbench-core.js');

// 加权字数：中文 2、网址 23、英文 1
assert.strictEqual(C.weightedChars('你好'), 4);
assert.strictEqual(C.weightedChars('hi https://x.com/abc'), 3 + 23);
assert.strictEqual(C.weightedChars(''), 0);

// 热点标签：势能 + 结构，只按真实计数
const now = Date.now();
const tags = C.radarTags({ views: 200000, likes: 1000, bookmarks: 600, reposts: 100, replies: 50, createdAt: now - 3600000 }, now);
assert.deepStrictEqual(tags.map((t) => t.id), ['viral', 'save']);
assert.strictEqual(tags[1].pct, 60);
assert.deepStrictEqual(C.radarTags({ views: 10, likes: 0, createdAt: now }, now).map((t) => t.id), ['sprout', 'fresh'], '低流速刚发芽档+发布初期归因（radar.js buildVelocityInsight）');
assert.ok(C.radarTags({ views: 5000, likes: 100, reposts: 60, createdAt: now - 7200000 }, now).some((t) => t.id === 'spread'));

// 匹配理由：选题库优先于本人画像
assert.deepStrictEqual(C.matchReason({ text: '聊聊 AI 工具', matchedTerms: ['AI'] }, { topicTerms: ['工具'] }), { kind: 'topic', term: '工具' });
assert.strictEqual(C.matchReason({ text: '无关内容' }, { topicTerms: ['工具'] }), null);

// 创作台资料库：去重/搜索/移除/上限
let r = C.libraryAdd(null, 'topic', { id: 'hot-1', title: '选题甲', text: '正文甲', authorHandle: 'a' }, now);
assert.strictEqual(r.added, true);
r = C.libraryAdd(r.lib, 'topic', { id: 'hot-1', title: '重复' }, now);
assert.strictEqual(r.added, false);
assert.strictEqual(C.librarySearch(r.lib, 'topic', '甲').length, 1);
assert.strictEqual(C.librarySearch(r.lib, 'topic', '不存在').length, 0);
const lib2 = C.libraryRemove(r.lib, 'topic', 'hot-1');
assert.strictEqual(lib2.topic.length, 0);
assert.strictEqual(C.normalizeLibrary({ topic: [{ id: 'x', title: 't' }, { id: 'x', title: 'dup' }] }).topic.length, 1);

// 学习日历：今天动作计数
const week = C.learningWeek(r.lib, now);
assert.strictEqual(week.length, 7);
assert.strictEqual(week[6].today, true);
assert.strictEqual(week[6].count, 1);

// 分身设定三字段
assert.ok(C.profileText({ audience: '新手', tone: '口语', method: '' }, 'zh').includes('写给谁：新手'));
assert.ok(C.profileText({ audience: 'beginners' }, 'en').includes('Audience'));

// 写作技能：预设 12、导入解析约束、拒绝脚本
assert.strictEqual(C.WRITING_SKILLS.length, 14); // C批取代：原版 writing-pack 14 法（旧自写 12）
const parsed = C.parseSkillText('# 我的技能\n- 先给结论再展开\n- 每段只讲一件事\n最多 280 字，每段最多 2 句，列出 3 点');
assert.strictEqual(parsed.ok, true);
assert.deepStrictEqual(parsed.constraints, { maxChars: 280, maxSentencesPerPara: 2, listItems: 3 });
assert.strictEqual(C.parseSkillText('function hack() { eval(x) }').ok, false);
assert.strictEqual(C.parseSkillText('随便写写').ok, false);
assert.ok(C.skillRules(['hook'], ['自定义规则']).length === 2);

// 文章提示：选题/素材/技能/设定齐全，不编造约束在内
const art = C.buildArticlePrompt('选题X', '素材Y', { lang: 'zh', skills: ['conclusion'], profile: { audience: '新手' } });
assert.ok(art.includes('选题X') && art.includes('素材Y') && art.includes('不编造') && art.includes('新手'));

// 分享文案：8 语气三语，数字来自入参，缺数据不编造
assert.strictEqual(C.SHARE_MOODS.length, 8);
C.SHARE_MOODS.forEach((m) => {
  const zh = C.shareCopy(m.id, { total: 12345, verified: 2345, top: 999, items: 3, scope: '今日' }, 'zh');
  assert.ok(zh.includes('1.2万') && zh.includes('X助手'), m.id);
  assert.ok(C.shareCopy(m.id, { total: 100, scope: 'today' }, 'en').length > 10, m.id + ' en');
  assert.ok(C.shareCopy(m.id, { total: 100, scope: '今日' }, 'ja').length > 10, m.id + ' ja');
});
assert.ok(C.shareCopy('plain', {}, 'zh').includes('还在同步中'));

// 分析建议问 + 多轮历史注入
assert.strictEqual(C.ASK_SUGGESTIONS.length, 4);
assert.ok(C.ASK_SUGGESTIONS.every((g) => g.questions.length === 3));
assert.ok(C.buildAskPrompt('追问', '事实', 'zh', [{ q: '上一问', a: '上一答' }]).includes('上一问'));

// 时区模糊匹配
assert.deepStrictEqual(C.matchTimezones('东京').map((x) => x[0]), ['Asia/Tokyo']);
assert.ok(C.matchTimezones('tokyo').some((x) => x[0] === 'Asia/Tokyo'));
assert.strictEqual(C.matchTimezones('').length, C.TZ_ALIASES.length);
assert.strictEqual(C.matchTimezones('不存在的地方xyz').length, 0);

// UI 接线存在（防死代码）
const wb = fs.readFileSync('src/workbench.js', 'utf8');
["'studio', IC.studio", 'renderStudio', 'topic-add', 'lib-kind', 'skill-import', 'article-run',
 'profile-save', 'ask-suggest', 'ask-del', 'share-mood', 'share-copy', 'share-fill',
 'bm-insight-copy', 'bm-import-do', 'persona-preset', 'xwbTzQuery', "[168, '7 天']"].forEach((s) => assert.ok(wb.includes(s), s));
const sprite = fs.readFileSync('src/ai-sprite-front.js', 'utf8');
['REPLY_STYLE_IDS', 'witty', 'warm', 'engage', 'value', 'xfSaveDraft', 'xf-dc-count'].forEach((s) => assert.ok(sprite.includes(s), s));
const rr = fs.readFileSync('src/reply-review.js', 'utf8');
assert.ok(rr.includes("it.risk === 'none'") && rr.includes('rg-uncertain'), '待核实默认排除批量');
// 红线：不做分享领 Pro / 自动发布
assert.ok(!wb.includes('分享赚会员') && !wb.includes('一键 X 发布'), 'share banner removed / no auto-publish');
const manifest = JSON.parse(fs.readFileSync('manifest.json', 'utf8'));
assert.ok(manifest.version >= '0.0.1', manifest.version);
console.log('upstream021 gapfill2 ok');
