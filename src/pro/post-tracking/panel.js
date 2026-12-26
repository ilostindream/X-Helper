/* 对齐 XGuru 0.1.30 src/pro/post-tracking/panel.js：照搬为基线，命名空间 XP→XAM、品牌换 X助手、消息/缓存键 xam 前缀；与原版的偏离点见文件内注，勿整文件覆盖。 */
// Private secondary data tab. The overview remains mounted so it keeps its state.
(function(root) {
  'use strict';
  const xp=root.XAM ||= {};
  const capG = (s, n) => { const T = (typeof window !== 'undefined' ? window : globalThis).XAM && (typeof window !== 'undefined' ? window : globalThis).XAM.Text; if (T && T.capGraphemes) return T.capGraphemes(s, n); const str = String(s == null ? '' : s); return str.length <= n ? str : [...str].slice(0, n).join(''); }; // 第十六轮 A：封顶按字素簇，slice 劈 emoji/ZWJ 留 � // 偏离原版：封顶口径
  const css=`
  .pt-nav,.pt-filters,.pt-header,.pt-stat,.pt-actions{display:flex;align-items:center;gap:8px}
  .pt-nav{flex:none;margin:5px 14px;gap:18px}
  .pt-nav button{position:relative;font-weight:650;color:var(--mute);background:transparent;padding:7px 2px 9px}
  .pt-nav button[aria-selected=true]{color:var(--blue)}
  .pt-nav button[aria-selected=true]:after{content:"";position:absolute;bottom:0;left:0;right:0;height:3px;border-radius:4px;background:currentColor}
  .pt-nav span{font-size:11px;margin-left:5px;font-variant-numeric:tabular-nums}
  .pt-filters button[aria-pressed=true]{color:var(--blue);background:#1d9bf01c}
  .pt-open>:not(.pt-list){display:none}
  .pt-list{padding:0 3px 12px 13px;overflow:auto;scrollbar-gutter:stable;overscroll-behavior:contain;color:var(--fg);font-variant-numeric:tabular-nums}
  .pt-filters{background:var(--bg);position:sticky;top:0;padding:6px 0 9px;gap:3px;z-index:1}
  .pt-filters button[data-kind]{padding:4px 9px;border-radius:15px;font-size:12px;color:var(--mute);font-weight:600}
  .pt-filters [data-load]{margin-left:auto}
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
  .pt-copy{min-width:0;flex:1}
  .pt-title{color:var(--fg);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;text-wrap:balance;font-size:14px;font-weight:650}
  .pt-counts{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px 8px;max-width:216px;
    margin-top:4px;color:var(--mute);font-size:11px;line-height:16px;font-weight:500}
  .pt-counts span{display:inline-flex;align-items:center;gap:3px;white-space:nowrap}
  .pt-counts svg{width:14px;height:14px;flex:none}
  .pt-stat{color:var(--mute);font-size:12px;flex-wrap:wrap;row-gap:3px}
  .pt-stat strong{color:var(--fg);font-weight:600;overflow-wrap:anywhere}
  .pt-stat .pt-met{color:var(--ok);margin-left:auto;white-space:nowrap}
  .pt-progress{background:var(--line);height:4px;border-radius:4px;overflow:hidden;margin:4px 0 8px}
  .pt-progress i{display:block;background:var(--blue);height:100%;border-radius:4px}
  .pt-progress i.pt-met{background:var(--ok)}
  .pt-trend{color:var(--blue);cursor:crosshair;margin:3px 0 10px;border-radius:4px}
  .pt-trend.pt-met{color:var(--ok)}
  .pt-trend:focus-visible{outline:2px solid currentColor;outline-offset:2px}
  .pt-trend svg{width:100%;height:36px;display:block}
  .pt-axis{display:flex;align-items:center;justify-content:space-between;gap:4px;margin-top:6px;font-size:11px;line-height:16px}
  .pt-axis span{color:var(--mute)}
  .pt-axis b{font-weight:600}
  .pt-trend[data-inspecting] .pt-axis b{color:var(--fg)}
  .pt-waiting{font-size:11px;color:var(--mute)}
  .pt-actions{margin-top:11px;font-size:12px}
  .pt-actions button,.pt-message button:not(.ins-refresh){border-radius:18px;font-weight:650;border:1px solid var(--line);padding:4px 12px;background:var(--bg)}
  .pt-actions button:hover,.pt-message button:hover{color:var(--blue);border-color:var(--blue)}
  .pt-message{display:flex;flex-direction:column;align-items:center;gap:10px;padding:20px 8px;text-align:center;color:var(--mute)}
  .pt-message button:not(.ins-refresh){margin-top:4px;color:var(--blue)}
  .pt-message>.peek-spirit{position:static;flex:none;width:54px;height:46px}
  `;
  const authorSkeleton='<span class="sk sk-dot"></span><span class="sk sk-l1 w50"></span>';
  const titleSkeleton='<div class="skel-lines"><span class="sk sk-l1"></span><span class="sk sk-l1 w60"></span></div>';
  const coverSkeleton='<span class="sk pt-cover-skel"></span>';
  // 0.1.45 panel.js renderCounts/renderTrend/bindTrends 照搬（本地趋势历史+四计数行）
  const glyph=path=>`<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
  const reply=glyph('M8 1.75c3.75 0 6.25 2.4 6.25 5.6S11.75 13 8 13c-.7 0-1.4-.1-2-.27L2 14l1.1-3.15a5.3 5.3 0 0 1-1.35-3.5c0-3.2 2.5-5.6 6.25-5.6Z');
  const repost=glyph('M1 5.5 3.5 3 6 5.5M3.5 3v7a2 2 0 0 0 2 2H8m7-1.5L12.5 13 10 10.5M12.5 13V6a2 2 0 0 0-2-2H8');
  const bookmark=glyph('M4.5 1.75h7a1 1 0 0 1 1 1v11.5L8 11l-4.5 3.25V2.75a1 1 0 0 1 1-1Z');
  const exact=n=>Number.isSafeInteger(n)?n.toLocaleString('en-US'):'—';
  function renderCounts(values,preview,labels) {
    const {L,ICONS,fmtCount}=xp.view;
    const counts=[['views',ICONS.tabMe],['replies',reply],['retweets',repost],['bookmarks',bookmark]];
    return '<div class="pt-counts">'+counts.map(([key,icon])=>{
      const n=values[key] ?? preview?.[key];
      const label=(key==='bookmarks'?L('收藏数','Bookmarks'):labels[key])+' '+exact(n);
      return `<span role="img" aria-label="${label}" title="${label}">${icon}${fmtCount(n)}</span>`;
    }).join('')+'</div>';
  }
  function trendPoints(row,key) {
    const points=[];
    // 第二十轮 A：畸形 history（对象/数字）此前 for-of 抛错拖垮整个追踪列表
    for(const sample of Array.isArray(row?.history) ? row.history : []) {
      if(!Number.isSafeInteger(sample?.at) || sample.at>8640000000000000 || sample.at<=(points.at(-1)?.at ?? 0) ||
          !Number.isSafeInteger(sample[key]) || sample[key]<0) continue;
      points.push({at:sample.at,value:sample[key]});
    }
    if(points.length<2) return [];
    const start=points[0].at, duration=points.at(-1).at-start;
    const values=points.map(p=>p.value);
    const low=Math.min(...values),high=Math.max(...values);
    for(const p of points) {
      p.x=3+274*(p.at-start)/duration;
      p.y=high===low?18:31-26*(p.value-low)/(high-low);
    }
    return points;
  }
  function trendTime(at,date,seconds=false) {
    const d=xp.tz.partsInTz(at,xp.view.getTimezone());
    return (date?d.month+'/'+d.day+' ':'')+(seconds?d.full.slice(-8):d.hm);
  }
  function pointText(p) {return trendTime(p.at,true,true)+' · '+exact(p.value)}
  function renderTrend(row,key,label) {
    const points=trendPoints(row,key);
    if(!points.length) return '';
    const {L,cubicSmoothPath}=xp.view;
    const first=points[0],last=points.at(-1);
    const day=at=>xp.tz.dayKey(at,xp.view.getTimezone());
    const date=day(first.at)!==day(last.at) || day(last.at)!==day(Date.now());
    const seconds=last.at-first.at<60000;
    const range=trendTime(first.at,date,seconds)+' ～ '+trendTime(last.at,date,seconds);
    const delta=last.value-first.value;
    const change=delta===0?L('持平','No change'):(delta>0?'+':'')+exact(delta);
    const line=cubicSmoothPath(points);
    const id='pt-wave-'+row.id+'-'+key;
    return `<div class="pt-trend${row.done?.includes(key)?' pt-met':''}" data-series="${key}" role="slider" tabindex="0"
      aria-label="${label} ${range} ${change}" aria-valuemin="1" aria-valuemax="${points.length}" aria-valuenow="${points.length}" aria-valuetext="${pointText(last)}">
      <svg viewBox="0 0 280 36" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="${id}" x2="0" y2="1">
          <stop stop-color="currentColor" stop-opacity=".25"/><stop offset="1" stop-color="currentColor" stop-opacity=".02"/>
        </linearGradient></defs>
        <path fill="url(#${id})" d="${line} L277,36 H3 Z"/>
        <path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" vector-effect="non-scaling-stroke" d="${line}"/>
        <path class="pt-marker" stroke="currentColor" stroke-dasharray="2 2" opacity=".7"/>
        <circle cx="277" cy="${last.y}" r="3" fill="currentColor"/>
      </svg>
      <div class="pt-axis"><span>${range}</span><b>${change}</b></div>
    </div>`;
  }
  function bindTrend(el,points,inspectAt) {
    const time=el.querySelector('span'),count=el.querySelector('b');
    const range=time.textContent,change=count.textContent;
    const dot=el.querySelector('circle'),marker=el.querySelector('.pt-marker');
    let index=points.length-1;
    el.onpointermove=event=>{
      const box=el.getBoundingClientRect();
      const x=(event.clientX-box.left)*280/box.width;
      const i=points.reduce((best,p,j)=>Math.abs(p.x-x)<Math.abs(points[best].x-x)?j:best,0);
      if(i!==index || !el.hasAttribute('data-inspecting')) inspectAt(points[i].at);
    };
    el.onpointerleave=el.onblur=()=>inspectAt(null);
    el.onkeydown=event=>{
      const next={ArrowLeft:index-1,ArrowRight:index+1,ArrowDown:index-1,ArrowUp:index+1,Home:0,End:points.length-1};
      if(!Object.hasOwn(next,event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      inspectAt(points[Math.max(0,Math.min(points.length-1,next[event.key]))].at);
    };
    return at=>{
      // A partially reported sample must never borrow a nearby count.
      const i=points.findIndex(p=>p.at===at);
      index=i<0?points.length-1:i;
      const p=points[index];
      el.toggleAttribute('data-inspecting',at!=null);
      el.setAttribute('aria-valuenow',index+1);
      el.setAttribute('aria-valuetext',at!=null && i<0?trendTime(at,true,true)+' · —':pointText(p));
      time.textContent=at!=null?trendTime(at,true,true):range;
      count.textContent=at==null?change:exact(points[i]?.value);
      dot.setAttribute('cx',p.x);
      dot.setAttribute('cy',p.y);
      dot.setAttribute('opacity',at!=null && i<0?'0':'1');
      marker.setAttribute('d',i>=0?'M'+p.x+',0 V36':'');
    };
  }
  function bindTrends(node,row) {
    const inspectAt=at=>charts.forEach(draw=>draw(at));
    const charts=Array.from(node.querySelectorAll('.pt-trend'),el=>
      bindTrend(el,trendPoints(row,el.dataset.series),inspectAt));
  }
  function previewAuthor({authorHandle,authorName,authorAvatar}) {
    const allowed=/^https:\/\/(?:pbs\.twimg\.com\/profile_images|(?:abs|pbs)\.twimg\.com\/sticky\/default_profile_images)\//i;
    return {authorHandle,authorName,authorAvatar:allowed.test(authorAvatar)?authorAvatar:''};
  }
  function previewPost(post) {
    return {author:previewAuthor(post),title:capG(post.articleTitle||post.articlePreview||post.text||'',140),
      kind:post.isArticle?'article':'post',isQuote:!!(post.quotedStatusId || post.isQuote),createdAt:post.createdAt,
      counts:post.observedCounts,media:xp.trackingMedia.select(post)};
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
      const headline=loading?titleSkeleton:
        `<a class="pt-title" target="_blank" rel="noopener noreferrer" href="${url}">${esc(title)}</a>`;
      const labels=controller.labels();
      let waiting=false;
      const metrics=xp.trackingDialog.fields.filter(k=>row.targets[k]).map(k=>{
        const done=row.done.includes(k);
        const n=row.values[k], target=row.targets[k];
        const percent=done?100:Math.min(100,Math.floor((n||0)*100/target));
        const trend=renderTrend(row,k,labels[k]);
        if(!trend && !done) waiting=true;
        const chart=trend || `<div class="pt-progress" aria-hidden="true"><i class="${done?'pt-met':''}" style="width:${percent}%"></i></div>`;
        return `<div class="pt-stat">${labels[k]}<strong>${exact(n)} / ${exact(target)}</strong>
          ${done?'<b class="pt-met">'+L('已达标','Met')+'</b>':''}</div>${chart}`;
      }).join('');
      return `<div class="pt-post" data-id="${row.id}">
        <div class="pt-header"><b class="pt-kind-${kind||'unknown'}">${label}</b>${author}</div>
        <div class="pt-summary"${loading?' role="status" aria-busy="true" aria-label="'+L('正在加载原文','Loading preview')+'"':''}>
          ${loading?xp.view.MASCOT_MINI_SVG:''}<div class="pt-copy">${headline}${renderCounts(row.values,info?.counts,labels)}</div>${loading?coverSkeleton:''}
        </div>
        ${metrics}
        ${waiting?'<div class="pt-waiting">'+L('本机记录两次后显示趋势','Trends appear after two readings on this device')+'</div>':''}
        ${row.mailLimited?'<small>'+L('上次达标时邮件额度已用完，未发送邮件','Last alert skipped because the email limit was reached')+'</small>':''}
        ${row.mailFailed?'<small>'+L('上次邮件未能送达','Last email failed')+'</small>':''}
        <div class="pt-actions"><a target="_blank" rel="noopener noreferrer" href="${url}">${L('查看原文 ↗','View on X ↗')}</a>
        <button type="button" data-manage="${row.id}">${L('追踪设置','Tracking settings')}</button></div></div>`;
    }
    function content() {
      if(status==='loading') return `<div class="pt-loading" role="status" aria-busy="true" aria-label="${L('正在读取追踪数据','Loading tracked posts')}">
        ${xp.view.MASCOT_MINI_SVG}
        <div class="pt-filters">${'<span class="sk sk-pill"></span>'.repeat(4)}</div>
        <div class="pt-post">
          <div class="pt-header"><span class="sk sk-pill"></span>${authorSkeleton}</div>
          <div class="pt-summary">${titleSkeleton}${coverSkeleton}</div>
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
        const message=status?controller.describe(restore?'login_required':inactive?'membership':status):
          L('打开帖子或文章，从「X助手帮我」中选择「追踪帖子」','Open X Helper Assistant on a post or article and choose Track post');
        const heading=status?xp.view.renderPeekSpirit('week'):xp.view.emptySpirit(L('还没有追踪内容','No tracked content yet'));
        return `<div class="pt-message" role="status">${heading}<span>${esc(message)}</span>
          ${status ? `<button type="button" ${restore?'data-act="account-start"':'data-load'}>${action}</button>` : xp.view.renderRefreshButton('', '', false, { attr: 'data-load' })}</div>`;
      }
      const filters=[['all',L('全部','All')],['post',L('帖子','Posts')],['article',L('文章','Articles')]]
        .map(([k,label])=>`<button type="button" data-kind="${k}" aria-pressed="${filter===k}">${label}</button>`).join('');
      const cards=rows.filter(r=>filter==='all'||filter===kindOf(r)).map(card).join('');
      const hint=stale?`<div role="status" class="pt-message">${L('暂时无法更新，显示上次数据','Unable to refresh. Showing previous data')}</div>`:'';
      const refresh = xp.view.renderRefreshButton('', L('刷新追踪数据','Refresh tracking data'), list.getAttribute('aria-busy') === 'true', { attr: 'data-load', label: stale ? L('重试','Retry') : L('刷新','Refresh') });
      return `<div class="pt-filters">${filters}${refresh}</div>`+hint+
        (cards||xp.view.emptySpirit(filter==='article'?L('还没有追踪文章','No tracked articles'):L('还没有追踪帖子','No tracked posts')));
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
          bindTrends(node,rows.find(r=>r.id===id));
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
      else if(interactive) {list.setAttribute('aria-busy','true');render()}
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
          // 0.1.45：旧行缺收藏数时仅显式刷新才重读预览
          const retryCounts=interactive && row.values.bookmarks==null;
          if(previews.has(row.id) && (background || (previews.get(row.id) && !retryCounts))) continue;
          const node=list.querySelector('[data-id="'+row.id+'"]');
          if(row.kind && (!node || node.getBoundingClientRect().top>list.getBoundingClientRect().bottom+180)) continue;
          let post;
          try {post=await result.preview(row.id)} catch {}
          if(!valid()) break;
          if(post) remember(post);
          else if(!previews.has(row.id)) previews.set(row.id,null);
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
          if(valid()) {render();hydrate()}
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
  if(typeof module!=='undefined' && module.exports) module.exports={create,previewAuthor,renderCounts,renderTrend,trendPoints};
  else {
    xp.styles+=xp.trackingMedia.css+css;
    (xp.panelTools ||= []).push(create);
  }
})(globalThis);
