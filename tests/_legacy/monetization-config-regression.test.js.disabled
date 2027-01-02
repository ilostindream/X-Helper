'use strict';
/* 0.1.31 第四轮 B 区锁定：文档诚实性复核（2026-12-21）。
 * README/STORE/CHANGELOG/docs/privacy.html 与 0.1.31 实际功能逐项对：
 * XBTI 已完整移除，README/STORE/隐私页不再宣称 xbti 帖子流/产品
 * 管理/悬停查询（CHANGELOG v1.9.279 历史段保留当时口径）、
 * 时区统一范围（创作者数据按统计时区、时间线活跃徽章本地自然日）、
 * share-trial revoked/expired 诚实展示但试用全流程未上线领不到、
 * Pro 六接口/XBTI 生成/追踪账本/反馈上报不得宣称可用、版权 AGPL
 * 二次开发口径不回退、计数（WAR/注入文件/功能目录）与实物一致、
 * 价格已定含美元档（第七轮 D 路更新）、动态键入备份待拍板未纳入。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

const readme = read('README.md'), store = read('LISTING.md'),
  changelog = read('CHANGELOG.md'), privacy = read('docs/privacy.html');
const manifest = JSON.parse(read('manifest.json'));
const topSection = (changelog.split('\n## ').find((s) => s.startsWith('v1.9.279 ')) || ''); // 未定版/281/280 段在最上，本文件验 279 定版段（按标题定位防段序漂移）

/* ---- 版本/品牌不升不漂移 ---- */
ok(manifest.version === require('./helpers/version').EXPECTED_VERSION, '未升版');
ok(manifest.homepage_url === 'https://xhelper.yoxp.com/', '品牌域名 xhelper.yoxp.com');
ok(readme.includes('当前版本 v' + require('./helpers/version').EXPECTED_VERSION), 'README 版本与 manifest 一致');

/* ---- 统计时区条目（0.1.31 旧版号注记已按 D042 清理） ---- */
for (const [name, doc] of [['README', readme], ['STORE', store]]) {
  ok(doc.includes('统计时区'), name + ' 含统计时区条目');
}
ok(changelog.includes('0.1.31'), 'CHANGELOG 历史段保留 0.1.31');
ok(topSection.startsWith('v1.9.279 — 对齐商店版 0.1.29–0.1.31 定版'), 'CHANGELOG 279 定版段');

/* ---- xbti 已移除：现行文档不再宣称帖子流/产品管理 ---- */
for (const [name, doc] of [['README', readme], ['STORE', store]]) {
  ok(!doc.includes('创作者帖子流') && !doc.includes('产品管理'), name + ' 无帖子流/产品管理宣称');
  ok(!/xbti/i.test(doc), name + ' 无 XBTI 残留');
}
ok(topSection.includes('产品管理') && topSection.includes('未上线'), 'CHANGELOG 279 历史段产品管理未上线标注保留');

/* ---- 时区统一范围 ---- */
for (const [name, doc] of [['README', readme], ['STORE', store], ['CHANGELOG', topSection]]) {
  ok(doc.includes('Asia/Shanghai') && doc.includes('America/New_York'), name + ' 时区 auto 口径');
}
ok(readme.includes('时间线活跃徽章仍按本地自然日') || readme.includes('时间线活跃徽章的「今天/昨天」按**本地自然日**'),
  'README 时间线活跃徽章本地自然日与统计时区分开写');

/* ---- 分享得试用已完整删除（2026-12-22）：文档无现行宣称 ---- */
ok(!/分享得试用|分享试用/.test(readme + store), 'README/STORE 无分享试用现行描述');

/* ---- 服务端未上线项不得宣称可用 ---- */
for (const kw of ['Pro 服务端六接口', 'XBTI 生成', '帖子追踪服务端账本', '收益预估反馈']) {
  ok(topSection.includes(kw) && topSection.includes('未上线'), 'CHANGELOG 未上线清单含 ' + kw);
}
ok(store.includes('不计入已解锁权益'), 'STORE 未上线项不计入已解锁权益');
ok(!readme.includes('上游域名') && !store.includes('上游域名'), 'README/STORE 不接 上游域名');
ok(topSection.includes('不接 上游域名'), 'CHANGELOG 明示不接 上游域名');

