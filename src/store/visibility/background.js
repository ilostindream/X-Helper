/* 对齐 XGuru 0.1.45 visibility/background.js 校验骨架，命名空间→XAM。
 * 偏离（本地降级，不接原版服务端）：/api/pro/visibility 未上线不假造，
 * 本文件为本地存储服务，三动作同名同回包；check 四项由内容侧本地自查
 * 上送（people=搜索建议、post=最新搜索、reply/ranking 恒 unknown），
 * 只校验枚举派生 state；历史/设置只存本机，邮件回 mail_unavailable，
 * 每日到期本地判定、打开的 X 页执行（关着下次打开补跑）。 */
(function(root) {
  'use strict';
  const xp=root.XAM ||= {};
  const changed={ok:false,code:'account_changed'};
  const KEY='xam_visibility_v1';
  const CHECK_KEYS=['people','post','reply','ranking'];
  // 逐项白名单与本地能力对齐（r24c）：reply/ranking 恒 unknown，越界拒。
  const CHECK_ALLOWED={people:['found','missing','unknown'],post:['found','unknown'],
    reply:['unknown'],ranking:['unknown']};
  const HANDLE_RE=/^[a-z0-9_]{1,15}$/, TIME_RE=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
  const DAY=86400000;
  const isObj=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
  const fin=v=>typeof v==='number'&&Number.isFinite(v);

  // 设置时区墙钟 → UTC 毫秒（Intl 偏移迭代，纯函数供单测）
  function zonedParts(ms,zone){
    const parts=new Intl.DateTimeFormat('en-US',{timeZone:zone,year:'numeric',month:'2-digit',
      day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(ms);
    const out={};
    for(const p of parts) if(p.type!=='literal') out[p.type]=Number(p.value);
    return out;
  }
  function wallToUtc(y,mo,d,hh,mm,zone){
    let guess=Date.UTC(y,mo-1,d,hh,mm);
    for(let i=0;i<3;i++){
      const p=zonedParts(guess,zone);
      const diff=Date.UTC(y,mo-1,d,hh,mm)-
        Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute,p.second);
      if(!diff) break;
      guess+=diff;
    }
    return guess;
  }
  function validZone(zone){
    if(typeof zone!=='string'||!zone||zone.length>64) return false;
    try{ new Intl.DateTimeFormat('en-US',{timeZone:zone}); return true; }catch(e){ return false; }
  }
  // 每日到期：到点且本周期未检（手动也算）→due；漏检≥2天打开补跑。
  function dueInfo(settings,history,owner,now){
    if(!settings||settings.handle!==owner||!TIME_RE.test(String(settings.time||''))||
        !validZone(settings.zone)) return {due:false,nextCheck:null};
    const [hh,mm]=settings.time.split(':').map(Number);
    const p=zonedParts(now,settings.zone);
    const todayDue=wallToUtc(p.year,p.month,p.day,hh,mm,settings.zone);
    const tomorrow=new Date(Date.UTC(p.year,p.month-1,p.day+1));
    const nextDue=wallToUtc(tomorrow.getUTCFullYear(),tomorrow.getUTCMonth()+1,
      tomorrow.getUTCDate(),hh,mm,settings.zone);
    const last=(Array.isArray(history)?history:[])
      .filter(r=>r&&r.handle===owner&&fin(r.at)).sort((a,b)=>b.at-a.at)[0];
    const missed=last?now-last.at>=2*DAY:!!(fin(settings.since)&&now-settings.since>=DAY);
    const due=!(last&&last.at>=todayDue)&&(now>=todayDue||missed);
    return {due,nextCheck:due?now:(now<todayDue?todayDue:nextDue)};
  }
  // 四项枚举 → report 行（derive 严格拒、cleanRow 降 unknown 共用派生）
  function buildRow(handle,at,automatic,checks,src){
    const attention=CHECK_KEYS.filter(k=>checks[k]==='missing').length;
    const unknown=CHECK_KEYS.filter(k=>checks[k]==='unknown').length;
    const row={handle,at,automatic:automatic===true,checks,attention,
      state:attention?'attention':unknown?'partial':'clear'};
    if(checks.post==='found'&&typeof src.post==='string'&&/^[1-9]\d{0,19}$/.test(src.post))
      row.post=src.post; // 未确认收录不挂帖链接冒充抽查帖
    if(isObj(src.searchUnavailable)){
      const flags={};
      for(const k of ['people','post']) if(src.searchUnavailable[k]===true) flags[k]=true;
      if(Object.keys(flags).length) row.searchUnavailable=flags;
    }
    return row;
  }
  function deriveReport(owner,input,now){
    if(!isObj(input)||!isObj(input.checks)) return null;
    const checks={};
    for(const k of CHECK_KEYS){
      if(!CHECK_ALLOWED[k].includes(input.checks[k])) return null;
      checks[k]=input.checks[k];
    }
    return buildRow(owner,now,input.automatic,checks,input);
  }
  // 存储清洗：畸形落盘验形/降 unknown 重算结论，每账号封顶 120 行。
  function cleanSettings(raw,now){
    if(!isObj(raw)||typeof raw.handle!=='string'||!HANDLE_RE.test(raw.handle)||
        !TIME_RE.test(String(raw.time||''))||!validZone(raw.zone)) return null;
    return {handle:raw.handle,time:raw.time,zone:raw.zone,changes:raw.changes===true,
      plugin:raw.plugin===true,mail:false,
      since:fin(raw.since)&&raw.since>0&&raw.since<=now+5*60000?raw.since:null};
  }
  function cleanRow(r,now){
    if(!isObj(r)||typeof r.handle!=='string'||!HANDLE_RE.test(r.handle)||!fin(r.at)||
        now-r.at>=30*DAY||r.at>now+5*60000||!isObj(r.checks)) return null;
    const checks={};
    for(const k of CHECK_KEYS)
      checks[k]=CHECK_ALLOWED[k].includes(r.checks[k])?r.checks[k]:'unknown';
    const row=buildRow(r.handle,r.at,r.automatic,checks,r);
    if(row.automatic&&r.notify===true) row.notify=true;
    return row;
  }
  function capHistory(rows){
    const perHandle=new Map(), out=[];
    for(const r of rows.slice().sort((a,b)=>b.at-a.at)){
      const n=perHandle.get(r.handle)||0;
      if(n>=120) continue;
      perHandle.set(r.handle,n+1);
      if(out.push(r)>=600) break;
    }
    return out;
  }
  const cleanStore=(raw,now)=>{
    const s=isObj(raw)?raw:{}, at=fin(now)?now:Date.now();
    return {settings:cleanSettings(s.settings,at),
      history:capHistory((Array.isArray(s.history)?s.history:[])
        .map(r=>cleanRow(r,at)).filter(Boolean)),
      lastNotice:fin(s.lastNotice)&&s.lastNotice>0&&s.lastNotice<=at+5*60000?s.lastNotice:0};
  };

  let chain=Promise.resolve();
  function request(msg,sender,browser){
    const run=chain.then(()=>requestNow(msg,sender,browser),()=>requestNow(msg,sender,browser));
    chain=run.then(()=>{},()=>{});
    return run;
  }
  async function requestNow(msg,sender,browser) {
    const {owner,email,input}=msg||{};
    if (sender.id!==browser.runtime.id || !sender.tab?.id || sender.tab.incognito || sender.frameId!==0 ||
      !/^https:\/\/(?:[a-z0-9-]+\.)?(?:x|twitter)\.com\//.test(sender.url||'') || typeof owner!=='string' || !HANDLE_RE.test(owner) ||
      typeof email!=='string' || !['status','check','settings'].includes(input?.action)) return changed;
    const local=browser.storage.local;
    try { if (xp.License?.ready) await xp.License.ready(); } catch (e) {}
    const state=await local.get(['xam_active_account_v1','xam_settings_v1',KEY]);
    // 活跃账号已探明且不一致才拦（r22b 口径）
    const active=String(state.xam_active_account_v1||'').toLowerCase();
    if(active&&active!==owner) return changed;
    const pro=state.xam_settings_v1?.proActive===true||xp.License?.isPro?.()===true;
    const now=Date.now(), store=cleanStore(state[KEY],now);

    if(input.action==='settings'){
      if(input.mail) return {ok:false,code:'mail_unavailable'};
      if(input.enabled){
        if(!pro) return {ok:false,code:'pro_required'};
        if(!TIME_RE.test(String(input.time||''))||!validZone(input.zone))
          return {ok:false,code:'invalid'};
        const same=store.settings?.handle===owner;
        store.settings={handle:owner,time:input.time,zone:input.zone,
          changes:input.changes===true,
          plugin:input.plugin===undefined?true:input.plugin===true,mail:false,
          since:same&&store.settings.since?store.settings.since:now};
      }else if(store.settings?.handle===owner){
        store.settings=null;
      }
      await local.set({[KEY]:store});
    }else if(input.action==='check'){
      const row=deriveReport(owner,input,now);
      if(!row) return {ok:false,code:'invalid'};
      if(row.automatic){
        // 每日自动是 Pro 功能：过期/未开启监测不接受 automatic（手动免费）
        if(!pro) return {ok:false,code:'pro_required'};
        if(store.settings?.handle!==owner) return {ok:false,code:'invalid'};
        const info=dueInfo(store.settings,store.history,owner,now);
        if(!info.due){ // 多标签页/手动刚查完竞态去重，不重复落行
          const history=store.history.filter(r=>r.handle===owner);
          return {ok:true,tier:'pro',days:30,history,report:history[0]||null,
            settings:store.settings,nextCheck:info.nextCheck,due:false};
        }
        const prev=store.history.find(r=>r.handle===owner);
        row.notify=!!(store.settings.plugin&&
          (!store.settings.changes||!prev||prev.state!==row.state||prev.attention!==row.attention));
      }
      store.history=capHistory([row,...store.history]);
      await local.set({[KEY]:store});
    }

    const history=store.history.filter(r=>r.handle===owner);
    // Pro 过期每日自动停跑（设置保留续费恢复），不绕门控
    const {due,nextCheck}=pro?dueInfo(store.settings,store.history,owner,now)
      :{due:false,nextCheck:null};
    const data={ok:true,tier:pro?'pro':'free',days:30,history,
      report:history[0]||null,settings:store.settings,nextCheck,due};
    // Only one tab needs to surface a scheduled update, even after a restart.
    const notice=history[0];
    if (input.action==='status' && notice?.notify && store.settings?.plugin &&
        store.settings.handle===owner && now-notice.at<DAY) {
      if (store.lastNotice!==notice.at) {
        store.lastNotice=notice.at;
        await local.set({[KEY]:store});
        data.notice=notice.at;
      }
    }
    return data;
  }
  if (typeof module!=='undefined' && module.exports) module.exports={request,dueInfo,deriveReport,wallToUtc,cleanStore};
  else (xp.bgHandlers ||= []).push((msg,sender,reply)=>{
    if(msg.type!=='xam:visibility') return;
    request(msg,sender,chrome).then(reply,()=>reply({ok:false,code:'connection'}));
    return true;
  });
})(globalThis);
