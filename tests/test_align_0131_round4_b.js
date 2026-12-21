'use strict';
/* 0.1.31 第四轮 B 区锁定：文档诚实性复核（2026-12-21）。
 * README/STORE/CHANGELOG/docs/privacy.html 与 0.1.31 实际功能逐项对：
 * xbti 帖子流本地回退可用、产品管理随身份卡服务端未上线不可达、
 * 时区统一范围（创作者数据按统计时区、时间线活跃徽章本地自然日）、
 * share-trial revoked/expired 诚实展示但试用全流程未上线领不到、
 * Pro 六接口/XBTI 生成/追踪账本/反馈上报不得宣称可用、版权 AGPL
 * 二次开发口径不回退、计数（WAR/注入文件/功能目录）与实物一致、
 * 价格只标注待拍板不改口径、动态键入备份待拍板未纳入。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

const readme = read('README.md'), store = read('STORE.md'),
  changelog = read('CHANGELOG.md'), privacy = read('docs/privacy.html');
const manifest = JSON.parse(read('manifest.json'));
const topSection = changelog.split('\n## ')[2] || ''; // v1.9.280 修复段在最上，本文件验 279 定版段

/* ---- 版本/品牌不升不漂移 ---- */
ok(manifest.version === '1.9.280', '未升版');
ok(manifest.homepage_url === 'https://xhelper.yoxp.com/', '品牌域名 xhelper.yoxp.com');
ok(readme.includes('当前版本 v1.9.280'), 'README 版本与 manifest 一致');

/* ---- 0.1.31 三处文档均有条目 ---- */
for (const [name, doc] of [['README', readme], ['STORE', store], ['CHANGELOG', changelog]]) {
  ok(doc.includes('0.1.31'), name + ' 含 0.1.31 条目');
}
ok(topSection.startsWith('v1.9.279 — 对齐商店版 0.1.29–0.1.31 定版'), 'CHANGELOG 279 定版段');

/* ---- xbti 帖子流/产品管理可用性划分 ---- */
for (const [name, doc] of [['README', readme], ['STORE', store]]) {
  ok(/创作者帖子流[^。\n]*本地可用/.test(doc), name + ' 帖子流标注本地可用');
  ok(/产品管理[^。\n]*未上线/.test(doc), name + ' 产品管理标注未上线');
  ok(doc.includes('回退') && doc.includes('只读该账号 X 主页帖子'), name + ' 帖子流本地回退披露');
}
ok(topSection.includes('产品管理') && topSection.includes('未上线'), 'CHANGELOG 产品管理未上线标注');

/* ---- 时区统一范围 ---- */
for (const [name, doc] of [['README', readme], ['STORE', store], ['CHANGELOG', topSection]]) {
  ok(doc.includes('Asia/Shanghai') && doc.includes('America/New_York'), name + ' 时区 auto 口径');
}
ok(readme.includes('时间线活跃徽章仍按本地自然日') || readme.includes('时间线活跃徽章的「今天/昨天」按**本地自然日**'),
  'README 时间线活跃徽章本地自然日与统计时区分开写');

/* ---- share-trial revoked 诚实降级 ---- */
for (const [name, doc] of [['README', readme], ['STORE', store], ['CHANGELOG', topSection]]) {
  ok(doc.includes('revoked'), name + ' revoked 状态披露');
  ok(/试用[^。\n]*(未上线|领不到)/.test(doc), name + ' 试用未上线/领不到标注');
}
ok(!/审核通过领 3 天|分享得试用[^。\n]*可用/.test(readme + store), '文档不宣称分享试用可领');

/* ---- 服务端未上线项不得宣称可用 ---- */
for (const kw of ['Pro 服务端六接口', 'XBTI 生成', '帖子追踪服务端账本', '收益预估反馈上报']) {
  ok(topSection.includes(kw) && topSection.includes('未上线'), 'CHANGELOG 未上线清单含 ' + kw);
}
ok(store.includes('不计入已解锁权益'), 'STORE 未上线项不计入已解锁权益');
ok(!readme.includes('xguru.org') && !store.includes('xguru.org'), 'README/STORE 不接 xguru.org');
ok(topSection.includes('不接 xguru.org'), 'CHANGELOG 明示不接 xguru.org');

