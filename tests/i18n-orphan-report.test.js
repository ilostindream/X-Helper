/* i18n 孤儿核删回归（2026-12-28，v1.9.284 后 r1）
 * orphan-report 报 18 键，逐个核实：9 条真孤儿已删（旧更新说明/旧预设
 * 文案/带首尾空格的碎片键），9 条是工具误报活引用——HTML 实体
 * （&lt;/&gt;/&#10;/&nbsp;）解码形与 JS 单引号转义形，运行时文本
 * 正是词典键。工具已补 decodedVariants 还原，本测试锁三件事：
 * ① 已删 9 键不在 en/ja 词典；② 保留 9 键仍在且 en/ja 键集全等；
 * ③ orphan-report i18n 确定孤儿为 0（误报形态不再复发；2026-12-29 删减后
 * 111 个已删功能孤儿词条三语同步删除，断连横幅标题接回「请刷新页面，
 * 重新连接 X助手」保留在用，上限收紧为 0）。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); }
}

const en = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/i18n-en.json'), 'utf8'));
const ja = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/i18n-ja.json'), 'utf8'));

const DELETED = [
  ' 位）',
  '接到夸奖或反馈时，用真实不客套的口吻回应并顺带补充一句',
  '接住话题再轻量抛回一个好接的问题，把评论区聊活',
  '90 天认证浏览 ',
  '  设计语言升级',
  '  只留干净边条',
  ' 次发放',
  '· 修复时间线停滚后页面上下跳动',
  '· 文章导入面板加收起/展开按钮，移除身份卡模块',
];
for (const k of DELETED) {
  ok(!(k in en) && !(k in ja), '已删孤儿不在词典 ' + JSON.stringify(k));
}

const RETAINED = [
  '/h 正常（灰） · 🚀',
  '/h 飙升（橙） · 🔥',
  '关注 ≥ 1,000，粉丝/关注比 > 0.8 且 < 1.25，粉丝 < 5,000',
  '互动率 < 0.1%，且粉丝 ≥ 5,000（浏览量 ≥ 2,000 才计算）',
  '第 4/4 步：你的说话风格备注（可留空）\n如：口语化、爱用网络梗、少用 emoji、常以"确实"开头',
  '规则：若 (views/分钟 > 速率阈值) 或 (总浏览量 > 绝对阈值) 任一成立则显示，否则隐藏。',
  '规则：若 (views/分钟 > 速率阈值) 或 (总浏览量 > 绝对阈值) 任一成立则显示，否则隐藏。帖子详情页的主帖永不隐藏；无浏览量数据的推文不参与判定。改完即存即生效。',
  '例如：\nAI绘画=midjourney,stable diffusion,生图\n独立黑客=indie hacker,一人公司,build in public',
  '@xiaomu 这个技巧不错，能再讲讲细节吗？\n#讲 RPM 的那条帖子 @财迷 博主这个数据是哪来的？',
];
for (const k of RETAINED) {
  ok(k in en && k in ja, '活引用保留在词典 ' + JSON.stringify(k.slice(0, 24)));
}

const enKeys = new Set(Object.keys(en));
const jaKeys = new Set(Object.keys(ja));
ok(enKeys.size === jaKeys.size && [...enKeys].every((k) => jaKeys.has(k)), 'en/ja 键集全等');

function walk(dir, exts, out) {
  out = out || [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) walk(abs, exts, out);
    else if (exts.some((x) => e.name.endsWith(x))) out.push(abs);
  }
  return out;
}
const { i18nOrphans } = require('../tools/orphan-report.js');
const srcText = walk(path.join(ROOT, 'src'), ['.js', '.html'])
  .map((f) => fs.readFileSync(f, 'utf8')).join('\n');
const report = i18nOrphans(srcText);
ok(report.definite.length === 0,
  'orphan-report i18n 确定孤儿清零（2026-12-29 删减残留清理删 111 键），实际 ' + report.definite.length +
  (report.definite.length ? '：' + report.definite.slice(0, 5).join(' | ') : ''));

console.log(pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
