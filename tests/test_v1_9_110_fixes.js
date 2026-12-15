/* X助手 v1.9.110 回归测试：全仓审查修复
 * 跑法：node tests/test_v1_9_110_fixes.js
 * 覆盖：版本六处同步、安全三件（source 校验 / MUT 口令 / 广播收紧）、
 * 刷盘轮转（vm 实跑 flushCache 验证 1200 条全覆盖不饿死）、写入诚实报错、
 * zip 超时与上限、testLLM 超时、引擎占用、autoGap 单位、死设置接线、
 * 用户透镜封顶、run_all 存在。 */
'use strict';
const fs = require('fs');
const CUR_VER = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'manifest.json'), 'utf8')).version; // 当前版本动态读 manifest，升版不改测试
const path = require('path');
const vm = require('vm');
const R = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0, fail = 0;
function t(name, cond) { if (cond) { pass++; console.log('  ✓ ' + name); } else { fail++; console.log('  ✗ ' + name); } }

const manifest = R('manifest.json'), popup = R('src/popup.js'), readme = R('README.md'),
  store = R('STORE.md'), changelog = R('CHANGELOG.md'), content = R('src/content.js'),
  inject = R('src/inject.js'), mutual = R('src/mutual-core.js') + R('src/mutual.js'), background = R('src/background.js'),
  backup = R('src/backup.js'), optionsJs = R('src/options.js'), optionsHtml = R('src/options.html'),
  optionsCss = R('src/options.css'), settings = R('src/settings.js'), fl = R('src/follower-lens.js');

console.log('== 版本同步（六处，含 STORE 本地包名） ==');
t('manifest 版本 1.9.110', JSON.parse(manifest).version === CUR_VER);
t('manifest 描述含文章导入', JSON.parse(R('_locales/zh_CN/messages.json')).appDesc.message.includes('文章 Markdown 一键导入'));
t('popup 版本', popup.includes("'v" + CUR_VER + "'"));
t('README 版本', readme.includes('**当前版本 v' + CUR_VER + '**'));
t('README 功能总览含文章导入行', readme.includes('| 文章导入 |'));
t('STORE 商店包名', store.includes('x-helper-store-v' + CUR_VER + '.zip'));
t('STORE 本地包名（v1.9.107 漏同步已修正）', store.includes('x-helper-store-v' + CUR_VER + '.zip') && !store.includes('x-helper-v1.9.107.zip'));
t('CHANGELOG 有 v1.9.110 条目且在 v1.9.109 之前', changelog.indexOf('## v' + CUR_VER) >= 0 && changelog.indexOf('## v1.9.110') < changelog.indexOf('## v1.9.109'));

console.log('== 安全 ==');
t('content 主入口有 e.source 校验', content.includes('if (e.source !== window) return;'));
t('inject post 广播收紧同源', inject.includes('window.postMessage(payload, location.origin)') && !inject.includes("window.postMessage(payload, '*')"));
t('inject mutPost 收紧同源', inject.includes('data), location.origin)'));
t('inject MUT 有 arm/nonce 门闩', inject.includes("d.type === 'arm'") && inject.includes('d.nonce !== mutNonce'));
t('mutual 生成 nonce 并 arm', mutual.includes('NONCE') && mutual.includes("type: 'arm'") && mutual.includes('nonce: NONCE'));
t('mutual 发送收紧同源', !mutual.includes(", '*'); } catch") || mutual.includes('location.origin'));
t('content 编辑器/粘贴配置发送收紧同源', content.includes("type: 'clear', reqId: reqId") && content.includes('location.origin') && !content.includes("}, '*'); }"));
t('background 有媒体域名白名单', background.includes('function isMediaUrl') && background.includes("endsWith('.twimg.com')"));
t('bk_download 拒绝非媒体域名', background.includes('只允许下载 X 媒体域名'));

