/* 第十六轮 B：图片与媒体深挖回归。
 * 实测发现（修前）：reply-review 头像 _normal→_big，pbs 无 _big 规格
 * （curl 实测 _big 404、_bigger/_400x400 200、默认头像 sticky
 * _mini/_normal/_bigger/_400x400 均 200），审查卡头像恒 404 只剩首字母；
 * earnings/follower-insights 头像白名单只认 pbs，默认头像（abs sticky）
 * 被丢；workbench 错误委托只认 xwb-bmava，其余头像类/缩略图/portal
 * （巡检/热帖在 root 外）404 留破图；ai-sprite 图块/cp 头像、options
 * 列表/卡片、notification-people 常态无 error 处理；options 任意 https
 * 头像改 _400x400 必 404；share-poster 无后缀原图头像全尺寸解码、
 * 非方形拉伸；deep-read 长图 name=orig 解码 + 画布高无上限 toBlob null、
 * cleanImages fallback 编码差异死循环；inject 已有查询串拼双 ?；
 * store-adapter/article-import 超大像素位图无上限。 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function ok(cond, name) { if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); } }
function eq(got, exp, name) { ok(JSON.stringify(got) === JSON.stringify(exp), name + '（得 ' + JSON.stringify(got) + '，期望 ' + JSON.stringify(exp) + '）'); }
const src = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

// --- reply-review：不再产出 _big ---
const rr = src('src/reply-review.js');
ok(!/_big\$1/.test(rr), 'reply-review 无 _big 尺寸');
ok((rr.match(/_bigger\$1\$2/g) || []).length === 2, 'reply-review 两处 _bigger 且保留查询串');
// 尺寸改写正则行为（与源码同式）
const up = (u) => u.replace(/_normal(\.(?:png|jpe?g|webp|gif))(\?.*)?$/i, '_bigger$1$2');
eq(up('https://pbs.twimg.com/profile_images/1/a_normal.jpg'), 'https://pbs.twimg.com/profile_images/1/a_bigger.jpg', '_normal→_bigger');
eq(up('https://abs.twimg.com/sticky/default_profile_images/default_profile_normal.png'), 'https://abs.twimg.com/sticky/default_profile_images/default_profile_bigger.png', '默认头像 _bigger');
eq(up('https://pbs.twimg.com/profile_images/1/a_normal.gif?x=1'), 'https://pbs.twimg.com/profile_images/1/a_bigger.gif?x=1', 'gif+查询串保留');

// --- earnings-sync：默认头像不丢、后缀锚定尾部 ---
const S = require(path.join(ROOT, 'src/earnings-sync-core.js'));
function overviewWith(avatar) {
  return { data: { viewer: { result: {
    avatar: { image_url: avatar },
    core: { name: 'Stone', screen_name: 'lostindream' },
    current_time_series: [{ timestamp: Date.UTC(2026, 11, 10) / 1000, engagement_type: 'Displayed', count: 10, is_engaging_user_verified: true }],
  } } } };
}
eq(S.parseOverview(overviewWith('https://abs.twimg.com/sticky/default_profile_images/default_profile_normal.png')).avatar,
  'https://abs.twimg.com/sticky/default_profile_images/default_profile_bigger.png', 'earnings 默认头像保留并升 _bigger');
eq(S.parseOverview(overviewWith('https://pbs.twimg.com/profile_images/1/x_normal_normal.jpg')).avatar,
  'https://pbs.twimg.com/profile_images/1/x_normal_bigger.jpg', 'earnings 只改尾部尺寸后缀');
eq(S.parseOverview(overviewWith('https://evil.example/a_normal.jpg')).avatar, null, 'earnings 非 twimg 头像仍拒');
eq(S.parseOverview(overviewWith('https://pbs.twimg.com/profile_images/1/a_mini.jpg')).avatar,
  'https://pbs.twimg.com/profile_images/1/a_bigger.jpg', 'earnings _mini 升 _bigger');

// --- follower-insights：默认头像 parse/render 放行 + data-initial ---
const FI = require(path.join(ROOT, 'src/store/follower-insights/index.js'));
const now = Date.now();
const parsed = FI.parse({ globalObjects: {
  users: { 42: { id_str: '42', screen_name: 'newbie', name: 'New',
    profile_image_url_https: 'https://abs.twimg.com/sticky/default_profile_images/default_profile_normal.png' } },
  notifications: { n1: { icon: { id: 'person_icon' }, timestampMs: String(now - 1000),
    template: { aggregateUserActionsV1: { fromUsers: [{ user: { id: '42' } }] } },
    message: { text: 'New 关注了你' } } },
}, timeline: {} });
ok(parsed.length === 1 && /default_profile_normal/.test(parsed[0].avatar || ''), 'FI parse 默认头像不丢（得 ' + JSON.stringify(parsed[0] && parsed[0].avatar) + '）');
const html = FI.render({ data: { people: [{ id: '42', handle: 'newbie', name: 'New', at: now - 1000, avatar: 'https://abs.twimg.com/sticky/default_profile_images/default_profile_normal.png' }], updatedAt: now }, now },
  {}, { L3: (zh) => zh, esc: (s) => String(s), refresh: () => '', spirit: () => '' });
ok(html.includes('fi-avatar') && html.includes('default_profile_normal') && html.includes('data-initial="N"'), 'FI render 默认头像 img + data-initial');

// --- share-poster loadBitmap：尺寸变体选择（mock Image）---
const tried = [];
global.Image = class {
  set src(v) { tried.push(v); if (v) setTimeout(() => this.onload && this.onload(), 0); }
  get src() { return tried[tried.length - 1]; }
};
const SP = require(path.join(ROOT, 'src/share-poster.js'));
(async () => {
  tried.length = 0;
  await SP.loadBitmap('https://pbs.twimg.com/profile_images/1/abc.jpg');
  eq(tried, ['https://pbs.twimg.com/profile_images/1/abc_400x400.jpg'], 'poster 无后缀原图先试 _400x400');
  tried.length = 0;
  await SP.loadBitmap('https://pbs.twimg.com/profile_images/1/abc_200x200.jpg');
  eq(tried, ['https://pbs.twimg.com/profile_images/1/abc_400x400.jpg'], 'poster _200x200 升 _400x400');
  tried.length = 0;
  await SP.loadBitmap('https://abs.twimg.com/sticky/default_profile_images/default_profile_normal.png');
  eq(tried, ['https://abs.twimg.com/sticky/default_profile_images/default_profile_400x400.png'], 'poster 默认头像升 _400x400');
  tried.length = 0;
  await SP.loadBitmap('https://example.com/a_normal.jpg');
  eq(tried, ['https://example.com/a_normal.jpg'], 'poster 非 twimg 不改写');

  // --- 源码断言：破图委托覆盖面 ---
  const wb = src('src/workbench.js');
  for (const cls of ['xwb-cele-ava', 'xwb-topic-ava', 'xwb-voice-ava', 'xwb-reading-src-ava', 'xwb-pick-ava', 'xwb-bm-opack-ava', 'fi-avatar', 'cp-ava', 'cp-v-ava', 'xwb-patrol-ava', 'xwb-hotpeek-ava'])
    ok(wb.includes("'" + cls + "'"), 'workbench 委托覆盖 ' + cls);
  ok(wb.includes("patrolPortal.addEventListener('error', onImgError, true)"), '巡检 portal 挂错误委托');
  ok(wb.includes("el.addEventListener('error', onImgError, true)"), '热帖浮层挂错误委托');
  ok(wb.includes('function mediaSizeUrl'), 'mediaSizeUrl 存在');
  ok(!/replace\(\/name=\[a-z0-9\]\+\/i, 'name=medium'\)/.test(wb), 'workbench 无裸 name= 改写');
  const sprite = src('src/ai-sprite-front.js');
  ok(sprite.includes("closest('.xf-gallery-item, .cp-gallery-item')"), 'ai-sprite 图块破图占位');
  ok(sprite.includes("img.classList.contains('cp-ava')"), 'ai-sprite cp 头像破图占位');
  const opt = src('src/options.js');
  ok(opt.includes("ph.className = 'mut-av0'"), 'options 列表头像占位');
  ok(opt.includes("ph.className = 'mc-av mc-av0'"), 'options 卡片头像占位');
  ok(opt.includes('(?:pbs|abs)\\.twimg\\.com'), 'options _400x400 只认 twimg 域');
  const np = src('src/store/notification-people/index.js');
  ok(np.includes('img.remove()') && !np.includes('{once:true}'), 'notification-people 常态 error 处理');
  const drs = src('src/pro/post-deep-read/share.js');
  ok(drs.includes("'$1medium'") && drs.includes('Math.min(height,12000)'), 'deep-read 长图降档 + 画布封顶');
  const dri = src('src/pro/post-deep-read/index.js');
  ok(dri.includes('fbTried'), 'deep-read fallback 只试一次');
  const inj = src('src/inject.js');
  ok(inj.includes("mediaUrl.includes('?') ? '&name=orig'"), 'inject name=orig 查询串拼接');
  ok(src('src/store-adapter.js').includes('64 * 1024 * 1024'), 'store-adapter 位图像素上限');
  ok(src('src/article-import.js').includes('64 * 1024 * 1024'), 'article-import 位图像素上限');
  ok(src('src/share-poster.js').includes('(iw - side) / 2'), 'poster 头像 cover 裁切不拉伸');

  console.log(pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})();
