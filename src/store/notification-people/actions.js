/* 对齐 XGuru 0.1.36 src/store/notification-people/actions.js（0.1.36 hover 卡关注观察照搬）：照搬为基线，命名空间 XP→XAM、品牌换 X助手、消息/缓存键 xam 前缀；与原版的偏离点见文件内注，勿整文件覆盖。 */
// Store build, free. Open native X controls only from an explicit card action.
(() => {
  'use strict';
  const {L}=window.XAM.view;
  const paths={
    about:'M12 11v6m0-10v.5 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
    lists:'M11 20H5V3h13v8 M9 8h5m-5 4h3m6 2v8m-4-4h8',
    view:'M5 3h14v18H5z M9 8h6m-6 4h6m-6 4h4',
    share:'M12 15V3m-5 5 5-5 5 5M4 14v6h16v-6',
    copy:'M9 15l6-6m-5 0 4-4a4 4 0 1 1 6 6l-4 4m-2 0-4 4a4 4 0 1 1-6-6l4-4',
    mute:'M3 8h4l6-5v6M9 18l4 3v-8M6 16H3V8m0 13L21 3',
    remove:'M15 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M3 21c0-9 15-9 15 0z M18 3l4 4m0-4-4 4',
    block:'M5 19 19 5M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
    report:'M5 21V3m0 1c6-4 9 4 15 0v10c-6 4-9-4-15 0',
  };
  const pressable=el=>el && !el.disabled && el.getAttribute('aria-disabled')!=='true';
  const handlePath=handle=>'/'+handle.toLowerCase();
  const followSelector='[data-testid$="-follow"],[data-testid$="-unfollow"]';
  const hoverCardSelector='[data-testid="HoverCard"],[data-testid="UserHoverCard"]';
  function relationship(root,handle){
    const button=root.querySelector(followSelector+',[data-testid$="-cancelFollowRequest"]');
    const match=/^(\d+)-(follow|unfollow|cancelFollowRequest)$/.exec(button?.dataset.testid);
    if(!match)return;
    const label=button.getAttribute('aria-label')||'';
    if(label.includes('@') && !new RegExp('@'+handle+'(?![a-z0-9_])','i').test(label))return;
    return {button,id:match[1],state:match[2]};
  }
  function menu(button,person,choose) {
    const dialog=document.createElement('dialog');
    dialog.className='account-menu';
    dialog.setAttribute('aria-label','@'+person.handle);
    const handle='@'+person.handle;
    const items=[
      ['about',L('关于此账号','About this account')],
      ['lists',L('从列表中添加/移除','Add/remove from Lists')],
      ['view',L('查看列表','View Lists')],
      ['share',L('分享 ','Share ')+handle+'…'],
      ['copy',L('复制链接到个人资料','Copy link to profile')],
      ['mute',person.muting?L('取消隐藏','Unmute'):L('隐藏','Mute')],
      ...(person.followsMe?[['remove',L('移除此关注者','Remove this follower')]]:[]),
      ['block',L('屏蔽 ','Block ')+handle],
      ['report',L('举报 ','Report ')+handle],
    ];
    for(const [key,title] of items){
      const item=document.createElement('button');
      item.type='button';
      item.dataset.item=key;
      item.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[key]+'"/></svg>';
      const label=document.createElement('span');
      label.textContent=title;
      item.append(label);
      item.addEventListener('click',e=>{
        if(!e.isTrusted || !dialog.open)return;
        dialog.close();
        choose(key);
      });
      dialog.append(item);
    }
    const position=()=>{
      const b=button.getBoundingClientRect(),w=dialog.offsetWidth,h=dialog.offsetHeight;
      const card=button.closest('.card').getBoundingClientRect();
      let left=b.left+b.width/2-w/2,top=b.bottom+6;
      if(top+h>innerHeight-8){
        if(card.right+w+16<=innerWidth || card.left>=w+16){
          left=card.right+w+16<=innerWidth ? card.right+8 : card.left-w-8;
          top=b.top-8;
        } else top=b.top-h-6;
      }
      dialog.style.left=Math.max(8,Math.min(left,innerWidth-w-8))+'px';
      dialog.style.top=Math.max(8,Math.min(top,innerHeight-h-8))+'px';
    };
    const hide=()=>dialog.close();
    const scroll=e=>{if(!e.composedPath().includes(dialog))hide();};
    dialog.addEventListener('click',e=>{if(e.target===dialog)hide();});
    dialog.addEventListener('keydown',e=>{
      if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
      e.preventDefault();
      const all=[...dialog.children],i=all.indexOf(e.target);
      // 焦点尚在 dialog 本体（i=-1）时 ArrowUp 旧口径落倒数第二项，应落末项
      const j=e.key==='Home'?0:e.key==='End'?all.length-1
        :i<0?(e.key==='ArrowDown'?0:all.length-1)
        :(i+(e.key==='ArrowDown'?1:-1)+all.length)%all.length;
      all[j].focus();
    });
    button.getRootNode().append(dialog);
    button.setAttribute('aria-expanded','true');
    dialog.addEventListener('close',()=>{
      window.removeEventListener('resize',position);
      window.removeEventListener('scroll',scroll,true);
      button.setAttribute('aria-expanded','false');
      dialog.remove();
    },{once:true});
    dialog.showModal();
    dialog.children[0]?.focus({preventScroll:true}); // 键盘打开菜单直接落首项，不必再 Tab/方向键
    position();
    window.addEventListener('resize',position,{passive:true});
    window.addEventListener('scroll',scroll,{capture:true,passive:true});
  }

  // Match the original avatar's own X hover card. Never click a suggestion,
  // an unrelated open popover, or a button for the opposite relationship.
  function follow(anchor,handle,wasFollowing,current,update) {
    const path=handlePath(handle);
    let pressed=false,hidden,previous,closed=false;
    function finish(){
      if(closed)return;
      closed=true;
      observer.disconnect();
      clearTimeout(timer);
      anchor.dispatchEvent(new MouseEvent('mouseout',{bubbles:true,view:window,relatedTarget:document.body}));
      if(hidden)hidden.style.visibility=previous;
    }
    function check(){
      if(closed)return;
      if(!current()){finish();update(null);return;}
      const popups=[...document.querySelectorAll('[data-testid="HoverCard"]')].filter(el=>
        el.querySelector('a[href]')?.pathname.toLowerCase()===path);
      if(popups.length!==1)return;
      const popup=popups[0];
      const control=relationship(popup,handle);
      if(!pressable(control?.button))return;
      const {button,state}=control;
      const following=state==='unfollow';
      if(state==='cancelFollowRequest'||following!==wasFollowing){
        finish();
        // A stale card can already be following. Sync its state without
        // celebrating a transition that this click didn't make.
        update(state==='cancelFollowRequest'?'requested':following,pressed);
        return;
      }
      if(pressed)return;
      pressed=true;
      hidden=popup;
      previous=popup.style.visibility;
      popup.style.visibility='hidden';
      // X owns the confirmation sheet when unfollowing. Never confirm it here.
      button.click();
    }
    const observer=new MutationObserver(check);
    const timer=setTimeout(()=>{
      finish();
      update(null);
    },7500);
    observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['data-testid','aria-disabled','disabled']});
    anchor.dispatchEvent(new MouseEvent('mouseover',{bubbles:true,view:window}));
    queueMicrotask(check);
    return finish;
  }

  // The click must open the tab synchronously, even with an older service
  // worker. Only a random one-use key crosses into the new tab's page storage.
  const marker='xam:card-tab';
  const allowed=new Set(['message','lists','share','mute','remove','block','report']);
  const validHandle=value=>typeof value==='string' && /^[a-z0-9_]{1,15}$/i.test(value);
  const ttl=25000;
  function warn(stage){console.warn('[X Helper] notification card: '+stage);}

  // 孤儿键清扫：开页签方先关时 setTimeout 清理失效，open/claim 时顺带
  // 删除过期 xam:card-tab:*（25s TTL 口径不变，只清已过期）。
  async function sweepCardTabKeys(storage){
    try{
      const all=await storage.get(null);
      const now=Date.now();
      const stale=Object.keys(all||{}).filter(k=>k.startsWith(marker+':') &&
        (!Number.isFinite(all[k]?.until) || all[k].until<=now));
      if(stale.length)await storage.remove(stale);
    }catch{/* 清扫失败不阻断主流程 */}
  }
  async function openProfile(owner,handle,action){
    if(window.top!==window || !/^\/notifications(?:\/|$)/.test(location.pathname) ||
       !validHandle(owner) || !validHandle(handle) || !allowed.has(action))return false;
    const tab=window.open('about:blank','_blank');
    if(!tab){warn('popup blocked');return false;}
    tab.opener=null;
    try{
      const nonce=crypto.randomUUID();
      const key=marker+':'+nonce;
      tab.sessionStorage.setItem(marker,nonce);
      const storage=chrome.storage.local;
      await sweepCardTabKeys(storage);
      await storage.set({[key]:{owner,handle,action,until:Date.now()+ttl}});
      // Usually removed by the destination. Also expire abandoned tabs.
      setTimeout(async()=>{
        try{await storage.remove(key);}catch{ /* extension unloaded */ }
      },ttl);
    }catch{
      // The profile is still useful when the extension was unloaded mid-click.
      warn('handoff unavailable');
    }
    if(tab.closed)return true;
    tab.location.replace(location.origin+'/'+handle);
    return true;
  }

  async function claim(host){
    if(window.top!==window || !/^\/[a-z0-9_]{1,15}\/?$/i.test(location.pathname))return;
    try{
      const nonce=window.sessionStorage?.getItem(marker);
      if(!/^[a-f0-9-]{36}$/.test(nonce))return;
      window.sessionStorage.removeItem(marker);
      const key=marker+':'+nonce;
      const storage=chrome.storage.local;
      await sweepCardTabKeys(storage);
      const intent=(await storage.get(key))[key];
      if(!intent)return;
      await storage.remove(key);
      if(!Number.isFinite(intent.until) || intent.until<=Date.now() || !validHandle(intent.handle) ||
         !validHandle(intent.owner) || !allowed.has(intent.action))return;
      waitForProfile(host,intent);
    }catch{warn('handoff failed');}
  }

  function waitForProfile(host,{owner,handle,action}){
    const path=handlePath(handle);
    let opened=false;
    const stop=()=>{clearTimeout(timer);observer.disconnect();};
    function ready(){
      const user=host.activeAccount();
      if(location.pathname.toLowerCase().replace(/\/$/,'')!==path || (user && user.toLowerCase()!==owner.toLowerCase()))return stop();
      if(!user)return;
      const name=document.querySelector('main [data-testid="UserName"]');
      const more=document.querySelector('main [data-testid="userActions"]');
      if(!name || !new RegExp('@'+handle+'(?![a-z0-9_])','i').test(name.textContent) ||
          !pressable(more) || more.closest('article,[data-xam-ui]'))return;
      if(action==='message'){
        const dm=more.parentElement.querySelector('[data-testid="sendDMFromProfile"]');
        if(!pressable(dm))return;
        stop();
        dm.click();
        return;
      }
      if(!opened){
        opened=true;
        more.click();
      }
      const entries=[...document.querySelectorAll('[role="menu"] [role="menuitem"]')];
      if(!entries.some(el=>el.pathname?.toLowerCase()===path+'/about'))return;
      stop();
      const patterns={share:/^(分享|Share )/i,remove:/^(移除此关注者|Remove this follower)/i,
        report:/^(举报|Report )/i,mute:/^(取消隐藏|隐藏|Mute|Unmute)/i,block:/^(屏蔽|Block )/i};
      const target=entries.find(el=>action==='lists'?el.pathname==='/i/lists/add_member':
        patterns[action]?.test(el.textContent.trim()));
      if(!pressable(target))return;
      if(action==='lists'||action==='share')target.click();
      else {
        // Management choices stay in X's native menu until the user confirms.
        target.focus();
        target.style.outline='2px solid #1d9bf0';
        target.style.outlineOffset='-2px';
      }
    }
    const observer=new MutationObserver(ready);
    const timer=setTimeout(()=>{stop();warn('native control unavailable');},15000);
    // The content script runs at document_start, before <body> may exist.
    observer.observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-disabled','disabled']});
    ready();
  }
  // Observe the profile or hover card action clicked by the user. X owns
  // the button and any confirmation dialog.
  function profileFollow(host,play){
    let path,handle,pending,layer;
    function stop(){
      if(!pending)return;
      pending.observer.disconnect();
      clearTimeout(pending.timeout);
      clearTimeout(pending.settle);
      pending=null;
    }
    function resetFeed(){
      document.removeEventListener('click',clicked,true);
      stop();
      layer?.remove();
      layer=null;
      path=null;
    }
    function profileControl(){
      if(!handle)return;
      const bar=document.querySelector('main [data-testid="userActions"]')?.parentElement;
      if(!bar || bar.closest('article,aside,[data-xam-ui],'+hoverCardSelector))return;
      const name=document.querySelector('main [data-testid="UserName"]');
      const owner=new RegExp('@'+handle+'(?![a-z0-9_])','i');
      if(!name || !owner.test(name.textContent))return;
      const match=relationship(bar,handle);
      if(match)return {bar,...match};
    }
    function hoverHandle(card){
      for(const link of card.querySelectorAll('a[href^="/"]')){
        const match=/^\/([a-z0-9_]{1,15})\/?$/i.exec(link.getAttribute('href'));
        if(match)return match[1].toLowerCase();
      }
    }
    function hoverControl(card,owner){
      if(!owner || !card.isConnected || hoverHandle(card)!==owner)return;
      const match=relationship(card,owner);
      if(match)return {bar:card,...match};
    }
    function check(settled=false){
      if(!pending)return;
      if(path!==location.pathname || host.activeAccount()!==pending.account)return stop();
      const next=pending.read();
      if(!next || next.id!==pending.id || next.state==='cancelFollowRequest')return stop();
      if(next.state===pending.state || !pressable(next.button)){
        clearTimeout(pending.settle);
        pending.settle=null;
        return;
      }
      // Ignore transient optimistic flips. Re-read the current element since
      // X may replace it instead of changing data-testid in place.
      if(!settled){
        pending.settle ??= setTimeout(()=>check(true),250);
        return;
      }
      stop();
      layer=play(next.bar,next.button,next.state==='unfollow',next.bar.matches(hoverCardSelector));
    }
    function clicked(event){
      if(!event.isTrusted || path!==location.pathname || window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
      const target=event.target.closest?.(followSelector);
      if(!target || !pressable(target))return;
      const card=target.closest(hoverCardSelector);
      const owner=card?hoverHandle(card):handle;
      const read=card?()=>hoverControl(card,owner):profileControl;
      const before=read();
      if(before?.button!==target)return;
      const account=host.activeAccount();
      if(!account || account.toLowerCase()===owner)return;
      stop();
      layer?.remove();
      const observer=new MutationObserver(()=>check());
      pending={account,id:before.id,state:before.state,read,observer,timeout:setTimeout(stop,30000)};
      observer.observe(before.bar,{childList:true,subtree:true,attributes:true,
        attributeFilter:['data-testid','disabled','aria-disabled']});
    }
    function scan(){
      if(path===location.pathname){
        if(pending)check();
        return;
      }
      resetFeed();
      path=location.pathname;
      const match=/^\/([a-z0-9_]{1,15})(?:\/(?:with_replies|highlights|articles|media|likes|affiliates|subs))?\/?$/i.exec(path);
      handle=match?.[1].toLowerCase();
      document.addEventListener('click',clicked,true);
    }
    return {scan,resetFeed};
  }
  window.XAM.notificationActions={menu,follow,openProfile,claim,profileFollow};
})();
