/* 第十三轮 B：整合面板数据准确性终检回归（headless 真加载实证后锁定）。
 * 实证（fixture：alice 1.2万/26h、bob 8,000/26h、carol 2.5万/34h、dave 1.2K/25h；
 * 活跃种子 alice 发2评1转1、bob 发1、本人 me 无记录且隐藏自己行）：
 *  1. DOM 兜底浏览量「1.2万」被读成 1、「2.5万」读成 2（正则 \b 在 CJK 单位后
 *     恒不成立），热点排序与增速全错位；
 *  2. 已记录人数把无记录的本人也算进去（2 人报 3、1005 人报 1006），
 *     隐藏自己行时徽章/汇总与列表行数对不上；
 *  3. 弹窗遮挡冻结榜时改最低浏览量门槛，行被过滤成 0 行、页签徽章还挂旧条数 4；
 *  4. 冻结榜/无数据重渲染也推进头部「更新」时刻，旧数据冒充刚更新。 */
'use strict';
const fs = require('fs');
let pass = 0, fail = 0;
function ok(cond, name) { if (cond) { pass++; } else { fail++; console.log('FAIL: ' + name); } }

const content = fs.readFileSync('src/content.js', 'utf8');

// 1. 浏览量解析：从源码抽 readCount 本体同 fixture 双跑（不抄一份假实现）
// 第十四轮 B 起 readCount 复用同文件 parseCountText，抽取时一并注入真本体。
const m = content.match(/const readCount = \(el\) => \{([\s\S]*?)\n    \};/);
const pm = content.match(/function parseCountText\(s\) \{([\s\S]*?)\n  \}/);
ok(!!m && !!pm, 'readCount/parseCountText 本体可抽取');
if (m && pm) {
  const parseCountText = new Function('s', pm[1]);
  const readCount = new Function('parseCountText', 'el', m[1]).bind(null, parseCountText);
  const rc = (label) => readCount({ getAttribute: () => label });
  ok(rc('1.2万 次观看。查看帖子分析') === 12000, '1.2万 → 12000（原读成 1）');
  ok(rc('2.5万次观看') === 25000, '2.5万无空格 → 25000');
  ok(rc('3.4亿 次观看') === 340000000, '3.4亿 → 340000000（原读成 3）');
  ok(rc('10万+ 次观看') === 100000, '10万+ → 100000');
  ok(rc('2万') === 20000, '2万整串 → 20000');
  ok(rc('1.2K views. View post analytics') === 1200, '1.2K → 1200 不回退');
  ok(rc('1.2k 次观看') === 1200, '1.2k 中文界面 → 1200');
  ok(rc('3.4M views') === 3400000, '3.4M → 3400000 不回退');
  ok(rc('8,000 views. View post analytics') === 8000, '精确整数 8,000 不回退');
  ok(rc('999 views') === 999, '999 精确值');
  ok(rc('View post analytics') === 0, '无数字标签 → 0');
}

// 2. 已记录人数只数真有记录的作者（本人无记录不占位；有记录且隐藏仍含，保既定口径）
ok(content.includes('const n = rows.length + (selfKey && state.authors[selfKey] ? 1 : 0);'),
  '已记录人数=作者记录数，本人无记录不虚增');
ok(!content.includes('const n = rows.length + (selfKey ? 1 : 0);'), '旧虚增口径已除');
ok(content.includes('panelActiveN = n;'), '活跃徽章与汇总同源 n');
ok(content.includes("panelActiveN > 999 ? '999+'"), '活跃徽章 999+ 封顶保留');

// 3. 热点徽章=实际显示行数（冻结榜过门槛/改条数后不挂旧数），冻结缓存本身保留供恢复
ok(content.includes('let rankShownN = 0;'), '显示行数单独维护');
ok(content.includes('rankShownN = top.length;'), 'renderRank 按实际 top 行数记徽章数');
ok(content.includes("rankShownN > 999 ? '999+' : String(rankShownN)"), '热点徽章取显示行数（999+ 封顶）');
ok(!/numH\.textContent = badgeOn && rankLastTop/.test(content), '热点徽章不再取冻结缓存长度');
ok(content.includes('rankShownN = 0;'), '范围外/销毁清显示行数');

// 4. 更新时刻真实性：冻结榜不推进；无数据首渲染不冒充已更新；活跃汇总未变不推进
ok(content.includes('const rankFrozen = !!(rankLastTop && rankLastTop.length && rankTimelineMasked());'),
  '冻结分支显式标记');
ok(content.includes('if (!rankFrozen && (top.length || panelHeadAt)) panelHeadAt = Date.now();'),
  '冻结榜/无榜首渲染不推进更新时刻');
ok(content.includes('let panelSumSig = null;'), '活跃汇总签名维护');
ok(/if \(sumSig !== panelSumSig\) \{[^}]*panelHeadAt = Date\.now\(\);/.test(content),
  '活跃更新时刻只在汇总真变化时推进');

// 5. 增速口径未被误改：0.1h 下限、门槛过滤在排序前、名次按过滤后重排
ok(content.includes('const hours = Math.max((Date.now() - d.ts) / 3600000, 0.1);'), '增速 0.1h 下限保留');
ok(content.includes('out.sort((a, b) => b.vph - a.vph ||'), '增速降序保留（第十五轮 B 并列定序）');
ok(content.includes("rk.textContent = String(i + 1);"), '名次按过滤后顺序重排');

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
