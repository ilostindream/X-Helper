'use strict';
/* 0.1.29 第十二轮锁定：有数据态/年度海报/洞察异常渲染漂移修复。
 * 曲线未来槽截断、趋势 tooFew 隐藏、对标同步栏单行/徽章、头像 fb 浅蓝、
 * 今日实时全角括号、爆款公式 provider 门+无正文按钮、巡检 intro rg-summon、
 * 海报收益卡 3 柱、解锁链 close 复验、分享按钮 hidden 初值。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
ok(JSON.parse(read('manifest.json')).version === '1.9.282', '未升版');
const wb = read('src/workbench.js'), css = read('src/workbench.css');
const core = read('src/workbench-core.js');
ok(core.includes('keys = keys.filter((key) => key < today || waveHasData(byKey.get(key)))'), 'waveSlots 截断未来/今天无数据槽');
ok(wb.includes("if (tooFew && !ready) return '';"), '趋势卡 tooFew 未就绪不显');
ok(wb.includes("'同步中 ' + bmSync.done + '/' + bmSync.total") && !wb.includes("t('位待同步')"), '对标同步栏单行同步中 done/total');
ok(!wb.includes("t('拉取中…')"), '对标行无拉取中徽章替换');
ok(css.includes('.xwb-bmava.fb{background:rgba(29,155,240,.14);color:var(--blue)') && css.includes('.xwb-pick-ava.fb{background:rgba(29,155,240,.14)'), '头像 fb 浅蓝底蓝字');
ok(wb.includes("L3('（' + Math.round(live.share * 100) + '%）'"), '今日实时中文全角括号');
ok(wb.includes('formulaProviderReady') && wb.includes('isEngineReady(brain().resolveEngine(settings)'), '爆款公式自动触发 provider 门');
ok(!wb.includes('xwb-hitgo'), '爆款公式卡无正文 AI 解读按钮');
ok(wb.includes('slice(0, 3).reverse()') && !wb.includes('slice(0, 4).reverse()'), '海报收益卡 3 往期柱');
ok(wb.includes('id="xwbShare" hidden'), '分享按钮 hidden 初值防首帧闪烁');
ok(wb.includes('return openMembership();') && wb.includes("ev !== 'close'"), 'openMembership 返回 close 兼容对象');
const rr = read('src/reply-review.js'), rrc = read('src/reply-review.css');
ok(rr.includes('xam-rv-intro-meta'), '巡检 intro meta 在 body 内');
ok((rr.match(/rg-head-mascot/g) || []).length >= 3, 'intro/空态/结果 header mascot');
ok(rrc.includes('padding:26px 24px 30px') && rrc.includes('width:112px;height:104px') && rrc.includes('height:40px;margin-top:20px'), 'intro rg-summon 数值');
ok(read('src/store-adapter.js').includes('if (!dialog) retry();'), 'access 无 dialog retry 提示');
ok(read('src/content.js').includes('return W.openMembership();'), '作者宿主透传 close 对象');
ok(wb.includes("layer.classList.add('show');\n    tipHover().attach"), 'hover 浮层定位后加 show 淡入');
console.log('round12 ok', n, 'assertions');
