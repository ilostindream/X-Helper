/* v1.9.146 质量标签判定说明回归测试
 * 设置页账号情报-标签开关下八个标签逐项说明，阈值与 follower-lens-parse.js 一致，三语同步。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const CUR_VER = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'manifest.json'), 'utf8')).version;
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function ok(cond, name) {
  if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); }
}

const html = read('src/options.html');
const css = read('src/options.css');
const i18n = require('./helpers/i18n.js').virtualSource();
const parse = read('src/follower-lens-parse.js');

ok(!!CUR_VER, 'manifest 版本存在');
ok(read('README.md').includes('v' + CUR_VER), 'README 版本');
ok(read('STORE.md').includes('x-helper-store-v' + CUR_VER + '.zip'), 'STORE 包名');
ok(read('src/popup.js').includes("'v" + CUR_VER + "'"), 'popup 更新说明');
ok(read('CHANGELOG.md').includes('## v' + CUR_VER), 'CHANGELOG 条目');

const criteria = [
  ['互关', '你关注他，他也关注你', 'You follow them and they follow you back', 'あなたがフォローし、相手もフォローしている'],
  ['关注了你', '他关注你，你没有回关', 'They follow you, but you do not follow back', '相手がフォローしているが、あなたはフォローしていない'],
  ['大V', '粉丝 ≥ 1 万，且粉丝/关注比 ≥ 10', 'At least 10,000 followers and a follower/following ratio of at least 10', 'フォロワー1万人以上、フォロワー／フォロー比10以上'],
  ['疑似互粉号', '关注 ≥ 1,000，粉丝/关注比 > 0.8 且 < 1.25，粉丝 < 5,000', 'Follows at least 1,000 accounts, follower/following ratio above 0.8 and below 1.25, and fewer than 5,000 followers', 'フォロー1,000以上、フォロワー／フォロー比0.8超1.25未満、フォロワー5,000未満'],
  ['新号', '注册不足 90 天', 'Account created less than 90 days ago', '登録から90日未満'],
  ['老号', '注册超过 8 年', 'Account created more than 8 years ago', '登録から8年超'],
  ['高互动', '互动率 ≥ 3%（浏览量 ≥ 2,000 才计算）', 'Engagement rate at least 3% (calculated only with at least 2,000 views)', 'エンゲージメント率3%以上（表示回数2,000以上で計算）'],
  ['低活跃', '互动率 < 0.1%，且粉丝 ≥ 5,000（浏览量 ≥ 2,000 才计算）', 'Engagement rate below 0.1% and at least 5,000 followers (calculated only with at least 2,000 views)', 'エンゲージメント率0.1%未満、フォロワー5,000人以上（表示回数2,000以上で計算）'],
];
ok(html.includes('class="tag-criteria"') && html.includes('>判定说明</p>'), '判定说明区块');
for (const [label, zh, en, ja] of criteria) {
  ok(html.includes('<b>' + label + '</b><span>' + zh.replace(/</g, '&lt;') + '</span>'), '设置页说明 ' + label);
  ok(i18n.includes('"' + zh + '": "' + en + '"'), 'en 说明 ' + label);
  ok(i18n.includes('"' + zh + '": "' + ja + '"'), 'ja 说明 ' + label);
}
ok((html.match(/class="tag-criterion"/g) || []).length === 8, '八项说明齐全');
ok(html.includes('互动率 =（点赞 + 转发 + 回复 + 引用）÷ 浏览量。'), '互动率公式');
ok(i18n.includes('"判定说明": "How each tag is decided"'), 'en 判定说明标题');
ok(i18n.includes('"判定说明": "判定基準"'), 'ja 判定说明标题');
ok(!html.includes('判定口径：新号'), '旧单行说明已替换');

// 排版：两列网格 + 窄屏单列 + 小字
ok(css.includes('.tag-criteria-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));'), '两列网格');
ok(css.includes('@media (max-width: 640px) { .tag-criteria-grid { grid-template-columns: 1fr; } }'), '窄屏单列');
ok(css.includes('.tag-criterion { display: grid; grid-template-columns: 72px minmax(0, 1fr);'), '标签/说明对齐列');

// 说明阈值与判定代码一致
for (const frag of [
  'user.followedBy && user.iFollow',
  'else if (user.followedBy)',
  'followers >= 10000 && ratio != null && ratio >= 10',
  'following >= 1000 && ratio != null && ratio > 0.8 && ratio < 1.25 && followers < 5000',
  'days >= 0 && days < 90',
  'days > 365 * 8',
  'stat.views < 2000',
  'er >= 0.03',
  'er < 0.001 && followers >= 5000',
]) ok(parse.includes(frag), '代码阈值 ' + frag);

console.log(pass + ' 通过，' + fail + ' 失败');
process.exit(fail ? 1 : 0);
