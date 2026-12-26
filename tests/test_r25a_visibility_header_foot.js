/* 第二十五轮 A 路：账号健康头部 + 工作台底部专项回归。
 * 头部：Pro/非Pro、窄宽、深色、英文日文长文案、layer 挂载作用域、焦点键盘；
 * 底部：同步文案、版本号下行、更新数据真刷新防连点、三 chip、窄宽容器
 * 查询、同步失败态。对照原版 xguru-store/0.1.45_0（panel.js/index.js/
 * view.js:737-794/styles.js:780-830），ja 为咱们新增语种单独守卫。 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) pass++; else { fail++; console.log('FAIL', msg); } };
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const idx = read('src/store/visibility/index.js');
const wb = read('src/workbench.js');
const css = read('src/workbench.css');

/* ---------- 头部 render 行为（Pro/非Pro/三语/畸形时间） ---------- */
globalThis.XAM = globalThis.XAM || {};
globalThis.XAM.visibilityText = require(path.join(ROOT, 'src/store/visibility/text.js'));
globalThis.XAM.visibilitySettings = () => '<main>settings</main>';
globalThis.XAM.proUi = { badge: '<sup class="xam-pro-corner" aria-hidden="true">Pro</sup>' };
globalThis.XAM.view = { ICONS: { clock: '<svg data-i="clock"></svg>', bell: '<svg data-i="bell"></svg>' }, MASCOT_CLOUD_SVG: '<svg></svg>' };
const panel = require(path.join(ROOT, 'src/store/visibility/panel.js'));
const T = (lang) => (zh, en, ja) => lang === 'en' ? en : lang === 'ja' ? (ja ?? en) : zh;
const base = { owner: 'stone', name: 'Stone', screen: 'report', data: { tier: 'free', history: [] } };
const head = (html) => html.slice(0, html.indexOf('</header>') + 9);

for (const [lang, title, alerts, back] of [
  ['zh', '账号健康', '提醒设置', '返回'],
  ['en', 'Visibility', 'Alerts', 'Back'],
  ['ja', 'アカウントの健康状態', '通知設定', '戻る'],
]) {
  const h = head(panel.render(structuredClone(base), T(lang), ''));
  ok(h.includes(`<strong>${title}</strong>`), `${lang} 标题`);
  ok(h.includes(`aria-label="${back}"`), `${lang} 返回箭头 aria`);
  ok(h.includes('data-v="back"') && h.includes('←'), `${lang} 返回箭头`);
  ok(h.includes(alerts) && h.includes('xam-pro-corner'), `${lang} 非Pro 提醒设置+Pro徽章`);
  ok(h.includes(`aria-label="${alerts} (Pro)"`), `${lang} 非Pro aria 标 Pro`);
  ok(!h.includes('disabled'), `${lang} 非 busy 头部按钮可用`);
}
// Pro 已监测：每日 HH:MM；Pro 未监测/过期回提醒设置
const proMon = structuredClone(base);
proMon.data = { tier: 'pro', history: [], settings: { handle: 'stone', time: '09:30' } };
ok(head(panel.render(proMon, T('zh'), '')).includes('每日 09:30'), 'Pro 监测显每日时间');
ok(head(panel.render(proMon, T('en'), '')).includes('Daily 09:30'), 'en Pro 监测 Daily');
ok(head(panel.render(proMon, T('ja'), '')).includes('毎日 09:30'), 'ja Pro 监测 毎日');
const expired = structuredClone(proMon); expired.data.tier = 'free';
ok(head(panel.render(expired, T('zh'), '')).includes('提醒设置')
  && !head(panel.render(expired, T('zh'), '')).includes('每日'), 'Pro 过期不显每日（设置保留不冒充监测）');
