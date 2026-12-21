/* 对齐 XGuru 0.1.30 src/pro/post-tracking/panel.js：照搬为基线，命名空间 XP→XAM、品牌换 X助手、消息/缓存键 xam 前缀；与原版的偏离点见文件内注，勿整文件覆盖。 */
// Private secondary data tab. The overview remains mounted so it keeps its state.
(function(root) {
  'use strict';
  const xp=root.XAM ||= {};
  const css=`
  .pt-nav,.pt-filters,.pt-header,.pt-stat,.pt-actions{display:flex;align-items:center;gap:8px}
  .pt-nav{flex:none;margin:5px 14px;gap:18px}
  .pt-nav button{position:relative;font-weight:650;color:var(--mute);background:transparent;padding:7px 2px 9px}
  .pt-nav button[aria-selected=true]{color:var(--blue)}
  .pt-nav button[aria-selected=true]:after{content:"";position:absolute;bottom:0;left:0;right:0;height:3px;border-radius:4px;background:currentColor}
  .pt-nav span{font-size:11px;margin-left:5px;font-variant-numeric:tabular-nums}
  .pt-filters button[aria-pressed=true]{color:var(--blue);background:#1d9bf01c}
  .pt-open>:not(.pt-list){display:none}
  .pt-list{padding:0 13px 12px;overflow:auto;overscroll-behavior:contain;color:var(--fg);font-variant-numeric:tabular-nums}
  .pt-filters{background:var(--bg);position:sticky;top:0;padding:6px 0 9px;gap:3px;z-index:1}
  .pt-filters button{padding:4px 9px;border-radius:15px;font-size:12px;color:var(--mute);font-weight:600}
  .pt-filters [data-load]{display:inline-flex;align-items:center;gap:4px;margin-left:auto}
  .pt-filters [data-load] svg{width:14px;height:14px}
  .pt-list[aria-busy=true] .pt-filters [data-load]{color:var(--blue);cursor:wait}
  @media(prefers-reduced-motion:no-preference){
    .pt-list[aria-busy=true] .pt-filters [data-load] svg{animation:pt-refresh 1s linear infinite}
    @keyframes pt-refresh{to{transform:rotate(360deg)}}
  }
  .pt-actions button{margin-left:auto}
  .pt-filters button:hover,.pt-nav button:hover{color:var(--blue)}
  .pt-post{background:var(--soft);border:1px solid var(--line);border-radius:12px;padding:11px 12px;margin-bottom:9px}
  .pt-header{color:var(--mute);font-size:12px;margin-bottom:7px}
  .pt-header b{flex:none;font-weight:600;background:#1d9bf01a;color:var(--blue);border-radius:5px;padding:1px 6px}
  .pt-header b.pt-kind-article{color:#8e69de;background:#9164ef1c}
  .pt-header .cp-author-wrap{max-width:none;gap:5px}
  .pt-header .cp-ava{width:22px;height:22px}
  .pt-header .cp-author{min-width:0;font-size:13px;font-weight:700}
  .pt-header .desk-handle{flex:none;max-width:65%;font-size:12px}
  .pt-summary{display:flex;gap:10px;align-items:center;margin-bottom:10px}
  .pt-list .sk{--sk-base:#dbe3e8;--sk-shine:#eef2f5}
  .wrap.dark .pt-list .sk{--sk-base:#353b43;--sk-shine:#474f59}
  .pt-header .sk-dot{width:22px;height:22px}
  .pt-summary .skel-lines{gap:9px}
  .pt-cover-skel{flex:none;width:84px;height:56px}
  .pt-loading .pt-filters{height:40px;gap:12px}
  .pt-loading .pt-filters .sk:last-child{margin-left:auto}
  .pt-loading .sk-pill{width:48px}
  @media(prefers-reduced-motion:reduce){.pt-list .sk{animation:none}}
  .pt-title{flex:1;min-width:0;color:var(--fg);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;text-wrap:balance;font-size:14px;font-weight:650}
  .pt-stat{color:var(--mute);font-size:12px;flex-wrap:wrap;gap:3px}
  .pt-stat strong{color:var(--fg);font-weight:600;margin-left:auto;overflow-wrap:anywhere}
  .pt-stat .pt-met{color:var(--ok)}
  .pt-progress{background:var(--line);height:4px;border-radius:4px;overflow:hidden;margin:4px 0 8px}
  .pt-progress i{display:block;background:var(--blue);height:100%;border-radius:4px}
  .pt-progress i.pt-met{background:var(--ok)}
  .pt-actions{margin-top:11px;font-size:12px}
  .pt-actions button,.pt-message button{border-radius:18px;font-weight:650;border:1px solid var(--line);padding:4px 12px;background:var(--bg)}
  .pt-actions button:hover,.pt-message button:hover{color:var(--blue);border-color:var(--blue)}
  .pt-message{display:flex;flex-direction:column;align-items:center;gap:10px;padding:20px 8px;text-align:center;color:var(--mute)}
  .pt-message button{margin-top:4px;color:var(--blue)}
  .pt-message>.peek-spirit{position:static;flex:none;width:54px;height:46px}
  `;
  const authorSkeleton='<span class="sk sk-dot"></span><span class="sk sk-l1 w50"></span>';
  const summarySkeleton='<div class="skel-lines"><span class="sk sk-l1"></span><span class="sk sk-l1 w60"></span></div><span class="sk pt-cover-skel"></span>';
  function previewAuthor({authorHandle,authorName,authorAvatar}) {
    const allowed=/^https:\/\/(?:pbs\.twimg\.com\/profile_images|(?:abs|pbs)\.twimg\.com\/sticky\/default_profile_images)\//i;
    return {authorHandle,authorName,authorAvatar:allowed.test(authorAvatar)?authorAvatar:''};
  }
  function previewPost(post) {
    return {author:previewAuthor(post),title:(post.articleTitle||post.articlePreview||post.text||'').slice(0,140),
      kind:post.isArticle?'article':'post',isQuote:!!(post.quotedStatusId || post.isQuote),createdAt:post.createdAt,
      media:xp.trackingMedia.select(post)};
  }
  function create(api) {
    const {L,esc}=xp.view;
    let controller, identity='', selected=false, filter='all', total=0;
    let rows=[], previews=new Map(), status='', serial=0, nav, list, loader, scroll=0;
    function currentKey() {
      const {settings}=api.current();
      return [api.detected(),settings?.proEmail || '',api.membership.active()].join('/');
    }
    function remember(post) {
      previews.set(post.id,previewPost(post));
    }
    function kindOf(row) {return previews.get(row.id)?.kind || row.kind}
    function card(row) {
      const info=previews.get(row.id);
      const kind=kindOf(row);
      const label=kind==='article'?L('文章','Article'):kind==='post'?L('帖子','Post'):L('内容','Item');
      const url='https://x.com/i/web/status/'+row.id;
      const loading=info===undefined;
      const title=info?.title || (info?L('查看原帖','View post'):L('暂时读不到原文','Preview unavailable'));
      const author=loading?authorSkeleton:info?xp.view.renderPostAuthor(info.author):'';
      const summary=loading?summarySkeleton:
        `<a class="pt-title" target="_blank" rel="noopener noreferrer" href="${url}">${esc(title)}</a>`;
      const labels=controller.labels();
      const metrics=xp.trackingDialog.fields.filter(k=>row.targets[k]).map(k=>{
        const done=row.done.includes(k);
        const n=row.values[k], target=row.targets[k];
        const percent=done?100:Math.min(100,Math.floor((n||0)*100/target));
        return `<div class="pt-stat">${labels[k]}<strong>${n==null?'—':n.toLocaleString('en-US')} / ${target.toLocaleString('en-US')}</strong>
          ${done?'<b class="pt-met">'+L('已达标','Met')+'</b>':''}</div>
          <div class="pt-progress" aria-hidden="true"><i class="${done?'pt-met':''}" style="width:${percent}%"></i></div>`;
      }).join('');
      return `<div class="pt-post" data-id="${row.id}">
        <div class="pt-header"><b class="pt-kind-${kind||'unknown'}">${label}</b>${author}</div>
        <div class="pt-summary"${loading?' role="status" aria-busy="true" aria-label="'+L('正在加载原文','Loading preview')+'"':''}>${summary}</div>
        ${metrics}
        ${row.mailLimited?'<small>'+L('上次达标时邮件额度已用完，未发送邮件','Last alert skipped because the email limit was reached')+'</small>':''}
        ${row.mailFailed?'<small>'+L('上次邮件未能送达。','Last email failed.')+'</small>':''}
        <div class="pt-actions"><a target="_blank" rel="noopener noreferrer" href="${url}">${L('查看原文 ↗','View on X ↗')}</a>
        <button type="button" data-manage="${row.id}">${L('追踪设置','Tracking settings')}</button></div></div>`;
    }
    function content() {
      if(status==='loading') return `<div class="pt-loading" role="status" aria-busy="true" aria-label="${L('正在读取追踪数据','Loading tracked posts')}">
        <div class="pt-filters">${'<span class="sk sk-pill"></span>'.repeat(4)}</div>
        <div class="pt-post">
          <div class="pt-header"><span class="sk sk-pill"></span>${authorSkeleton}</div>
          <div class="pt-summary">${summarySkeleton}</div>
          <div class="skel-row"><span class="sk sk-l2 w50"></span><span class="sk sk-l2 w50"></span></div>
          <div class="pt-progress"></div>
          <div class="skel-row"><span class="sk sk-pill"></span><span class="sk sk-pill"></span></div>
        </div></div>`;
      const stale=status==='connection' && rows.length>0;
      if(!stale && (status || !rows.length)) {
        const inactive=['membership','subscription_inactive','invalid_token','device_revoked','device_limit_reached'].includes(status);
        const login=['login_required','different_account'].includes(status);
        const {settings,ui}=api.current();
        const restore=inactive && !settings?.proEmail && ui?.proAvailable;
        const action=status==='reloaded'?L('刷新 X 页面','Reload X'):
          restore?L('登录恢复权益','Sign in to restore'):
          inactive?L('查看 Pro 权益','View Pro'):login?L('登录X助手','Sign in to X Helper'):L('重试','Retry');
        const message=!status?L('还没有追踪内容。打开帖子或文章，从「X助手帮我」中选择「追踪帖子」。','No goals yet. Open X Helper Assistant on a post or article and choose Track post.'):
          controller.describe(restore?'login_required':inactive?'membership':status);
        return `<div class="pt-message" role="status">${xp.view.renderPeekSpirit('week')}<span>${esc(message)}</span>
          <button type="button" ${restore?'data-act="account-start"':'data-load'}>${status?action:L('刷新','Refresh')}</button></div>`;
      }
      const filters=[['all',L('全部','All')],['post',L('帖子','Posts')],['article',L('文章','Articles')]]
        .map(([k,label])=>`<button type="button" data-kind="${k}" aria-pressed="${filter===k}">${label}</button>`).join('');
      const cards=rows.filter(r=>filter==='all'||filter===kindOf(r)).map(card).join('');
      const hint=stale?`<div role="status" class="pt-message">${L('暂时无法更新，显示上次数据。','Unable to refresh. Showing previous data.')}</div>`:'';
      return `<div class="pt-filters">${filters}<button type="button" data-load title="${L('刷新追踪数据','Refresh tracking data')}">${xp.view.ICONS.sync}${stale?L('重试','Retry'):L('刷新','Refresh')}</button></div>`+hint+
        (cards||`<div class="pt-message">${filter==='article'?L('还没有追踪文章','No tracked articles'):L('还没有追踪帖子','No tracked posts')}</div>`);
    }
    function render() {
      if(!nav?.isConnected) return;
      const counter=total?`<span>${total}</span>`:'';
      const header=`<button role="tab" data-overview aria-selected="${!selected}">${L('概览','Overview')}</button>
        <button role="tab" data-tracked aria-selected="${selected}">${L('追踪数据','Tracking')}${counter}</button>`;
      if(nav._header!==header) {nav.innerHTML=header;nav._header=header}
      if(list.parentElement) list.parentElement.classList.toggle('pt-open',selected);
      list.hidden=!selected;
      const next=selected?content():'';
      if(next!==list._content) {
        const top=list.scrollTop || scroll;
        list.innerHTML=next;
        list._content=next;
        for(const node of list.querySelectorAll('.pt-post[data-id]')) {
          const {id}=node.dataset;
          xp.trackingMedia.mount(node.querySelector('.pt-summary'),previews.get(id)?.media,id);
        }
        if(rows.length) list.scrollTop=top;
      }
    }
    function hide() {
      api.current().shadow?.querySelector('.pt-player[open]')?.close();
      serial++;
      loader=null;
      rows=[];
      status='';
      if(list) {scroll=list.scrollTop;list.textContent='';list._content=null;list.removeAttribute('aria-busy')}
    }
    function reset(reason) {
      hide();
      status=reason || '';
      previews.clear();
      total=scroll=0;
      filter='all';
      identity=currentKey();
      render();
    }
    async function load(interactive=false,background=false) {
      if(!list?.isConnected || !selected || !controller || document.hidden || loader) return;
      const key=currentKey();
      const token=++serial;
      loader=token;
      const valid=()=>token===serial && currentKey()===key && selected && !document.hidden;
      if(!rows.length) {status='loading';render()}
      else if(interactive) list.setAttribute('aria-busy','true');
      try {
        const result=await controller.list(interactive);
        if(!valid()) return;
        rows=result.rows.slice().reverse();
        total=rows.length;
        status='';
        const ids=new Set(rows.map(row=>row.id));
        for(const id of previews.keys()) if(!ids.has(id)) previews.delete(id);
        render();
        // Titles and authors stay in this signed-in page, never in the ledger.
        // Serialize missing previews, including records created before kind existed.
        for(const row of rows) {
          if(!valid()) break;
          if(previews.has(row.id) && (background || previews.get(row.id))) continue;
          const node=list.querySelector('[data-id="'+row.id+'"]');
          if(row.kind && (!node || node.getBoundingClientRect().top>list.getBoundingClientRect().bottom+180)) continue;
          let post;
          try {post=await result.preview(row.id)} catch {}
          if(!valid()) break;
          if(post) remember(post);
          else previews.set(row.id,null);
          render();
        }
      } catch(error) {
        if(!valid()) return;
        api.current().shadow?.querySelector('.pt-player[open]')?.close();
        status=error.code==='cancelled'?'membership':error.code||'connection';
        // Only retain a snapshot from this visible, still-authorized scope.
        if(status!=='connection' || !api.membership.active()) {
          rows=[];
          total=0;
          previews.clear();
        }
        render();
      } finally {
        if(token===loader) {
          loader=null;
          list?.removeAttribute('aria-busy');
          if(valid()) hydrate();
        }
      }
    }
    function click(ev) {
      if(!ev.isTrusted) return;
      const button=ev.target.closest('button');
      if(!button || button.dataset.act==='account-start') return;
      ev.stopPropagation();
      const data=button.dataset;
      if('tracked' in data || 'overview' in data) {
        const next='tracked' in data;
        if(next===selected) return;
        selected=next;
        if(!selected) hide();
        render();
        if(selected) load();
      } else if('kind' in data) {
        filter=data.kind;
        list.scrollTop=scroll=0;
        render();
        hydrate();
      } else if('manage' in data) {
        if(identity!==currentKey()) return reset();
        const row=rows.find(r=>r.id===data.manage);
        if(!row) return;
        const info=previews.get(row.id);
        controller.open(row.id,true,null,{row,post:{id:row.id,isArticle:kindOf(row)==='article',
          isQuote:info?.isQuote,createdAt:info?.createdAt,authorHandle:info?.author.authorHandle,
          text:info?.title,previewMedia:info?.media}});
      }
      else if('load' in data) {
        if(status==='reloaded') root.location.reload();
        else load(true);
      }
    }
    function hydrate() {
      if(loader || status || !rows.some(row=>{
        if(previews.has(row.id)) return false;
        const node=list.querySelector('[data-id="'+row.id+'"]');
        return node && node.getBoundingClientRect().top<list.getBoundingClientRect().bottom+180;
      })) return;
      load(false,true);
    }
    function paint() {
      const {shadow}=api.current();
      const switched=identity!==currentKey();
      if(switched) reset();
      const body=shadow?.querySelector('.panel-tabs [data-v="me"].on') && shadow.querySelector('.card>.body-wrap');
      if(!body) {
        if(nav) hide();
        nav=list=null;
        return;
      }
      if(!nav || nav.parentElement!==body.parentElement) {
        nav=document.createElement('div');
        nav.className='pt-nav';
        nav.setAttribute('role','tablist');
        list=document.createElement('div');
        list.className='pt-list';
        list.setAttribute('role','tabpanel');
        nav.onclick=list.onclick=click;
        list.onscroll=()=>{scroll=list.scrollTop;hydrate()};
        body.before(nav);
        body.appendChild(list);
      }
      if(!list.isConnected) body.appendChild(list); // round5：宿主 render 重写 body 会摘掉 list，paint 时挂回
      if(selected && !status && !rows.length && !loader && (switched || !list._content)) load();
      render();
    }
    function changed(id,result,post,created,anchor) {
      if(identity!==currentKey()) reset();
      serial++;
      loader=null;
      list?.removeAttribute('aria-busy');
      if(post) remember(post);
      else previews.delete(id);
      rows=rows.filter(r=>r.id!==id);
      if(result.row) rows.unshift(result.row);
      total=result.total ?? rows.length;
      status='';
      render();
      if(selected) load(false,true);
      if(!created || document.hidden) return;
      const key=currentKey();
      root.requestAnimationFrame(()=>{
        if(key!==currentKey() || document.hidden) return;
        const {shadow}=api.current();
        const target=shadow?.querySelector('.pt-nav [data-tracked]') ||
          shadow?.querySelector('.panel-tabs [data-v="me"], .mini, .pill');
        const from=anchor?.getBoundingClientRect(), to=target?.getBoundingClientRect();
        const visible=r=>r?.width && r.height && r.bottom>0 && r.top<innerHeight && r.left<innerWidth && r.right>0;
        if(!visible(from) || !visible(to) || innerWidth<440) return;
        controller.fly(from,to,{duration:850});
      });
    }
    const panel={connect:c=>{controller=c},previewPost,changed,paint,hide,reset,refresh:()=>load(false,true),posted(){},showing:()=>false};
    xp.trackingPanel=panel;
    return panel;
  }
  if(typeof module!=='undefined' && module.exports) module.exports={create,previewAuthor};
  else {
    xp.styles+=xp.trackingMedia.css+css;
    (xp.panelTools ||= []).push(create);
  }
})(globalThis);
