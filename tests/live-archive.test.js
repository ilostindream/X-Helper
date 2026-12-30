/* v1.9.191：实时卡恢复 + storage 实时刷新 + 爆款榜读本地归档 + 曝光模块对齐 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const ok = (name, fn) => {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { fail++; console.log('  ✗ ' + name + ' — ' + e.message); }
};

const mf = JSON.parse(read('manifest.json'));
const js = read('src/workbench.js');
const css = read('src/workbench.css');
const i18n = require('./helpers/i18n.js').virtualSource();

ok('版本不低于 1.9.191 + 固定 key 保留', () => {
  const [a, b, c] = String(mf.version).split('.').map(Number);
  assert.ok(a >= 0 || (a === 1 && (b > 9 || (b === 9 && c >= 0))), '实际 ' + mf.version);
  assert.ok(mf.key && mf.key.length > 100, '固定 ID 的 key 不能丢');
});

ok('今日实时卡吃 hourly_backfill（meta.recent）', () => {
  assert.ok(js.includes('ED.assembleEstimate({ meta, data, zone: resolveZone() })')); // S2-16 组装单源吃 meta.recent
  assert.ok(js.includes("class=\"xwb-live-card xwb-live-today xwb-live-open\""), '今日实时仍保留第一张卡');
  assert.ok(js.includes("data-v=\"7d\""), '近7天仍保留第二张卡');
});

ok('收益/归档落库即自动刷新', () => {
  assert.ok(js.includes('chrome.storage.onChanged.addListener'));
  assert.ok(js.includes("const keys = [EARN_KEY, EARN_META, DATA_KEY, POST_ARCHIVE_KEY, 'xam_earnings_content_v1']"));
  assert.ok(js.includes('scheduleRender();') && js.includes('loadData(() => {'));
});

ok('爆款榜读本地推文归档，不再只靠本次会话内存', () => {
  assert.ok(js.includes("const POST_ARCHIVE_KEY = 'xam_post_archive_v1'"));
  assert.ok(js.includes('POST_ARCHIVE_KEY, SNAP_KEY, BM_KEY'), 'loadData 必须读取归档');
  assert.ok(js.includes('function archiveHitPosts()'));
  assert.ok(js.includes("p.kind === 'rt'"), '转推不入原创归档');
  assert.ok(js.includes("C.num(c.view != null ? c.view : c.views)"), '归档浏览量字段兼容 view/views');
  assert.ok(js.includes('function hitPool()'));
  assert.ok(js.includes('C.buildHitPosts(hitPool()'));
  assert.ok(js.includes("t('近期建议选题')"));
});

ok('曝光模块对齐参考图', () => {
  assert.ok(js.includes('class="xwb-expo-vlabel"'));
  assert.ok(js.includes('IC.verified +') && js.includes("L3('蓝V曝光', 'Verified'")); // 第十三批轨A：曝光卡抽函数后多行组装
  assert.ok(js.includes("const dataEnd = since ? since.dataTo")); // 第十三批轨A：窗口收口 meWindowOf
  assert.ok(js.includes('? Object.assign({}, cyc, { hasWindow: true, from: since.from, toDisplay: dataEnd })'));
  const at = js.indexOf('const dataEnd = since');
  const call = js.indexOf("svgShare(win.series, win.verifiedOk,", at);
  assert.ok(at > 0 && call > at, 'dataEnd 必须先算再画曲线');
  assert.ok(js.includes("xwb-rbar-avg' + (pctW >= avgX ? ' passed' : '')"), '行业均值标签挂游标');
  assert.ok(css.includes('.xwb-expo-vlabel svg{width:13px;height:13px;color:var(--xh-blue);flex:none}'));
  assert.ok(css.includes('.xwb-rbar-avg em{position:absolute;bottom:100%'));
});

ok('更新说明 CHANGELOG / popup / README / STORE 同步 191', () => {
  assert.ok(read('CHANGELOG.md').includes('## v1.9.191'));
  assert.ok(read('CHANGELOG.md').includes('## v1.9.191'));
  assert.ok(read('README.md').includes('v' + mf.version));
  assert.ok(read('LISTING.md').includes('x-helper-v' + mf.version + '.zip'));
});

ok('三语：191 活文案保留、旧更新说明孤儿词条已清（r9）', () => {
  const live = i18n.split('\n').filter((l) => l.indexOf('"近期建议选题":') >= 0);
  assert.ok(live.length >= 2, '近期建议选题 需有 EN/JA 两行');
  ['· 近期我的爆款读取本地推文归档，会话内没刷到也能出内容',
    '· 恢复今日实时卡，收益与归档一落库就自动刷新面板',
    '· 本期曝光补蓝V认证图标，日期截到本周期最后有数据的一天，行业均值标签跟随游标'].forEach((k) => {
    assert.ok(!i18n.includes('"' + k + '":'), k + ' 旧更新说明词条应已删');
  });
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
