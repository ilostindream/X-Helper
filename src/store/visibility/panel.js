/* 对齐 XGuru 0.1.45 src/store/visibility/panel.js：照搬为基线（CSS 数值/图标/
 * chip/render 结构），原版命名空间→XAM；与原版的偏离点见文件内注，勿整文件覆盖。
 * 偏离：选择器 .panel-actions→.xwb-head-actions、.wrap.embedded→.xwb-root.xwb-embedded、
 * .dark→html[data-xam-theme="dark"]（咱们宿主口径）；Pro 角标类名 xam-pro-corner；
 * hero 吉祥物原版 spirit.png 品牌图不跟，换本地 ai-sprite-core MASCOT_CLOUD_SVG
 * （render 第三参 icon 改传 SVG 串）；登录关联链接（原版服务端域名）删除，换本地
 * 自查说明 note；配额 meta 换 localMeta；三语第三参 ja。
 * 第二十四轮 A（头部对齐）：原版 layer 在 .wrap 内吃 styles.js:291 全局
 * button 重置+变量/字体，咱们宿主无全局重置，故重置收进 .vis-sheet 作用域
 * （数值逐字同原版），layer 挂载点见 index.js。
 * 第二十五轮 A：ja 长标题（アカウントの健康状態）窄宽下标题省略号、
 * 返回/提醒设置 flex:none 不被挤压（Pro 徽章不裁切）；ja chip 容器
 * 查询同 en（原版无 ja，文案长度同级）；监测时间验形同 background。 */