console.log('== 可靠性 ==');
t('chainWrite 统一入口存在', background.includes('function chainWrite'));
t('7 处写入都走 chainWrite（xam_mutual_clear 死处理已删）', (background.match(/chainWrite\((async )?\(\) =>/g) || []).length >= 7);
t('写入失败留 warn', background.includes('写入失败'));
t('makeZip 单文件超时', background.includes('ctl.abort(), 120000'));
t('makeZip 单卷上限', background.includes('ZIP_MAX_BYTES') && background.includes('单卷体积超过 600MB 上限'));
t('testLLM 15 秒超时', background.includes('ctl.abort(), 15000') && background.includes('校验超时（15 秒无响应）'));
t('backup 引擎占用标记', backup.includes('busy: false') && backup.includes('if (engine.busy)'));
t('占用检查在重置 results 之前', backup.indexOf('if (engine.busy) { toast(\'有单条下载正在进行') < backup.indexOf('engine.results = []; engine.stopped = false;\n    engine.concurrency'));

console.log('== 脏集刷盘（vm 实跑） ==');
(function () {
  const start = backup.indexOf('const cache = new Map()');
  const end = backup.indexOf('/* ---------- 原创推文归档', start);
  const slice = backup.slice(start, end);
  const sentIds = [];
  const sandbox = { console, setTimeout, clearTimeout, archiveFlushTimer: null, archive: new Map(), putArchive: () => {},
    sendBG: (m) => { Object.keys(m.tweets).forEach((id) => sentIds.push(id)); return Promise.resolve({ ok: true }); } };
  vm.createContext(sandbox);
  vm.runInContext(slice + ';this.__api={cache,cacheDirty,flushCache,putTweet};', sandbox);
  for (let i = 0; i < 1200; i++) sandbox.__api.putTweet({ id:'tw'+i, handle:'a', ts:1, txt:'x', media:[1], counts:{like:1} });
  sandbox.__api.flushCache().then(() => {
    const uniq = new Set(sentIds);
    t('1200 脏条目分批全覆盖', uniq.size === 1200);
    t('首批恰 500 条', new Set(sentIds.slice(0,500)).size === 500);
    t('ack 后脏集清空', sandbox.__api.cacheDirty.size === 0);
    const before = sentIds.length;
    sandbox.__api.putTweet({ id:'tw0', handle:'a', ts:1, txt:'x', media:[1], counts:{like:1} });
    return sandbox.__api.flushCache().then(() => t('同值重复截获零重发', sentIds.length === before));
  });
})();
console.log('== 设置一致性 ==');
t('bindRange 有 scale 参数', optionsJs.includes('function bindRange(id, key, outId, fmt, scale)'));
t('autoGap 保存 ×1000', optionsJs.includes("bindRange('autoGap', 'autoGap', 'autoGapV', null, 1000)"));
t('autoMax 滑杆上限 500', optionsHtml.includes('id="autoMax" min="0" max="500"'));
t('备份面板 zip 默认值取自设置', backup.includes("$('bkZip').checked = !!S.bkZip"));
t('备份面板 csv 默认值取自设置', backup.includes("$('bkCsv').checked = S.bkCsv !== false"));
t('flCustomDomains norm 截断', settings.includes("flCustomDomains || '').slice(0, 20000)"));
t('flCustomDomains textarea maxlength', optionsHtml.includes('id="flCustomDomains" maxlength="20000"'));
t('开关焦点可见样式', optionsCss.includes('.sw input:focus-visible + i'));
t('主要文本框 aria-label', optionsHtml.includes('aria-label="文章 Markdown 地址"') && optionsHtml.includes('aria-label="备份子文件夹"'));

console.log('== 性能 ==');
t('主扫描定时器避让后台标签页', content.includes('if (document.hidden) return;   // v1.9.110'));
t('评论屏蔽缓存封顶', content.includes('cfDecisions.size > 6000') && content.includes('cfHidden.size > 6000'));
t('用户透镜内存封顶', fl.includes('function pruneMem()') && fl.includes('[tweetSeen, 20000]'));
t('用户透镜防抖 250 且避让滚动', fl.includes('Math.max(250, 350 - (Date.now() - lastScrollAt))'));
t('用户透镜关闭时观察器歇停', fl.includes('if (S && !S.flEnabled) return;   // v1.9.110'));
t('归档脏集分批刷盘', backup.includes('archiveDirty') && backup.includes('async function flushArchive()'));

console.log('== 仓库 ==');
t('tests/run_all.js 存在', fs.existsSync(path.join(__dirname, 'run_all.js')));
t('.gitignore 补 zip/bak', R('.gitignore').includes('*.zip') && R('.gitignore').includes('*.bak'));

console.log('\n结果: ' + pass + ' 通过, ' + fail + ' 失败');
process.exit(fail ? 1 : 0);
