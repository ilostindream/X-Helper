'use strict';
/* 0.1.29 第十二轮锁定：有数据态/年度海报/洞察异常渲染漂移修复。
 * 曲线未来槽截断、趋势 tooFew 隐藏、对标同步栏单行/徽章、头像 fb 浅蓝、
 * 今日实时全角括号、爆款公式 provider 门+无正文按钮、巡检 intro rg-summon、
 * 海报收益卡 3 柱、解锁链 close 复验、分享按钮 hidden 初值。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const wb = read('src/workbench.js'), css = read('src/workbench.css');
const core = read('src/workbench-core.js');