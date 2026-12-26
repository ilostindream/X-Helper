/* 对齐 XGuru 0.1.45 src/pro/visibility/settings.js：照搬为基线（storePerks
 * 入口+提醒设置表单结构/数值），原版命名空间→XAM；与原版的偏离点见文件内注，
 * 勿整文件覆盖。
 * 偏离（本地降级）：perks 图标原版 spirit.png 品牌图不跟，换本地
 * ai-sprite-core MASCOT_MINI_SVG；三语第三参 ja；每日检测为本地自查
 * （打开 X 时到期自动执行，文案如实写）；邮件通知无服务端通道，复选框
 * 禁用并标注暂不可用（强行提交 background 回原版 mail_unavailable 码）。 */
(function(root){
  'use strict';
  const xp=root.XAM ||= {};
  (xp.storePerks ||= []).push(L=>({
    id:'visibility',ic:(xp.aiSpriteCore&&xp.aiSpriteCore.MASCOT_MINI_SVG)||'',
    title:L('每日限流检测','Daily visibility checks','毎日の制限チェック'),
    desc:L('定时检测 1 个账号，保留近 30 天记录','Monitor 1 account with 30 days of history','1アカウントを定期チェック、30日分の記録を保持'),
  }));
  xp.visibilitySettings=function(s,T,esc,error){
    const saved=s.data?.settings&&typeof s.data.settings==='object'?s.data.settings:null;
    const enabled=saved?.handle===s.owner;
    const draft=s.draft&&typeof s.draft==='object'?s.draft:null;
    const bits={time:'09:00',zone:Intl.DateTimeFormat().resolvedOptions().timeZone,plugin:true,...saved,...draft};
    if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(String(bits.time||''))) bits.time='09:00';
    if(typeof bits.zone!=='string'||!bits.zone) bits.zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
    const check=(key,label,value)=>`<label>${label}<input type="checkbox" name="${key}" ${value?'checked':''}></label>`;
    const zones=new Set([bits.zone,Intl.DateTimeFormat().resolvedOptions().timeZone,'UTC','Asia/Shanghai',
      'Asia/Tokyo','Asia/Singapore','America/New_York','Europe/London',...(Intl.supportedValuesOf?.('timeZone')||[])]);
    return `<main><b>${esc(s.name)}</b>
      <p>${T('每天自动本地自查一次，打开 X 时到期执行。','One automatic local check a day, run when X is open and due.','毎日1回、X を開いたときに期限が来ていれば自動でローカル確認します。')}</p>
      ${saved&&!enabled?'<p>'+T('开启后将替换当前监测账号','Enabling replaces monitoring for','有効化すると現在の監視アカウントを置き換えます')+' @'+esc(saved.handle)+'</p>':''}
      <form id="vis-settings"><div class="v-box">
        ${check('enabled',T('每日自动检测','Daily check','毎日の自動チェック'),draft?.enabled??enabled)}
        <label>${T('检测时间','Time','チェック時刻')}<input type="time" required name="time" value="${esc(bits.time)}"></label>
        <label>${T('时区','Time zone','タイムゾーン')}<select name="zone">${Array.from(zones,z=>`<option ${z===bits.zone?'selected':''}>${esc(z)}</option>`).join('')}</select></label>
      </div><b>${T('提醒频率','Frequency','通知頻度')}</b><div class="v-box">
        <label>${T('每日摘要','Daily summary','毎日の概要')}<input type="radio" name="freq" value="daily" ${bits.changes?'':'checked'}></label>
        <label>${T('仅异常或恢复时','Only on changes','異常・回復時のみ')}<input type="radio" name="freq" value="changes" ${bits.changes?'checked':''}></label>
      </div><b>${T('通知方式','Channels','通知方法')}</b><div class="v-box">
        ${check('plugin',T('插件提醒','Extension','拡張機能'),bits.plugin)}
        <label>${T('邮件通知','Email','メール')}<small>${T('暂不可用','Unavailable','利用不可')}</small><input type="checkbox" name="mail" disabled></label>
      </div></form><p>${T('浏览器关闭时，下次打开 X 查看报告。','When offline, see the report next time you open X.','ブラウザを閉じている場合は、次に X を開いたときにレポートを確認してください。')}</p>${error}
      </main><footer><small>${T('每个会员监测 1 个账号','One account per member','会員ごとに1アカウント')}</small>
      <button class="v-go" type="submit" form="vis-settings" ${s.busy?'disabled':''}>${s.busy?T('保存中','Saving','保存中'):T('完成','Done','完了')}</button></footer>`;
  };
})(globalThis);
