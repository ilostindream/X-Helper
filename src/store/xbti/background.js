/* 对齐 XGuru 0.1.31 src/store/xbti/background.js：照搬为基线，命名空间 XP→XAM、品牌换 X助手、消息/缓存键 xam 前缀；与原版的偏离点见文件内注，勿整文件覆盖。 */
// Store build only. Free sessions use the same first-party account cookie as login.
// 适配：存储键映射咱们 schema（xam_active_account_v1/xam_settings_v1/xam_acct:<handle>）；
// 服务端走 xhelper.pages.dev /api/pro/xbti（未上线，诚实失败不假造，见 background.js
// callXamProApi）；原版 cookie 会话登录咱们无等价物，proEmail 由宿主接线供给（变更文件段）。
(function(root) {
  'use strict';
  const xp = root.XAM ||= {};
  const changed = {ok:false,code:'account_changed'};
  async function request(msg,sender,browser,api) {
    const {owner,email,userId,input} = msg;
    const lookup=['lookup','feed'].includes(input?.action);
    if (sender.id !== browser.runtime.id || sender.frameId !== 0 || !sender.tab?.id || sender.tab.incognito ||
        !/^https:\/\/(?:[a-z0-9-]+\.)?(?:x|twitter)\.com\//.test(sender.url) || !/^[a-z0-9_]{1,15}$/.test(owner) ||
        (!lookup && !/^\d{1,25}$/.test(userId)) || !['self','lookup','feed','related','generate','publish'].includes(input?.action)) return changed;
    if (!lookup && (!email || typeof email !== 'string')) return {ok:false,code:'login_required'};
    const valid = async () => {
      const key = 'xam_acct:'+owner;
      const state = await browser.storage.local.get(['xam_active_account_v1','xam_settings_v1',key]);
      const known = state[key]?.userId;
      return String(state.xam_active_account_v1 || '').toLowerCase() === owner && (lookup || state.xam_settings_v1?.proEmail === email &&
        (!known || String(known) === userId));
    };
    if (!await valid()) return changed;
    try {
      const call=body=>api('/api/pro/xbti',{method:'POST',timeoutMs:24500,body});
      const account={handle:owner,userId,accountEmail:email,lang:msg.lang==='en'?'en':'zh'};
      const body=lookup?input:{...input,...account};
      if (body.action==='generate') {
        if ('ticket' in body || 'digest' in body) return changed;
        const bytes=new TextEncoder().encode(JSON.stringify(body));
        const hash=await crypto.subtle.digest('SHA-256',bytes);
        const digest=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
        const grant=await call({...account,action:'permit',digest});
        if (!grant?.ok || !grant.ticket || !await valid()) return changed;
        body.ticket=grant.ticket;
      }
      const res = await call(body);
      return await valid() ? res : changed;
    } catch (err) {
      const code = typeof err?.code === 'string' ? err.code : err?.status === 401 ? 'login_required' : 'connection';
      return {ok:false,code};
    }
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = {request};
  else (xp.bgHandlers ||= []).push((msg,sender,reply) => {
    if (msg.type !== 'xam:xbti') return;
    request(msg,sender,chrome,xp.background.callXamProApi).then(reply,()=>reply({ok:false,code:'connection'}));
    return true;
  });
})(globalThis);
