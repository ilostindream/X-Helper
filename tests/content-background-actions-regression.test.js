'use strict';
/* 0.1.30 第二轮整合锁定（2026-12-20）：宿主接线（readPost/metadata/
 * targets timeEl+url/spiritPause 跨刷新回填）+ C 区待整合收口
 * （子域 sender、post-tracking action 白名单、legacy 键清理、ja lang
 * 对齐 UI 中文回退、card-tab 孤儿清扫、文章封面 pbs 门、copilot
 * 账号封顶 20）。 */
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

const content = read('src/content.js');
ok(content.includes('timeEl'), 'targets 带 timeEl');
ok(content.includes('loadSpiritPauseFor(state.self)') && content.includes('loadSpiritPauseFor(h)'),
  'spiritPause 账号确认后回填');
ok(read('manifest.json').includes('"version": "' + require('./helpers/version').EXPECTED_VERSION + '"'), '定版升版');
console.log('align_0130_round2_d: ' + n + ' assertions passed');
