/* 对齐 XGuru 0.1.45 src/store/visibility/index.js：照搬为基线（chip/面板
 * 状态机/扫描动画/提醒 toast/调度轮询），原版命名空间→XAM；与原版的偏离点
 * 见文件内注，勿整文件覆盖。
 * 偏离（本地降级，Stone 2026-12-24 要求完整移植但不接 原版服务端域名 服务端）：
 *  - 检测不走服务端：check 先在内容侧本地自查（搜索建议 typeahead +
 *    最新搜索 adaptive，判定复用 bridge-core judgeTypeahead/
 *    judgeSearchAdaptive 同口径），再把四项枚举送 background 落盘；
 *    reply/ranking 本地判不了固定 unknown，不假造（见 text.js 注）；
 *  - 每日自动：background status 回 due/nextCheck（本地时区判定），到期
 *    且 X 页开着时本文件自动执行一次自查并落盘，插件提醒走原版 toast；
 *    浏览器关着不跑，下次打开补跑；
 *  - 宿主适配：bar=.xwb-head-actions（原版 .panel-actions 等价行）、
 *    wrap=.xwb-root、T 三参三语、hero 吉祥物本地 SVG、无邮箱身份
 *    （email 恒 ''，同 post-tracking 口径）。 */
(function(root){
  'use strict';
  const xp=root.XAM, panel=xp.visibilityPanel;
  // X 网页端公开 bearer（同 bridge.js 口径，只配合本页登录态 ct0）
  const WEB_BEARER='Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';
  function create(api) {
    const T=(zh,en,ja)=>api.lang()==='en'?en:api.lang()==='ja'?(ja??en):zh;
    const current=()=>api.current();
    // 原版 layer/toast 挂 .wrap 内（吃变量/字体/button 重置）；咱们等价挂
    // .xwb-root 内，挂 shadow 根会丢 --bg/--soft 等变量露出 UA button 框
    // （第二十四轮 A 头部对齐根因）。
    const mount=()=>current().shadow?.querySelector('.xwb-root')||current().shadow;
    const valid=s=>s && s===state && api.valid(s.owner);
    let state,layer,button,timer,toast,stamp,scanTimer;
    const motion=root.matchMedia?.('(prefers-reduced-motion: reduce)');
    // Illustrate the four checks while the local check is pending.
    // Only the report can mark any of them complete.
    function scheduleScan(s) {
      clearTimeout(scanTimer);
      if (!valid(s) || !layer || document.hidden || s.screen!=='report' ||
          s.busy!=='check' || motion?.matches) return;
      scanTimer=setTimeout(()=>{
        if (!valid(s) || !layer || !layer.isConnected) return;
        s.scanStep=(s.scanStep+1)%4;
        panel.updateScan(layer,s.scanStep);
        scheduleScan(s);
      },1450);
    }
    function close() {
      clearTimeout(scanTimer);
      layer?.remove();
      layer=null;
      if (state) {
        state.screen=state.selected=state.draft=state.error=state.failedAction=null;
        button?.focus({preventScroll:true});
      }
    }
    function reset(){
      close();
      toast?.remove();
      button?.remove();
      clearTimeout(timer);
      state=button=toast=null;
      stamp='';
    }
    function chip(s) {
      if (!button || (s && !valid(s))) return;
      const [tone,status]=panel.chip(s?.data?.report||s?.data?.history?.[0],T);
      const label=T('限流检测','Check reach','制限チェック');
      const title=status?label+' · '+status:label;
      if (button.title===title) return;
      button.dataset.tone=tone;
      button.title=title;
      button.setAttribute('aria-label',title);
      button.innerHTML=panel.shield(tone)+'<span>'+panel.esc(label)+'</span>';
      button.lang=api.lang();
    }
    function draw(s) {
      if (!valid(s)) return;
      chip(s);
      if (!s.screen) return;
      const wrap=mount();
      if(!wrap) return;
      if(!layer) {
        layer=document.createElement('section');
        layer.className='vis-sheet';
        layer.tabIndex=-1;
        layer.setAttribute('role','dialog');
        layer.setAttribute('aria-label',T('账号健康','Visibility','アカウントの健康状態'));
        layer.addEventListener('error',e=>{
          if(e.target.matches?.('.v-avatar img')) e.target.remove();
        },true);
        layer.onclick=e=>{
          e.stopPropagation();
          const target=e.target.closest('[data-v]');
          if(target) click(s,target.dataset.v,target);
        };
        layer.onkeydown=e=>{
          if(e.key==='Escape' && !e.isComposing){
            e.preventDefault();
            e.stopPropagation();
            click(s,'back');
          }
        };
        layer.onsubmit=e=>{
          e.preventDefault();
          if(s.busy) return;
          const fields=new FormData(e.target);
          s.draft={time:fields.get('time'),zone:fields.get('zone'),changes:fields.get('freq')==='changes',
            plugin:fields.has('plugin'),mail:fields.has('mail'),enabled:fields.has('enabled')};
          if(!s.draft.enabled && s.data.settings?.handle!==s.owner) return click(s,'back');
          request(s,'settings',s.draft);
        };
      }
      if(layer.parentNode!==wrap) wrap.append(layer);
      layer.setAttribute('aria-label',T('账号健康','Visibility','アカウントの健康状態')); // 切语言后旧 layer 标签同步
      // 宿主 shadow 实为 light DOM 的 .xwb-root div，无 activeElement
      // （原版真 ShadowRoot 才有）：读 document.activeElement 并限本面板内，
      // 否则 keyboardFocus 恒假、键盘打开/重绘焦点恒掉 layer 本体。
      const ae=current().shadow?.activeElement||document.activeElement;
      const keyboardFocus=!!(ae&&wrap.contains?.(ae)&&ae.matches?.(':focus-visible'));
      layer.innerHTML=panel.render(s,T,xp.view?.MASCOT_CLOUD_SVG||'',api.avatar?.());
      if (s.screen==='settings') layer.querySelector('[role=alert]')?.scrollIntoView({block:'nearest'});
      const primary=layer.querySelector('[data-v="check"]:not(:disabled),[data-v="retry-status"]');
      // Keep Escape available without moving a pointer click onto the back button.
      const focusTarget=keyboardFocus ? primary || layer.querySelector('button') : layer;
      focusTarget?.focus?.({preventScroll:true});
      scheduleScan(s);
    }
    function reminder(s,data) {
      if (!data.notice || !button?.isConnected || s.screen || document.hidden) return;
      toast?.remove();
      const el=toast=document.createElement('button');
      el.className='vis-notice';
      el.textContent=xp.visibilityText(T).headline(data.history[0])+' ›';
      el.onclick=()=>{el.remove();open(s.owner);};
      mount()?.append(el);
      setTimeout(()=>el.remove(),8000);
    }
    // 本地自查取数（同 bridge.js doShadowban 口径）：只查本人、会话内推断；
    // 接口失败标 searchUnavailable，判定不下结论。
    async function localCheck(owner) {
      const BC=xp.BridgeCore;
      let ct0='';
      try{ ct0=decodeURIComponent((document.cookie.match(/(?:^|;\s*)ct0=([^;]+)/)||[])[1]||''); }
      catch(e){ ct0=''; } // cookie 畸形转义不打断检测状态机
      const apiGet=async path=>{
        const ctl=new AbortController();
        const to=setTimeout(()=>ctl.abort(),20000);
        try{
          const r=await fetch('https://x.com'+path,{headers:{authorization:WEB_BEARER,
            'x-csrf-token':ct0},signal:ctl.signal});
          if(!r.ok) throw new Error('http_'+r.status);
          return await r.json();
        }finally{ clearTimeout(to); }
      };
      const checks={reply:'unknown',ranking:'unknown'};
      const searchUnavailable={};
      let post;
      const [suggestion,search]=await Promise.allSettled([
        apiGet('/i/api/1.1/search/typeahead.json?q='+encodeURIComponent(owner)+
          '&src=search_box&result_type=users&count=10'),
        apiGet('/i/api/2/search/adaptive.json?q='+encodeURIComponent('from:'+owner)+
          '&tweet_search_mode=live&count=5&query_source=typed_query&pc=1&spelling_corrections=0'),
      ]);
      if(suggestion.status==='fulfilled'&&BC){
        const j=BC.judgeTypeahead(suggestion.value,owner);
        checks.people=j.status==='ok'?'found':j.status==='warn'?'missing':'unknown';
        if(j.code==='unparseable') searchUnavailable.people=true;
      }else{ checks.people='unknown'; searchUnavailable.people=true; }
      if(search.status==='fulfilled'&&BC){
        const j=BC.judgeSearchAdaptive(search.value,owner);
        checks.post=j.status==='ok'?'found':'unknown';
        // 抽查帖只认判定确认的那条原创结果，不在 globalObjects 里乱捡
        // （嵌入的被引用/回复帖曾被误挂为抽查帖）
        if(checks.post==='found'&&/^\d{1,25}$/.test(j.tweetId||'')) post=j.tweetId;
        if(j.code==='unparseable') searchUnavailable.post=true;
      }else{ checks.post='unknown'; searchUnavailable.post=true; }
      return {checks,searchUnavailable,post};
    }
    // 第二十六轮 A：请求在飞时账号探测短暂失联（panelHandle 暂空、
    // paint 早退不 reset）曾让 busy 永不清——回来后检测钮/自动调度
    // 全死到切号。清 busy 并标记，paint 见 valid 恢复后 refresh 续跑。
    function interrupt(s) {
      s.busy=null;
      if (s===state) s.interrupted=true;
    }
    async function request(s,action,fields={}) {
      if (!valid(s) || s.busy) return;
      s.busy=action;
      s.error=s.failedAction=null;
      if (action==='check') s.scanStep=0;
      draw(s);
      let data;
      try {
        const input={action,...fields};
        if(action==='check') Object.assign(input,await localCheck(s.owner));
        if (!valid(s)) return interrupt(s);
        data=await api.send({type:'xam:visibility',owner:s.owner,email:'',lang:api.lang(),input});
      } catch {}
      if (!valid(s)) return interrupt(s);
      s.busy=null;
      s.lastRead=Date.now();
      if(data?.ok) {
        s.data=data;
        if(action==='settings') {
          s.screen=s.screen?'report':null;
          s.draft=null;
        }
        if(action==='status') reminder(s,data);
        if (action==='check') s.selected=null;
      } else {
        s.error=data?.code||'connection';
        s.failedAction=action;
        // 第二十四轮 C：自动检测失败后冷却 15 分钟，防 due 恒真时
        // schedule 立刻重跑形成请求风暴（手动重试不受冷却限制）
        if(action==='check') s.autoCooldownUntil=Date.now()+900000;
        if(s.error==='login_required'||s.error==='account_changed') {
          s.data=s.selected=null;
          if(s.screen) s.screen='report';
        }
      }
      draw(s);
      schedule(s);
      return data;
    }
    function schedule(s){
      clearTimeout(timer);
      if(!valid(s) || document.hidden || !button?.isConnected) return;
      // 本地每日自动：到期即跑（background due 判定），未到期按 nextCheck 醒
      if(s.data?.due && !s.busy && s.screen!=='settings'){
        if(s.autoCooldownUntil>Date.now()){
          timer=setTimeout(()=>refresh(s,true),
            Math.min(3600000,s.autoCooldownUntil-Date.now()));
          return;
        }
        void request(s,'check',{automatic:true}); return;
      } // 设置表单打开时不自动跑，免重绘吞掉未保存输入
      const due=s.data?.nextCheck;
      const delay=due> Date.now()?Math.min(3600000,due-Date.now()+45000):900000;
      timer=setTimeout(()=>refresh(s,true),delay);
    }
    function refresh(s,force=false) {
      if (!valid(s) || document.hidden || !button?.isConnected) return;
      chip(s);
      if (!s.screen && !s.busy && (force||Date.now()-s.lastRead>300000)) {
        void request(s,'status');
      } else schedule(s);
    }
    function click(s,action,el) {
      if (!valid(s)) return reset();
      if(action==='back'){
        if(s.screen==='report' && !s.selected) return close();
        s.screen=s.selected?'records':'report';
        s.draft=s.selected=s.error=s.failedAction=null;
      } else if(s.busy) return;
      else if(action==='retry-status') {
        return request(s,'status');
      } else if(action==='records') s.screen='records';
      else if(action==='row') {
        s.error=s.failedAction=null;
        s.selected=(Array.isArray(s.data?.history)?s.data.history:[])[Number(el.dataset.row)]||null;
        s.screen='report';
      } else if(action==='check') {
        s.selected=null;
        return request(s,'check');
      } else if(action==='settings'||action==='auto'){
        if(s.data?.tier!=='pro') {
          return api.membership.open(()=>valid(s) && !!layer?.isConnected);
        }
        s.error=s.failedAction=null;
        // The invitation prepares the form. Only submitting it changes the schedule.
        s.draft=action==='auto'?{enabled:true}:null;
        s.screen='settings';
      }
      draw(s);
    }
    function open(owner) {
      const s=state;
      if(!valid(s)||s.owner!==owner||!button?.isConnected) return false;
      toast?.remove();
      s.screen='report';
      s.selected=null;
      draw(s);
      const expired=Math.floor(s.lastRead/86400000)!==Math.floor(Date.now()/86400000);
      if(!s.busy && (!s.data || expired || Date.now()-s.lastRead>60000)) void request(s,'status');
      return true;
    }
    xp.visibility={open,status:owner=>valid(state)&&state.owner===owner&&!state.screen?
      request(state,'status'):valid(state)&&state.owner===owner?state.data:null};
    function paint() {
      const {handle,shadow,ui,acct}=current();
      const owner=handle?.toLowerCase();
      const bar=shadow?.querySelector('.xwb-head-actions');
      if(!bar||!owner||ui.showPro||ui.showSettings||ui.collapsed||(ui.tab&&ui.tab!=='me')){
        // 非 Pro 点提醒设置开会员页/切页签/收起时 sheet 必须让位，
        // 否则绝对定位盖住会员页（嵌入态卡片还被 :has 隐藏）。
        if(layer) close();
        return;
      }
      // X may briefly remove its account switcher while refreshing navigation.
      // Reserve the column, but never display results or fetch until verified.
      if(state && !valid(state)) reset();
      if(!state && api.valid(owner)) state={owner,lastRead:0};
      const s=state;
      const cssText=panel.css+(xp.proUi?.css||''); // 原版 xp.styles 含 pro/ui.js 徽章样式
      const styleEl=shadow.querySelector('style[data-visibility]');
      if (!styleEl) {
        const style=document.createElement('style');
        style.dataset.visibility='';
        style.textContent=cssText;
        shadow.append(style);
      } else if (styleEl.textContent!==cssText) styleEl.textContent=cssText; // proUi 后到/整壳重建后徽章样式补齐
      if (!button) {
        button=document.createElement('button');
        button.type='button';
        button.className='vis-chip';
        button.dataset.act='visibility-open';
        button.onclick=e=>{e.stopPropagation();open(state?.owner);};
      }
      const anchor=bar.querySelector('#xwbReply') || bar.firstChild;
      if (button.parentNode!==bar || button.nextSibling!==anchor) bar.insertBefore(button,anchor);
      button.disabled=!s;
      chip(s);
      if(!s) return;
      const name=(acct?.displayName?.trim() || '').replace(/^@+/, '');
      const displayName=name || T('我的账号','My account','マイアカウント');
      if(s.name!==displayName){
        s.name=displayName;
        if(s.screen==='report') draw(s);
      }
      if(layer && !layer.isConnected) (shadow.querySelector('.xwb-root')||shadow).append(layer);
      // r27b：中断恢复——报告/记录页 refresh 只 schedule 不重拉，扫描态 UI 卡死；重绘+status 重拉，设置页保 draft 走 refresh
      if(s.interrupted && valid(s)){ s.interrupted=false;
        if(s.screen && s.screen!=='settings'){ draw(s); void request(s,'status'); } else refresh(s,true); }
      if(stamp!==s.owner+api.lang()){
        const langSwitched=!!stamp&&stamp.startsWith(s.owner);
        stamp=s.owner+api.lang();
        refresh(s);
        if(langSwitched&&s.screen&&layer) draw(s); // 整壳重建后 layer 内容仍旧语言，立即重绘
      }
    }
    document.addEventListener('visibilitychange',()=>{
      scheduleScan(state);
      refresh(state);
    });
    motion?.addEventListener?.('change',()=>scheduleScan(state));
    return {paint,accountChanged:reset,hide:reset,showing:()=>!!layer,posted(){},
      settingsChanged(prev,next){if(prev?.proEmail!==next?.proEmail||prev?.proActive!==next?.proActive) reset();}};
  }
  (xp.panelTools ||= []).push(create);
})(globalThis);
