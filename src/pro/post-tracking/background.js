/* 对齐 XGuru 0.1.30 src/pro/post-tracking/background.js：照搬为基线，命名空间 XP→XAM、品牌换 X助手、消息/缓存键 xam 前缀；与原版的偏离点见文件内注，勿整文件覆盖。 */
// Store build only. Tokens and session cookies never come from a post or the page.
// 适配：存储键映射咱们 schema（xam_active_account_v1/xam_settings_v1、缓存键
// xam_post_tracking:）；Pro 门走本地 license（XAM.License.isPro，settings.proActive
// 兼容宿主注入）；令牌由 background.js callXamProApi 统一注入（配对令牌/license 钥），
// 不再读原版 xguruProToken；服务端 /api/pro/post-tracking 未上线诚实失败。
// 第二轮深挖（2026-12-20）：咱们无邮箱登录态（宿主 proEmail 恒 ''），身份口径
// 改为 owner+本地 license——email 为空且 license 已开通时照常走服务端通道
// （未上线→connection/rejected 诚实失败），不再误报 login_required 把已开通
// 用户赶去「登录X助手」；未开通/过期（isPro false 且无 proActive）回
// subscription_inactive，与原版 proErrors 口径一致。email 非空时保留原版
// proEmail 对照（未来邮箱绑定上线即恢复原版隔离键）。
(function(root) {
  'use strict';
  const xp = root.XAM ||= {};
  const changed = {ok:false,code:'account_changed'};
  const running = new Map();
  const chains = new Map();
  // 0.1.45 post-tracking/background.js 本地趋势历史照搬：首点+最近 32 点全分辨率，
  // 更早点抽稀不虚构中间值；只有成功写入（save/sample）加点，list/重试/预览不造平段。
  const counters=['views','replies','retweets','likes'];
  const historyLimit=96;

  function appendPoint(history,values,at) {
    const point={at};
    for(const k of counters) if(Number.isSafeInteger(values[k]) && values[k]>=0) point[k]=values[k];
    if(Object.keys(point).length===1) return;
    if(history.at(-1)?.at===at) history.pop();
    if(history.at(-1)?.at>at) return;
    history.push(point);
    // 第二十轮 A：原版每加点只抽稀 1 个，存量已超限（畸形/导入）时
    // 上限永不收敛；循环抽稀至 96，首点+最近 32 点口径不变。
    while(history.length>historyLimit) {
      const span=i=>history[i+1].at-history[i-1].at;
      let drop=1;
      for(let i=2;i<history.length-32;i++) if(span(i)<span(drop)) drop=i;
      history.splice(drop,1);
    }
  }

  // 第二十轮 A：畸形 history（非数组/坏点）归一自愈，此前抛错被
  // updateHistory 的 catch 吞掉，趋势永久失效且坏记录永不覆盖。
  const cleanHistory=h=>Array.isArray(h)?h.filter(p=>p && Number.isSafeInteger(p.at) && p.at>0 &&
    counters.some(k=>Number.isSafeInteger(p[k]) && p[k]>=0)):[];
  function attachHistory(row,record) {
    if(!record || typeof record!=='object' || record.revision && record.revision!==row.revision) return;
    record={...record,history:cleanHistory(record.history)};
    const latest=record.history.at(-1);
    if(!latest) return;
    row.history=record.history;
    if(record.bookmarks!=null && counters.every(k=>latest[k]===row.values[k])) row.values.bookmarks=record.bookmarks;
  }

  async function updateHistory(local,key,input,data,at) {
    const prefix=key+':trend:';
    if(input.action==='list' && data.rows?.length) {
      const records=await local.get(data.rows.map(row=>prefix+row.id));
      for(const row of data.rows) attachHistory(row,records[prefix+row.id]);
      return;
    }
    if(!input.id) return;
    const name=prefix+input.id;
    if(input.action==='stop') return local.remove(name);
    if(!['save','sample'].includes(input.action) || !input.values) return;
    const previous=(await local.get([name]))[name];
    const editing=input.revision && (!previous?.revision || input.revision===previous.revision);
    const history=(input.action==='sample' || editing) && previous ? cleanHistory(previous.history) : [];
    appendPoint(history,input.values,at);
    const record={revision:data.row?.revision || previous?.revision,history,bookmarks:input.values.bookmarks};
    await local.set({[name]:record});
    if(data.row) attachHistory(data.row,record);
  }

  // 同 owner+email 串行：多标签页并发 save/stop 时响应乱序会让本地
  // active 标记停在旧值（stop 已生效、标记仍 true 反之亦然），
  // automatic 轮询据此误判。SW 内单链排队，标记与服务端顺序一致；
  // SW 休眠后链丢失无妨——在途请求本身保活 SW，醒来无在途可乱序。
  async function request(msg,sender,browser,api) {
    const owner = msg?.owner, email = msg?.email;
    if (typeof owner !== 'string' || typeof email !== 'string') return requestNow(msg,sender,browser,api);
    const chainKey = owner + '\u0000' + email;
    const prev = chains.get(chainKey) || Promise.resolve();
    const run = prev.then(() => requestNow(msg,sender,browser,api), () => requestNow(msg,sender,browser,api));
    chains.set(chainKey, run.then(() => {}, () => {}));
    return run;
  }

  async function requestNow(msg,sender,browser,api) {
    const {owner,email,input} = msg;
    if (sender.id!==browser.runtime.id || sender.frameId!==0 || !sender.tab?.id || sender.tab.incognito ||
        !/^https:\/\/(?:[a-z0-9-]+\.)?(?:x|twitter)\.com\//.test(sender.url) || !/^[a-z0-9_]{1,15}$/.test(owner) ||
        !input || typeof input!=='object' || !['list','get','next','sample','save','stop'].includes(input.action)) return changed;
    const local=browser.storage.local;
    if(typeof email!=='string') return {ok:false,code:'login_required'};
    try { if (xp.License?.ready) await xp.License.ready(); } catch (e) {}
    const licensed=()=>!!xp.License?.isPro?.();
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(email));
    const key='xam_post_tracking:'+owner+':'+Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
    const legacy='xam_post_tracking:'+owner;
    const state=()=>local.get(['xam_active_account_v1','xam_settings_v1',key,legacy]);
    // email 非空：原版口径（绑定邮箱须一致）；email 空：license 身份，
    // settings.proEmail 须为空/未设（防已绑邮箱账号被空 email 串号）。
    // 第十七轮 C 存储损坏恢复
    // （非字符串真值此前让空 email 的 license 身份被误拒），proActive
    // 只认 true（'false' 字符串不冒充已激活），proPeriodEnd 只认可解析
    // 日期字符串（畸形真值此前 Date.parse=NaN 把合法激活误判过期）。
    const proEmailOf=s=>typeof s.xam_settings_v1?.proEmail==='string'?s.xam_settings_v1.proEmail:'';
    const proActiveOf=s=>s.xam_settings_v1?.proActive===true;
    const proPeriodOk=s=>{const v=s.xam_settings_v1?.proPeriodEnd;return!(typeof v==='string'&&v.trim())||Date.parse(v)>Date.now();};
    const valid=s=>String(s.xam_active_account_v1 || '').toLowerCase()===owner &&
      (email ? proEmailOf(s)===email : !proEmailOf(s));
    const before=await state();
    if(!valid(before)) return changed;
    if(!email && !(proActiveOf(before) || licensed()))
      return {ok:false,code:'subscription_inactive'};
    if(!proPeriodOk(before))
      return {ok:false,code:'subscription_inactive'};
    const automatic=input.action==='next';
    if(automatic && (!(before[key] ?? before[legacy]) || running.get(key)>Date.now())) return {ok:true,job:null};
    if(automatic) running.set(key,Date.now()+45000);
    const token=''; // 令牌由 callXamProApi 注入，见文件头适配注
    try {
      const at=Date.now();
      const body={...input,owner,lang:msg.lang==='en'?'en':'zh'};
      // 0.1.45：收藏数只是本地展示计数，永不作追踪目标上送服务端
      if(input.values?.bookmarks!=null) {
        body.values={...input.values};
        delete body.values.bookmarks;
      }
      const data=await api('/api/pro/post-tracking',{method:'POST',token,timeoutMs:16000,body});
      const after=await state();
      if(!valid(after)) return changed;
      if(!email && !(proActiveOf(after) || licensed())) return {ok:false,code:'subscription_inactive'};
      if(typeof data?.active!=='boolean') return {ok:false,code:'connection'};
      // active 标记只是 automatic 轮询的本地闸：配额压满写不进去时
      // 不拖垮已成功的服务端请求（旧口径整请求误报 connection，
      // 用户重试 save/stop 反而重复操作）；标记下次请求再对齐。
      try {
        if((after[key] ?? after[legacy] ?? false)!==data.active) await local.set({[key]:data.active});
        if(legacy in after) await local.remove(legacy); // 迁移完成清 legacy 键，不只增不减
      } catch (e) {}
      // 本地趋势写失败不把已成功的服务端保存变成重试（0.1.45 同口径）
      if(data.ok) await updateHistory(local,key,input,data,at).catch(()=>{});
      return data;
    } catch(e) {
      if(e?.status>=500 || e?.status===408 || e?.reason==='invalid_response') return {ok:false,code:'connection'};
      // AbortError.code is a number, not a business error returned by the server.
      const code=typeof e?.code==='string' && e.code;
      return {ok:false,code:code || (e?.status?'rejected':'connection')};
    }
  }

  if(typeof module!=='undefined' && module.exports) module.exports={request,appendPoint,attachHistory,updateHistory};
  else (xp.bgHandlers ||= []).push((msg,sender,reply)=>{
    if(msg.type!=='xam:post-tracking') return;
    request(msg,sender,chrome,xp.background.callXamProApi).then(reply,()=>reply({ok:false,code:'connection'}));
    return true;
  });
})(globalThis);