// 畸形监测时间不进头部（防 nowrap 长串挤爆窄宽）
const badTime = structuredClone(proMon); badTime.data.settings.time = '9:99<script>xxxxxxxxxxxx';
const badHead = head(panel.render(badTime, T('zh'), ''));
ok(badHead.includes('提醒设置') && !badHead.includes('<script>'), '畸形监测时间回落提醒设置且不注入');
// busy 时提醒设置禁用（防连点开设置/会员）
const busy = structuredClone(base); busy.busy = 'check';
ok(/v-settings"[^>]*disabled/.test(head(panel.render(busy, T('zh'), ''))), 'busy 提醒设置 disabled');

/* ---------- 头部 CSS：原版数值 + 窄宽/ja/深色 ---------- */
const pc = panel.css;
ok(pc.includes('.vis-sheet header{border-bottom:1px solid var(--line);font-size:16px}'), '标题 16px 同原版');
ok(pc.includes('.vis-sheet header strong{margin-right:auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'),
  '窄宽长标题省略号（ja 不挤压徽章）');
ok(pc.includes('.vis-sheet header button:first-child{color:inherit;font-size:22px;width:26px;flex:none}'), '返回箭头 22/26 不收缩');
ok(pc.includes('.vis-sheet .v-settings{display:inline-flex;flex:none;align-items:center;gap:5px;white-space:nowrap;position:relative;padding:0 19px 0 10px;margin-right:7px;min-height:30px;border-radius:16px;background:var(--soft);font-weight:500;line-height:1}'),
  '提醒设置胶囊数值同原版+flex:none');
ok(pc.includes('.vis-sheet .v-settings .xam-pro-corner{position:absolute;right:-9px;top:-3px;transform:rotate(-9deg)}'), 'Pro 徽章位置同原版');
ok(pc.includes('.vis-sheet :is(.v-settings,.v-auto):focus-visible{outline:2px solid var(--mute);outline-offset:2px}'), '提醒设置焦点环同原版');
ok(pc.includes('html[data-xam-theme="dark"] .vis-sheet [data-tone=found]'), '深色 tone 走宿主主题属性');
ok(css.includes('.xwb-root{--bg:#16181c;--fg:#e7e9ea;--mute:#8b98a5;--line:#2f3336;--soft:#202327'), '深色 root 变量同原版 .wrap.dark（头部 soft/line/mute 来源）');
ok(pc.includes('.xwb-head-actions:has(>.vis-chip:is([lang=en],[lang=ja]))'), 'ja chip 容器查询同 en');

/* ---------- layer 挂载/焦点/让位/语言 ---------- */
ok(idx.includes("const mount=()=>current().shadow?.querySelector('.xwb-root')||current().shadow;"), 'layer 挂 .xwb-root 作用域');
ok(idx.includes('const ae=current().shadow?.activeElement||document.activeElement;'), '键盘焦点读 document.activeElement（宿主 shadow 为 light DOM div）');
ok(idx.includes("wrap.contains?.(ae)&&ae.matches?.(':focus-visible')"), '键盘焦点限面板内 focus-visible');
ok(!idx.includes("current().shadow?.activeElement?.matches"), '不再只读 shadow.activeElement（恒 undefined）');
ok(idx.includes("ui.showPro||ui.showSettings||ui.collapsed||(ui.tab&&ui.tab!=='me')"), '会员/设置/收起/切页签 sheet 关闭让位');
ok(wb.includes('ui: { collapsed, tab, showSettings: wbSetOpen, showPro: wbMemberOpen,'), 'host 传 tab 给 panelTools');
ok(wb.includes('else if (tool.showing && tool.showing() && tool.paint) tool.paint();'), 'host 非 showing 时仍 paint 正在展示的工具（关闭 sheet）');
ok(idx.includes('if(langSwitched&&s.screen&&layer) draw(s);'), '切语言后打开的 sheet 立即重绘');
ok(idx.includes("layer.setAttribute('aria-label',T('账号健康','Visibility','アカウントの健康状態')); // 切语言"), 'layer aria-label 随语言刷新');
ok(idx.includes('else if (styleEl.textContent!==cssText) styleEl.textContent=cssText;'), 'Pro 徽章样式后到补齐');
ok(!idx.includes('xguru.org'), '不接原版服务端域名');

/* ---------- 底栏：结构/文案/版本/三 chip ---------- */
const foot = wb.slice(wb.indexOf('class="xwb-foot"'), wb.indexOf('class="xwb-foot"') + 2600);
ok(foot.indexOf('xwb-foot-meta') < foot.indexOf('id="xwbFootUpdate"')
  && foot.indexOf('id="xwbFootUpdate"') < foot.indexOf('xwb-footlinks'), '底栏 meta→更新数据→links 顺序');
ok((foot.match(/xwb-foot-chip/g) || []).length >= 4, '更新数据+三 chip（开源/关注作者/好评）');
ok(foot.includes("versionBtnHtml('xwb-foot-ver')"), '版本号下行在 foot-meta 内');
ok(css.includes('.xwb-foot-meta{display:flex;flex-direction:column;'), 'foot-meta 纵列（版本下行）');
ok(css.includes('.xwb-foot-ver{max-width:100%;overflow:hidden;text-overflow:ellipsis;'), '版本已复制长文案（ja）不溢出压更新钮');
ok(wb.includes("L3('刚刚同步', 'just now', 'たった今同期')"), '同步文案刚刚同步三语');
ok(!wb.includes("'刚刚' ? '刚刚同步'") === false, '账号菜单同步行同口径刚刚同步');
ok(wb.includes('last > Date.now() + 5 * 60000'), '未来脏时间戳不装同步成功');
ok(wb.includes('rawLast >= 1e9 && rawLast < 1e11 ? rawLast * 1000 : rawLast'), '秒级同步时间戳换毫秒');
ok(wb.includes("setSyncText(t('尚未同步'), false, 'off')"), '未同步/脏时间 off 态');
ok(wb.includes("showSyncNote(msg)") && wb.includes("setSyncText(msg, false, 'warn')"), '同步失败 warn 态提示');
ok(css.includes('.xwb-sync-st.st-warn i{background:#f5a623'), '失败/过期 warn 点同原版');
ok(css.includes('.xwb-sync-st.st-ok i{background:#00ba7c'), '成功 ok 点同原版');

/* ---------- 底栏：真刷新防连点三路状态 ---------- */
ok(wb.includes('let manualSyncing = false, autoSyncing = false, backfillSyncing = false;'), '三路同步状态独立');
ok(wb.includes('syncing = manualSyncing || autoSyncing || backfillSyncing;'), '按钮禁用取三路或');
ok(wb.includes('if (!btn || btn.disabled || manualSyncing || autoSyncing || backfillSyncing) return;'), 'triggerManualSync 防连点守卫');
ok(wb.includes("setSyncBtnState(true, 'manual')") && wb.includes("setSyncBtnState(false, 'manual')"), '手动链标 manual');
ok(wb.includes("setSyncBtnState(!!d.autoSyncing, 'auto')"), '自动事件标 auto 专属计数（不解禁手动/不卡死）');
const eu = read('src/earnings-ui.js');
ok(eu.includes('autoSyncing: autoInflight > 0') && eu.includes('if (auto) autoInflight++'), 'earnings-ui 发 auto 专属在飞计数');
ok(wb.includes("setSyncBtnState(followerBackfillingUi, 'backfill')"), '回填中禁用更新钮');
ok(wb.includes('earningsSync') && wb.includes('S.now()'), '更新数据接真刷新 S.now()');
ok(wb.includes("footBtn.disabled = !!syncing;") && wb.includes("'spinning'") && wb.includes('aria-busy'), '同步中禁用+旋转+aria-busy');
ok(wb.includes('if (syncing && document.activeElement === footBtn) footUpdateWasFocused = true;'), '焦点记录不被第二路覆盖');
ok(wb.includes('setSyncBtnState(); // 整壳重建'), '整壳重建后恢复同步禁用态');

/* ---------- 底栏窄宽容器查询 ---------- */
ok(css.includes('@container (max-width:350px){.xwb-foot:has(.xwb-foot-update) .xwb-foot-chip{padding-inline:4px'), '350 容器查询同原版');
ok(css.includes('@container (max-width:310px){.xwb-foot .xwb-foot-update{padding-inline:7px}'), '310 容器查询同原版');
ok(css.includes('.xwb-foot:has(.xwb-foot-update:is([lang=en],[lang=ja])) .xwb-footlinks .xwb-foot-chip:is(.xwb-foot-gh,.xwb-foot-rate){width:25px'),
  '392 en/ja 图标化 gh/rate（ja 三 chip 不溢出）');
ok(wb.includes("shellLang === 'en' ? 'en' : shellLang === 'ja' ? 'ja' : 'zh'"), '更新钮 lang 属性三语（容器查询命中前提）');

console.log(`r25a-visibility-header-foot: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
