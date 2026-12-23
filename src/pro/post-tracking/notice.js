/* 对齐 XGuru 0.1.30 src/pro/post-tracking/notice.js：照搬为基线，命名空间 XP→XAM、品牌换 X助手、消息/缓存键 xam 前缀；与原版的偏离点见文件内注，勿整文件覆盖。 */
// Pro milestone cards share the panel's tooltip layer and its animated peek spirit.
(function(root) {
  'use strict';
  const xp=root.XAM ||= {};
  const gap=12;
  const css=`
    .pt-alert{position:fixed;pointer-events:none;width:min(302px,calc(100vw - 24px));padding-top:60px;
      visibility:hidden;--rim:#c2daed;--surface:var(--bg);--accent:#0679c6;--finish:#078560;--slide:12px}
    .dark .pt-alert{--rim:#46627a;--surface:#0c1118;--accent:#20afff;--finish:#66efbe;--mute:#99aaba}
    .pt-alert[data-side=right]{--slide:-12px}
    .pt-alert[data-visible]{visibility:visible}
    .pt-bubble{position:relative;pointer-events:auto;border:1px solid var(--rim);border-radius:17px;
      background:var(--surface);box-shadow:0 7px 24px #00284329;line-height:1.4;font-size:14px}
    .dark .pt-bubble{box-shadow:0 8px 28px #0008}
    .pt-alert[data-side=left] .pt-bubble:after,.pt-alert[data-side=right] .pt-bubble:after{
      content:"";position:absolute;top:var(--tip);width:15px;height:15px;pointer-events:none;
      background:var(--surface);border-top:1px solid var(--rim);border-right:1px solid var(--rim)}
    .pt-alert[data-side=left] .pt-bubble:after{right:-1px;transform:translate(50%,-50%) rotate(45deg)}
    .pt-alert[data-side=right] .pt-bubble:after{left:-1px;transform:translate(-50%,-50%) rotate(-135deg)}
    .pt-alert .peek-spirit{width:86px;bottom:calc(100% - 17px);right:42px}
    .pt-alert:not([data-visible]) .peek-spirit{display:none}
    .pt-alert-body{max-height:min(calc(100dvh - 88px),var(--pt-room,100dvh));overflow:auto;overscroll-behavior:contain;
      box-sizing:border-box;padding:10px 15px 10px;border-radius:inherit}
    .pt-alert header,.pt-alert-preview,.pt-reading{display:flex;align-items:center;gap:8px}
    .pt-alert header{font-size:17px;font-weight:750}
    .pt-alert header svg{flex:none;color:var(--ok)}
    .dark .pt-alert header svg{color:#62efb1}
    .pt-alert button{margin:-3px -6px -3px auto;width:30px;height:30px;flex:none;
      color:var(--mute);border-radius:50%;font-size:23px;line-height:1}
    .pt-alert button:hover{background:var(--soft);color:var(--fg)}
    .pt-alert :focus-visible{outline:2px solid var(--accent);outline-offset:2px}
    .pt-alert a{display:block;text-decoration:none;color:inherit}
    .pt-alert-preview{padding-top:8px;border-top:1px solid var(--rim);gap:9px}
    .pt-alert-text{flex:1;min-width:0}
    .pt-alert .cp-author-wrap{display:flex;max-width:none;gap:6px}
    .pt-alert .cp-ava{width:26px;height:26px;font-size:14px}
    .pt-alert .cp-author{min-width:0;font-weight:700}
    .pt-alert .desk-handle{flex:none;max-width:55%;font-size:13px}
    .pt-alert-summary{display:-webkit-box;overflow:hidden;-webkit-line-clamp:2;-webkit-box-orient:vertical;
      overflow-wrap:anywhere;margin:0 0 0 32px;font-size:13px;line-height:1.34}
    .pt-alert .pt-thumb{width:min(74px,30%);height:50px;border-radius:11px}
    .pt-alert-stats{padding:6px 0 9px;color:var(--mute);font-variant-numeric:tabular-nums}
    .pt-milestone{background:radial-gradient(ellipse at 44% 50%,#008cff15,transparent 69%),
      radial-gradient(ellipse at 90% 65%,#06dca411,transparent 46%)}
    .pt-reading{flex-wrap:wrap;gap:2px 9px;font-size:16px;font-weight:700}
    .pt-reading strong{color:var(--accent);font-size:32px;font-weight:800;line-height:1.13;overflow-wrap:anywhere}
    .pt-comparison{display:flex;flex-wrap:wrap;gap:1px 8px;justify-content:space-between;
      font-size:12px;line-height:1.35;overflow-wrap:anywhere}
    .pt-comparison span:last-child{color:var(--finish);font-weight:600;margin-left:auto}
    .pt-milestone:not(:only-child) .pt-reading strong{font-size:22px}
    .pt-milestone:not(:only-child) .pt-reading{font-size:14px}
    .pt-milestone + .pt-milestone{margin-top:7px}
    .pt-ruler{height:2px;position:relative;margin:17px 8px 5px 4px;background:var(--rim);border-radius:1px;
      --travel:.62s cubic-bezier(.25,.65,.32,1) .16s both}
    .pt-ticks,.pt-cursor{position:absolute;inset:0}
    .pt-ticks{background:linear-gradient(90deg,var(--accent),#0ac5de 47%,var(--finish));box-shadow:0 0 7px #1bbfff54}
    .pt-ticks:before,.pt-ticks:after{content:"";position:absolute;inset:auto 0 1px;height:4px;background:inherit;
      mask:linear-gradient(90deg,#000 1px,transparent 1px) 0 0 / 3.125% 100%}
    .pt-ticks:after{height:8px;mask-size:12.5% 100%}
    .pt-flag{position:absolute;left:-4px;bottom:-3px;color:var(--accent)}
    .pt-cursor:after{content:"";position:absolute;right:-4px;top:-3px;width:8px;height:8px;box-sizing:border-box;
      border-radius:50%;background:white;border:2px solid var(--finish);box-shadow:0 0 4px var(--finish),0 0 12px var(--finish)}
    .pt-stars{position:absolute;bottom:6px;right:-9px;color:var(--finish)}
    .pt-alert-link{display:inline-block;margin-top:5px;font-weight:650;color:var(--accent)}
    .pt-alert a:hover .pt-alert-link{text-decoration:underline}
    .pt-alert small{display:block;margin-top:6px;color:var(--mute)}
    @media(prefers-reduced-motion:no-preference){
      .pt-alert[data-visible] .pt-bubble{animation:pt-slide .24s ease-out both}
      .pt-alert[data-leaving] .pt-bubble{animation:pt-retract .18s ease-in both}
      .pt-alert .peek-prop rect{transform-origin:center bottom;transform-box:fill-box;animation:pt-grow .35s ease-out .25s both}
      .pt-alert .peek-prop rect:nth-child(2){animation-delay:.34s}
      .pt-alert .peek-prop rect:nth-child(3){animation-delay:.43s}
      .pt-alert[data-visible] .pt-ticks{animation:pt-sweep var(--travel)}
      .pt-alert[data-visible] .pt-cursor{animation:pt-travel var(--travel)}
      .pt-alert[data-visible] .pt-stars{animation:pt-shine .3s ease-out .78s both}
    }
    @keyframes pt-sweep{from{clip-path:inset(-10px 100% -10px 0)}to{clip-path:inset(-10px 0 -10px 0)}}
    @keyframes pt-travel{from{transform:translateX(-100%)}to{transform:translateX(0)}}
    @keyframes pt-shine{0%{opacity:0;transform:scale(.2)}48%{opacity:1;transform:scale(1.38)}100%{opacity:.9;transform:scale(1)}}
    @keyframes pt-slide{from{opacity:0;transform:translateX(var(--slide))}to{opacity:1;transform:none}}
    @keyframes pt-retract{to{opacity:0;transform:translateX(var(--slide))}}
    @keyframes pt-grow{from{transform:scaleY(.25)}to{transform:scaleY(1)}}
  `;

  // Include the space above the rim in the measured box. Search free vertical
  // intervals for the longest stack, then prefer the one nearest the tab.
  function lane({left,top,width,height},vh,obstacles,following=[],minHeight=height) {
    const occupied=obstacles.filter(r=>r.top<vh && r.bottom>0 && r.right>left-gap && r.left<left+width+gap)
      .sort((a,b)=>a.top-b.top);
    let start=gap,best=null,capacity=0,partial=null;
    for(const r of [...occupied,{top:vh,bottom:vh}]) {
      const space=Math.floor(r.top)-gap-start;
      let end=start+space-height;
      if(end>=start) {
        let count=1;
        for(const h of following) {
          if(end-gap-h<start) break;
          end-=gap+h;
          count++;
        }
        const y=Math.max(start,Math.min(end,Math.round(top)));
        if(count>capacity || (count===capacity && Math.abs(top-y)<Math.abs(top-best))) {
          capacity=count;
          best=y;
        }
      } else if(space>=minHeight && space>(partial?.height||0)) partial={top:start,height:space};
      start=Math.max(start,Math.ceil(r.bottom)+gap);
    }
    return best===null?partial:{top:best,height};
  }

  function blockers(portal) {
    const rects=[];
    function add(scope,selector) {
      for(const el of scope?.querySelectorAll(selector)||[]) {
        const r=el.getBoundingClientRect();
        if(r.width && r.height) rects.push(r);
      }
    }
    add(portal,'.metric-notice,.metric-notice .peek-spirit,.tip-layer.show');
    add(document.getElementById('xam-ai-sprite-root')?.shadowRoot,'.cp-bubble,.cp-mascot,.peek-spirit');
    add(document.getElementById('xam-update-peek')?.shadowRoot,'.up-anchor');
    add(document.getElementById('xam-tracking-notice')?.shadowRoot,'.notice');
    return rects;
  }

  const ruler=`<div class="pt-ruler" aria-hidden="true">
    <span class="pt-ticks"></span>
    <svg class="pt-flag" width="14" height="21" viewBox="0 0 14 21" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round">
      <path d="M4 14V1m0 1c3-3 5 2 9 0v6c-4 2-6-3-9 0" fill="currentColor" fill-opacity=".25"/>
      <circle cx="4" cy="17" r="3" fill="var(--surface)"/>
    </svg>
    <span class="pt-cursor"></span>
    <svg class="pt-stars" width="14" height="11" viewBox="0 0 14 11" fill="currentColor">
      <path d="M4 2q.5 4 4 4.5Q4.5 7 4 11 3.5 7 0 6.5 3.5 6 4 2M10.5 0q.4 3.1 3.5 3.5-3.1.4-3.5 3.5-.4-3.1-3.5-3.5Q10.1 3.1 10.5 0"/>
    </svg>
  </div>`;

  function renderMetric({label,value,target,over}) {
    const {L,esc}=xp.view;
    const reading=`<div class="pt-reading">${esc(label)} <strong>${esc(value)}</strong></div>`;
    if(!target) return `<div class="pt-milestone">${reading}</div>`;
    const result=over?L('超出 '+over,over+' over goal'):L('已达标','Goal met');
    return `<div class="pt-milestone">${reading}${ruler}
      <div class="pt-comparison"><span>${L('目标','Goal')} ${esc(target)}</span> <span>${esc(result)}</span></div></div>`;
  }

  function render({id,info,reached,link,metrics,mailFailed}) {
    const {L,esc,renderPeekSpirit,renderPostAuthor}=xp.view;
    const el=document.createElement('div');
    el.className='pt-alert';
    el.dataset.id=id;
    el.innerHTML=`<div class="pt-bubble" role="status">
      ${renderPeekSpirit('period',false,id)}
      <div class="pt-alert-body">
        <header><svg width="19" height="19" viewBox="0 0 20 20" aria-hidden="true">
          <circle cx="10" cy="10" r="10" fill="currentColor"/>
          <path d="m5.5 10 3.2 3.1 5.8-6" fill="none" stroke="var(--surface)" stroke-width="2.2" stroke-linejoin="round"/></svg>
          ${esc(reached)}<button type="button" aria-label="${L('关闭','Close')}">×</button></header>
        <a target="_blank" rel="noopener noreferrer" href="https://x.com/i/web/status/${id}">
          <div class="pt-alert-stats">${metrics.map(renderMetric).join('')}</div>
          <div class="pt-alert-preview"><div class="pt-alert-text">
            ${renderPostAuthor(info.author)}
            <div dir="auto" class="pt-alert-summary">${esc(info.title)}</div>
          </div></div>
          <span class="pt-alert-link">${esc(link)} ↗</span>
        </a>
        ${mailFailed?'<small>'+L('邮件未能送达。','Email delivery failed.')+'</small>':''}
      </div></div>`;
    const avatar=el.querySelector('img.cp-ava');
    if(avatar) avatar.onerror=()=>{avatar.outerHTML=`<span class="cp-ava fb" aria-hidden="true">${esc(avatar.dataset.initial)}</span>`};
    xp.trackingMedia.mount(el.querySelector('.pt-alert-preview'),info.media,id,{inline:true});
    return el;
  }

  function position(el,panel,y,occupied,natural,following) {
    const width=el.offsetWidth,headroom=el.firstElementChild.offsetTop;
    const pos=panel?xp.metricAlerts.placement(panel,y,width,natural,root):
      {left:innerWidth-width-gap,top:y-natural/2,side:'inside'};
    // Don't move a close button under the pointer. Hovering the card itself
    // pauses dismissal but still allows the stack to use the full lane.
    const pinned=el.hasAttribute('data-visible') && (el.matches(':focus-within') || el.querySelector('button:hover'));
    const target=pinned?el.offsetTop:pos.side==='inside'?pos.top:y-headroom-65;
    // A permanent neighbour can leave less room than a four-goal alert.
    // Prefer the complete card, then allow scrolling with one full goal in view.
    const fit=lane({left:pos.left,top:target,width,height:natural},innerHeight,occupied,pinned?[]:following,headroom+164);
    if(!fit) return null;
    const {top,height}=fit;
    const tip=Math.max(20,Math.min(height-headroom-20,Math.round(y-top-headroom)));
    occupied.push({left:pos.left,right:pos.left+width,top,bottom:top+height});
    return {left:pos.left,side:pos.side,top,tip,room:height<natural?height-headroom-2:null};
  }

  function place(item,pos,now) {
    const {el}=item;
    if(!pos) {
      el.removeAttribute('data-visible');
      item.last=null;
      return;
    }
    // Waiting for space, switching tabs and hovering never spend the reading time.
    if(item.last!==null && !el.matches(':hover,:focus-within')) item.remaining-=Math.min(now-item.last,250);
    item.last=now;
    if(item.remaining<=180 && !el.hasAttribute('data-leaving')) el.setAttribute('data-leaving','');
    const key=[pos.left,pos.top,pos.tip,pos.side,pos.room].join('/');
    if(item.key!==key) {
      el.style.left=pos.left+'px';
      el.style.top=pos.top+'px';
      el.style.setProperty('--tip',pos.tip+'px');
      if(pos.room) el.style.setProperty('--pt-room',pos.room+'px');
      else el.style.removeProperty('--pt-room');
      el.dataset.side=pos.side;
      item.key=key;
    }
    if(!el.hasAttribute('data-visible')) el.setAttribute('data-visible','');
  }

  function create(getPortal,isDark) {
    const queue=[];
    let frame,timer;
    function clear() {
      clearTimeout(timer);
      root.cancelAnimationFrame(frame);
      frame=timer=null;
      for(const item of queue.splice(0)) item.el.remove();
    }
    function remove(item) {
      const index=queue.indexOf(item);
      if(index<0) return;
      queue.splice(index,1);
      item.el.remove();
      if(!queue.length) clear();
    }
    function layout(now) {
      frame=null;
      if(!queue.length) return;
      const portal=getPortal();
      // 本地 root 为 light DOM 无 .wrap（原版 xguru-root shadow .wrap）：
      // 面板矩形取 .xwb-card，暗色取 data-xam-theme（原版 wrap.dark 等价）。
      const rootEl=document.getElementById('xam-workbench-root');
      const wrap=rootEl?.querySelector('.xwb-card');
      const rect=wrap?.getBoundingClientRect();
      const tab=rootEl?.querySelector('.pt-nav [data-tracked]')?.getBoundingClientRect();
      const panel=rect?.width && rect.right>0 && rect.left<innerWidth?rect:null;
      const y=tab?.height?tab.top+tab.height/2:panel?panel.top+90:innerHeight/2;
      portal.classList.toggle('dark',isDark());
      const occupied=blockers(portal);
      // Read all bounds before changing any styles. A single loop follows
      // panel drags and peer popups for the lifetime of the visible cards.
      const items=queue.slice();
      const heights=items.map(({el,body})=>Math.ceil(el.getBoundingClientRect().height)+body.scrollHeight-body.clientHeight);
      const positions=items.map(({el},i)=>position(el,panel,y,occupied,heights[i],heights.slice(i+1)));
      items.forEach((item,i)=>{
        place(item,positions[i],now);
        if(item.remaining<=0) remove(item);
      });
      if(!queue.length) return;
      if(positions.some(Boolean)) frame=root.requestAnimationFrame(layout);
      else timer=setTimeout(()=>{timer=null;frame=root.requestAnimationFrame(layout)},250);
    }
    function show(alert) {
      if(!/^[1-9]\d{0,19}$/.test(alert.id)) return;
      const el=render(alert);
      const item={el,body:el.querySelector('.pt-alert-body'),remaining:14000,last:null};
      el.querySelector('button').onclick=()=>remove(item);
      el.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();const hadFocus=el.contains(document.activeElement);remove(item);if(hadFocus)queue[0]?.el.querySelector('button')?.focus({preventScroll:true})}}; // Esc 分层+焦点回退到下一条通知
      function hold() {
        el.removeAttribute('data-leaving');
        item.remaining=Math.max(item.remaining,3000);
      }
      el.onmouseenter=hold;
      el.addEventListener('focusin',hold);
      el.onmouseleave=()=>{item.remaining=3000};
      queue.push(item);
      getPortal().appendChild(el);
      if(!frame && !timer) frame=root.requestAnimationFrame(layout);
    }
    return {show,clear};
  }
  if(typeof module!=='undefined' && module.exports) module.exports={lane};
  else {
    xp.styles+=css;
    xp.trackingNotice={create};
  }
})(globalThis);
