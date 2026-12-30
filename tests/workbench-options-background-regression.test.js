'use strict';
/* 0.1.29 第六轮锁定：状态机、迁移/导入、options/popup、通知/license。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const wb = read('src/workbench.js'), opt = read('src/options.js'), bg = read('src/background.js');

// A onboarding 状态机
// A Pro 状态