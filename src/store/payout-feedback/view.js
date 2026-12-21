/* 对齐 XGuru 0.1.30 src/store/payout-feedback/view.js：照搬为基线，命名空间 XP→XAM、品牌换 X助手、消息/缓存键 xam 前缀；与原版的偏离点见文件内注，勿整文件覆盖。 */
(function (root) {
  'use strict';

  const CSS = `
.pf { color:inherit; text-align:left; }
.pf summary { width:fit-content; margin:10px auto 0; padding:3px 6px; color:inherit; opacity:.78; font:500 12px/1.4 system-ui,sans-serif; cursor:pointer; }
.pf-compact summary { margin:0 0 0 auto; }
.pf form { margin-top:8px; padding:12px; border:1px solid #8999a655; border-radius:12px; background:#8999a612; color:inherit; font:13px/1.4 system-ui,sans-serif; white-space:normal; }
.pf fieldset { border:0; padding:0; margin:0 0 10px; }
.pf legend { font-weight:700; padding:0 0 6px; }
.pf-options { display:flex; gap:8px; }
.pf-options label { flex:1; display:flex; gap:6px; justify-content:center; align-items:center; border:1px solid #8999a677; padding:7px; border-radius:8px; cursor:pointer; }
.pf-options label:has(:checked) { background:#1d9bf022; border-color:#1d9bf0; }
.pf input { accent-color:#137fc4; }
.pf textarea { display:block; box-sizing:border-box; width:100%; min-height:58px; margin:5px 0 8px; padding:8px; border:1px solid #8999a677; border-radius:8px; background:transparent; color:inherit; font:inherit; resize:vertical; }
.pf-actions { display:flex; gap:8px; align-items:center; justify-content:flex-end; }
.pf button { color:#fff; background:#137fc4; border:0; border-radius:8px; padding:7px 12px; font:600 13px/1.4 system-ui,sans-serif; cursor:pointer; }
.pf button:disabled { opacity:.65; cursor:default; }
`;

  function mount(slot, row, opts) {
    if (!slot || !row?.snapshot) return;
    const t = (zh, en) => opts.lang === 'en' ? en : zh;
    const direction = row.delta > 0 ? 'low' : row.delta < 0 ? 'high' : '';
    const entry = opts.compact ? t('纠错', 'Report an issue') : t('预估不准？反馈一下', 'Forecast off? Send feedback');
    slot.innerHTML = `<style>${CSS}</style><details class="pf${opts.compact ? ' pf-compact' : ''}"><summary>${entry}</summary>
      <form><fieldset><legend>${t('预估偏差', 'Forecast error')}</legend><div class="pf-options">
        <label><input type="radio" name="direction" value="high" required${direction === 'high' ? ' checked' : ''}>${t('预估偏高', 'Too high')}</label>
        <label><input type="radio" name="direction" value="low" required${direction === 'low' ? ' checked' : ''}>${t('预估偏低', 'Too low')}</label>
      </div></fieldset>
      <label>${t('原因（选填）', 'Reason (optional)')}<textarea maxlength="1000" name="reason" placeholder="${t('说说你发现的问题', 'Describe what you noticed')}"></textarea></label>
      <div class="pf-actions"><span role="status"></span><button type="submit">${t('提交反馈', 'Send feedback')}</button></div></form></details>`;
    const details = slot.querySelector('details');
    const form = slot.querySelector('form');
    const status = slot.querySelector('[role="status"]');
    const button = slot.querySelector('button');
    let id;
    details.addEventListener('toggle', () => {
      if (details.open) button.scrollIntoView({ block: 'nearest' });
    });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (button.disabled) return;
      const fields = new FormData(form);
      const { lo, hi, from, to, updatedAt, rpmMid, rpmLo, rpmHi, calibrationMode, referencePer10k, perDay, projected, forecastVersion, impV, projectedImpV, covered, days, fromHistory } = row.snapshot;
      const record = {
        id: id ||= crypto.randomUUID(), date: row.date, actual: row.actual, forecast: row.estimated,
        direction: fields.get('direction'), reason: fields.get('reason').trim(),
        inputs: { lo, hi, from, to, updatedAt, rpmMid, rpmLo, rpmHi, calibrationMode, referencePer10k, perDay, projected, forecastVersion, impV, projectedImpV, covered, days, fromHistory },
      };
      button.disabled = true;
      status.textContent = t('正在提交…', 'Sending…');
      const reply = await chrome.runtime.sendMessage({ type: 'xam:payout-feedback', record }).catch(() => null);
      // 降级诚实性（第二轮深挖）：服务端接收端点未上线时 background 回
      // code:'server_pending'，重试必然再失败，原版「提交失败，请重试」
      // 会误导用户反复提交；改项目既有口径（ai-brain-core endpoint_missing
      // 「服务端接口尚未上线」）明说未上线。真失败（无 code）保留原版文案。
      status.textContent = reply?.ok ? t('已收到反馈', 'Feedback received')
        : reply?.code === 'server_pending' ? t('反馈通道尚未上线，暂未送达', 'Feedback channel not live yet — not sent')
        : t('提交失败，请重试', 'Could not send. Try again.');
      if (reply?.ok) form.querySelector('fieldset').disabled = form.querySelector('textarea').disabled = true;
      else button.disabled = false;
    });
  }

  root.XAM.payoutCelebration.registerFooter(mount);
})(globalThis);
