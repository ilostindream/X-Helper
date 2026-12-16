'use strict';
/* gapfill13：AI/bridge 域名 optional 迁移 + 商店 zip 排除嵌套包 + 悬停入口触屏常显 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ROOT = path.join(__dirname, '..');
const R = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0;
function t(name, fn) { fn(); console.log('  ✓ ' + name); pass++; }

const mf = JSON.parse(R('manifest.json'));
const MOVED = [
  'https://api.deepseek.com/*', 'https://api.openai.com/*',
  'https://api.moonshot.cn/*', 'https://api.moonshot.ai/*',
  'https://open.bigmodel.cn/*', 'https://api.siliconflow.cn/*',
  'https://dashscope.aliyuncs.com/*', 'https://api.lkeap.cloud.tencent.com/*',
  'https://xhelper.pages.dev/*', 'https://xarticle.pages.dev/*',
];

t('AI/bridge/文章 10 域名全部降为 optional，必需只剩媒体与榜单', () => {
  MOVED.forEach((h) => {
    assert.ok(!(mf.host_permissions || []).includes(h), '仍在必需权限：' + h);
    assert.ok((mf.optional_host_permissions || []).includes(h), '不在可选权限：' + h);
  });
  assert.deepStrictEqual((mf.host_permissions || []).slice().sort(), [
    'https://pbs.twimg.com/*', 'https://raw.githubusercontent.com/*',
    'https://video.twimg.com/*', 'https://xbangdan.com/*',
  ].sort());
});

t('设置页统一申请：AI/文章无豁免、桥接点击首句申请', () => {
  const o = R('src/options.js');
  assert.ok(o.includes('function requestOriginPerm(pattern, cb)'));
  assert.ok(o.includes("requestOriginPerm('https://xhelper.pages.dev/*'"));
  assert.ok(!o.includes("o !== 'https://xarticle.pages.dev'"), 'xarticle 豁免残留');
  assert.ok(!o.includes('AI_FIXED_ORIGINS).indexOf(o) < 0'), 'AI 固定名单豁免残留');
  // 三处旧样板合并为一处 request 调用
  assert.strictEqual((o.match(/chrome\.permissions\.request\(\{/g) || []).length, 1);
});

t('background 权限预检：AI/测试/桥接未授权给结构化错误', () => {
  const b = R('src/background.js');
  assert.ok(b.includes('async function hasHostPerm(url)'));
  assert.ok(b.includes("err.code = 'permission-denied'"));
  assert.ok(b.includes("error: 'permission'"), '桥接未授权分支缺失');
  assert.ok(b.includes("code: (e && e.code) || ''"), 'xam_ai 未透传 code');
  const bc = R('src/bridge-core.js');
  assert.ok(bc.includes("error === 'permission'"), '桥接错误文案未区分权限');
});

t('商店 zip 排除嵌套包与素材，verifyZip 拦截混入', () => {
  const rs = require(path.join(ROOT, 'tools', 'release-sync.js'));
  const files = rs.listPackageFiles(ROOT);
  assert.ok(files.includes('manifest.json'));
  files.forEach((f) => assert.ok(!rs.isForbiddenPackagePath(f), '打包清单含禁入文件：' + f));
  ['mobile-ai/manifest.json', 'mobile-ai/src/content.js', 'assets/banner.png',
   'tests/test_x.js', 'tools/release-sync.js', 'store' + '-assets/x.png',
   'x-helper-store-v1.9.240.zip'].forEach((f) =>
    assert.ok(rs.isForbiddenPackagePath(f), '应禁入：' + f));
  assert.ok(!rs.isForbiddenPackagePath('manifest.json'));
  assert.ok(!rs.isForbiddenPackagePath('src/workbench.js'));
  assert.ok(!rs.isForbiddenPackagePath('src/insight-core.js'), 'insight-core 已由 manifest 加载（DNA 接入），应进包');
});

t('入口触屏常显：头部常驻单按钮（原版） + 精灵菜单', () => {
  const c = R('src/content.js');
  assert.ok(c.includes('xam-feed-write-btn') && !c.includes('opacity:0;pointer-events:none;transition:opacity .15s ease;filter:drop-shadow'));
  assert.ok(c.includes('function feedWriteBtn(art, id)'));
  const css = R('src/workbench.css');
  assert.ok(css.includes('@media (hover:none),(pointer:coarse){.xwb-spirit-menu{opacity:1'));
});

console.log('gapfill13: ' + pass + ' passed');
