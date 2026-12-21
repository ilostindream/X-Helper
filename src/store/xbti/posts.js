/* 对齐 XGuru 0.1.31 src/store/xbti/posts.js（0.1.31 新增）：照搬为基线，命名空间 XP→XAM、品牌换 X助手、消息/缓存键 xam 前缀；与原版的偏离点见文件内注，勿整文件覆盖。 */
// Only server-verified public rows may enter the persistent cache.
(function(root){
  'use strict';
  const xp=root.XAM,x=xp.xbti,day=86400000;
  function bottom(json){
    const stack=[json];
    while(stack.length){
      const n=stack.pop();
      if(!n||typeof n!=='object')continue;
      if((n.cursorType||n.cursor_type)==='Bottom' && typeof n.value==='string')return n.value;
      for(const c of Object.values(n))if(c&&typeof c==='object')stack.push(c);
    }
    return '';
  }
  function originals(items,handle,now){
    const rows=new Map();
    for(const p of Array.isArray(items)?items:[]){
      if(!p||typeof p!=='object'||!/^\d{1,25}$/.test(p.id)||typeof p.authorHandle!=='string'||p.authorHandle.toLowerCase()!==handle||p.isReply||p.isRetweet||
        p.protected||p.sensitive||p.unavailable||!(p.createdAt>0&&p.createdAt<=now)||rows.has(p.id))continue;
      rows.set(p.id,p);
    }
    return [...rows.values()].sort((a,b)=>b.createdAt-a.createdAt);
  }
  function candidates(items,handle,now=Date.now()){
    const posts=[];
    for(const p of originals(items,handle,now)){
      if(p.createdAt<now-30*day||posts.length===40)break;
      const text=[p.articleTitle,p.articlePreview,p.text].filter(Boolean).join(' ').replace(/https?:\/\/\S+|@[a-zA-Z0-9_]+/g,' ')
        .replace(/\s+/g,' ').trim().slice(0,320);
      if(text)posts.push({id:p.id,text});
    }
    return posts;
  }
  function lists(items,handle,match,now=Date.now()){
    const sorted=originals(items,handle,now);
    const recent=sorted.filter(p=>p.createdAt>=now-30*day);
    const hot=recent.filter(p=>p.views>0).sort((a,b)=>b.views-a.views);
    const related=match?recent.map(p=>({p,score:match(p)?.weight||0})).filter(r=>r.score)
      .sort((a,b)=>b.score-a.score||b.p.views-a.p.views).map(r=>r.p):[];
    return {hot:hot.slice(0,3),latest:sorted.slice(0,3),related:related.slice(0,3)};
  }
  function feedLists(data,handle){
    data=data&&typeof data==='object'?data:{};
    const result=lists(data.posts,handle);
    if(Array.isArray(data.latestIds)){
      const hotIds=new Set(Array.isArray(data.hotIds)?data.hotIds:[]);
      const latestIds=new Set(Array.isArray(data.latestIds)?data.latestIds:[]);
      const recent=originals(data.posts,handle,Date.now()).filter(p=>hotIds.has(p.id)&&p.createdAt>=Date.now()-30*day);
      result.hot=recent.map(p=>({...p,views:data.hotViews?.[p.id]??p.views}))
        .sort((a,b)=>b.views-a.views).slice(0,3);
      result.latest=lists((Array.isArray(data.posts)?data.posts:[]).filter(p=>p&&latestIds.has(p.id)),handle).latest;
    }else if(Array.isArray(data.hotIds)&&data.hotIds.length){
      const recent=originals(data.posts,handle,Date.now()).filter(p=>p.createdAt>=Date.now()-30*day);
      const ranked=data.hotIds.map(id=>recent.find(p=>p.id===id)).filter(Boolean);
      result.hot=[...new Set([...ranked,...result.hot])].slice(0,3);
    }
    return result;
  }
  function timeline(api){
    const cache=new Map();
    async function collect(handle,valid){
      const res=await api.creatorPage(handle,'','');
      if(!valid()||!res?.ok||!res.tweetsBody)return null;
      const u=res.profile;
      if(!u||u.protected||u.handle?.toLowerCase()!==handle||!/^\d+$/.test(u.userId))return null;
      const data=JSON.parse(res.tweetsBody);
      const graph=xp.copilot.extractTweetGraphFromJson(data);
      const posts=xp.radar.extractTimelineTweets(data,{includeUncounted:true}).filter(p=>{
        const node=graph.byId.get(p.id);
        return p.authorHandle?.toLowerCase()===handle && (!p.authorUserId||String(p.authorUserId)===String(u.userId)) &&
          !node?.protected && !(node&&xp.copilot.restrictedPost(node));
      });
      return posts.length?{posts,partial:!!bottom(data)}:null;
    }
    const local=api.feed&&root.chrome?.storage?.local;
    const prefix='xam-xbti-public-feed:4:';
    const fresh=row=>row?.updated>Date.now()-15*60000 && row.hotAt>Date.now()-6*3600000;
    async function remember(key,data){
      if(!local||!data||!Array.isArray(data.posts))return; // round3 安全：畸形 feed 不落盘反复打死面板
      try{
        await local.set({[key]:data});
        if(!local.getKeys)return;
        const keys=(await local.getKeys()).filter(k=>k.startsWith(prefix));
        if(keys.length<=16)return;
        const all=await local.get(keys);
        const expired=keys.sort((a,b)=>all[b]?.updated-all[a]?.updated).filter((k,i)=>i>=16||all[k]?.updated<Date.now()-1800000);
        if(expired.length)await local.remove(expired);
      }catch{ /* Storage pressure must not block rendering. */ }
    }
    async function load(handle,valid,hover,id,viewer,timeZone){
      if(!api.feed)return collect(handle,valid);
      const scope=local&&viewer?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(viewer+(timeZone?':'+timeZone:''))))).slice(0,16).join('.')+':':'';
      const key=prefix+scope+handle;
      if(local){
        const row=await local.get(key).then(o=>o[key]).catch(()=>null);
        // Old Pro snapshots did not include the paired chart or partial type counts.
        // Do not treat a free response as stale just because it lacks Pro fields.
        const stats=row?.performance;
        const incompatible=viewer&&stats?.hours?.length===24&&(stats.slots?.length!==12||stats.types?.length!==3);
        if(row&&Array.isArray(row.posts)&&!incompatible&&(!id||id===row.userId)&&fresh(row))return {...row,source:'disk',calls:0};
        if(row&&row.updated<=Date.now()-1800000)await local.remove(key).catch(()=>{});
      }
      if(hover)await new Promise(resolve=>setTimeout(resolve,250));
      if(!valid())return null;
      const response=await api.feed(handle,id,false,timeZone).catch(()=>null);
      if(response?.blocked){
        if(local)await local.remove(key).catch(()=>{});
        return null;
      }
      const data=response?.feed;
      if(!data)return valid()?collect(handle,valid):null;
      if(id&&data.userId!==id)return null;
      void remember(key,data);
      return data;
    }
    return function read(handle,valid,hover=false){
      const id=String(api.profile?.(handle)?.userId||'');
      const viewer=api.feedViewer?.()||'';
      const timeZone=viewer?(api.feedZone?.()||'Asia/Shanghai'):undefined;
      const key=api.detected()+':'+(timeZone||'')+':'+viewer+':'+handle+':'+id;
      const prev=cache.get(key);
      if(prev?.until>Date.now())return prev.pending.then(data=>
        !data&&valid()?read(handle,valid,hover):data?.version?{...data,source:'memory',calls:0}:data);
      const entry={until:Date.now()+300000};
      entry.pending=load(handle,valid,hover,id,viewer,timeZone).catch(()=>null).then(data=>{
        if(!data&&cache.get(key)===entry)cache.delete(key);
        if(data?.updated)entry.until=Math.min(entry.until,data.updated+900000,data.hotAt+21600000);
        return data;
      });
      cache.set(key,entry);
      if(cache.size>12)cache.delete(cache.keys().next().value);
      return entry.pending;
    };
  }
  // Compare with a missing glyph in the same Unicode plane. Never send
  // post text to an emoji CDN or rewrite the cached post.
  const glyphs=new Map();
  let ctx,missing;
  function supported(char){
    if(glyphs.has(char))return glyphs.get(char);
    try{
      ctx ||= document.createElement('canvas').getContext('2d',{willReadFrequently:true});
      const pixels=c=>{
        ctx.clearRect(0,0,40,40);
        ctx.font='26px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
        ctx.fillText(c,2,30);
        return new Uint32Array(ctx.getImageData(0,0,40,40).data.buffer);
      };
      missing ||= pixels('\u{1FFFF}');
      const bitmap=pixels(char);
      const ok=bitmap.some(Boolean)&&bitmap.some((v,i)=>v!==missing[i]);
      glyphs.set(char,ok);
      return ok;
    }catch{return true;}
  }
  function postMarkup(text,has=supported){
    return x.escape(text||'').replace(/[\u{1F300}-\u{1FAFF}]\uFE0F?/gu,token=>{
      const c=String.fromCodePoint(token.codePointAt(0));
      if(has(c))return token;
      if(c!=='🫪')return '';
      // Twemoji 17.0.3, Twitter and Twemoji contributors, unmodified artwork.
      // https://cdn.jsdelivr.net/gh/jdecked/twemoji@17.0.3/assets/svg/1faea.svg
      // CC BY 4.0 https://creativecommons.org/licenses/by/4.0/
      return '<span class="face" role="img" aria-label="🫪">'+
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36"><path fill="#ffcc4d" d="M35.28 17.91c0 9.58-7.76 17.33-17.33 17.33S.61 27.47.61 17.91 8.37.57 17.94.57 35.27 8.33 35.27 17.9Z"/><path fill="#f5f8fa" d="M31.14 22.13c-3.47.9-6.79-1.96-7.96-6.47-1.13-4.35.02-8.92 4.08-9.73 3.24-.66 6.98 1.92 8.11 6.46s-.76 8.86-4.22 9.76ZM.52 12.38c1.13-4.54 4.86-7.11 8.11-6.46 4.06.82 5.21 5.38 4.08 9.73-1.17 4.51-4.49 7.37-7.96 6.47S-.59 16.84.53 12.37Z"/><path fill="#292f33" d="M32.07 17.22c-1.54.59-3.29-.58-4-2.51-.78-2.11-.22-4.21 1.29-4.72 1.63-.55 3.57.56 4.2 2.57s.37 3.95-1.49 4.66M2.3 12.56c.63-2.01 2.58-3.12 4.2-2.57 1.51.51 2.07 2.62 1.29 4.72-.71 1.93-2.47 3.11-4 2.51-1.86-.72-2.12-2.66-1.49-4.66"/><path fill="#664500" d="M22.31 31.61c-1.43.22-2.81.27-4.43.26-1.63 0-2.8-.11-4.13-.32-.73-.11-1.27-.59-1.26-1.51 0-.75.5-1.36 1.28-1.34 1.07.03 2.65.19 4.21.19s3.25-.11 4.35-.18c.8-.05 1.27.57 1.3 1.38.03.98-.58 1.4-1.33 1.52Z"/></svg></span>';
    });
  }
  x.postMarkup=postMarkup;
  const css=`
    :host{display:block;min-width:0;width:100%;font:13px/1.4 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif}
    *{box-sizing:border-box}
    .feed{--sub:#536471;--ink:#0f1419;--edge:#e7ecf0;--soft:#eef7ff;--blue:#0072bc;color:var(--ink);margin-top:9px;border-top:1px solid var(--edge)}
    .dark{--sub:#a8b8c6;--ink:#eff3f4;--edge:#354453;--soft:#172d40;--blue:#60bfff}
    nav{display:flex;justify-content:space-between;border-bottom:1px solid var(--edge);gap:3px}
    button,a{font:inherit;background:none;color:inherit;border:0;cursor:pointer;text-decoration:none}
    button{padding:9px 2px;position:relative;font-weight:600;color:var(--sub);white-space:nowrap}
    button[aria-pressed=true]{color:var(--ink);font-weight:750}
    nav button[aria-pressed=true]:after{content:"";position:absolute;bottom:0;left:4px;right:4px;height:3px;background:#1d9bf0;border-radius:4px}
    button:hover,i,.notice a{color:var(--blue)}
    i{font-style:normal}
    .row{position:relative;isolation:isolate;display:flex;align-items:center;gap:7px;padding:7px 5px;min-height:54px;border-bottom:1px solid var(--edge)}
    .row:first-child{margin-top:4px}
    .row:is(:hover,:focus-visible)::before{content:"";position:absolute;inset:4px 0;z-index:-1;border-radius:8px;background:var(--soft)}
    .line{flex:1;min-width:0}
    .title{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;font-weight:620}
    .title i{font-size:11px;margin-right:4px;padding:2px 4px;border-radius:4px;background:var(--soft)}
    .why{color:var(--blue);font-size:12px;line-height:1.4;margin-top:4px;overflow-wrap:anywhere}
    .thumb{width:51px;height:38px;border-radius:6px;object-fit:cover}
    .stats,.stats span{display:flex;align-items:center;gap:4px}
    .stats{font-size:11px;gap:8px;margin-top:4px;white-space:nowrap;color:var(--sub)}
    svg{width:13px;height:13px;flex:none}
    .performance:not(:empty){padding-top:9px;border-bottom:1px solid var(--edge)}
    .performance:not(:empty)+nav{margin-top:4px}
    .metric-label,.modes,.numbers,.bars,.mix{display:flex;align-items:center;justify-content:space-between}
    .metric-label b{font-size:14px}.peak,.numbers span,.heat{color:var(--sub);font-size:12px}
    .modes{padding:3px;background:var(--edge);border-radius:9px;margin-top:8px}
    .modes button{flex:1;padding:4px 0;border-radius:7px;font-size:12px;line-height:18px}
    .modes button[aria-pressed=true]{color:var(--blue);background:white;box-shadow:0 1px 4px #0f14191c}
    .dark .modes button[aria-pressed=true]{background:#15202b}
    .chart{position:relative;height:210px;display:flex;flex-direction:column;justify-content:space-between;padding:10px 0 16px}
    .chart:has(>.bars){padding-top:0}
    .chart:has(>.bars)>.numbers{margin-block:auto}
    .modes em{display:inline-block;margin-left:4px;padding:0 4px;border-radius:5px;font:700 10px/15px system-ui;color:#874600;background:#ffebbd;vertical-align:1px}
    .modes button:disabled{cursor:not-allowed;color:var(--sub)}
    .chart:has(.heat){padding:9px 0;--gutter:42px}
    .chart[lang="en-US"]:has(.heat){--gutter:62px}
    .heat+.timing-title,.slot-ticks+.timing-footer{margin-top:10px}
    .timing-title{display:flex;align-items:center;justify-content:space-between;font-size:11px;color:var(--sub)}
    .timing-title b,.timing-title button{font-size:12px;color:var(--ink);padding:0}
    .timing-title button:hover{color:var(--blue)}
    .slot-bars,.slot-ticks{display:grid;grid-template-columns:var(--gutter) repeat(12,minmax(0,1fr));gap:4px;font-size:10px;color:var(--sub)}
    .slot-bars{height:46px}
    .slot-bars span{display:flex;flex-direction:column;justify-content:space-between;text-align:right}
    .slot-bars i{display:flex;align-items:end;justify-content:center}
    .slot-bars i:before{content:"";width:84%;height:var(--h);border-radius:3px 3px 0 0;background:#8acfff}
    .slot-bars .sparse:before{background:#a7b7c6}
    .slot-bars .best:before,.slot-bars .linked:before{background:#129cf5}
    .slot-bars .linked{background:var(--soft);border-radius:4px}
    .heat .linked{box-shadow:inset 0 0 0 1px var(--blue)}
    .slot-ticks small{font:inherit;white-space:nowrap;text-align:center}
    .peak b{color:var(--blue)}
    .chart .peak{font-size:11px;flex-wrap:nowrap}
    @media(max-width:720px){.modes em{margin-left:2px;padding:0 2px}}
    .waiting{margin:auto;text-align:center}
    .waiting:before{display:block;content:"";width:68px;height:68px;background:var(--art) no-repeat left top/200% auto;margin:0 auto 8px}
    .chart:has(>.mix){justify-content:space-evenly;padding:0}
    .numbers>div{flex:1;text-align:center}.numbers>div+div{border-left:1px solid var(--edge)}
    .numbers b{display:block;font-size:19px;line-height:24px;font-variant-numeric:tabular-nums}
    .bars{align-items:flex-start;gap:6px;--plot-height:58px}
    .scale{display:grid;height:calc(var(--plot-height) - 1px);color:var(--sub);font-size:10px;line-height:11px;font-variant-numeric:tabular-nums}
    .scale span{grid-area:1/1;justify-self:end;align-self:start;position:relative;top:var(--y);transform:translateY(-50%)}
    .series{flex:1;min-width:0}
    .plot{position:relative;display:flex;height:var(--plot-height);border-bottom:1px solid var(--edge)}
    .plot.has-views:before{content:"";position:absolute;inset:var(--grid-y) 0 auto;border-top:1px dashed var(--edge);pointer-events:none}
    .plot i{flex:1;display:flex;align-items:flex-end;justify-content:center}
    .plot i:before{position:relative;content:"";width:80%;max-width:28px;height:var(--bar);border-radius:3px 3px 0 0;background:#91d0ff}
    .plot i:last-child:before,.plot i:is(:hover,:focus-visible):before,.mix0{background:#109bf5}
    [data-chart-point]{cursor:default}
    .chart-tip{position:absolute;z-index:2;width:min(248px,100%);padding:8px 12px;border-radius:8px;background:var(--ink);color:white;pointer-events:auto;box-shadow:0 4px 12px #0003;font-size:11px}
    .dark .chart-tip{color:#15202b}
    .chart-tip strong,.chart-tip b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .chart-tip small{display:block;font:inherit;opacity:.8}
    .chart-tip::before{content:"";position:absolute;left:0;right:0;height:7px;bottom:100%}
    .chart-tip.above::before{bottom:auto;top:100%}
    .chart-tip-item{display:block;margin:0 -6px;padding:6px;border-radius:5px;border-top:1px solid color-mix(in srgb,currentColor 22%,transparent)}
    .chart-tip strong+ .chart-tip-item,.chart-tip>small+.chart-tip-item{margin-top:5px}
    .chart-tip-item:is(:hover,:focus-visible){background:color-mix(in srgb,currentColor 13%,transparent)}
    .chart-tip-item:is(:hover,:focus-visible) b{text-decoration:underline}
    .ticks{position:relative;height:16px;color:var(--sub);font-size:10px;line-height:12px;font-variant-numeric:tabular-nums}
    .ticks span{position:absolute;inset:0;pointer-events:none}
    .ticks span::before{content:"";position:absolute;left:var(--center);height:3px;border-left:1px solid var(--edge)}
    .ticks small{position:absolute;top:4px;left:clamp(18px,var(--center),100% - 18px);transform:translateX(-50%);font:inherit;white-space:nowrap}
    .heat{display:grid;grid-template-columns:var(--gutter) repeat(12,minmax(0,1fr));gap:4px;align-items:center}
    .heat small{grid-column:span 2;font-size:11px}.heat i{height:16px;border-radius:4px}
    :is(.heat,.heat-legend){--heat-0:#eff3f6;--heat-1:#d0ebff;--heat-2:#91cbf8;--heat-3:#4d9de7;--heat-4:#1261ad}
    .dark :is(.heat,.heat-legend){--heat-0:#273340;--heat-1:#173f63;--heat-2:#206496;--heat-3:#328fc9;--heat-4:#70c3f5}
    [data-heat-level="0"]{background:var(--heat-0)}
    [data-heat-level="1"]{background:var(--heat-1)}
    [data-heat-level="2"]{background:var(--heat-2)}
    [data-heat-level="3"]{background:var(--heat-3)}
    [data-heat-level="4"]{background:var(--heat-4)}
    .heat i:is(:hover,:focus-visible),.mix i:is(:hover,:focus-visible){outline:1px solid var(--blue);outline-offset:-1px}
    .timing-footer{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px 8px}
    .heat-legend{display:flex;align-items:center;gap:3px;margin-inline-start:auto;color:var(--sub);font-size:10px;line-height:12px;white-space:nowrap}
    .heat-legend i{width:11px;height:11px;border-radius:3px}
    .peak{display:flex;align-items:center;gap:4px;flex-wrap:wrap}
    .mix{height:13px;border-radius:12px;overflow:hidden;margin:0 4px}.mix i{height:100%}
    .mix1{background:#9967eb}.mix2{background:#0ec4ab}
    .dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:4px}
    .notice{text-align:center;padding:12px 4px;color:var(--sub)}
    .feed-empty{display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;min-height:204px;padding:16px 8px;gap:12px}
    :host(:only-child) .feed-empty{min-height:calc(3 * var(--xam-feed-row,68px))}
    .feed-empty .spirit{width:88px;height:88px;background:no-repeat left center/200% auto}
    .feed-empty[data-empty="hot"] .spirit{background-position:left top}
    .feed-empty[data-empty="latest"] .spirit{background-position:left bottom}
    .feed-empty b{font-size:15px;line-height:1.4;text-wrap:balance}
    .feed-empty button{padding:8px 18px;border-radius:99px;background:var(--soft);color:var(--blue);font-weight:650}
    .feed-empty button:hover{background:color-mix(in srgb,var(--blue) 16%,var(--soft))}
    .upgrade{display:flex;align-items:center;gap:12px;padding:14px 12px;margin:10px 0 4px;border-radius:14px;background:linear-gradient(112deg,#ffbf1924,#ffbf190a);border:1px solid #e8a51342}
    .upgrade svg{width:62px;height:58px;filter:drop-shadow(0 4px 6px #ecad232e)}
    .upgrade b{display:block;font-size:14px;line-height:1.35;text-wrap:balance}
    .upgrade a{display:inline-flex;margin-top:9px;padding:6px 18px;background:#ffcf53;color:#482a00;font-weight:750;border-radius:99px}
    .upgrade a:hover{background:#ffbe23}
    .face svg{width:1.15em;height:1.15em;vertical-align:-.18em}
    .skeleton{display:flex;gap:10px;padding:9px 5px;align-items:center}
    .skeleton div{flex:1}
    .skeleton span,.skeleton i{display:block;border-radius:6px;background:var(--edge)}
    .skeleton span{height:11px;width:94%}.skeleton span+span{width:64%;margin-top:8px;height:9px}
    .skeleton i{width:50px;height:36px}
    .performance-skeleton{height:var(--xam-performance-skeleton,164px);display:flex;flex-direction:column;gap:6px;padding-bottom:8px}
    .performance-skeleton i{display:block;background:var(--edge);border-radius:6px}
    .skeleton-heading{width:36%;height:10px;flex:none}
    .skeleton-modes,.skeleton-metrics,.skeleton-plot{display:flex;gap:8px}
    .skeleton-modes{flex:0 1 22px}
    .skeleton-modes i{flex:1}
    .skeleton-metrics{flex:0 1 25px;justify-content:space-around;align-items:center}
    .skeleton-metrics i{width:18%;height:10px}
    .skeleton-plot{flex:1;min-height:12px;align-items:flex-end}
    .skeleton-plot i{flex:1;height:var(--bar);border-radius:4px 4px 0 0}
    @media(prefers-reduced-motion:no-preference){:is(.skeleton,.performance-skeleton){animation:xbreathe 1.3s ease-in-out infinite alternate}@keyframes xbreathe{to{opacity:.45}}}
    img[hidden]{display:none}
    :host(:first-child) .feed{border-top:0;margin-top:0}
    nav button{font-size:14px;padding:10px 4px}
    .row,.skeleton{min-height:68px;padding:8px 4px;gap:12px}
    .thumb,.skeleton i{width:74px;height:48px}
    .title{font-size:14px}
    :host(:only-child) .row{min-height:var(--xam-feed-row,68px)}
    .skeleton{min-height:var(--xam-skeleton-row,68px)}
    .skeleton i{max-height:calc(var(--xam-skeleton-row,68px) - 16px)}
    :host(:only-child) .title{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:var(--xam-feed-lines,1);white-space:normal;overflow-wrap:anywhere}
    .stats{font-size:12px;gap:10px}
    section{min-height:204px}
    section[aria-busy=true]{min-height:0}
    @media(max-width:720px){.thumb,.skeleton i{width:50px;height:38px}.stats{gap:5px;font-size:11px}}
  `;
  function performancePosts(result){
    const views=result?.performance?.views;
    if(!views?.length)return [];
    const now=Date.now();
    const ordered=(Array.isArray(result.posts)?result.posts:[]).filter(p=>p&&p.createdAt>0&&p.createdAt<=now)
      .sort((a,b)=>a.createdAt-b.createdAt).slice(-views.length);
    if(ordered.length!==views.length||ordered.some((p,i)=>p.views!==views[i]))return [];
    const {postTypes,types}=result.performance;
    return ordered.map((p,i)=>({...p,
      postType:postTypes?.length===views.length?postTypes[i]:types?.[2]===0?(p.isArticle?1:0):undefined
    }));
  }
  function viewTicks(length,dates,locale,timeZone){
    const format=new Intl.DateTimeFormat(locale,{month:'numeric',day:'numeric',timeZone});
    const count=Math.min(4,Math.ceil(length/6)+1,length);
    const labels=new Set(),ticks=[];
    for(let i=0;i<count;i++){
      const index=count===1?0:Math.round(i*(length-1)/(count-1));
      const label=dates.length?format.format(dates[index]):'#'+(index+1);
      if(labels.has(label))continue;
      labels.add(label);
      ticks.push(`<span style="--center:${(index+.5)/length*100}%"><small>${label}</small></span>`);
    }
    return ticks.join('');
  }
  function axisSteps(value){
    const base=10**Math.floor(Math.log10(Math.max(1,value)));
    return (base===1?[1,2,5,10]:[1,2,2.5,5,10]).map(step=>step*base);
  }
  function renderPerformance(box,result,pro,L,fmt,url,selectedZone){
    box.replaceChildren();
    if(!result){
      const cells='<i></i>'.repeat(3);
      box.innerHTML=`<div class="performance-skeleton" aria-hidden="true">
        <i class="skeleton-heading"></i>
        ${pro?`<div class="skeleton-modes">${cells}</div>`:''}
        <div class="skeleton-metrics">${cells}</div>
        <div class="skeleton-plot">${[35,62,48,88,59,76,47].map(h=>`<i style="--bar:${h}%"></i>`).join('')}</div>
      </div>`;
      return;
    }
    const raw=result?.performance;
    if(!raw?.count)return;
    // round3 安全（原版同款缺口）：服务端数值字段强制数值化，字符串不得进 innerHTML/属性
    const num=v=>Number.isFinite(+v)?+v:0;
    const data={...raw,count:num(raw.count),windowDays:num(raw.windowDays),
      views:(Array.isArray(raw.views)?raw.views:[]).slice(0,1000).map(num),
      average:raw.average==null?null:num(raw.average),median:raw.median==null?null:num(raw.median),
      engagement:raw.engagement==null?null:num(raw.engagement),
      hours:Array.isArray(raw.hours)?raw.hours.slice(0,24).map(num):raw.hours,
      types:Array.isArray(raw.types)?raw.types.slice(0,3).map(num):raw.types,
      slots:Array.isArray(raw.slots)?raw.slots.map(v=>({count:num(v?.count),median:v?.median==null?null:num(v.median),engagement:v?.engagement==null?null:num(v.engagement)})):raw.slots,
      matureThrough:num(raw.matureThrough)};
    const {views,average,median,engagement,hours,types,count}=data;
    const tabs=[L('数据表现','Metrics'),L('发布时段','Timing'),L('内容分布','Mix')];
    const enabled=[true,pro,pro];
    const slots=data.slots?.length===12?data.slots:[];
    const labels=[L('短帖','Posts'),L('文章','Articles'),L('引用','Quotes')];
    const point=i=>`data-chart-point="${i}" tabindex="0"`;
    const numbers=(values,names,interactive=false)=>'<div class="numbers">'+values.map((v,i)=>
      `<div ${interactive?point(i)+' role="img"':''}><b>${v}</b><span>${names[i]}</span></div>`).join('')+'</div>';
    const format=v=>v==null?'–':fmt.format(v);
    const locale=L('zh-CN','en-US');
    // Old Worker responses have Beijing aggregates. Never relabel them as another zone.
    const timeZone=(xp.tz?.isValidTimezone?.(data.timeZone)?data.timeZone:'') || (hours?'Asia/Shanghai':selectedZone);
    const fullDate=new Intl.DateTimeFormat(locale,{year:'numeric',month:'numeric',day:'numeric',timeZone});
    const exact=v=>Number(v||0).toLocaleString(locale);
    const viewCount=v=>v?exact(v)+L(' 次浏览',' views'):L('暂无浏览数据','No view data');
    const samples=performancePosts(result);
    const days=[L('工作日','Weekdays'),L('周末','Weekend')];
    box.innerHTML=`<div class="metric-label"><b>${data.windowDays===30?L('近 30 天表现','Last 30 days'):L('近期表现','Recent performance')}</b></div>
      <div class="modes">${tabs.map((v,i)=>`<button type="button" data-mode="${i}" ${enabled[i]?'':'disabled'}>${v}${i?'<em>Pro</em>':''}</button>`).join('')}</div>
      <div class="chart" lang="${locale}"></div>`;
    const chart=box.querySelector('.chart'),buttons=box.querySelectorAll('button');
    const rangeSeparator=L('～','–');
    const slot=i=>String(i*2).padStart(2,'0')+':00'+rangeSeparator+String(i*2+2).padStart(2,'0')+':00';
    function bindTips(details){
      const tip=document.createElement('div');
      tip.className='chart-tip';
      tip.hidden=true;
      chart.append(tip);
      let timer,active;
      const linked=chart.querySelectorAll('.heat i,.slot-bars i');
      const mark=index=>linked.forEach(el=>el.classList.toggle('linked',+el.dataset.chartPoint%12===index));
      const hide=()=>{tip.hidden=true;mark(-1);};
      const keep=()=>clearTimeout(timer);
      const leave=()=>{
        keep();
        timer=setTimeout(()=>{
          if(!tip.matches(':hover,:focus-within')&&!active?.matches(':hover'))hide();
        },180);
      };
      tip.onpointerenter=tip.onfocusin=keep;
      tip.onpointerleave=tip.onfocusout=leave;
      tip.onkeydown=e=>{
        // round5 A Esc 分层：合成/IME/已处理 Esc 不抢（宿主全局 Esc 守卫同口径），只关 tip 一层
        if(e.isTrusted===false||e.isComposing||e.defaultPrevented)return;
        if(e.key==='Escape'){
          e.stopPropagation();
          active?.focus({preventScroll:true});
          hide();
        }
      };
      for(const node of chart.querySelectorAll('[data-chart-point]')){
        const {heading,summary,posts,single=false}=details[+node.dataset.chartPoint];
        node.setAttribute('aria-label',heading+' · '+summary);
        node.onkeydown=e=>{
          if(e.isTrusted===false||e.isComposing||e.defaultPrevented)return;
          if(e.key==='Escape'){e.stopPropagation();hide();return;}
          if(e.key==='Tab'&&!e.shiftKey&&!tip.hidden&&node===active&&tip.querySelector('a')){
            e.preventDefault();
            tip.querySelector('a').focus({preventScroll:true});
          }
        };
        node.onpointerenter=node.onfocus=()=>{
          keep();
          if(node===active&&!tip.hidden)return;
          active=node;
          mark(+node.dataset.chartPoint%12);
          const showSummary=!single||!posts.length;
          tip.innerHTML=`<strong>${heading}</strong>`+(showSummary?`<small>${summary}</small>`:'')+posts.slice()
            .sort((a,b)=>b.views-a.views).slice(0,3).map(post=>
              `<a class="chart-tip-item" href="${x.escape(url(post))}" target="_blank" rel="noopener noreferrer"><b>${x.escape(post.articleTitle||post.text||L('查看媒体','View media'))}</b><small>${viewCount(post.views)} · ${exact(post.likes)} ${L('赞','likes')} · ${exact(post.replies)} ${L('回复','replies')}</small></a>`).join('');
          tip.hidden=false;
          const area=chart.getBoundingClientRect(),target=node.getBoundingClientRect();
          const width=tip.offsetWidth,height=tip.offsetHeight;
          const panel=box.getRootNode().host?.closest('[data-xam-ui="creator-panel"]')?.getBoundingClientRect();
          const clipTop=Math.max(0,panel?.top||0),clipBottom=Math.min(innerHeight,panel?.bottom??innerHeight);
          const above=target.top-height-6;
          const below=target.bottom+6;
          const preferBelow=node.closest('.slot-bars');
          const useAbove=above>=clipTop&&(!preferBelow||below+height>clipBottom);
          tip.classList.toggle('above',useAbove);
          const top=useAbove?above:Math.max(clipTop,Math.min(below,clipBottom-height));
          tip.style.left=Math.max(0,Math.min(area.width-width,target.left-area.left+(target.width-width)/2))+'px';
          tip.style.top=top-area.top+'px';
        };
        node.onpointerleave=node.onblur=leave;
      }
    }
    let rate=false;
    function switchTo(mode){
      if(!enabled[mode])return;
      buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(mode===i)));
      if((mode===1&&hours?.length!==24)||(mode===2&&types?.length!==3)){
        chart.innerHTML='<div class="waiting" role="status"><b>'+L('这项统计暂未更新','Breakdown not yet available')+'</b></div>';
        chart.querySelector('.waiting').style.setProperty('--art','url("'+x.asset('icons/loading-spirits.png')+'")');
        return;
      }
      if(mode===0){
        const max=Math.max(0,...views);
        const step=axisSteps(max/2).find(step=>step>=max/2);
        const upper=step*2;
        const compressed=median>0&&max>=50*median;
        const unit=Math.max(1,median/8);
        const project=v=>compressed?Math.log1p(v/unit):v;
        const ceiling=project(upper);
        const midpoint=compressed?unit*Math.expm1(ceiling/2):step;
        const middle=compressed?axisSteps(midpoint).reduce((a,b)=>Math.abs(a-midpoint)<=Math.abs(b-midpoint)?a:b):step;
        const y=v=>(1-project(v)/ceiling)*100+'%';
        const scaleHint=compressed?L('对数缩放，移入柱子查看实际浏览量','Log scale. Hover for exact views.'):'';
        const ticks=(max?[upper,middle,0]:[0]).map(v=>
          `<span style="--y:${y(v)}">${v>=10000?format(v):exact(v)}</span>`).join('');

        const dates=samples.map(p=>p.createdAt);
        chart.innerHTML=numbers([format(average),format(median),engagement==null?'–':engagement+'%'],
          [L('平均浏览','Avg views'),L('浏览中位数','Median'),L('互动率','Engagement')])+
          `<div class="bars"><div class="scale" title="${scaleHint}">${ticks}</div><div class="series"><div class="plot${max?' has-views':''}" style="--grid-y:${y(middle)}">`+
          views.map((v,i)=>`<i ${point(i)} role="img" style="--bar:${v?Math.max(3,project(v)/ceiling*100):0}%"></i>`).join('')+
          `</div><div class="ticks">${viewTicks(views.length,dates,locale,timeZone)}</div></div></div>`;
        chart.querySelector('.numbers').title=L('互动率 =（点赞 + 回复）÷ 浏览量，仅统计有浏览数据的帖子','Engagement = (likes + replies) / views. Only posts with views are counted.');
        bindTips(views.map((v,i)=>({heading:dates.length?fullDate.format(dates[i]):'#'+(i+1),
          summary:viewCount(v),posts:samples[i]?[samples[i]]:[],single:true})));
      }else if(mode===1){
        const heatSteps=[1,2,4,8];
        const heatLevel=count=>heatSteps.filter(min=>count>=min).length;
        const legend=[0,...heatSteps].map((min,i)=>{
          const max=heatSteps[i]-1;
          const range=i===heatSteps.length?min+'+':min===max?min:min+'–'+max;
          return `<i data-heat-level="${i}" title="${range}${L(' 条发布',' posts')}"></i>`;
        }).join('');
        const totals=hours.slice(0,12).map((v,i)=>v+hours[i+12]);
        const peak=Math.max(...totals);
        const peaks=totals.flatMap((v,i)=>v===peak?[i]:[]);
        const values=slots.map(v=>rate?v.engagement:v.median);
        const top=Math.max(0,...values);
        const display=v=>v==null?'–':rate?v+'%':format(v);
        const name=rate?L('互动率','Engagement'):L('浏览中位数','Median views');
        const eligible=values.map((v,i)=>slots[i].count>=5?v:null);
        const best=eligible.indexOf(Math.max(...eligible));
        const span=i=>i*2+rangeSeparator+(i*2+2)+L(' 时','h');
        const insight=best>=0&&eligible.filter(v=>v!=null).length>1&&eligible.filter(v=>v===eligible[best]).length===1;
        chart.innerHTML=`<div class="timing-title"><b>${L('发布频率','Posting frequency')}</b></div><div class="heat">`+
          days.map((day,j)=>'<span>'+day+'</span>'+hours.slice(12*j,12*j+12).map((v,i)=>
            `<i ${point(j*12+i)} role="img" data-heat-level="${heatLevel(v)}"></i>`).join('')).join('')+
          `</div><div class="timing-title"><button type="button" aria-pressed="${rate}">${name} ⇅</button></div>`+
          `<div class="slot-bars"><span>${display(top)}<small>0</small></span>`+
          values.map((v,i)=>`<i ${point(24+i)} role="img" class="${slots[i].count<3?'sparse':insight&&i===best?'best':''}" style="--h:${v?Math.max(3,v/top*100):0}%"></i>`).join('')+
          '</div><div class="slot-ticks"><span></span>'+values.map((_,i)=>'<small>'+(i%2?'':i*2+L('时','h'))+'</small>').join('')+
          `</div><div class="timing-footer"><div class="peak"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 3"/></svg><span>${L('发布高峰 ','Peak ')}<b>${peaks.length>2?L('多个时段并列','Multiple slots'):peaks.map(span).join(L('、',', '))}</b>`+
          (insight?' · '+name+L('最高 ',' peak ')+'<b>'+span(best)+'</b>':'')+
          `</span></div><div class="heat-legend" role="img" aria-label="${L('发帖从少到多，0 条、1 条、2–3 条、4–7 条、8 条及以上','Posting frequency from less to more, 0, 1, 2–3, 4–7, or 8 or more posts')}"><span>${L('少','Less')}</span>${legend}<span>${L('多','More')}</span></div></div>`;
        const hasData=slots.some(v=>v.count>0);
        if(!hasData){
          chart.querySelector('.slot-bars').remove();
          chart.querySelector('.slot-ticks').innerHTML='<span></span>'+totals.map((_,i)=>'<small>'+(i%2?'':i*2+L('时','h'))+'</small>').join('');
          const title=chart.querySelector('.timing-title button').parentElement;
          chart.querySelector('.slot-ticks').after(title);
          title.textContent=slots.length?L('暂无发布满 24 小时且有浏览数据的帖子','No posts with views older than 24h'):L('时段表现暂未更新','Performance not yet available');
        }
        const toggle=chart.querySelector('.timing-title button');
        if(toggle){
          toggle.title=rate?L('查看浏览中位数','Show median views'):L('查看互动率','Show engagement');
          toggle.onclick=e=>{if(e.isTrusted===false)return;
            rate=!rate;
            switchTo(1);
            chart.querySelector('.timing-title button').focus({preventScroll:true});
          };
        }
        const groups=Array.from({length:24},()=>[]);
        samples.forEach((post,i)=>{
          const cell=data.postSlots?.[i] ?? xp.tz?.postingCell(post.createdAt,timeZone);
          groups[cell]?.push(post);
        });
        bindTips(hours.map((v,i)=>({heading:days[Math.floor(i/12)]+' '+slot(i%12),
          summary:exact(v)+L(' 条发布',' posts'),posts:groups[i]})).concat(slots.map((v,i)=>({
          heading:slot(i)+' · '+name+' '+(rate||values[i]==null?display(values[i]):exact(values[i])),
          summary:exact(v.count)+L(' 条发布满 24 小时且有浏览数据',' posts with views aged 24h+'),
          posts:groups[i].concat(groups[i+12]).filter(p=>p.views>0&&p.createdAt<=data.matureThrough)
        }))));
      }else{
        const classified=types.reduce((a,b)=>a+b,0);
        const percent=types.map(v=>classified?Math.round(1000*v/classified)/10+'%':'–');
        chart.innerHTML=numbers(types.map(v=>v+L(' 条','')),labels.map((l,i)=>`<i class="dot mix${i}"></i>${l} · ${percent[i]}`),true)+
          '<div class="mix">'+types.map((v,i)=>v?`<i ${point(i)} role="img" class="mix${i}" style="flex:${v}"></i>`:'').join('')+'</div>';
        if(classified<count){
          const caption=document.createElement('div');
          caption.className='notice';
          caption.textContent=L('占比按已分类的 '+classified+' 条计算，另有 '+(count-classified)+' 条待分类',
            classified+' classified posts · '+(count-classified)+' unclassified');
          chart.append(caption);
        }
        bindTips(types.map((v,i)=>({heading:labels[i],summary:exact(v)+L(' 条发布',' posts')+' · '+percent[i],
          posts:samples.filter(p=>p.postType===i)})));
      }
    }
    buttons.forEach((b,i)=>b.onclick=e=>{if(e.isTrusted===false)return;switchTo(i);});
    switchTo(0);
  }
  function draw(host,api,result,handle,related){
    const en=api.lang()==='en',L=(zh,english)=>en?english:zh,esc=x.escape;
    const shadow=host.attachShadow({mode:'open'});
    const options=[['hot',L('近期热门','Popular')],['latest',L('最新发布','Latest')],['related',L('与我相关','For you')+' <i aria-hidden="true">✦</i>']];
    shadow.innerHTML=`<style>${css}</style><div class="feed ${api.isDark()?'dark':''}"><div class="performance"></div><nav>${options.map(([key,name])=>`<button type="button" data-tab="${key}">${name}</button>`).join('')}</nav><section></section></div>`;
    const section=shadow.querySelector('section');
    const fmt=new Intl.NumberFormat(en?'en':'zh',{notation:'compact',maximumFractionDigits:1});
    const paths=['M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0','M5 18Q2 16 2 11A10 8 0 1 1 11 19L5 22Z','M12 21L3 12C-2 3 7 0 12 6C17 0 26 3 21 12Z'];
    const url=p=>'https://x.com/'+handle+'/status/'+p.id;
    const safe=u=>/^https:\/\/pbs\.twimg\.com\//i.test(u)?esc(u):'';
    const photo=p=>safe(p.mediaItems?.[0]?.url);
    const title=p=>p.articleTitle||p.text||L('查看媒体','View media');
    function age(p){
      const m=Math.max(1,Math.floor((Date.now()-p.createdAt)/60000));
      return m<60?m+L('分钟前','m'):m<1440?Math.floor(m/60)+L('小时前','h'):Math.floor(m/1440)+L('天前','d');
    }
    const stats=p=>`<div class="stats">${age(p)}${[p.views,p.replies,p.likes].map((v,i)=>`<span><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" aria-hidden="true"><path d="${paths[i]}"/></svg>${i===0&&!v?'–':fmt.format(v||0)}</span>`).join('')}</div>`;
    let selected='hot',ranking=false,ranked=null,issue='';
    async function rank(){
      ranking=true;
      try{
        const response=await related(handle,result.posts);
        ranked=response.rows;
        if(response.usage)section.dataset.usage=JSON.stringify(response.usage);
      }catch(err){
        issue=err.code==='profile_required'?L('请先生成自己的 XBTI','Create your XBTI first'):
          err.code==='rate_limited'?L('今日推荐次数已用完，请明天再试','Daily limit reached. Try again tomorrow.'):
          err.code==='stale_revision'?L('身份卡已更新，请刷新页面','Your card changed. Refresh the page.'):
          L('暂时无法推荐，请稍后重试','Recommendations unavailable. Try again later.');
      }finally{
        ranking=false;
        if(host.isConnected&&selected==='related')show(selected);
      }
    }
    function show(key){
      selected=key;
      for(const b of shadow.querySelectorAll('nav button'))b.setAttribute('aria-pressed',String(b.dataset.tab===key));
      const pro=api.membership.active(),personal=key==='related'&&pro;
      const waiting=!result||personal&&!ranked&&!issue;
      section.setAttribute('aria-busy',String(waiting));
      if(waiting){
        if(personal&&result&&!result.loading&&!ranking)void rank();
        section.innerHTML='<div aria-hidden="true" class="skeleton"><div><span></span><span></span></div><i></i></div>'.repeat(3);
        return;
      }
      const rows=personal?ranked||[]:feedLists(result,handle)[key];
      if(key==='related'&&!pro){
        section.innerHTML=`<div class="upgrade">${xp.proView.PRO_MASCOT_SVG}<div>
          <b>${L('发现与你创作方向相关的内容','Find posts that match your interests')}</b>
          <a href="https://xhelper.yoxp.com/pricing" target="_blank" rel="noopener noreferrer">${L('开通 Pro','Get Pro')}</a>
        </div></div>`;
        return;
      }
      if(!rows.length){
        if(personal&&issue){
          section.innerHTML='<div class="notice" role="status"></div>';
          section.firstChild.textContent=issue;
          return;
        }
        const title=personal?L('最近没有匹配你兴趣的帖子','No recent posts match your interests'):
          key==='hot'?L('近期暂无热门帖子','No popular posts recently'):L('最近没有新帖子','No recent posts');
        const lists=feedLists(result,handle);
        const target=key!=='hot'&&lists.hot.length?'hot':key!=='latest'&&lists.latest.length?'latest':'';
        const label=target==='hot'?L('看看近期热门','See popular posts'):L('看看最新发布','See latest posts');
        section.innerHTML=`<div class="feed-empty${personal?' empty-related':''}" data-empty="${key}">
          <i class="spirit" aria-hidden="true"></i>
          <b role="status">${title}</b>
          ${target?`<button type="button">${label}</button>`:''}
        </div>`;
        const art=x.asset(personal?'icons/draft-spirits.png':'icons/loading-spirits.png');
        section.querySelector('.spirit').style.backgroundImage=`url("${art}")`;
        if(target)section.querySelector('button').onclick=e=>{
          if(e.isTrusted===false)return;
          const tab=shadow.querySelector(`[data-tab="${target}"]`);
          show(target); // 不走合成 tab.click()（会被合成守卫拦），行为同原版
          tab.focus({preventScroll:true});
        };
        return;
      }
      section.innerHTML=rows.map(p=>`<a class="row" href="${esc(url(p))}" target="_blank" rel="noopener noreferrer"><div class="line"><div class="title">${p.isArticle?`<i>${L('文章','Article')}</i>`:''}${postMarkup(title(p))}</div>${personal?`<div class="why">✦ ${postMarkup(p.reason)}</div>`:""}${stats(p)}</div>${photo(p)?`<img class="thumb" src="${photo(p)}" alt="">`:''}</a>`).join('');
    }
    for(const b of shadow.querySelectorAll('nav button'))b.onclick=e=>{
      if(e.isTrusted===false)return;
      if(b.dataset.tab==='related')issue='';
      show(b.dataset.tab);
    };
    shadow.addEventListener('error',e=>{if(e.target.tagName==='IMG')e.target.hidden=true;},true);
    const metrics=shadow.querySelector('.performance');
    const drawMetrics=()=>renderPerformance(metrics,result,api.membership.active(),L,fmt,url,api.feedZone?.());
    drawMetrics();
    show('hot');
    function update(data){
      // round5 A 焦点回退：异步重绘销毁 metrics/section 内焦点时回退到对应
      // mode 按钮/当前 tab（空态按钮回焦 tab、timing 切换回焦自身同口径），不落 body
      const active=shadow.activeElement;
      const inMetrics=!!active&&metrics.contains(active);
      const refocus=inMetrics||!!active&&section.contains(active);
      const mode=active?.dataset?.mode;
      result=data;
      drawMetrics();
      const hot=shadow.querySelector('[data-tab=hot]');
      hot.title=L('近 30 天 · 已读取 ','Last 30 days · ')+((Array.isArray(data.hotIds)?data.hotIds.length:0)||(Array.isArray(data.posts)?data.posts.length:0))+L(' 条',' posts loaded');
      show(selected);
      if(refocus){const target=inMetrics?shadow.querySelector(mode!=null?`[data-mode="${mode}"]`:'.modes button[aria-pressed="true"]'):null;
        (target&&!target.disabled?target:shadow.querySelector(`[data-tab="${selected}"]`))?.focus({preventScroll:true});}
    }
    return {update};
  }
  Object.assign(x,{postLists:lists,feedLists,candidates,timeline,performancePosts,drawPosts:draw});
})(globalThis);
