'use strict';
/* 0.1.36 粉丝洞察对齐回归：parse/merge 与原版同 fixture 双跑、场景计数照搬、
 * 分类本地化（原版服务端 author-topics 不接）、内置示例选题不照搬改 AI 生成、
 * 诚实空态、manifest/workbench 接线、无 xguru.org/xbti、门控 free。 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' → ' + (e && e.message)); }
}

const ours = require(path.join(root, 'src/store/follower-insights/index.js'));
const upstreamPath = path.join(root, '..', 'xguru-store', '0.1.36_0', 'src/store/follower-insights/index.js');
const upstream = fs.existsSync(upstreamPath) ? require(upstreamPath) : null;
const NOW = Date.parse('2026-12-22T12:00:00Z');
const L3 = (zh, en, ja) => zh;
const L2 = (zh, en) => zh;

function restFixture() {
  return {
    globalObjects: {
      users: {
        1: { id_str: '1', screen_name: 'alice', name: 'Alice', description: '用 AI 做工具实测，工作流落地', profile_image_url_https: 'https://pbs.twimg.com/profile_images/1/a.jpg' },
        2: { id_str: '2', screen_name: 'bob', name: 'Bob', description: 'AI 教程与实操交付' },
        3: { id_str: '3', screen_name: 'carol', name: 'Carol', description: '内容创作 / 自媒体', protected: true },
        4: { id_str: '4', screen_name: 'dave', name: 'Dave', description: '跨境电商独立站' },
      },
      notifications: {
        n1: { icon: { id: 'person_icon' }, timestampMs: String(NOW - 3600000),
          template: { aggregateUserActionsV1: { fromUsers: [{ user: { id: '1' } }] } },
          message: { text: 'Alice 关注了你' } },
        n2: { icon: { id: 'person_icon' }, timestampMs: String(NOW - 7200000),
          template: { aggregateUserActionsV1: { fromUsers: [{ user: { id: '2' } }, { user: { id: '3' } }] } },
          message: { text: 'Bob 和另外 1 人关注了你' } },
        n3: { icon: { id: 'heart_icon' }, timestampMs: String(NOW - 1000),
          template: { aggregateUserActionsV1: { fromUsers: [{ user: { id: '4' } }] } },
          message: { text: 'Dave 喜欢了你的帖子' } },
        n4: { icon: { id: 'person_icon' }, timestampMs: String(NOW - 40 * 86400000),
          template: { aggregateUserActionsV1: { fromUsers: [{ user: { id: '4' } }] } },
          message: { text: 'Dave 关注了你' } },
      },
    },
    timeline: {},
  };
}
function gqlFixture() {
  const itemContent = {
    notification_icon: 'person_icon', timestamp_ms: String(NOW - 1800000),
    template: { from_users: [{ user_results: { result: {
      rest_id: '9', core: { screen_name: 'erin', name: 'Erin' },
      legacy: { description: '投研与盘面观察' },
      avatar: { image_url: 'https://pbs.twimg.com/profile_images/9/e.jpg' },
    } } }] },
    rich_message: { text: 'Erin 关注了你' },
  };
  const timeline = { instructions: [{ entries: [{ content: { itemContent } }] }] };
  return { data: { viewer_v2: { user_results: { result: { notification_timeline: { timeline } } } } } };
}

t('parse REST/GraphQL 双路与原版双跑一致（只收 person_icon、grouped、头像白名单）', () => {
  for (const fx of [restFixture(), gqlFixture()]) {
    const a = ours.parse(JSON.parse(JSON.stringify(fx)));
    if (upstream) assert.deepStrictEqual(a, upstream.parse(JSON.parse(JSON.stringify(fx))));
  }
  const rows = ours.parse(restFixture());
  assert.strictEqual(rows.length, 4); // heart_icon 排除；40 天前那条 parse 收、merge 滤
  assert.strictEqual(rows.find((r) => r.handle === 'bob').grouped, true);
  assert.strictEqual(rows.find((r) => r.handle === 'alice').grouped, false);
  assert.strictEqual(rows.find((r) => r.handle === 'carol').protected, true);
  assert.throws(() => ours.parse({ data: {} }), /Unknown notification format/);
});

t('merge 近 30 天窗/去重取新/封顶 300 与原版双跑一致', () => {
  const incoming = ours.parse(restFixture());
  const prev = { people: [{ id: '1', handle: 'alice', name: 'Old Alice', at: NOW - 90000000, bio: '旧简介' }] };
  const a = ours.merge(prev, incoming, NOW);
  if (upstream) assert.deepStrictEqual(a, upstream.merge(JSON.parse(JSON.stringify(prev)), JSON.parse(JSON.stringify(incoming)), NOW));
  assert.strictEqual(a.people.length, 3); // dave 40 天前滤掉
  assert.strictEqual(a.people.find((p) => p.handle === 'alice').name, 'Alice');
  const many = Array.from({ length: 400 }, (_, i) => ({ id: String(i), handle: 'u' + i, name: 'U' + i, at: NOW - i * 1000 }));
  assert.strictEqual(ours.merge(null, many, NOW).people.length, 300);
});

t('场景洞察计数/摘要照搬原版，内置示例选题不照搬（topics 恒空）', () => {
  const people = ours.merge(null, ours.parse(restFixture()), NOW).people;
  const ins = ours.audienceInsight(people, L3);
  assert.strictEqual(ins.lead.count, 2); // alice+bob 用 AI 做实事
  assert.ok(ins.summary.includes('2 位新粉提到用 AI 做实事'));
  assert.deepStrictEqual(ins.topics, []);
  if (upstream) {
    const up = upstream.audienceInsight(people, [], L2);
    assert.strictEqual(up.summary, ins.summary); // 摘要与原版逐字一致
    assert.ok(up.topics.length > 0); // 原版确有内置模板（成色证据）
  }
  const none = ours.audienceInsight([{ handle: 'x', bio: 'hello', at: NOW }], L3);
  assert.strictEqual(none.lead, null);
  assert.ok(none.summary.includes('看不出共同方向'));
});

t('本地分类：关键词归类/优先级/受保护与无简介未分类，分组计数真实', () => {
  assert.strictEqual(ours.classifyBio('AI 工程师，Claude Code 重度用户').zh, 'AI 工具');
  assert.strictEqual(ours.classifyBio('前端开发者 / TypeScript').zh, '编程开发');
  assert.strictEqual(ours.classifyBio('跨境电商独立站卖家').zh, '跨境出海');
  assert.strictEqual(ours.classifyBio('产品设计师').zh, '产品');
  assert.strictEqual(ours.classifyBio('随便写写'), null);
  assert.strictEqual(ours.classifyBio('AI 工具', true), null);
  assert.strictEqual(ours.classifyBio(null), null);
  const people = ours.classifyPeople(ours.merge(null, ours.parse(restFixture()), NOW).people);
  const groups = ours.groupPeople(people);
  const total = groups.reduce((s, g) => s + g.rows.length, 0);
  assert.strictEqual(total, people.length);
  assert.strictEqual(groups[groups.length - 1].t[0], 'unknown'); // 未分类垫底（carol 受保护）
});

t('AI 选题 prompt 只喂真实数据（人数/分类计数/简介去链接邮箱@），parseTopics 封顶 3', () => {
  const people = ours.classifyPeople([
    { id: '1', handle: 'a', at: NOW, bio: 'AI 工具实测 https://x.com/foo 联系 a@b.com @someone' },
    { id: '2', handle: 'b', at: NOW, bio: '内容创作自媒体' },
    { id: '3', handle: 'c', at: NOW, bio: '跨境出海' },
    { id: '4', handle: 'd', at: NOW, bio: 'secret', protected: true },
  ]);
  const pr = ours.buildTopicPrompt(people, { lang: 'zh', summary: '2 位新粉提到用 AI 做实事。', topPosts: [{ text: '我的爆款帖', views: 12345 }] });
  assert.ok(pr.user.includes('Recent followers (last 30 days, from follow notifications): 4'));
  assert.ok(pr.user.includes('AI 工具 × 1'));
  assert.ok(!pr.user.includes('https://') && !pr.user.includes('a@b.com') && !pr.user.includes('@someone'));
  assert.ok(!pr.user.includes('secret')); // 受保护简介不外发
  assert.ok(pr.user.includes('12345 views'));
  assert.strictEqual(pr.bioCount, 3);
  assert.deepStrictEqual(ours.parseTopics('1. 选题一二三四\n- 选题五六七八\n选题九十甲乙\n多余的第四条选题'), ['选题一二三四', '选题五六七八', '选题九十甲乙']);
  assert.deepStrictEqual(ours.parseTopics(''), []);
});

const helpers = {
  L3, esc: (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
  refresh: (a, busy) => `<button data-act="${a}"${busy ? ' disabled' : ''}>↻</button>`,
  spirit: () => '<span class="xwb-ins-flight"></span>',
};
function renderWith(people, state) {
  return ours.render({ handle: 'me', now: NOW, tz: 'Asia/Shanghai', data: { updatedAt: NOW, people } },
    Object.assign({ filter: '', busy: false, error: '', topics: [] }, state || {}), helpers);
}

t('render：入口人数/分类条/口径明示/证据列表，样本不足诚实空态无示例选题', () => {
  const people = ours.classifyPeople(ours.merge(null, ours.parse(restFixture()), NOW).people);
  const html = renderWith(people);
  assert.ok(html.includes('最近关注我的人') && html.includes('3 位'));
  assert.ok(html.includes('这些新粉都在做什么') && html.includes('AI 工具'));
  assert.ok(html.includes('分类按公开简介关键词在本地计算'));
  assert.ok(html.includes('2 位新粉提到用 AI 做实事'));
  assert.ok(!html.includes('给 AI 一份原始需求')); // 原版内置选题文案不得出现
  assert.ok(html.includes('带公开简介的新粉还太少')); // 公开简介仅 2 人 <3，诚实空态
  const ev = renderWith(people, { filter: ':evidence' });
  assert.ok(ev.includes('新粉的公开简介') && ev.includes('用 AI 做工具实测'));
  const all = renderWith(people, { filter: 'all' });
  assert.ok(all.includes('@alice') && all.includes('fi-person-time') && !all.includes('合并通知')); // 0.1.38 列表只显时间
  const empty = renderWith([]);
  assert.ok(empty.includes('近期没有可展示的新关注'));
});

t('render：AI 选题结果带去写稿按钮，生成按钮样本够才出现', () => {
  const people = ours.classifyPeople([1, 2, 3].map((i) => ({ id: String(i), handle: 'u' + i, name: 'U' + i, at: NOW, bio: 'AI 工具实测 ' + i })));
  const btn = renderWith(people);
  assert.ok(btn.includes('data-act="fan-topics"') && btn.includes('用 AI 基于新粉数据生成选题'));
  const done = renderWith(people, { topics: ['AI 验收清单怎么列'] });
  assert.ok(done.includes('data-act="fan-draft"') && done.includes('AI 验收清单怎么列') && done.includes('去写稿'));
});

t('接线：manifest 加载序、workbench 入口/分发、reply-review 通道、门控 free、无 xguru.org/xbti', () => {
  const manifest = JSON.parse(read('manifest.json'));
  const js = manifest.content_scripts.flatMap((c) => c.js || []);
  assert.ok(js.includes('src/store/follower-insights/index.js'));
  assert.ok(js.indexOf('src/store/follower-insights/index.js') < js.indexOf('src/workbench.js'));
  const wb = read('src/workbench.js');
  for (const k of ['renderFanInsights()', "a === 'fan-open'", "a === 'fan-refresh'", "a === 'fan-topics'", "a === 'fan-draft'", 'xam_follower_insights_v1']) {
    assert.ok(wb.includes(k), 'workbench 缺 ' + k);
  }
  assert.ok(read('src/reply-review.js').includes('replyReview.fetchNotifications = fetchMentions'));
  const cfg = require(path.join(root, 'src/monetization-config.js'));
  assert.strictEqual(cfg.tierOf('follower-insights'), 'free');
  const mod = read('src/store/follower-insights/index.js');
  assert.ok(!/xguru|xbti/i.test(mod.replace('XGuru 0.1.36','')), '模块不得含原版品牌/人格卡残留（出处头除外）');
  assert.ok(!/resolveAuthorTopic/.test(mod));
});

t('默认折叠（Stone 2026-12-22）：fanOpen 初值 false、展开态不持久化、折叠只渲染入口头', () => {
  const wb = read('src/workbench.js');
  assert.ok(wb.includes('let fanOpen = false,'), 'fanOpen 初值 false');
  assert.ok(!/fanOpen\s*=\s*true/.test(wb.replace("fanOpen = !fanOpen", '')), '无代码把 fanOpen 置 true（只靠入口切换）');
  assert.ok(!/storage[^\n]*fanOpen|fanOpen[^\n]*storage/.test(wb), '展开态不落盘');
  assert.ok(wb.includes("if (!fanOpen) return '<section class=\"xwb-fan-card\">' + head + '</section>';"),
    '折叠时只渲染入口头不渲染面板体');
  assert.ok(wb.includes('aria-expanded="\' + fanOpen + \'"'), 'aria-expanded 随展开态');
});

console.log(`\nfollower-insights: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