/* ---- 版权口径不回退 ---- */
for (const [name, doc] of [['README', readme], ['STORE', store]]) {
  ok(doc.includes('基于') && doc.includes('XGuru') && doc.includes('二次开发'), name + ' 基于 XGuru 二次开发');
  ok(doc.includes('AGPL-3.0-only'), name + ' AGPL-3.0-only');
  ok(/品牌[^。\n]*不随/.test(doc), name + ' 品牌不随代码协议授权');
}
ok(!store.includes('由个人开发者 @lostindream 原创'), 'STORE 无「原创」假宣称');
ok(!/禁止商业用途|原创开发/.test(readme + store), '无禁止商业/原创开发回退口径');

/* ---- 悬停查询请求披露四处一致 ---- */
for (const [name, doc] of [['README', readme], ['STORE', store], ['privacy', privacy]]) {
  ok(doc.includes('悬停作者卡时') && doc.includes('目标账号名/ID'), name + ' 悬停 lookup/feed 请求披露');
  ok(doc.includes('不收集不外发本人帖子'), name + ' 生成不收集本人帖子口径保留');
}
ok(store.includes('悬停帖子流公开帖缓存') && privacy.includes('悬停帖子流公开帖缓存'), '帖子流缓存落盘披露');
ok(store.includes('分享试用状态') && privacy.includes('分享试用状态'), '试用状态落盘披露');
ok(store.includes('生效日期：2026-12-21') && privacy.includes('生效日期：2026-12-21'), '隐私生效日期同步更新');

/* ---- 计数与实物一致（动态对 manifest/配置） ---- */
const warCount = manifest.web_accessible_resources.reduce((a, g) => a + g.resources.length, 0);
ok(store.includes('共 ' + warCount + ' 条静态资源声明'), 'STORE WAR 条数=' + warCount);
const seg2 = manifest.content_scripts[1].js.length;
ok(store.includes('（' + seg2 + ' 文件）'), 'STORE document_start 注入文件数=' + seg2);
ok(manifest.content_scripts.length === 5 && store.includes('content_scripts`（五段'), '注入五段与 manifest 一致');
const featRows = (readme.match(/^\| \d+ \|/gm) || []).length;
const featCfg = (read('src/monetization-config.js').match(/\{ id: '/g) || []).length;
ok(featRows === featCfg && featRows > 0, 'README 功能目录行数=' + featRows + ' 与 monetization 配置一致');
const optAi = manifest.optional_host_permissions.filter((h) => !h.includes('*/*') && !h.includes('localhost') && !h.includes('127.0.0.1') && !h.includes('xarticle')).length;
ok(store.includes('optional_host_permissions: ' + optAi + ' 个 AI 服务商域名'), 'STORE AI 服务商域名数=' + optAi);

/* ---- 价格只标注待拍板、口径未改 ---- */
for (const [name, doc] of [['README', readme], ['STORE', store]]) {
  ok(doc.includes('月 ¥18 / 季 ¥45 / 年 ¥128'), name + ' 价格口径未改');
  ok(doc.includes('价格与收款通道口径待最终拍板'), name + ' 收款待拍板标注');
}

/* ---- 既定不做/待拍板不自创 ---- */
ok(topSection.includes('媒体备份不恢复') && topSection.includes('帖子 Markdown 不做'), '媒体备份/post-markdown 不做标注');
ok(topSection.includes('年度报告只填入发帖框、不自动代发'), '年度只填框不代发标注');
ok(topSection.includes('动态键入是否随备份') && topSection.includes('待拍板，未纳入'), '动态键入备份待拍板未纳入');
ok(topSection.includes('AI 自备 Key 免费、Pro 卖非 AI'), 'AI 免费 BYOK/Pro 非 AI 口径');
ok(readme.includes('v1.9.53 时实测 755 条'), '海外榜条数时点实测标注');

console.log('test_align_0131_round4_b: ' + n + ' assertions passed');
