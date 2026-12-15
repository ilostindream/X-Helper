'use strict';
/* v1.9.129 回归：Pro 注册许可（离线 Ed25519 验签 + 免费额度门控）
 * 覆盖：版本同步 / license-core 真跑（合法年付·终身 / 过期 / 篡改 payload /
 *      签名错误 / 格式错误，用临时密钥对按签发工具同格式签名）/
 *      额度常量与 monetization-config 单一事实源一致 /
 *      各门控点接线（源码级断言）/ 未激活默认免费层。
 * 零依赖：Node crypto 签名 + license-core 纯 JS 验签。 */
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const path = require('path');
const crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const R = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function t(name, fn) {
  return Promise.resolve().then(fn)
    .then(() => { console.log('  ✓ ' + name); pass++; })
    .catch((e) => { console.log('  ✗ ' + name + ' → ' + e.message); fail++; });
}
function ok(c, m) { if (!c) throw new Error(m || 'assert'); }

console.log('v1.9.129 Pro 注册许可（离线验签 + 门控）');

const lic = require(path.join(ROOT, 'src', 'license-core.js'));
const cfg = require(path.join(ROOT, 'src', 'monetization-config.js'));

/* 临时密钥对，按签发工具（仓库外 issue.js）同格式签发 */
const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
const pubB64 = publicKey.export({ format: 'jwk' }).x;
function sign(payload) {
  const head = 'XH1.' + Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.sign(null, Buffer.from(head, 'utf8'), privateKey);
  return head + '.' + sig.toString('base64url');
}
const NOW = Date.now();
const annual = sign({ v: 1, plan: 'pro', kind: 'annual', iat: NOW, exp: NOW + 365 * 86400000, id: 'test-annual' });
const lifetime = sign({ v: 1, plan: 'pro', kind: 'lifetime', iat: NOW, exp: null, id: 'test-lifetime' });
const expired = sign({ v: 1, plan: 'pro', kind: 'annual', iat: NOW - 400 * 86400000, exp: NOW - 86400000, id: 'test-expired' });

