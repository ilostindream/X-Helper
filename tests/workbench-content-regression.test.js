'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const wb = read('src/workbench.js');
const css = read('src/workbench.css');
const ct = read('src/content.js');
const i18n = require('./helpers/i18n.js').virtualSource();

// 今日发布/近7天明细弹窗对齐原版：每页 30 条、仅多页分页
// 摘要区单值 metricDetail 结构，今日发布随筛选联动、7天随指标联动