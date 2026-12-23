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
    const valid=s=>String(s.xam_active_account_v1 || '').toLowerCase()===owner &&
      (email ? s.xam_settings_v1?.proEmail===email : !s.xam_settings_v1?.proEmail);
    const before=await state();
    if(!valid(before)) return changed;
    if(!email && !(before.xam_settings_v1?.proActive || licensed()))
      return {ok:false,code:'subscription_inactive'};
    if(before.xam_settings_v1?.proPeriodEnd && !(Date.parse(before.xam_settings_v1.proPeriodEnd)>Date.now()))
      return {ok:false,code:'subscription_inactive'};
    const automatic=input.action==='next';
    if(automatic && (!(before[key] ?? before[legacy]) || running.get(key)>Date.now())) return {ok:true,job:null};
    if(automatic) running.set(key,Date.now()+45000);
    const token=''; // 令牌由 callXamProApi 注入，见文件头适配注
    try {
      const data=await api('/api/pro/post-tracking',{method:'POST',token,timeoutMs:16000,
        body:{...input,owner,lang:msg.lang==='en'?'en':'zh'}});
      const after=await state();
      if(!valid(after)) return changed;
      if(!email && !(after.xam_settings_v1?.proActive || licensed())) return {ok:false,code:'subscription_inactive'};
      if(typeof data?.active!=='boolean') return {ok:false,code:'connection'};
      // active 标记只是 automatic 轮询的本地闸：配额压满写不进去时
      // 不拖垮已成功的服务端请求（旧口径整请求误报 connection，
      // 用户重试 save/stop 反而重复操作）；标记下次请求再对齐。
      try {
        if((after[key] ?? after[legacy] ?? false)!==data.active) await local.set({[key]:data.active});
        if(legacy in after) await local.remove(legacy); // 迁移完成清 legacy 键，不只增不减
      } catch (e) {}
      return data;
    } catch(e) {
      if(e?.status>=500 || e?.status===408 || e?.reason==='invalid_response') return {ok:false,code:'connection'};
      // AbortError.code is a number, not a business error returned by the server.
      const code=typeof e?.code==='string' && e.code;
      return {ok:false,code:code || (e?.status?'rejected':'connection')};
    }
  }

  if(typeof module!=='undefined' && module.exports) module.exports={request};
  else (xp.bgHandlers ||= []).push((msg,sender,reply)=>{
    if(msg.type!=='xam:post-tracking') return;
    request(msg,sender,chrome,xp.background.callXamProApi).then(reply,()=>reply({ok:false,code:'connection'}));
    return true;
  });
})(globalThis);
