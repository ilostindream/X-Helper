/* 对齐 XGuru 0.1.31 src/store/xbti/hover.js：照搬为基线，命名空间 XP→XAM、品牌换 X助手、消息/缓存键 xam 前缀；与原版的偏离点见文件内注，勿整文件覆盖。 */
(function(root) {
  'use strict';
  const x=root.XAM.xbti;
  const selector='[data-testid="HoverCard"], [data-testid="UserHoverCard"]';
  function identify(el) {
    const a=el.querySelector('a[href^="/"][href]:not([href*="/status/"])');
    const handle=a?.pathname?.match(/^\/([a-z0-9_]{1,15})\/?$/i)?.[1].toLowerCase();
    if (!handle) return null;
    const user=[...el.querySelectorAll('span,div[dir]')].find(n=>n.textContent.trim().toLowerCase()==='@'+handle);
    if (!user) return null;
    let anchor=user.closest('[data-testid="User-Name"]') || user.closest('a') || user;
    // Use the native vertical stack. Do not wrap, clone or replace any X nodes.
    while (anchor.parentElement && anchor.parentElement!==el && anchor.parentElement.children.length===1) anchor=anchor.parentElement;
    return {anchor,handle};
  }
  function hoverLimit(rect,height,above){
    // X initially mounts at (0,0), then anchors by either top or bottom.
    if(!rect.top&&!rect.left)return null;
    return Math.max(1,Math.floor((above?rect.bottom:height-rect.top)-10));
  }
  x.hoverLimit=hoverLimit;
  // XHunt moves the profile's ranking block into the native popup. Keep
  // the original row in flow so the hovered avatar cannot move away.
  function reserveProfileStats(row){
    const previous=row.style.minHeight;
    row.style.minHeight=row.getBoundingClientRect().height+'px';
    const applied=row.style.minHeight;
    return ()=>{if(row.style.minHeight===applied)row.style.minHeight=previous;};
  }
  x.reserveProfileStats=reserveProfileStats;
  function dock(rect,width,height,minimum=0){
    const right=width-rect.right-10,left=rect.left-10;
    if(Math.max(left,right)<288)return null;
    const side=right>=364||right>=left?'right':'left';
    const w=Math.min(404,side==='right'?right:left);
    const h=Math.min(height-20,Math.max(rect.height,minimum));
    return {side,width:w,height:h,top:Math.max(10,Math.min(rect.top,height-h-10)),
      left:side==='right'?rect.right-1:rect.left-w+1};
  }
  x.dock=dock;
  // Fixed positioning keeps the feed out of layout. A top-layer popover
  // breaks :hover on the native card when crossing from the profile.
  function companion(el,job,dark){
    const panel=document.createElement('div');
    panel.dataset.xamUi='creator-panel';
    panel.style.cssText='display:none;position:fixed;z-index:1;inset:auto;margin:0;box-sizing:border-box;padding:14px 18px;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;overflow-anchor:none;border:0;box-shadow:0 4px 18px #0f141925;';
    panel.style.background=dark?'#15202b':'white';
    el.append(panel);
    const radius=el.style.borderRadius;
    function layout(){
      if(!panel.isConnected)return;
      const r=el.getBoundingClientRect();
      if(!r.width||(!r.left&&!r.top))return;
      if(!panel.childElementCount||r.bottom<=0||r.top>=innerHeight){
        panel.style.display='none';
        el.style.borderRadius=radius;
        return;
      }
      const box=dock(r,innerWidth,innerHeight);
      if(!box){
        delete panel.dataset.side;
        panel.style.cssText='display:block;min-width:0;width:100%';
        el.style.borderRadius=radius;
        return;
      }
      if(panel.style.position!=='fixed')panel.style.cssText=base;
      const right=box.side==='right';
      // Keep the outside shadow, clipping only the edge against the native card.
      panel.style.clipPath=right?'inset(-40px -40px -40px 0)':'inset(-40px 0 -40px -40px)';
      panel.dataset.side=box.side;
      const roundLeft='16px 0 0 16px',roundRight='0 16px 16px 0';
      el.style.borderRadius=right?roundLeft:roundRight;
      Object.assign(panel.style,{left:box.left+'px',top:box.top+'px',width:box.width+'px',height:box.height+'px',
        borderLeft:'0',borderRight:'0'});
      panel.style[right?'borderLeft':'borderRight']='1px solid '+(dark?'#38444d':'#e1e8ed');
      panel.style.display='block';
      panel.style.setProperty('--xam-performance-skeleton',Math.min(164,Math.max(72,Math.floor((box.height-70)*.43)))+'px');
      const metrics=job.content?.shadowRoot?.querySelector('.performance');
      const available=box.height-(metrics?.offsetHeight||0);
      panel.style.setProperty('--xam-feed-row',Math.min(136,Math.max(68,Math.floor((available-80)/3)))+'px');
      panel.style.setProperty('--xam-skeleton-row',Math.min(136,Math.max(34,Math.floor((available-70)/3)))+'px');
      panel.style.setProperty('--xam-feed-lines',available>=366?'2':'1');
      const fitted=job.loaded||!job.content?.isConnected?dock(r,innerWidth,innerHeight,panel.scrollHeight):box;
      panel.style.top=fitted.top+'px';
      panel.style.height=fitted.height+'px';
      // Only round the portion of a corner that clears the native card.
      const exposed=gap=>gap>1?Math.min(16,gap)+'px':'0';
      const top=exposed(r.top-fitted.top);
      const bottom=exposed(fitted.top+fitted.height-r.bottom);
      panel.style.borderRadius=right?`${top} 16px 16px ${bottom}`:`16px ${top} ${bottom} 16px`;
    }
    const base=panel.style.cssText;
    const size=new ResizeObserver(layout);
    size.observe(el);
    const children=new MutationObserver(records=>{
      for(const {addedNodes,removedNodes} of records){
        for(const node of removedNodes)size.unobserve(node);
        for(const node of addedNodes)size.observe(node);
      }
      layout();
    });
    children.observe(panel,{childList:true});
    window.addEventListener('scroll',layout,{passive:true});
    job.undock=()=>{
      size.disconnect();
      children.disconnect();
      window.removeEventListener('scroll',layout);
      panel.remove();
      el.style.borderRadius=radius;
    };
    return {panel,layout};
  }
  function observe(api,enabled,lookup,loadIcons,related) {
    const read=x.timeline(api);
    x.creatorPosts=async handle=>{
      const viewer=api.detected(),valid=()=>viewer===api.detected() && !!viewer;
      const result=await read(handle,valid);
      if(!result||!valid())return null;
      const data=x.feedLists(result,handle);
      if(result.performance){
        data.performance=result.performance;
        data.performancePosts=x.performancePosts(result);
      }
      if(api.membership.active())data.related=(await related(handle,result.posts,true).catch(()=>({rows:[]}))).rows;
      return valid()?{...data,partial:result.partial}:null;
    };
    const active=new Map();
    let scheduled=false,observer;
    let held,releaseTimer;
    function release(){
      clearTimeout(releaseTimer);
      held?.restore();
      held=null;
    }
    function releaseAfter(ms){
      clearTimeout(releaseTimer);
      releaseTimer=setTimeout(()=>{
        if(![...active.values()].some(job=>job.handle===held?.handle))release();
      },ms);
    }
    function beforeHover(event){
      const link=event.target.closest?.('a[href]');
      if(!link||link.contains(event.relatedTarget)||link.closest(selector))return;
      const handle=link.pathname?.match(/^\/([a-z0-9_]{1,15})\/?$/i)?.[1].toLowerCase();
      if(!handle||location.pathname.split('/')[1].toLowerCase()!==handle)return;
      const row=document.querySelector('main [data-xhunt-fixed] [data-plasmo-shadow-container] a[href="/'+handle+'/following" i]')?.closest('[data-plasmo-shadow-container]');
      if(!row)return;
      if(held?.row!==row){
        release();
        held={row,handle,restore:reserveProfileStats(row)};
      }
      // A quick pass over a link may never open a card.
      releaseAfter(2500);
    }
    const clear=el=>{
      const old=active.get(el);
      if (!old) return;
      clearTimeout(old.timer);
      old.unfit?.();
      old.undock?.();
      old.content?.remove();
      old.slot?.remove();
      if(old.style)Object.assign(el.style,old.style);
      active.delete(el);
      if(held?.handle===old.handle)releaseAfter(400);
    };
    function scan() {
      scheduled=false;
      for (const [el,job] of active) {
        if (job.zone!==api.feedZone?.() || job.viewer!==api.detected() || !el.isConnected || job.handle!==identify(el)?.handle || (job.slot && !job.slot.isConnected)) clear(el);
      }
      if (!enabled()) return;
      for (const el of document.querySelectorAll(selector)) {
        if (active.has(el)) continue;
        const info=identify(el);
        if (!info || info.handle===api.detected()) continue;
        const job={handle:info.handle,zone:api.feedZone?.(),viewer:api.detected(),start:performance.now()};
        active.set(el,job);
        const valid=()=>enabled() && job.viewer===api.detected() && el.isConnected && active.get(el)===job && identify(el)?.handle===job.handle;
        let anchor=el.parentElement;
        while(anchor&&anchor!==document.body&&!['absolute','fixed'].includes(getComputedStyle(anchor).position))anchor=anchor.parentElement;
        const {panel,layout}=companion(el,job,api.isDark());
        let mounting=true;
        const fit=()=>{
          if(!valid())return;
          const rect=el.getBoundingClientRect();
          const above=anchor?.style.bottom && anchor.style.bottom!=='auto';
          const limit=hoverLimit(rect,innerHeight,above||rect.top<0);
          if(limit===null){
            if(mounting&&anchor?.dataset.testid==='hoverCardParent')el.style.visibility='hidden';
            return;
          }
          if(mounting)el.style.visibility=job.style.visibility;
          mounting=false;
          el.style.maxHeight=limit+'px';
          layout();
        };
        const style={overflowY:'auto',overscrollBehavior:'contain',overflowAnchor:'none',boxSizing:'border-box'};
        job.style=Object.fromEntries([...Object.keys(style),'maxHeight','visibility'].map(k=>[k,el.style[k]]));
        Object.assign(el.style,style);
        const position=new MutationObserver(fit);
        if(anchor&&anchor!==document.body)position.observe(anchor,{attributes:true,attributeFilter:['style']});
        const frame=requestAnimationFrame(fit);
        // Fail open even if X changes its positioning markup.
        const reveal=setTimeout(()=>{
          if(mounting)el.style.visibility=job.style.visibility;
          mounting=false;
        },120);
        window.addEventListener('resize',fit);
        job.unfit=()=>{
          cancelAnimationFrame(frame);
          clearTimeout(reveal);
          position.disconnect();
          window.removeEventListener('resize',fit);
        };
        const content=document.createElement('div');
        content.dataset.xamUi='creator-posts';
        job.content=content;
        panel.append(content);
        const view=x.drawPosts(content,api,null,job.handle,related);
        fit();
        job.timer=setTimeout(()=>{
          if(!valid())return;
          const id=String(api.profile(job.handle)?.userId||'');
          lookup(job.handle,id).then(data=>{
            if(!valid()||!data||data.handle?.toLowerCase()!==job.handle||id&&String(data.userId)!==id)return;
            const slot=document.createElement('div');
            slot.dataset.xamUi='xbti';
            const shadow=slot.attachShadow({mode:'open'});
            shadow.innerHTML=x.hoverCard(data,api.lang()==='en',api.isDark());
            job.slot=slot;
            panel.prepend(slot);
            layout();
            const rail=shadow.querySelector('.rail');
            if(rail){
              for(const a of rail.querySelectorAll('a'))a.title=new URL(a.href).hostname;
              const controls=shadow.querySelector('.rail-title span');
              controls.hidden=rail.scrollWidth<=rail.clientWidth+1;
              controls.querySelectorAll('button').forEach((b,i)=>b.onclick=e=>{if(e.isTrusted===false)return;rail.scrollBy({left:(i?1:-1)*rail.clientWidth*.8,behavior:'smooth'});}); // round5 A 合成点击守卫（xbti/index round3 同口径）
            }
            fit();
            loadIcons?.(data,shadow,id);
          }).catch(()=>{ /* No public identity; the timeline is independent. */ });
        },260);
        const publish=result=>{
          if(!valid())return;
          job.loaded=true;
          view.update(result);
          fit();
          const elapsed=Math.round(performance.now()-job.start);
          content.dataset.first ||= String(elapsed);
          Object.assign(content.dataset,{source:result.source||'local-x',version:result.version||'',
            requests:String((+content.dataset.requests||0)+(result.calls||0)),elapsed:String(elapsed)});
        };
        read(job.handle,valid,true).then(result=>{
          if(!valid())return;
          if(!result||!Array.isArray(result.posts)||!result.posts.length){content.remove();return;}
          publish(result);
        }).catch(()=>content.remove()); // round3 安全：畸形数据不留骨架面板

      }
    }
    function schedule(immediate=false) {
      if (scheduled) return;
      scheduled=true;
      if(immediate)queueMicrotask(scan);else requestAnimationFrame(scan);
    }
    return {
      start(){
        if (observer || !enabled() || !document.body) return;
        document.addEventListener('pointerover',beforeHover,true);
        observer=new MutationObserver(records=>{
          if (active.size || records.some(r=>r.target.closest?.(selector) ||
              [...r.addedNodes].some(n=>n.matches?.(selector) || n.querySelector?.(selector)))) schedule(!active.size);
        });
        observer.observe(document.body,{childList:true,subtree:true});
        schedule();
      },
      stop(){
        observer?.disconnect();
        observer=null;
        document.removeEventListener('pointerover',beforeHover,true);
        for (const el of active.keys()) clear(el);
        release();
      }
    };
  }
  x.observe=observe;
})(globalThis);
