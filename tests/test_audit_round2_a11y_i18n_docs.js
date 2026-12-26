'use strict';
/* 第二轮深挖回归：无障碍 Esc 分层 / i18n ja 回退 / 文档诚实性 / 上架材料对照。
 * 背景：L(zh,en) 两参调用在 ja 下此前直出中文（store-adapter/author-insights/
 * author-card/update-peek 等处回退链不一致）；作者卡 Esc 无
 * 分层守卫会与原生 dialog 一键关两层；STORE 残留「年度报告精灵图」、README
 * 把已定版 0.1.30/0.1.31 标「未定版」、权限说明 WAR 条数写死 21 与 manifest
 * 实际 16 不符、隐私页未披露深度解读/粉丝洞察本地存储。 */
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

const EN = JSON.parse(read('src/i18n-en.json'));
const JA = JSON.parse(read('src/i18n-ja.json'));
const manifest = JSON.parse(read('manifest.json'));

t('en/ja 词典键差集为零', () => {
  assert.deepStrictEqual(Object.keys(EN).filter((k) => !(k in JA)), []);
  assert.deepStrictEqual(Object.keys(JA).filter((k) => !(k in EN)), []);
});

t('store-adapter L ja 回退链：第三参 > 词典 > 英文，绝不裸露中文', () => {
  let lang = 'ja';
  globalThis.XAM = { I18n: { getLang: () => lang, t: (s) => JA[s] !== undefined ? JA[s] : s } };
  delete require.cache[require.resolve(path.join(root, 'src/store-adapter.js'))];
  require(path.join(root, 'src/store-adapter.js'));
  const L = globalThis.XAM.view.L;
  assert.strictEqual(L('关闭', 'Close', '閉じる'), '閉じる');
  assert.strictEqual(L('关闭', 'Close'), JA['关闭']); // 词典命中
  assert.strictEqual(L('上次邮件未能送达', 'Last email could not be delivered'), 'Last email could not be delivered'); // 词典无键回退英文
  lang = 'en'; assert.strictEqual(L('关闭', 'Close'), 'Close');
  lang = 'zh'; assert.strictEqual(L('关闭', 'Close'), '关闭');
});

t('其余 ja 回退点统一英文兜底（静态守卫）', () => {
  assert.ok(read('src/author-insights.js').includes("lang === 'ja' ? ((root.XAM?.I18n?.t?.(zh)"));
  assert.ok(read('src/author-card.js').includes('jaText || ((root.XAM?.I18n?.t?.(zh)'));
  assert.ok(!read('src/update-peek.js').includes("(ja || zh)"), 'update-peek ja 不得回退中文');
  assert.ok(!read('src/update-peek.js').includes("lang === 'ja' ? ja :"), 'update-peek ja 缺参不得返回 undefined');
  assert.ok(!fs.existsSync(path.join(root, 'src/store/payout-feedback')), 'payout-feedback 已完整删除');
});

t('Esc 分层：作者卡守卫原生 dialog/合成/IME，缎带与追踪通知消费事件', () => {
  const ac = read('src/author-card.js');
  assert.ok(ac.includes("n.tagName === 'DIALOG' && n.open"), '作者卡 Esc 须让原生 dialog 先关');
  assert.ok(ac.includes('ev.isTrusted === false') && ac.includes('ev.isComposing'));
  const np = read('src/store/notification-people/index.js');
  assert.ok(np.includes("tip.matches(':popover-open')") && np.includes('event.stopPropagation()'));
  const notice = read('src/pro/post-tracking/notice.js');
  assert.ok(notice.includes('e.stopPropagation()') && notice.includes("queue[0]?.el.querySelector('button')?.focus"), '追踪通知 Esc 后焦点回退下一条');
});

t('文档无已移除/未跟随功能残留宣称', () => {
  for (const f of ['README.md', 'STORE.md', 'docs/privacy.html', 'src/popup.html']) {
    const s = read(f);
    assert.ok(!s.includes('年度报告精灵图'), f + ' 残留年度报告精灵图');
    assert.ok(!/0\.1\.3[01] 新增（未定版）/.test(s), f + ' 已定版功能误标未定版');
  }
  assert.ok(read('README.md').includes('0.1.38 选择性对齐（v1.9.282）'));
  assert.ok(!read('README.md').includes('无远程代码。') && read('README.md').includes('abs.twimg.com'), '远程代码限定表述+具名 abs.twimg.com');
  assert.ok(read('STORE.md').includes('帖子深度解读'), 'STORE 功能清单须含深度解读');
  assert.ok(read('CHANGELOG.md').includes('## v1.9.283'));
  assert.ok(read('src/popup.js').includes("'v1.9.283'"), 'popup 更新说明须含定版条目');
});

t('隐私披露含深度解读/粉丝洞察本地存储（STORE 与 privacy 同步）', () => {
  for (const f of ['STORE.md', 'docs/privacy.html']) {
    assert.ok(read(f).includes('帖子深度解读缓存/历史'), f);
    assert.ok(read(f).includes('粉丝洞察新粉名单'), f);
  }
});

t('权限说明与 manifest 对照：WAR 条数与逐项点名', () => {
  if (!fs.existsSync(path.join(root, 'store-assets/PERMISSION-JUSTIFICATIONS.md'))) { console.log('  skip: store-assets/ 未入仓'); return; }
  const doc = read('store-assets/PERMISSION-JUSTIFICATIONS.md');
  const war = manifest.web_accessible_resources[0].resources.length;
  assert.ok(doc.includes('(' + war + ' entries'), 'WAR 条数须与 manifest 一致（' + war + '）');
  for (const p of manifest.permissions) assert.ok(doc.includes('`' + p + '`'), '缺权限理由 ' + p);
  for (const h of manifest.host_permissions) assert.ok(doc.includes(h.replace('https://', '').replace('/*', '')), '缺 host 理由 ' + h);
});

t('options Pro 权益含深度解读长图/历史且三语词典同步', () => {
  assert.ok(read('src/options.html').includes('帖子深度解读长图导出与解读历史'));
  const key = Object.keys(EN).find((k) => k.startsWith('定价：月付'));
  assert.ok(key && key.includes('帖子深度解读长图导出与解读历史'), '词典键须与 options 静态文案一致');
  assert.ok(EN[key].includes('deep-read long-image'));
  assert.ok(JA[key].includes('長画像'));
});

console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
if (fail) process.exitCode = 1;