(function(root){
  'use strict';
  const xp=root.XAM ||= {};
  const css=`
    .xwb-head-actions .vis-chip svg{width:16px;height:16px;flex:none}
    .xwb-head-actions:has(>.vis-chip):has(>button:nth-child(4)) button{gap:4px}
    @container (max-width:310px){
      .xwb-head-actions:has(>.vis-chip):has(>button:nth-child(4)) button{flex-direction:column;min-height:38px;gap:1px;font-size:11px}
    }
    @container (max-width:390px){
      .xwb-head-actions:has(>.vis-chip:is([lang=en],[lang=ja])):has(>button:nth-child(4)) button{flex-direction:column;min-height:38px;gap:1px;font-size:11px}
    }
    @container (max-width:295px){
      .xwb-head-actions:has(>.vis-chip:is([lang=en],[lang=ja])):has(>button:nth-child(4)) button{
        min-width:0;padding:3px 7px;justify-content:flex-start;white-space:normal;line-height:1.12
      }
    }
    .vis-sheet [data-tone=found],.vis-sheet [data-tone=clear]{color:#008153}
    .vis-chip[data-tone=attention] svg{color:#ce7200}
    .vis-chip[data-tone=attention] svg path:first-child{fill:currentColor;fill-opacity:.12}
    .vis-sheet [data-tone=attention]{color:#a65200}
    html[data-xam-theme="dark"] .vis-sheet [data-tone=found],html[data-xam-theme="dark"] .vis-sheet [data-tone=clear]{color:#4be0a0}
    html[data-xam-theme="dark"] .vis-chip[data-tone=attention] svg,html[data-xam-theme="dark"] .vis-sheet [data-tone=attention]{color:#ffbd42}
    .vis-sheet{position:absolute;inset:0;z-index:65;border-radius:16px;display:flex;flex-direction:column;background:var(--bg);box-shadow:0 0 0 1px var(--line);color:var(--fg);font-size:13px;overflow:hidden}
    .vis-sheet button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;padding:0}
    .xwb-root.xwb-embedded:has(>.vis-sheet)>.xwb-card{display:none}
    .xwb-root.xwb-embedded>.vis-sheet{position:relative;inset:auto;max-height:var(--xp-max-h,calc(100vh - 80px))}
    .xwb-root.xwb-embedded>.vis-sheet main{flex:1 1 auto;min-height:0}
    .vis-sheet header,.vis-sheet footer,.vis-sheet summary,.vis-sheet label,.vis-sheet .v-line{display:flex;gap:8px;align-items:center;justify-content:space-between}
    .vis-sheet header,.vis-sheet footer{padding:10px 14px;flex:none}
    .vis-sheet header{border-bottom:1px solid var(--line);font-size:16px}
    .vis-sheet header strong{margin-right:auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .vis-sheet header button{color:var(--mute);font-size:13px;min-height:28px}
    .vis-sheet header button:first-child{color:inherit;font-size:22px;width:26px;flex:none}
    .vis-sheet .v-settings{display:inline-flex;flex:none;align-items:center;gap:5px;white-space:nowrap;position:relative;padding:0 19px 0 10px;margin-right:7px;min-height:30px;border-radius:16px;background:var(--soft);font-weight:500;line-height:1}
    .vis-sheet .v-settings .xam-pro-corner{position:absolute;right:-9px;top:-3px;transform:rotate(-9deg)}
    .vis-sheet .v-settings:enabled:hover{color:var(--fg);background:var(--line)}
    .vis-sheet .v-settings:disabled{cursor:default;opacity:.7}
    .vis-sheet :is(.v-settings,.v-auto):focus-visible{outline:2px solid var(--mute);outline-offset:2px}
    .vis-sheet .v-actions{display:grid;grid-template-columns:minmax(0,1.08fr) minmax(0,1fr);gap:10px}
    .vis-sheet .v-actions .v-go:only-child{grid-column:1/-1}
    .vis-sheet .v-auto{position:relative;display:flex;align-items:center;justify-content:center;gap:6px;min-height:43px;padding:6px;border-radius:13px;background:color-mix(in srgb,#ffbd42 13%,var(--bg));color:var(--fg);font-size:14px;font-weight:600}
    .vis-sheet .v-auto:hover{background:color-mix(in srgb,#ffbd42 24%,var(--bg))}
    .vis-sheet .v-auto svg{flex:none;width:18px;height:18px;color:#a66000}
    html[data-xam-theme="dark"] .vis-sheet .v-auto svg{color:#ffca69}
    .vis-sheet .v-auto .xam-pro-corner{position:absolute;right:0;top:-5px;transform:rotate(-9deg)}
    @container(max-width:268px){.vis-sheet .v-actions:has(.v-auto) button{font-size:12px;gap:4px;padding-inline:3px}}
    .vis-sheet main>b{overflow-wrap:anywhere}
    .vis-sheet main{padding:14px;overflow-y:auto;scrollbar-gutter:stable;overscroll-behavior:contain;flex:1}
    .vis-sheet h2{font-weight:750;line-height:1.35;margin:5px 0;font-size:20px}
    .vis-sheet p,.vis-sheet small,.vis-sheet time{color:var(--mute);line-height:1.5;font-size:12px;margin:6px 0}
    .vis-sheet .v-box{margin:12px 0;padding:0 12px;background:var(--soft);border:1px solid var(--line);border-radius:14px}
    .vis-sheet summary,.vis-sheet label,.vis-sheet .v-record{min-height:42px;cursor:pointer;font-weight:600;list-style:none}
    .vis-sheet details+details,.vis-sheet label+label,.vis-sheet .v-record+.v-record{border-top:1px solid var(--line)}
    .vis-sheet summary:after{content:'›';color:var(--mute);font-size:18px}
    .vis-sheet details[open] summary:after{transform:rotate(90deg)}
    .vis-sheet summary span{margin-left:auto;font-size:12px}
    .vis-sheet .v-line{margin:10px 0}
    .vis-sheet .v-days{display:flex;gap:3px;margin:10px 0;color:var(--mute);font-size:clamp(10px,3.5cqi,11px);font-variant-numeric:tabular-nums;line-height:1.3}
    .vis-sheet .v-days>span{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;gap:5px;white-space:nowrap}
    .vis-sheet .v-days i{width:100%;background:var(--line);height:24px;border-radius:5px}
    .vis-sheet .v-key,.vis-sheet .v-counts{display:flex;justify-content:space-between;flex-wrap:wrap;gap:6px;color:var(--mute);font-size:11px;line-height:1.4}
    .vis-sheet .v-key span,.vis-sheet .v-counts span{display:inline-flex;align-items:center;gap:4px;white-space:nowrap}
    .vis-sheet .v-key i{width:7px;height:7px;border-radius:50%;background:var(--line)}
    .vis-sheet .v-counts{border-top:1px solid var(--line);padding:10px 0;margin-top:10px;font-size:12px}
    .vis-sheet .v-counts b{color:var(--fg);font-variant-numeric:tabular-nums}
    .vis-sheet .v-days.dense>span:first-child{align-items:flex-start}
    .vis-sheet .v-days.dense>span:last-child{align-items:flex-end}
    @container (max-width:270px){.vis-sheet .v-days .v-minor{display:none}}
    .vis-sheet :is(.v-days,.v-key) i[data-tone=clear]{background:#31c994}
    .vis-sheet :is(.v-days,.v-key) i[data-tone=attention]{background:#ffb637}
    .vis-sheet :is(.v-days,.v-key) i[data-tone=partial]{background:#90a9bf}
    .vis-sheet .v-record{margin:0;width:100%;text-align:left}
    .vis-sheet footer{border-top:1px solid var(--line);font-size:12px}
    .vis-sheet .v-action{color:var(--text-link);font-weight:650}
    .vis-sheet .v-go{border-radius:12px;color:#fff;background:#0679da;padding:10px 16px;font-weight:650;flex:none}
    .vis-sheet .v-go:disabled{opacity:.55;cursor:default}
    .vis-sheet input,.vis-sheet select{accent-color:var(--blue);font:inherit;color:inherit;background:var(--bg);border:1px solid var(--line);padding:5px;border-radius:7px;max-width:155px}
    .vis-sheet input[type=checkbox]{width:18px;height:18px}
    .vis-sheet [role=alert]{font-weight:600;color:var(--fg)}
    .vis-sheet .v-check{
      --sky:color-mix(in srgb,var(--blue) 13%,var(--bg));
      --ink:color-mix(in srgb,var(--text-link) 84%,var(--fg));
      --violet:#7566ef;--aqua:#009e89;--orange:#e28010;
      background:radial-gradient(ellipse 85% 185px at 82% 0,var(--sky),transparent),linear-gradient(to bottom,color-mix(in srgb,var(--blue) 4%,var(--bg)),var(--bg) 214px);
      padding:0 16px 14px;container-type:inline-size;scrollbar-width:thin
    }
    html[data-xam-theme="dark"] .vis-sheet .v-check{--violet:#ad9eff;--aqua:#47dbbe;--orange:#ffc466}
    .vis-sheet .v-hero{display:flex;align-items:center;justify-content:space-between;gap:6px;position:relative;min-height:108px;margin-inline:-16px;padding-inline:16px;overflow:clip visible}
    .vis-sheet .v-hero>div:first-child{min-width:0}
    .vis-sheet .v-owner{display:flex;align-items:center;gap:8px;color:var(--fg);font-weight:600;font-size:14px}
    .vis-sheet .v-avatar{position:relative;display:grid;place-items:center;flex:none;width:28px;height:28px;border-radius:50%;overflow:hidden;color:var(--ink);background:var(--sky);box-shadow:0 0 0 2px var(--bg),0 2px 6px #0872cf26}
    .vis-sheet .v-avatar img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
    .vis-sheet .v-owner b{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:inherit}
    .vis-sheet .v-owner time{margin:0 0 0 -2px;font-size:11px;font-weight:500;white-space:nowrap}
    @container (max-width:270px){.vis-sheet .v-owner:has(time){display:grid;grid-template-columns:auto 1fr;gap:0 7px;line-height:1.2}.vis-sheet .v-owner .v-avatar{grid-row:span 2}.vis-sheet .v-owner time{margin:0}}
    .vis-sheet .v-hero h2{margin:4px 0 0;font-size:clamp(17px,6.8cqi,21px);letter-spacing:-.35px;text-wrap:balance}
    .vis-sheet .v-mascot{position:relative;flex:0 0 clamp(70px,29cqi,96px);aspect-ratio:1;margin-right:8px;pointer-events:none}
    .vis-sheet .v-mascot svg{position:relative;display:block;width:100%;height:100%;filter:drop-shadow(0 5px 6px #0268d022)}
    .vis-sheet .v-mascot:before,.vis-sheet .v-mascot:after{content:"";position:absolute;inset:10% -7%;border-radius:50%;border:1px solid color-mix(in srgb,var(--blue) 20%,transparent);transform:rotate(-22deg)}
    .vis-sheet .v-mascot:after{inset:2% -16%;border-style:dashed;border-color:color-mix(in srgb,var(--blue) 28%,transparent)}
    .vis-sheet .v-check .v-go{display:flex;align-items:center;justify-content:center;gap:7px;width:100%;min-height:43px;padding:9px;font-size:15px;line-height:1.3;border-radius:13px;background:linear-gradient(108deg,#0099ee,#146bf5 78%);box-shadow:0 5px 13px #147bff27}
    .vis-sheet .v-check .v-go:enabled:hover{filter:brightness(1.06)}
    .vis-sheet .v-check .v-go:enabled:active{transform:translateY(1px)}
    .vis-sheet .v-check .v-go:focus-visible,.vis-sheet summary:focus-visible{outline:2px solid var(--text-link);outline-offset:2px}
    .vis-sheet .v-check .v-go svg{width:19px;height:19px}
    .vis-sheet .v-check .v-meta{display:block;text-align:center;font-size:11.5px;margin:8px auto 0}
    .vis-sheet .v-check [role=alert]{display:flex;align-items:center;gap:7px;padding:8px 10px;margin:0 0 10px;border-radius:10px;background:color-mix(in srgb,var(--orange) 12%,var(--bg))}
    .vis-sheet .v-check [role=alert]:before{content:"!";background:var(--orange);color:var(--bg);font-weight:800;flex:0 0 16px;text-align:center;border-radius:50%;line-height:16px}
    .vis-sheet .v-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));margin:16px 0;background:var(--line);gap:1px}
    .vis-sheet .v-item{display:flex;flex-direction:column;align-items:center;line-height:1.4;text-align:center;background:var(--bg);padding:13px 1px}
    .vis-sheet .v-item b{font-size:14px;margin-top:6px}
    .vis-sheet .v-item small{display:block;margin:2px 0 0;font-size:clamp(11px,4cqi,12px);text-wrap:balance}
    .vis-sheet .v-symbol{--hue:var(--blue);color:var(--hue);display:grid;place-items:center;width:38px;height:38px;background:color-mix(in srgb,var(--hue) 12%,var(--bg));border-radius:13px}
    .vis-sheet .v-symbol[data-kind=post]{--hue:var(--violet)}
    .vis-sheet .v-symbol[data-kind=reply]{--hue:var(--aqua)}
    .vis-sheet .v-symbol[data-kind=ranking]{--hue:var(--orange)}
    .vis-sheet .v-symbol svg{width:70%;height:70%}
    .vis-sheet .v-outcomes{margin-top:12px}
    .vis-sheet .v-outcomes .v-symbol{width:29px;height:29px;border-radius:10px;flex:none}
    .vis-sheet .v-outcomes summary{min-height:46px;gap:6px}
    .vis-sheet .v-outcomes p{margin:0 0 9px 35px}
    .vis-sheet .v-outcomes a{color:var(--text-link)}
    .vis-sheet .v-note{display:block;text-align:center;font-size:12px;margin:12px 0 0}
    .vis-sheet .v-check :is(.v-note,.v-meta,[role=alert],.v-outcomes p){text-wrap:balance}
    .vis-sheet .v-check[data-scan] .v-go:disabled{cursor:wait;opacity:1}
    .vis-sheet .v-check[data-scan] .v-go:disabled:before{content:"";width:13px;height:13px;border:2px solid #ffffff66;border-top-color:white;border-radius:50%}
    .vis-sheet .v-stage{display:none}
    .vis-sheet .v-stage[data-active]{display:block}
    .vis-sheet .v-item[data-active]{background:linear-gradient(var(--sky),var(--sky)),var(--bg);color:var(--ink)}
    .vis-sheet .v-item[data-active] .v-symbol{box-shadow:0 0 0 3px var(--bg);background:var(--bg)}
    .vis-sheet .v-magic{position:relative;height:128px;display:grid;place-items:center;isolation:isolate;pointer-events:none;background:radial-gradient(ellipse closest-side,#269eff29,transparent)}
    .vis-sheet .v-magic .cp-mascot.casting{position:relative;inset:auto;width:100px;height:90px;transform:none;z-index:1}
    .vis-sheet .v-magic .cp-mascot-svg{width:100%;height:100%}
    .vis-sheet .v-magic:before,.vis-sheet .v-magic:after{content:"";position:absolute;width:70%;height:55%;border:1px solid #43abfc42;border-radius:50%;transform:rotate(-13deg)}
    .vis-sheet .v-magic:after{transform:rotate(14deg);border:1px dashed #9a84ff70}
    .vis-sheet .v-packet{position:absolute;display:flex;align-items:center;background:var(--bg);border-radius:9px;padding:4px;gap:4px;box-shadow:0 3px 12px #1688e52b;transform:translate(var(--x),var(--y)) rotate(var(--r))}
    .vis-sheet .v-packet .v-symbol{width:20px;height:20px;border-radius:6px}
    .vis-sheet .v-packet:after{content:"";width:15px;height:3px;border-radius:4px;background:var(--mute);opacity:.45;box-shadow:0 5px var(--mute);margin:-5px 2px 0 0}
    .vis-sheet .v-packet:nth-child(1){--x:-39cqi;--y:-30px;--r:-14deg;--delay:-.3s}
    .vis-sheet .v-packet:nth-child(2){--x:39cqi;--y:30px;--r:10deg;--delay:-.9s}
    .vis-sheet .v-packet:nth-child(3){--x:-39cqi;--y:30px;--r:12deg;--delay:-1.5s}
    .vis-sheet .v-packet:nth-child(4){--x:39cqi;--y:-30px;--r:-9deg;--delay:-2.1s}
    .vis-sheet .v-scan-title{display:flex;align-items:center;justify-content:space-between;gap:6px;padding-top:14px}
    .vis-sheet .v-scan-title .v-owner{min-width:0}
    .vis-sheet .v-stage{font-size:13px;font-weight:600;color:var(--ink)}
    .vis-sheet .v-stage[data-active]{flex:none}
    @media(prefers-reduced-motion:no-preference){
      .vis-sheet .v-check[data-scan] .v-go:disabled:before{animation:v-turn .85s linear infinite}
      .vis-sheet .v-packet{animation:v-collect 2.4s var(--delay) ease-in-out infinite}
      .vis-sheet .v-item[data-active]{position:relative;overflow:hidden}
      .vis-sheet .v-item[data-active]:after{content:"";position:absolute;inset:0 0 auto;height:40%;background:linear-gradient(transparent,#26bbfe29);border-bottom:2px solid #45cfff;box-shadow:0 6px 14px -7px #31bafa;animation:v-read 1.45s ease-in-out infinite}
    }
    @media(prefers-reduced-motion:reduce){.vis-sheet .v-magic *{animation:none!important;transition:none!important}}
    @keyframes v-turn{to{transform:rotate(360deg)}}
    @keyframes v-collect{
      0%{opacity:0;transform:translate(var(--x),var(--y)) scale(.55)}
      18%,38%{opacity:1;transform:translate(calc(var(--x)*.92),var(--y)) rotate(var(--r))}
      69%{opacity:1;transform:translate(calc(var(--x)*.62),calc(var(--y)*.7)) scale(.8)}
      90%,100%{opacity:0;transform:translate(0,-12px) scale(.16) rotate(35deg)}
    }
    @keyframes v-read{0%{transform:translateY(-100%);opacity:0}25%,70%{opacity:1}100%{transform:translateY(160%);opacity:0}}
    .vis-notice{position:absolute;z-index:60;top:52px;inset-inline:10px;background:var(--soft);padding:12px;border:0;border-radius:12px;color:var(--text-link);font:inherit;font-weight:650;cursor:pointer;box-shadow:0 3px 14px #0002}
  `;
  const shield=tone=>'<svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2.5 2.5 5.5V9q0 5 7.5 8.5Q17.5 14 17.5 9V5.5z"/><path d="'+(tone==='attention'?'M10 6v4m0 3h.01':tone==='clear'?'m7 10 2 2 4-4':'M7.5 8a2.5 2.5 0 1 1 4 2L10 11m0 2h.01')+'"/></svg>';
  const esc=s=>String(s??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
  function chip(r,T,now=Date.now()) {
    if(!r||typeof r.at!=='number'||!Number.isFinite(r.at)) return ['start',''];
    if(now-r.at>=86400000||r.at>now+5*60000) return ['stale',T('重新检测','Recheck','再チェック')];
    if(r.state==='attention'){
      const n=Number.isInteger(r.attention)&&r.attention>0?r.attention:0;
      return n?['attention',T(n+' 项需关注',n+' flagged',n+' 件要確認')]
        :['partial',T('部分结果','Partial','一部結果')];
    }
    if(r.state==='clear') return ['clear',T('未见异常','All clear','異常なし')];
    return ['partial',T('部分结果','Partial','一部結果')];
  }
  function bars({cells,legend,stats}) {
    const counts=`<div class="v-counts">${stats.map(([name,value])=>`<span>${name} <b>${value}</b></span>`).join('')}</div>`;
    if(!cells.length) return counts;
    const dense=cells.length>7;
    const days=cells.map(({stamp,label,state,anchor})=>{
      const tick=anchor?stamp:dense?'':`<span class="v-minor">${stamp}</span>`;
      return `<span role="img" title="${esc(label)}" aria-label="${esc(label)}"><i data-tone="${esc(state)}"></i>${tick}</span>`;
    }).join('');
    return `<div class="v-days${dense?' dense':''}">${days}</div>
      <div class="v-key">${legend.map(([tone,name])=>`<span><i data-tone="${tone}"></i>${name}</span>`).join('')}</div>
      ${counts}`;
  }
  const glyph=body=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
  const magnifier=glyph('<circle cx="10" cy="10" r="6.5"/><path d="m15 15 5 5"/>');
  const icons={
    people:glyph('<circle cx="9" cy="7" r="4" fill="currentColor" stroke="none"/><path d="M2 19v-1a7 6 0 0 1 9-5" fill="currentColor"/><circle cx="16" cy="15" r="4"/><path d="m19 18 3 3"/>'),
    post:glyph('<rect x="4" y="2" width="16" height="20" rx="4" fill="currentColor" stroke="none"/><path d="M8 8h8M8 12h8M8 16h4" stroke="var(--bg)"/>'),
    reply:glyph('<path d="M7 3h10a5 5 0 0 1 5 5v5a5 5 0 0 1-5 5h-6l-6 4v-4a5 5 0 0 1-3-5V8a5 5 0 0 1 5-5Z" fill="currentColor" stroke="none"/><path d="M8 11h.1m3.9 0h.1m3.9 0h.1" stroke="var(--bg)" stroke-width="2.4"/>'),
    ranking:glyph('<path d="M3 6h10M3 12h7M3 18h4M18 3v18m-4-4 4 4 4-4" stroke-width="2.6"/>')
  };
  const symbol=k=>`<i class="v-symbol" data-kind="${k}">${icons[k]}</i>`;
  function updateScan(layer,step) {
    const main=layer.querySelector('[data-scan]');
    if(!main) return;
    main.dataset.scan=String(step);
    for(const node of main.querySelectorAll('[data-step]')) node.toggleAttribute('data-active',Number(node.dataset.step)===step);
  }
  function render(s,T,icon,avatar=''){
    const text=xp.visibilityText(T),d=s.data||{},
      // 记录行带原始下标：渲染过滤畸形行后 data-row 若按过滤后序号，
      // click 回 s.data.history 取行会串到另一条记录（第二十六轮 A）
      history=(Array.isArray(d.history)?d.history:[])
        .map((row,i)=>({row,i}))
        .filter(({row})=>row&&typeof row.at==='number'&&Number.isFinite(row.at)&&row.checks&&typeof row.checks==='object')
        .map(({row,i})=>Object.assign({},row,{__row:i}));
    const date=(at)=>new Date(at).toLocaleDateString(T('zh','en','ja'),{month:'numeric',day:'numeric'});
    const time=at=>date(at)+' '+new Date(at).toLocaleTimeString(T('zh-CN','en','ja'),{hour:'2-digit',minute:'2-digit'});
    const scanning=s.busy==='check', step=s.scanStep||0;
    const rawR=!scanning&&!s.error&&(s.selected||d.report||history[0]);
    const r=rawR&&typeof rawR.at==='number'&&Number.isFinite(rawR.at)&&rawR.checks&&typeof rawR.checks==='object'?rawR:null,
      records=s.screen==='records', settings=s.screen==='settings';
    const back=T('返回','Back','戻る');
    const header=title=>`<header><button data-v="back" aria-label="${back}">←</button><strong>${title}</strong>`;
    const error=s.error?`<p role="alert">${text.error(s.error)}</p>`:'';
    if(settings) return header(T('健康提醒','Alerts','健康通知'))+'</header>'+xp.visibilitySettings(s,T,esc,error);
    const name=(typeof s.name==='string'&&s.name.trim())?s.name:T('我的账号','My account','マイアカウント');
    if(records) return header(T('历史检测记录','Check history','チェック履歴'))+`</header><main><b>${esc(name)}</b>
      <div class="v-box">${history.map((row)=>`<button class="v-line v-record" data-v="row" data-row="${row.__row}"><time>${time(row.at)}${row.automatic?T(' · 自动',' · Auto',' · 自動'):''}</time><span data-tone="${row.state}">${text.headline(row)}</span></button>`).join('')}</div></main>`;
    const stage=i=>`data-step="${i}"${scanning&&step===i?' data-active':''}`;
    const steps=[
      T('搜索用户名','Searching people','ユーザー名を検索'),T('查找近期帖子','Finding posts','最近の投稿を検索'),
      T('查看原帖回复','Checking replies','返信を確認'),T('对比回复排序','Comparing order','並び順を比較'),
    ];
    const headline=r&&r.attention===1&&r.checks?.ranking==='latest_only'?T('回复排序需关注','Review reply order','返信の並び順を要確認'):
      r?text.headline(r):T('帖子和回复可见吗？','Are posts and replies visible?','投稿と返信は見えていますか？');
    const progress=text.checks.map(([k],i)=>`<span class="v-stage" ${stage(i)}>${steps[i]}</span>`).join('');
    const magic=scanning?`<div class="v-magic" aria-hidden="true">
      ${text.checks.map(([k])=>`<span class="v-packet">${symbol(k)}</span>`).join('')}
      <span class="cp-mascot casting">${xp.view.MASCOT_CLOUD_SVG}</span></div>`:'';
    const image=/^https:\/\/pbs\.twimg\.com\/profile_images\//.test(avatar) || /^data:image\/(?:png|jpeg|webp);base64,/.test(avatar)
      ? `<img src="${esc(avatar)}" referrerpolicy="no-referrer" alt="">`:'';
    const account=`<div class="v-owner"><span class="v-avatar" aria-hidden="true">${esc(Array.from(name)[0].toUpperCase())}${image}</span><b dir="auto" title="${esc(name)}">${esc(name)}</b>${r?`<time>${time(r.at)}</time>`:''}</div>`;
    const hero=scanning?`<div class="v-scan-title">${account}${progress}</div>${magic}`:
      `<div class="v-hero"><div>${account}<h2>${headline}</h2></div><div class="v-mascot" aria-hidden="true">${icon||''}</div></div>`;
    const hints=[T('能搜到你的账号吗？','Can people find you?','アカウントは見つかりますか？'),T('帖子能被搜到吗？','Are posts searchable?','投稿は検索できますか？'),
      T('原帖下能看到吗？','Visible in threads?','スレッドで見えますか？'),T('默认排序能看到吗？','In default order?','おすすめ順で見えますか？')];
    const report=r?`<div class="v-outcomes">${text.checks.map(([k,title])=>{
      const v=r.checks[k],warn=['latest_only','missing'].includes(v);
      const rawId=k==='post'?r.post:k==='ranking'?r.parent:k==='reply'?r.reply:null;
      const id=typeof rawId==='string'&&/^\d{1,25}$/.test(rawId)?rawId:null;
      const unavailable=v==='unknown'&&r.searchUnavailable?.[k];
      const label=unavailable?T('搜索暂不可用','Search unavailable','検索は現在利用不可'):text.label(v);
      const reason=unavailable?T('这次未能获取搜索结果，请稍后再试。','Search results were unavailable. Try again later.','検索結果を取得できませんでした。後で再試行してください。'):text.reason(k,v);
      return `<details${warn?' open':''}><summary>${symbol(k)}${title}<span data-tone="${warn?'attention':v}">${label}</span></summary>
        <p>${reason} ${id?`<a href="https://x.com/i/status/${esc(id)}" target="_blank" rel="noreferrer">${T('查看','View','表示')} ↗</a>`:''}</p></details>`;
    }).join('')}</div>`:`<div class="v-grid">${text.checks.map(([k,title],i)=>
      `<div class="v-item" ${stage(i)}>${symbol(k)}<b>${title}</b><small>${hints[i]}</small></div>`).join('')}</div>`;
    const trend=d.days && history.length && text.timeline(history,d.days,s.owner);
    const historyBox=trend?`<div class="v-box">
      <div class="v-line"><b>${trend.title}</b><button data-v="records" class="v-action">${T('查看记录','History','履歴')} ›</button></div>
      ${bars(trend)}</div>`:'';
    const monitoring=d.settings?.handle===s.owner&&d.tier==='pro'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(String(d.settings.time||''));
    const alerts=T('提醒设置','Alerts','通知設定');
    const badge=xp.proUi.badge;
    const settingsLabel=monitoring?T('每日 ','Daily ','毎日 ')+esc(d.settings.time):alerts;
    const invite=r&&!monitoring&&!s.selected&&!s.busy?`<button type="button" class="v-auto" data-v="auto" title="${T('每天自动本地自查一次','One automatic local check a day','毎日1回自動でローカル確認')}" aria-label="${T('开启自动检测','Set up daily checks','自動チェックを設定')} · Pro">
      ${xp.view?.ICONS?.clock||''}${T('开启自动检测','Daily checks','自動チェック')}${badge}</button>`:'';
    const action=s.busy==='status'?T('读取中…','Loading…','読み込み中…'):scanning?T('检测中…','Checking…','チェック中…'):
      s.error?T('重试','Try again','再試行'):r?T('重新检测','Recheck','再チェック'):T('限流检测','Check now','制限チェック');
    const intent=s.error&&s.failedAction==='status'?'retry-status':'check';
    const meta=scanning?T('正在对照搜索结果','Comparing search results','検索結果と照合中'):
      d.tier?text.localMeta():'';
    return header(T('账号健康','Visibility','アカウントの健康状態'))+`<button type="button" class="v-settings" data-v="settings" title="${alerts}" aria-label="${monitoring?alerts+' · ':''}${settingsLabel} (Pro)" ${s.busy?'disabled':''}>
        ${xp.view?.ICONS?.bell||''}${settingsLabel}${badge}</button></header>
      <main class="v-check" ${scanning?'data-scan="'+step+'"':''}>
        ${hero}${error}
        <div class="v-actions"><button class="v-go" data-v="${intent}" ${s.busy||intent==='check'&&d.remaining===0?'disabled':''}>${scanning?'':magnifier}${action}</button>${invite}</div>
        ${meta?`<small class="v-meta" role="status">${meta}</small>`:''}
        ${report}
        ${scanning?'':`${historyBox}
        <small class="v-note">${text.note}</small>`}</main>`;
  }
  const panel={css,shield,chip,esc,render,updateScan};
  if(typeof module!=='undefined'&&module.exports) module.exports=panel;
  else xp.visibilityPanel=panel;
})(globalThis);
