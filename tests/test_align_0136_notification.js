'use strict';
/* 0.1.36 通知升级锁定：原帖摘要防截断、流速徽章+文章指标行、人物卡紧凑化/
 * 单人内联/账号缎带/显示方式、四类提醒独立开关+一键暂停门控。
 * 数值口径照原版 0.1.36 velocity.js/notification-people/author-card format。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const eq = (a, b, m) => { assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b, m); n++; };

// manifest：velocity 在 parent 前、权限未扩大、未升版
const manifest = JSON.parse(read('manifest.json'));
const js = manifest.content_scripts.flatMap((c) => c.js || []); // 第五轮 B：notification 组在 document_end 段，顺序按全段拼接核
ok(js.indexOf('src/store/notification-parent/velocity.js') ===
   js.indexOf('src/store/notification-parent/resurface-rules.js') - 1 &&
   js.indexOf('src/store/notification-parent/resurface.js') ===
   js.indexOf('src/store/notification-parent/index.js') - 1, 'velocity→resurface→parent 原版顺序（0.1.45）');
eq(manifest.permissions, ['storage', 'unlimitedStorage', 'alarms'], '权限未扩大');
ok(manifest.version === '1.9.283', '未升版');

// followBackLabel 阈值（原版：followers>1000 且 following>=followers）
const fmt = require(path.join(ROOT, 'src/author-card-format.js'));
eq(fmt.followBackLabel(1000, 1000, 'zh'), '', '粉丝=1000 不标');
eq(fmt.followBackLabel(1001, 1001, 'zh'), '疑似互粉号', '粉丝>1000 且关注>=粉丝标');
eq(fmt.followBackLabel(999, 1001, 'zh'), '', '关注<粉丝不标');
eq(fmt.followBackLabel(2000, 1500, 'en'), 'Possible follow-back account', '英文标签');
eq(fmt.followBackLabel(null, 1500, 'zh'), '', '缺数不标');

// settings：显示方式默认 cards、非法归一、四类开关默认开
const setCtx = { console, setTimeout, clearTimeout, chrome: { storage: { local: {}, onChanged: { addListener() {} } }, runtime: {} } };
setCtx.globalThis = setCtx; setCtx.window = setCtx; setCtx.self = setCtx;
vm.createContext(setCtx);
vm.runInContext(read('src/settings.js'), setCtx);
const SET = setCtx.XAM.settings;
eq(SET.DEFAULTS.notificationPeopleStyle, 'cards', '默认账号卡片');
eq(SET.normSettings({ notificationPeopleStyle: 'native' }).notificationPeopleStyle, 'native', 'native 保留');
eq(SET.normSettings({ notificationPeopleStyle: 'bogus' }).notificationPeopleStyle, 'cards', '非法归一 cards');
const dflt = SET.normSettings({});
ok(dflt.copilotAutoPeek && dflt.metricAutoPeek && dflt.replyGuardAutoPeek && dflt.updateAutoPeek, '四类提醒默认开');
eq(SET.normSettings({ metricAutoPeek: false }).metricAutoPeek, false, '数据变化可独立关');
eq(SET.normSettings({ updateAutoPeek: false }).updateAutoPeek, false, '版本更新可独立关');

// velocity：capture + scan 出流速 target 与文章指标行（转发=rt+quote）
function fakeEl(props) {
  return Object.assign({
    children: [], dataset: {}, style: {},
    querySelector: () => null, querySelectorAll: () => [],
    hasAttribute: () => false, setAttribute() {}, appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
    remove() { this.removed = true; }, attachShadow() { this.shadowRoot = { innerHTML: '' }; },
  }, props || {});
}
const ctx = { console, URL, setTimeout, clearTimeout };
ctx.globalThis = ctx; ctx.window = ctx;
ctx.location = { pathname: '/notifications' };
const headerMsg = fakeEl({ textContent: '某人 喜欢了你的帖子' });
const timeEl = fakeEl({ dateTime: '2026-12-22T00:00:00.000Z' });
const header = fakeEl({ children: [headerMsg], firstChild: headerMsg, firstElementChild: headerMsg });
timeEl.closest = () => header;
const cover = fakeEl({ querySelector: () => null, nextElementSibling: null });
const card = fakeEl({});
cover.parentElement = card;
const row = fakeEl({
  contains: () => true,
  querySelector: (sel) => sel.startsWith('time') ? timeEl
    : sel.includes('article-cover') ? cover : null,
});
ctx.document = {
  querySelectorAll: (sel) => sel.includes('notification') ? [row] : [],
  createElement: () => fakeEl({}),
};
ctx.XAM = {
  copilot: {
    parseStatusHref: (href) => {
      const m = /\/status\/(\d+)/.exec(String(href || ''));
      return m ? { id: m[1], url: href } : null;
    },
    restrictedPost: () => false,
  },
  view: { formatFeedViewCount: (v) => String(v) },
};
vm.createContext(ctx);
vm.runInContext(read('src/store/notification-parent/velocity.js'), ctx);
eq(ctx.XAM.feedTools.length, 1, 'velocity 注册 feedTool');
let velocityTargets = null;
const host = {
  metadata: (id) => ({ id, isArticle: true, articleTitle: '标题', mediaItems: [],
    observedCounts: { replies: 3, retweets: 4, likes: 5, views: 6000 }, quoteCount: 2 }),
  notificationMetrics: () => null,
  settings: () => ({ feedVelocityBadge: true }),
  lang: () => 'zh', isDark: () => false,
  renderVelocity: (t) => { velocityTargets = t; },
};
const tool = ctx.XAM.feedTools[0](host);
tool.captureNotifications({ data: { viewer_v2: { user_results: { result: {
  notification_timeline: { timeline: { instructions: [{ entries: [{ content: { itemContent: {
    itemType: 'TimelineNotification', timestamp_ms: Date.parse(timeEl.dateTime),
    rich_message: { text: '某人 喜欢了你的帖子' },
    notification_url: { url: 'https://x.com/i/status/123' },
    template: { target_objects: [{ tweet_results: { result: { rest_id: '123' } } }] },
  } } }] }] } },
} } } } });
tool.scan();
ok(velocityTargets && velocityTargets.length === 1 && velocityTargets[0].notification === true,
  '通知流速 target 出队');
eq(velocityTargets[0].linkInfo.id, '123', 'target 帖 id');
ok(card.shadowRoot === undefined && velocityTargets[0].insertParent === header, '徽章挂通知头');
const footerHtml = (card.children[0] && card.children[0].shadowRoot.innerHTML) || '';
ok(footerHtml.includes('回复 3') && footerHtml.includes('转发 6') &&
   footerHtml.includes('点赞 5') && footerHtml.includes('浏览量 6000'),
  '文章指标行四数（转发=转推4+引用2）: ' + footerHtml.slice(0, 120));
// 关流速开关：不再出 target
velocityTargets = null;
host.settings = () => ({ feedVelocityBadge: false });
tool.scan();
eq(velocityTargets, null, 'feedVelocityBadge 关不挂徽章');

// notification-people renderSetting（原版 mode-card 双选）
const ctx2 = { console, URL, setTimeout, clearTimeout };
ctx2.globalThis = ctx2; ctx2.window = ctx2;
ctx2.location = { pathname: '/notifications' };
ctx2.document = { querySelectorAll: () => [], createElement: () => fakeEl({}) };
ctx2.XAM = {
  view: { L: (zh, en) => zh, ICONS: { verified: '' }, fmtCount: (v) => String(v == null ? '—' : v) },
  notificationActions: { menu() {}, follow() {}, openProfile() {}, claim() {}, profileFollow: () => ({}) },
  authorCardFormat: fmt,
};
vm.createContext(ctx2);
vm.runInContext(read('src/store/notification-people/index.js'), ctx2);
const settingHtml = ctx2.XAM.notificationPeople.renderSetting({ notificationPeopleStyle: 'native' });
ok(settingHtml.includes('通知显示方式') && settingHtml.includes('账号卡片') &&
   settingHtml.includes('X 原生头像') && settingHtml.includes('data-set-choice="notificationPeopleStyle"'),
  '显示方式设置渲染');
ok(/mode-card on" data-act="set-choice" data-v="native"/.test(settingHtml), 'native 选中态');

// 源码接线锁定
const parent = read('src/store/notification-parent/index.js');
ok(parent.includes('post-summary') && parent.includes('clipped') && parent.includes('ResizeObserver'),
  '原帖摘要内联+防截断');
const people = read('src/store/notification-people/index.js');
ok(people.includes('account-ribbon') && people.includes('card inline') &&
   people.includes('notificationPeopleStyle') && people.includes('settingsChanged'),
  '人物卡缎带/内联/显示方式/设置变更');
ok(!people.includes('authorTopic?.(host.authorProfile(person.handle.toLowerCase()) || {handle:person.handle},host.lang()) || \'\'') === false,
  '作者话题仅可选链（不跟，缺席无签）');
const actions = read('src/store/notification-people/actions.js');
ok(actions.includes('hoverCardSelector') && actions.includes('hoverControl'), 'hover 卡关注观察');
const content = read('src/content.js');
ok(content.includes('renderVelocity:') && content.includes('notificationMetrics:') &&
   content.includes('captureNotifications?.(json)') && content.includes('tool.settingsChanged?.(prev, s)'),
  'content 宿主接线四处');
ok(content.includes('feedVelocityBadge: S.showHeat !== false'), '流速开关映射 showHeat');
const inject = read('src/inject.js');
ok(inject.includes('captureNotificationEvents') && inject.includes("type: 'notifications'"),
  'inject 通知事件透传');
const wb = read('src/workbench.js');
ok(wb.includes("setToggle('metricAutoPeek'") && wb.includes("setToggle('updateAutoPeek'") &&
   wb.includes('settings.metricAutoPeek !== false') && wb.includes('settings.updateAutoPeek === false'),
  '四类提醒独立开关 UI+门控');
ok(wb.includes('__xamSpiritPause'), '一键暂停门控在位');
for (const f of ['src/store/notification-parent/velocity.js', 'src/store/notification-parent/index.js',
  'src/store/notification-people/index.js', 'src/store/notification-people/actions.js']) {
  const body = read(f).split('\n').filter((l) => !/对齐 XGuru/.test(l)).join('\n');
  ok(!/xguru\.org/.test(body), '无 xguru.org ' + f);
  ok(!/xbti/i.test(body), '无 xbti 带回 ' + f);
  ok(!/data-xguru/.test(body), 'data-xam 前缀 ' + f);
}
// i18n 三语
const en = JSON.parse(read('src/i18n-en.json')), ja = JSON.parse(read('src/i18n-ja.json'));
for (const k of ['数据变化', '版本更新', '通知显示方式', '账号卡片', 'X 原生头像']) {
  ok(en[k] && ja[k], 'i18n 三语 ' + k);
}
console.log('align 0.1.36 notification ok ' + n + ' assertions');
