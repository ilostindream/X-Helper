/* 对齐 XGuru 0.1.30 src/store/payout-feedback/background.js：照搬为基线，命名空间 XP→XAM、品牌换 X助手、消息/缓存键 xam 前缀；与原版的偏离点见文件内注，勿整文件覆盖。 */
// 适配（服务端差距）：原版 fetch xguru.org/api/payout-feedback 上报，按既有
// 口径不接 xguru.org；咱们服务端尚无反馈接收端点，发送通道诚实降级为
// 不发送、回 {ok:false,code:'server_pending'}（view 明说通道未上线、
// 暂未送达，不假造成功也不误导重试；第二轮深挖 2026-12-20）。
// 服务端上线接收端点后在此接 xhelper.pages.dev 即可，view 无需改。
(() => {
  'use strict';
  const xp = globalThis.XAM ||= {};
  (xp.bgHandlers ||= []).push((msg, sender, reply) => {
    if (msg.type !== 'xam:payout-feedback') return undefined;
    if (sender.id !== chrome.runtime.id || !sender.tab || sender.tab.incognito ||
        sender.frameId !== 0 || !/^https:\/\/(?:[a-z0-9-]+\.)?(?:x|twitter)\.com\//.test(sender.url || '')) return false;
    reply({ ok: false, code: 'server_pending' });
    return false;
  });
})();
