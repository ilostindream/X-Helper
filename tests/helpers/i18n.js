'use strict';
/* i18n 词典拆分（round12）后的测试入口：词典已从 src/i18n-core.js 移到
 * src/i18n-en.json / src/i18n-ja.json，旧测试按「词典内嵌 core」写断言，
 * 这里统一把词典拼回/注册回去，断言体零改动。
 * - virtualSource()：虚拟旧文件文本 = 现 core，但 PURE 区 var EN = {} / var JA = {}
 *   换成 JSON 原文（"键": "译文" 带冒号空格，与旧词典文本同形），
 *   includes 直字面 / 循环计数 / EN·JA 段解析 / PURE 切片断言原样成立。
 * - loadInto(ctx)：vm 整文件加载现 core 后 registerDict 双语（等价旧整文件）。
 * - loadGlobal()：require 现 core 后 registerDict 双语（幂等）。
 * - dicts()：{ EN, JA } 解析对象。
 * 本文件在 tests/helpers/ 子目录，不匹配 run-all 的 *.js 收集口径。
 * S5-06：virtualSource 为旧断言形态续命（现 116 文件在用），新测试禁用，
 * 一律用 dicts()；存量迁移挂账（逐文件改断言形态，另批做）。 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = path.join(__dirname, '..', '..', 'src');
const CORE_PATH = path.join(SRC, 'i18n-core.js');
const EN_PATH = path.join(SRC, 'i18n-en.json');
const JA_PATH = path.join(SRC, 'i18n-ja.json');

let _core = null;
let _enRaw = null;
let _jaRaw = null;
let _virtual = null;
let _dicts = null;

function coreSource() {
  if (_core === null) _core = fs.readFileSync(CORE_PATH, 'utf8').replace(/\r\n/g, '\n');
  return _core;
}
function enRaw() {
  if (_enRaw === null) _enRaw = fs.readFileSync(EN_PATH, 'utf8').replace(/\r\n/g, '\n');
  return _enRaw;
}
function jaRaw() {
  if (_jaRaw === null) _jaRaw = fs.readFileSync(JA_PATH, 'utf8').replace(/\r\n/g, '\n');
  return _jaRaw;
}

function dicts() {
  if (_dicts === null) _dicts = { EN: JSON.parse(enRaw()), JA: JSON.parse(jaRaw()) };
  return _dicts;
}

function virtualSource() {
  if (_virtual !== null) return _virtual;
  let src = coreSource();
  const enMark = 'var EN = {};';
  const jaMark = 'var JA = {};';
  if (!src.includes(enMark) || !src.includes(jaMark)) {
    throw new Error('tests/helpers/i18n: core PURE 区 var EN/JA = {} 标记缺失，虚拟源拼接失效');
  }
  // JSON 原文以 {\n 开头、}\n 结尾，拼回即 var EN = {\n...\n}; 与旧词典同形
  src = src.replace(enMark, 'var EN = ' + enRaw().trimEnd() + ';');
  src = src.replace(jaMark, 'var JA = ' + jaRaw().trimEnd() + ';');
  _virtual = src;
  return _virtual;
}

function registerInto(xam) {
  if (!xam || !xam.I18n || typeof xam.I18n.registerDict !== 'function') {
    throw new Error('tests/helpers/i18n: XAM.I18n.registerDict 不可用（core 未加载或版本不对）');
  }
  const d = dicts();
  xam.I18n.registerDict('en', d.EN);
  xam.I18n.registerDict('ja', d.JA);
}

function loadInto(ctx) {
  vm.runInContext(coreSource(), ctx);
  // core 的 G 取 window（若有）否则 globalThis：XAM 可能挂在 ctx.window 上
  const xam = (ctx.window && ctx.window.XAM) || ctx.XAM;
  registerInto(xam);
  return ctx;
}

function loadGlobal() {
  require(CORE_PATH);
  const xam = (global.window && global.window.XAM) || global.XAM;
  registerInto(xam);
  return xam && xam.I18n;
}

module.exports = { virtualSource, loadInto, loadGlobal, dicts };
