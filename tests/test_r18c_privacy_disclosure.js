/* C路A组 披露文案守卫：API Key 诚实口径、全局绝对化宣称清除、
 * Grok额度自动查询/Pro自动云同步/twimg媒体加载三处披露三语同步。 */
'use strict';
const fs = require('fs'); const path = require('path'); const assert = require('assert');
const R = path.join(__dirname, '..');
const rd = (f) => fs.readFileSync(path.join(R, f), 'utf8');
let pass = 0, fail = 0;
const check = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log('✗ ' + name + ': ' + e.message); } };

const en = JSON.parse(rd('src/i18n-en.json')), ja = JSON.parse(rd('src/i18n-ja.json'));

check('新手引导 API Key 诚实口径三语齐、旧绝对句清除', () => {
  const key = '第 2/4 步：API Key\n在 platform.deepseek.com → API keys 创建，形如 sk-xxxxxxxx\nKey 存浏览器本地，仅调用时发往你配置的 AI 接口，不经开发者服务器';
  assert.ok(rd('src/content.js').includes('Key 存浏览器本地，仅调用时发往你配置的 AI 接口，不经开发者服务器'));
  assert.ok(en[key] && en[key].includes("never goes through the developer's server") && en[key].includes('\n'));
  assert.ok(ja[key] && ja[key].includes('開発者のサーバーは経由しません'));
  for (const f of ['src/content.js', 'src/i18n-en.json', 'src/i18n-ja.json'])
    assert.ok(!rd(f).includes('不会上传到任何服务器') && !rd(f).includes('never uploaded to any server'), f);
});

check('全局绝对化宣称清除（scoped 属实保留）、键数 4111（起势热帖对齐 +3、跳过损坏键 +1、r23d 作者主页洞察 +45、r27a 行业参考单价 +3；2026-12-26 瘦身删孤儿词条 -678）', () => {
  assert.ok(!rd('src/options.js').includes('数据全部只存本机'));
  assert.ok(rd('src/options.js').includes('数据默认存本机，出网情形以隐私说明为准'));
  for (const d of [en, ja]) {
    assert.ok(!('所有数据仅存本机浏览器' in d) && !('所有数据仅存本机浏览器，不上传任何服务器' in d));
    assert.strictEqual(Object.keys(d).length, 4111);
  }
  assert.deepStrictEqual(Object.keys(en).sort(), Object.keys(ja).sort());
});

check('三处漏报披露：设置页权限说明三语 + 工作台 Pro 条 + 三份文档', () => {
  const html = rd('src/options.html');
  for (const k of Object.keys(en).filter((x) => x.startsWith('Grok 额度（选 Grok') || x.startsWith('twimg 媒体：') || x.startsWith('xhelper.pages.dev：网站联动'))) {
    assert.ok(html.includes(k), 'options.html 含 ' + k.slice(0, 20));
    assert.ok(en[k] && ja[k] && en[k] !== k && ja[k] !== k, '三语齐 ' + k.slice(0, 20));
  }
  assert.ok(html.includes('改动后约 4 秒自动云同步') && html.includes('60 秒节流') && html.includes('pbs.twimg.com'));
  assert.ok(!html.includes('配对/同步数据只有你点配对/同步时才发送'));
  const wb = rd('src/workbench.js');
  assert.ok(wb.includes('Pro 自动云同步') && wb.includes('Pro auto cloud sync') && wb.includes('Pro 自動クラウド同期'));
  for (const f of ['docs/privacy.html', 'STORE.md', 'README.md']) {
    const s = rd(f);
    assert.ok(s.includes('自动向 grok.com 查询') && s.includes('60 秒节流'), f + ' Grok');
    assert.ok(s.includes('Pro 自动云同步') && s.includes('/api/pro/sync'), f + ' Pro');
    assert.ok(s.includes('twimg 媒体加载') && s.includes('pbs.twimg.com'), f + ' twimg');
  }
});


check('出网终检三处补披露：一键点赞写操作/会员中心 Pro 查询/twimg 下载，三份文档齐', () => {
  for (const f of ['docs/privacy.html', 'STORE.md', 'README.md']) {
    const s = rd(f);
    assert.ok(s.includes('一键全部点赞（你点击后带登录态') && s.includes('POST FavoriteTweet'), f + ' 点赞');
    assert.ok(s.includes('会员中心（打开时向 xhelper.pages.dev 查询 Pro 状态/额度与官方分身包目录'), f + ' 会员中心');
    assert.ok(s.includes('手动选图配草稿/生成分享海报时还会把所选 twimg 图片取到本机处理'), f + ' twimg 下载');
  }
  const html = rd('src/options.html');
  const k = Object.keys(en).find((x) => x.startsWith('twimg 媒体：'));
  assert.ok(k && k.includes('取到本机处理') && html.includes(k), '设置页 twimg 行与词典键一致');
  assert.ok(en[k].includes('downloaded to your device') && ja[k].includes('ダウンロード'), 'twimg 下载三语齐');
});

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