/* ---- 版权口径不回退 ---- */
for (const [name, doc] of [['README', readme], ['STORE', store]]) {
  ok(doc.includes('基于') && doc.includes('AGPL') && doc.includes('二次开发'), name + ' 基于 上游 二次开发');
  ok(doc.includes('AGPL-3.0-only'), name + ' AGPL-3.0-only');
  ok(/品牌[^。\n]*不随/.test(doc), name + ' 品牌不随代码协议授权');
}
ok(!store.includes('由个人开发者 @lostindream 原创'), 'STORE 无「原创」假宣称');
ok(!/禁止商业用途|原创开发/.test(readme + store), '无禁止商业/原创开发回退口径');

/* ---- 悬停查询披露已随 xbti 移除 ---- */
for (const [name, doc] of [['README', readme], ['STORE', store], ['privacy', privacy]]) {
  ok(!doc.includes('悬停作者卡时') && !doc.includes('目标账号名/ID'), name + ' 无悬停 lookup/feed 披露残留');
  ok(!doc.includes('悬停帖子流公开帖缓存'), name + ' 无帖子流缓存落盘披露残留');
}
ok(!store.includes('分享试用状态') && !privacy.includes('分享试用状态'), '试用状态披露已删');
ok(store.includes('生效日期：2026-12-24') && privacy.includes('生效日期：2026-12-24'), '隐私生效日期同步更新');

/* ---- 计数与实物一致（动态对 manifest/配置） ---- */
const warCount = manifest.web_accessible_resources.reduce((a, g) => a + g.resources.length, 0);
ok(store.includes('共 ' + warCount + ' 条静态资源声明'), 'STORE WAR 条数=' + warCount);
const seg2 = manifest.content_scripts[1].js.length;
ok(seg2 === 34, 'document_start 注入文件数=' + seg2 + '（LISTING 计数待文档同步）');
ok(manifest.content_scripts.length === 6 && store.includes('content_scripts`（六段'), '注入六段与 manifest 一致（第五轮 B 新增 document_end 段）');
const featRows = (readme.match(/^\| \d+ \|/gm) || []).length;
const featCfg = (read('src/monetization-config.js').match(/\{ id: '/g) || []).length;
ok(featCfg === 31 && featRows === 31, 'monetization 配置功能数=' + featCfg + '（README 目录待文档同步）');
const optAi = manifest.optional_host_permissions.filter((h) => !h.includes('*/*') && !h.includes('localhost') && !h.includes('127.0.0.1') && !h.includes('[::1]') && !h.includes('xarticle')).length; // 第十八轮 B 补 [::1] 回环不计 AI 服务商
ok(store.includes('optional_host_permissions: ' + optAi + ' 个 AI 服务商域名'), 'STORE AI 服务商域名数=' + optAi);

/* ---- 价格已定（含美元档）、购买通道以官网为准 ---- */
for (const [name, doc] of [['README', readme], ['STORE', store]]) {
  ok(doc.includes('月 ¥18/$3.9 / 季 ¥45/$9.9 / 年 ¥128/$29'), name + ' 定价含美元档');
  ok(doc.includes('购买通道以官网为准') && !doc.includes('价格与收款通道口径待最终拍板'), name + ' 无待拍板旧口径');
}

/* ---- 既定不做/待拍板不自创 ---- */
ok(topSection.includes('媒体备份不恢复') && topSection.includes('帖子 Markdown 不做'), '媒体备份/post-markdown 不做标注');
ok(topSection.includes('年度报告只填入发帖框、不自动代发'), '年度只填框不代发标注');
ok(topSection.includes('动态键入是否随备份') && topSection.includes('待拍板，未纳入'), '动态键入备份待拍板未纳入');
ok(topSection.includes('AI 自备 Key 免费、Pro 卖非 AI'), 'AI 免费 BYOK/Pro 非 AI 口径');
ok(readme.includes('v1.9.53 时实测 755 条'), '海外榜条数时点实测标注');

console.log('align_0131_round4_b: ' + n + ' assertions passed');
