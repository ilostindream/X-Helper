'use strict';
/* 0.1.30 第七轮 B 区锁定：存储增长审计与修复。
 * 清册口径：local 固定键 75（账号域 40 + 导出额外 6 + UI 6 + 基础 4 +
 * 取关配额 1 + 直写 18）+ 动态键族 7；sync 0 键；session 1 键封顶 50。
 * manifest 已申请 unlimitedStorage（原版 0.1.30 只有 storage/alarms），
 * 故 10MB 不是硬配额；修复针对无上限增长、整包重写放大与导出单键
 * 2MB 上限，封顶数值全部照既有口径（20000/5000/400/100/20/2MB）。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

const manifest = JSON.parse(read('manifest.json'));
ok(manifest.version === require('./helpers/version').EXPECTED_VERSION, '未升版');
ok(manifest.permissions.includes('unlimitedStorage'), 'unlimitedStorage 已申请（10MB 非硬配额）');

/* ---- 1) 行为：mergeAuthors 作者总数封顶 20000（base+add 累计） ---- */
{
  const T = require(path.join(ROOT, 'src/text-core.js'));
  const base = {}, add = {};
  for (let i = 0; i < 15000; i++) base['b' + i] = { name: 'b' + i, post: ['1'] };
  for (let i = 0; i < 15000; i++) add['a' + i] = { name: 'a' + i, post: ['2'] };
  const out = T.mergeAuthors(base, add);
  ok(Object.keys(out).length === 20000, 'mergeAuthors 累计封顶 20000，实际 ' + Object.keys(out).length);
  ok(out.b0 && out.a4999 && !out.a5000, 'base 优先保留、add 超限截断');
  const upd = T.mergeAuthors(out, { b0: { name: 'new', post: ['3'] } });
  ok(upd.b0.name === 'new' && upd.b0.post.includes('3'), '满额时已有作者仍可更新');
  const longKey = T.mergeAuthors({ ['x'.repeat(65)]: { name: 'x' } }, {});
  ok(Object.keys(longKey).length === 0, '键长 >64 不入盘（同 background 入盘口径）');
}

/* ---- 2) 行为：巡检分账封顶 20 账号，本地账号必留 ---- */
{
  const RC = require(path.join(ROOT, 'src/reply-review-core.js'));
  const byAccount = {};
  for (let i = 0; i < 30; i++) byAccount['acct' + i] = { _account: 'acct' + i, lastPeekAt: 1000 + i, handledIds: [] };
  const disk = { _account: 'acct0', byAccount };
  const local = { _account: 'acct0', lastPeekAt: 1, handledIds: [] };
  const out = RC.mergePatrolState(disk, local, {});
  const keys = Object.keys(out.byAccount || {});
  ok(keys.length === 20, 'byAccount 封顶 20，实际 ' + keys.length);
  ok(keys.includes('acct0'), '本地当前账号必留（哪怕 lastPeekAt 最旧）');
  ok(keys.includes('acct29') && !keys.includes('acct1'), '其余按 lastPeekAt 新→旧保留');
}

/* ---- 3) 静态锁定：各无上限键封顶/淘汰 ---- */
const checks = [
  ['src/earnings-ui.js', '.slice(0, 5000);', 'earnings_content 条数封顶 5000（同归档口径）'],
  ['src/earnings-ui.js', 'SC.mergeArticleTitleCache(prev.articleTitles || {}, {})', 'articleTitles 写回收敛 400'],
  ['src/earnings-ui.js', "for (const kk of ['overview', 'content', 'articles'])", 'earn_tpl 键白名单收敛'],
  ['src/earnings-ui.js', 'body: d.tpl.init.body.slice(0, 32768)', 'earn_tpl body 封顶'],
  ['src/workbench.js', 'body: tpl.init.body.slice(0, 32768)', 'hot_tpl body 封顶'],
  ['src/background.js', 'if (size > 2000000) return entry;', 'xrank 缓存单条超 2MB 不落盘'],
  ['src/background.js', "k.startsWith('trendAttempt:')", 'trend/exposure attempt 过期键清扫'],
  ['src/background.js', 'chrome.storage.local.getKeys', '清扫走 getKeys 不读整库'],
  ['src/workbench.js', 'function capSmallMap(map, cap, keep)', '小账本统一封顶 helper'],
  ['src/workbench.js', 'capSmallMap(Object.assign({}, voiceLooks, { [handle]: look }), 100, handle)', 'voice_looks 封顶 100'],
  ['src/ai-sprite-front.js', 'mergedKeys.length - 20', '精灵分账封顶 20'],
  ['src/content.js', 'bkNormFolders(c.folders)', 'bk_folders 载入封顶 200（第三十三轮 C 缓存走归一函数内封顶）'],
  ['src/content.js', 'bkNormFolders(items)', 'bk_folders 拉取封顶 200（第二十九轮 C 归一函数内封顶）'],
];
for (const [f, frag, m] of checks) ok(read(f).includes(frag), m);

/* ---- 4) 写入失败降级呈现：用户数据写失败明示既有文案，不假成功 ---- */
const failChecks = [
  ['src/content.js', "renderToast(t('保存失败，请重试'))", 'ai_cfg 写失败 toast 明示'],
  ['src/workbench.js', "showFlash(t('保存失败，请重试'))", 'workbench 写失败 flash 明示'],
];
for (const [f, frag, m] of failChecks) ok(read(f).includes(frag), m);
ok(read('src/workbench.js').includes('对标数据保存失败'), '对标写失败既有明示保留');
ok(read('src/workbench.js').includes("markHotStorageFailed"), '热点池写失败既有明示保留');

/* ---- 5) sync 零键、session 封顶（清册结论锁定，防未来漂移） ---- */
{
  const srcFiles = [];
  (function walk(d) {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p); else if (e.name.endsWith('.js')) srcFiles.push(p);
    }
  })(path.join(ROOT, 'src'));
  const all = srcFiles.map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  ok(!all.includes('storage.sync'), 'chrome.storage.sync 零使用（无 sync 配额风险）');
  ok(read('src/background.js').includes('storage.session'), 'session 仅 opened_tabs');
}

console.log('round7b storage growth: ' + n + ' passed, 0 failed');