(async () => {
  /* ---------- 版本同步 ---------- */
  const mf = JSON.parse(R('manifest.json'));
  const V = mf.version;
  const vnum = String(V).split('.').map(Number);
  await t('manifest 版本 >= v1.9.129', () => ok(
    vnum[0] > 1 || (vnum[0] === 1 && (vnum[1] > 9 || (vnum[1] === 9 && vnum[2] >= 129))), V));
  await t('popup 更新说明含当前版本', () => ok(R('src/popup.js').includes("'v" + CUR_VER + "',")));
  await t('README 版本', () => ok(R('README.md').includes('**当前版本 v' + V + '**')));
  await t('STORE 版本：包名', () => ok(R('STORE.md').includes('x-helper-store-v' + V + '.zip')));
  await t('CHANGELOG v1.9.129 在 v1.9.128 之前', () => {
    const c = R('CHANGELOG.md');
    ok(c.indexOf('## v' + CUR_VER) >= 0 && c.indexOf('## v1.9.129') < c.indexOf('## v1.9.128'));
  });

  /* ---------- 验签真跑 ---------- */
  await t('合法年付钥验签通过且带到期日', async () => {
    const r = await lic.verifyLicenseKey(annual, { publicKey: pubB64, now: NOW });
    ok(r.ok && r.payload.kind === 'annual' && r.payload.exp > NOW, JSON.stringify(r));
  });
  await t('合法终身钥验签通过（exp=null 永不过期）', async () => {
    const r = await lic.verifyLicenseKey(lifetime, { publicKey: pubB64, now: NOW + 100 * 365 * 86400000 });
    ok(r.ok && r.payload.kind === 'lifetime' && r.payload.exp === null, JSON.stringify(r));
  });
  await t('过期钥拒绝（reason=expired，payload 仍可读供提示到期日）', async () => {
    const r = await lic.verifyLicenseKey(expired, { publicKey: pubB64, now: NOW });
    ok(!r.ok && r.reason === 'expired' && r.payload.exp < NOW, JSON.stringify(r));
  });
  await t('篡改 payload（改到期日）签名失效', async () => {
    const parts = expired.split('.');
    const pl = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    pl.exp = NOW + 365 * 86400000;
    const forged = 'XH1.' + Buffer.from(JSON.stringify(pl)).toString('base64url') + '.' + parts[2];
    const r = await lic.verifyLicenseKey(forged, { publicKey: pubB64, now: NOW });
    ok(!r.ok && r.reason === 'signature', JSON.stringify(r));
  });
  await t('签名段被改拒绝', async () => {
    const r = await lic.verifyLicenseKey(annual.slice(0, -4) + 'AAAA', { publicKey: pubB64, now: NOW });
    ok(!r.ok && r.reason === 'signature', JSON.stringify(r));
  });
  await t('别的密钥对签的钥拒绝（公钥不匹配）', async () => {
    const r = await lic.verifyLicenseKey(annual, { now: NOW }); // 内置生产公钥
    ok(!r.ok && r.reason === 'signature', JSON.stringify(r));
  });
  await t('格式错误拒绝（空/乱串/错版本/终身带 exp）', async () => {
    for (const bad of ['', 'hello', 'XH1.onlyone', 'XH2.' + annual.split('.').slice(1).join('.')]) {
      const r = await lic.verifyLicenseKey(bad, { publicKey: pubB64, now: NOW });
      ok(!r.ok && r.reason === 'format', bad + ' → ' + JSON.stringify(r));
    }
    const badLife = sign({ v: 1, plan: 'pro', kind: 'lifetime', iat: NOW, exp: NOW + 86400000, id: 'x' });
    const r2 = await lic.verifyLicenseKey(badLife, { publicKey: pubB64, now: NOW });
    ok(!r2.ok && r2.reason === 'format', JSON.stringify(r2));
  });
  await t('内置公钥是 32 字节 Ed25519 原始公钥', () => {
    ok(Buffer.from(lic.PUBLIC_KEY, 'base64url').length === 32);
  });
  await t('未激活默认免费层（isPro=false，免费功能不受影响）', () => {
    ok(lic.isPro() === false && lic.state().status === 'none');
  });

  /* ---------- 额度与单一事实源一致 ---------- */
  await t('额度常量与 monetization-config 一致（手帐 10 / 取关 10/天 / 媒体 20）', () => {
    const byId = {};
    cfg.FEATURES.forEach((f) => { byId[f.id] = f; });
    ok(lic.QUOTAS.ledgerResultsPerCategory === byId['mutual-ledger'].limit.resultsPerCategory);
    ok(lic.QUOTAS.bulkUnfollowPerDay === byId['bulk-unfollow'].limit.maxPerDay);
    ok(lic.QUOTAS.mediaBatchMax === byId['media-batch'].limit.maxPerBatch);
    ok(lic.ledgerLimit(false) === 10 && lic.ledgerLimit(true) === Infinity);
    ok(lic.mediaBatchLimit(false) === 20 && lic.mediaBatchLimit(true) === Infinity);
    ok(lic.unfollowRemaining(false, 0) === 10 && lic.unfollowRemaining(false, 10) === 0);
    ok(lic.unfollowRemaining(false, 99) === 0 && lic.unfollowRemaining(true, 99) === Infinity);
  });
  await t('PRO_FEATURES 与 config 纯 Pro 六项一致', () => {
    const proIds = cfg.FEATURES.filter((f) => f.tier === 'pro').map((f) => f.id).sort();
    ok(JSON.stringify(lic.PRO_FEATURES.slice().sort()) === JSON.stringify(proIds),
      lic.PRO_FEATURES + ' vs ' + proIds);
  });
  await t('AI 三项保持免费（BYOK 全免费拍板）', () => {
    ['ai-reply', 'ai-rewrite', 'ai-inspiration'].forEach((id) => ok(cfg.tierOf(id) === 'free', id));
  });

  /* ---------- 接线（源码级） ---------- */
  await t('manifest 主组 license-core 在 i18n 之后、content 之前', () => {
    const main = (mf.content_scripts || []).map((cs) => cs.js || []).find((js) => js.includes('src/content.js')) || [];
    ok(main.includes('src/license-core.js'), '主组缺 license-core');
    ok(main.indexOf('src/i18n-core.js') < main.indexOf('src/license-core.js'));
    ok(main.indexOf('src/license-core.js') < main.indexOf('src/content.js'));
  });
  await t('设置页注册许可卡片（录入/激活/清除/状态）', () => {
    const h = R('src/options.html'), j = R('src/options.js');
    ok(h.includes('id="g-license"') && h.includes('id="licKey"') &&
       h.includes('id="licActivate"') && h.includes('id="licClear"') && h.includes('id="licStatus"'));
    ok(h.includes('src="license-core.js"') && h.indexOf('src="license-core.js"') < h.indexOf('src="options.js"'));
    ok(j.includes('initLicensePanel') && j.includes('LIC().save') && j.includes('LIC().clear'));
  });
  await t('门控接入点齐全', () => {
    const opt = R('src/options.js'), con = R('src/content.js'), bak = R('src/backup.js');
    const lens = R('src/follower-lens.js'), art = R('src/article-import.js'), mut = R('src/mutual-core.js') + R('src/mutual.js');
    ok(opt.includes('ledgerLimit(false)'), '关系手帐截断');
    ok(opt.includes('unfollowRemaining(false, quotaUsed)'), '批量取关日额度');
    ok(opt.includes("lockMsg(t('CSV 导出'))"), 'CSV 导出锁定');
    ok(opt.includes("lockMsg(t('网站联动同步'))"), 'bridge 同步查 Pro');
    ok(opt.includes('applyMutLock'), '筛选区锁标');
    ok(bak.includes('mediaBatchLimit(licPro())'), '媒体批量上限');
    ok(bak.includes("lockText(t('zip 分卷 / 数据表格 CSV'))"), 'zip 分卷锁定');
    ok(con.includes("proLockOnce('speed-filter'"), '流速过滤查 Pro');
    ok(con.includes("proLockOnce('content-block'"), '内容屏蔽查 Pro');
    ok(con.includes("t(' · X助手生成')"), '海报免费署名');
    ok(con.includes("addItem(t('🖼 生成海报')"), '推文 ··· 菜单海报入口');
    ok(lens.includes('licPro() && S.flDimLowQuality'), '透镜淡化锁定');
    ok(lens.includes('S.flHistory && licPro()'), '透镜粉丝变化锁定');
    ok(art.includes('proGuard'), '文章导入查 Pro');
    ok(mut.includes('星标为 Pro'), '星标锁定');
  });
  await t('私钥不进仓库（src 无 PRIVATE KEY 字样）', () => {
    const files = fs.readdirSync(path.join(ROOT, 'src')).filter((f) => f.endsWith('.js'));
    files.forEach((f) => ok(!R('src/' + f).includes('PRIVATE KEY'), f));
  });

  console.log('\n合计：' + pass + ' 通过，' + fail + ' 失败');
  if (fail) process.exitCode = 1;
})();
