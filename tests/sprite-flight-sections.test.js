// 精灵飞行编排 + 面板分区（商店版 main.js:7871/5649, styles.js:1055/847/302）
const fs=require('fs');let pass=0,fail=0;const ok=(c,m)=>{c?pass++:(fail++,console.log('FAIL',m))};
const front=fs.readFileSync('src/ai-sprite-front.js','utf8');
const css=fs.readFileSync('src/workbench.css','utf8');
const fcss=fs.readFileSync('src/ai-sprite-front.css','utf8');
ok(front.indexOf('placeBesideWorkbench();')<front.indexOf("requestAnimationFrame(() => flyBetween(from, to"),'同步定位后起飞');
ok(front.includes("flight-landed")&&front.includes('440'),'落地回弹440');
ok(front.includes('panel.hidden = true;')&&front.includes('}, 936);'),'关闭先收面板936飞回（放慢1.8倍）');
ok(fcss.includes('@keyframes cp-mascot-land'),'落地关键帧原版');
ok(css.includes('.xwb-expo{position:relative;margin-top:10px;padding:10px 12px;border:0;border-radius:12px;background:var(--soft)}'),'曝光卡soft独立');
ok(css.includes('.xwb-live-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.12fr);gap:10px;align-items:stretch;margin-top:10px;padding:8px 10px;border-radius:10px;background:var(--soft)}'),'实时卡soft独立');
ok(css.includes('background:var(--bg)}'),'面板白底分区');
ok(css.includes('.xwb-hits{margin-top:12px;padding-top:10px;border-top:1px solid var(--line)}'),'爆款区分隔原版间距');
const art=fs.readFileSync('src/article-import.js','utf8');
ok(art.includes('function isOurs')&&art.includes('#xfPanel'),'代码弹窗排除咱们DOM');
ok(!art.includes("document.querySelector('[role=\"listbox\"] input"),'语言输入不全文档找');
console.log(`结果: ${pass} 通过, ${fail} 失败`);process.exit(fail?1:0);
