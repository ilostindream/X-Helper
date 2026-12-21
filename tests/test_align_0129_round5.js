'use strict';
/* 0.1.29 第五轮锁定：安全/隐私、数据健壮性、呈现、性能、死代码残留。 */
const fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const wb = read('src/workbench.js'), inject = read('src/inject.js'), content = read('src/content.js');
ok(JSON.parse(read('manifest.json')).version === '1.9.280', '未升版');

// A1 workbench 合成事件守卫 + clear confirm
ok(wb.includes('function untrustedEvent(e)') && wb.includes('function syntheticClick(el)'), '合成事件守卫助手');
for (const ev of ['click', 'change', 'input', 'keydown']) {
  ok(wb.includes("addEventListener('" + ev + "', (e) => {\n      if (untrustedEvent(e)) return;"), 'xwbBody ' + ev + ' 拒合成');
}
ok(wb.includes("window.confirm(t('清空数据将删除全部本地数据"), 'clear 原生 confirm 兜底');
ok(!wb.includes('tabs[j].click()') && !wb.includes('firstOpt.click()'), '内部 click 走 syntheticClick 放行');
// A2 热点模板 host 门
ok(inject.includes('const pu = parseXUrl(url);') && inject.includes('pu.protocol !== \'https:\''), 'captureHotTpl host 门');
ok(inject.includes('if (!parseXUrl(n)) continue;'), 'mutPerfTpls host 门');
ok(inject.includes('if (!parseXUrl(u.toString())) u = new URL(u.pathname + u.search, location.origin);'), 'xamReplayUrl 出口剥恶意 origin');
// A3 Grok nonce
ok(read('src/grok-client.js').includes("ev.data.source === 'xam:grok-arm'") && read('src/grok-client.js').includes('ev.data.nonce !== grokNonce'), 'grok-client nonce 门');
ok(read('src/ai-brain-core.js').includes('grokNonce: () =>') && wb.includes('brain().grokNonce()'), 'ai-brain/workbench 带 nonce');
// A4 入库封顶
ok(content.includes('d.items.slice(0, 2000)') && content.includes('pending.concat(items).slice(-4000)'), '入库数组封顶');
ok(content.includes('/^[a-z0-9_]{1,30}$/.test(h)'), 'record handle 校验');
// A5 scheme 白名单 + redact
ok(read('src/reply-review.js').includes('const safeHttps =') && read('src/reply-review.js').includes('esc(safeHttps(c.url))'), 'reply-review https 白名单');
ok(read('src/post-export.js').includes("/^https:\\/\\//i.test(String(u))"), 'post-export 媒体 https');
ok(read('src/article-import.js').includes("credentials: 'omit'"), '文章导入不带 Cookie');
ok(read('src/background.js').includes('function redactKey(text, key)') && read('src/background.js').includes('redactKey(raw, cfg.key)'), 'BYOK 错误体脱敏');
// 外发：src 无 xguru.org 请求面
ok(!/xguru\.org/.test(fs.readdirSync(path.join(ROOT, 'src')).filter((f) => f.endsWith('.js'))
  .map((f) => read('src/' + f)).join('\n')), 'src 无 xguru.org');

// B1 推广过滤 / snowflake / 数值 ID / 负计数
ok(inject.includes('t.promotedMetadata || t.promoted_metadata'), 'pickTweet 推广过滤');
ok(inject.includes('/^promoted-/i.test(String(node.entryId'), 'walk entry 推广过滤');
ok(inject.includes('ts = snowflakeCreatedAt(tweetId)'), '缺时间 snowflake 兜底');
ok(inject.includes('Number.isSafeInteger(v)'), '数值 ID 只认安全整数');
ok(inject.includes('Math.max(0, n)'), '负计数钳制');
// B2 巡检 merge 跨账号不污染（功能断言）
{
  const R = require(path.join(ROOT, 'src/reply-review-core.js'));
  ok(R && typeof R.mergePatrolState === 'function', 'mergePatrolState 可加载');
  const disk = { _account: 'alice', handledIds: ['a1'], blacklist: [{ handle: 'x', reason: 'bot', addedAt: 1 }],
    stats: { reply: 5, ignore: 0, skip: 0, block: 0 },
    byAccount: { alice: { _account: 'alice', handledIds: ['a1'], stats: { reply: 5 } },
                 bob: { _account: 'bob', handledIds: ['b1'], stats: { reply: 2 } } } };
  const local = { _account: 'bob', handledIds: ['b2'], blacklist: [], stats: { reply: 3, ignore: 0, skip: 0, block: 0 } };
  const m = R.mergePatrolState(disk, local, {});
  ok(m._account === 'bob' && m.handledIds.includes('b1') && m.handledIds.includes('b2') && !m.handledIds.includes('a1'), '跨账号 handled 不串账');
  ok(m.stats.reply === 3, '跨账号 stats 不取他账号 max');
  ok(m.byAccount.alice.handledIds.includes('a1') && m.byAccount.bob.handledIds.includes('b2'), '分账各自保留');
  const legacy = R.mergePatrolState({ blacklist: [{ handle: 'a', reason: 'bot', addedAt: 5 }] }, { blacklist: [], _account: 'me' }, {});
  ok(legacy.blacklist[0].reason === 'bot' && legacy.byAccount.me, '旧账当前账号认领');
}
// B3 精灵认领/写前合并、peek 空键
ok(read('src/ai-sprite-front.js').includes("stateByAccount[acct] = stateByAccount._;"), '精灵 _ 账认领');
ok(read('src/ai-sprite-front.js').includes('写前读合并'), '精灵保存写前合并');
ok(wb.includes("peekHandle() || '_'"), 'peek/sprite 不写空键');
// B4 tweetDataStore 统一上限 / 迁移确认
ok(content.includes('function putTweetData(id, rec)') && (content.match(/putTweetData\(/g) || []).length >= 4, 'tweetDataStore 唯一写入入口');
ok(!content.includes('tweetDataStore.set(idKey') && !content.includes('tweetDataStore.set(String(t.id)'), '无绕过上限的 set');
ok(wb.includes('迁移确认写成功后才删旧值'), 'UI 偏好迁移确认后删旧值');
ok(wb.includes('读失败不置 loaded'), 'UI 偏好读失败不覆盖存量');
// 性能低项
ok(content.includes('bkContains.delete(id); return null;'), '书签缓存过期删除');

// C 残留清理
ok(read('src/annual-report-render.js').includes('XHELPER-${s.year}') && !read('src/annual-report-render.js').includes('XGURU-'), '年度海报品牌换位');
ok(!read('src/options.css').includes('.media-item'), '媒体备份 CSS 清除');
ok(!read('src/reply-review.css').includes('.xam-rv-modal-body'), '旧审查弹窗 CSS 清除');
ok(!require('./helpers/i18n.js').virtualSource().includes('bkTo'), '媒体备份 i18n 键清除');
ok(!wb.includes('function polyPoints') && !wb.includes('const velTitle') && !read('src/reply-review-core.js').includes('function extractJsonArray'), '死函数删除');
ok(content.includes('if (DEBUG) console.log'), '调试日志开关守卫');
ok(read('tools/make_icons.py').includes('已停用：不要运行'), '旧图标脚本运行守卫');
ok(read('docs/XGURU-STUDY.md').includes('已被后续对齐工作取代'), '过期文档存档注记');

console.log('align-0129-round5: ' + n + ' passed, 0 failed');
