/* X助手 —— AI 小推交互（v1.9.169）
 * 仅在设置页运行；统一调用用户自填的 AI 接口，不写入 X，不自动发送。 */
(function () {
  'use strict';
  const G = (typeof window !== 'undefined' && window) || globalThis;
  G.XAM = G.XAM || {};
  const C = G.XAM.aiSpriteCore;
  if (!C) return;
  const t = (s) => (typeof G.XAM.t === 'function' ? G.XAM.t(s) : s);
  const $ = (id) => document.getElementById(id);
  // 第十六轮 C：统一复制通道（text-core copyText：拒绝降级 execCommand、空文本不覆盖剪贴板）
  const copyTextShared = (txt) => { const T = G.XAM && G.XAM.Text; if (T && T.copyText) return T.copyText(txt); try { return navigator.clipboard.writeText(String(txt || '')).then(() => true, () => false); } catch (e) { return Promise.resolve(false); } };
  let activeTask = 'write';
  let busy = false;
  let lastFocus = null;
  let flying = false;

  function renderTasks() {
    const box = $('asTasks');
    if (!box) return;
    box.innerHTML = '';
    C.TASKS.forEach((id) => {
      const labels = {
        write: t('写作'), polish: t('润色'), rewrite: t('改写'), translate: t('翻译'),
        summarize: t('总结'), reply: t('评论回复'), topics: t('选题')
      };
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'as-task' + (id === activeTask ? ' on' : '');
      b.dataset.task = id;
      b.setAttribute('aria-pressed', id === activeTask ? 'true' : 'false');
      b.textContent = labels[id];
      b.addEventListener('click', (e) => { if (e.isTrusted === false) return; selectTask(id); }); // 合成 click 不切任务（动作只认真实点击）
      box.appendChild(b);
    });
    $('asLangRow').hidden = activeTask !== 'translate';
  }

  function selectTask(id) {
    activeTask = C.normalizeTask(id);
    renderTasks();
    setStatus('');
  }

  function setStatus(message, isError) {
    const el = $('asStatus');
    if (!el) return;
    el.textContent = message || '';
    el.className = 'as-status' + (isError ? ' is-error' : '');
  }

  function reducedMotion() {
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
    catch (e) { return false; }
  }

  function placeFlight(from, to, done) {
    if (!from || !to || reducedMotion() || typeof from.getBoundingClientRect !== 'function') { done(); return; }
    const a = from.getBoundingClientRect();
    const b = to.getBoundingClientRect();
    if (!a.width || !b.width) { done(); return; }
    const flyingEl = document.createElement('span');
    flyingEl.className = 'as-fly is-flying';
    flyingEl.innerHTML = C.SPRITE_SVG;
    flyingEl.style.left = Math.round(a.left + a.width / 2 - 28) + 'px';
    flyingEl.style.top = Math.round(a.top + a.height / 2 - 28) + 'px';
    document.body.appendChild(flyingEl);
    const dx = b.left + b.width / 2 - (a.left + a.width / 2);
    const dy = b.top + b.height / 2 - (a.top + a.height / 2);
    const arc = Math.min(90, Math.max(24, Math.abs(dx) / 4));
    const frames = [
      { transform: 'translate(0,0) rotate(0deg) scale(1)', opacity: 1, offset: 0 },
      { transform: 'translate(' + (dx * .48) + 'px,' + (dy * .48 - arc) + 'px) rotate(-7deg) scale(1.1)', opacity: 1, offset: .55 },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(0deg) scale(1)', opacity: 1, offset: 1 }
    ];
    flying = true;
    const finish = () => { try { flyingEl.remove(); } catch (e) {} flying = false; done(); };
    if (typeof flyingEl.animate === 'function') {
      const anim = flyingEl.animate(frames, { duration: 620, easing: 'cubic-bezier(.22,.8,.24,1)' });
      anim.onfinish = finish;
      anim.oncancel = finish;
    } else {
      flyingEl.style.transition = 'transform .5s ease, opacity .5s ease';
      requestAnimationFrame(() => { flyingEl.style.transform = 'translate(' + dx + 'px,' + dy + 'px)'; });
      setTimeout(finish, 520);
    }
  }

  function openPanel() {
    const panel = $('asPanel');
    const source = $('asLaunch');
    const target = $('asPanelSprite');
    if (!panel || !panel.hidden || flying) return;
    lastFocus = document.activeElement;
    source.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
    panel.hidden = false;
    document.body.classList.add('as-modal-open');
    target.classList.add('is-hidden');
    source.classList.add('is-hidden');
    // 等面板完成布局后再取目标位置，避免飞到 (0,0)。
    requestAnimationFrame(() => placeFlight(source, target, () => {
      target.classList.remove('is-hidden');
      const input = $('asInput');
      if (input) setTimeout(() => input.focus(), 0);
    }));
  }

  function closePanel() {
    const panel = $('asPanel');
    const source = $('asLaunch');
    const target = $('asPanelSprite');
    if (!panel || panel.hidden || flying) return;
    const finish = () => {
      panel.hidden = true;
      document.body.classList.remove('as-modal-open');
      target.classList.remove('is-hidden');
      source.classList.remove('is-hidden');
      if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
    };
    source.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
    source.classList.add('is-hidden');
    target.classList.add('is-hidden');
    placeFlight(target, source, finish);
  }

  function callAI(payload) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage({ type: 'xam_ai', payload }, (res) => {
          const err = chrome.runtime && chrome.runtime.lastError;
          resolve(err ? { ok: false, error: t('扩展已更新，请刷新页面后重试') } : res);
        });
      } catch (e) {
        resolve({ ok: false, error: t('扩展已更新，请刷新页面后重试') });
      }
    });
  }

  async function generate() {
    if (busy) return;
    const input = $('asInput'), output = $('asOutput');
    const text = C.cleanInput(input && input.value);
    if (!text) { setStatus(t('请先输入内容'), true); if (input) input.focus(); return; }
    busy = true;
    const run = $('asRun');
    const runWasFocused = run && document.activeElement === run;
    if (run) run.disabled = true;
    setStatus(t('小推正在处理…'));
    let res;
    try {
      const p = C.buildPrompt(activeTask, text, ($('asLang') || {}).value, t);
      res = await callAI({ system: p.system, user: p.user, useStyle: true, maxTokens: 900 });
    } catch (e) {
      res = { ok: false, error: t('生成失败，请检查 AI 接口配置') };
    } finally {
      // 第十九轮 C：抛错也恢复 busy/按钮/焦点，不卡死
      busy = false;
      if (run) {
        run.disabled = false;
        if (runWasFocused && (!document.activeElement || document.activeElement === document.body)) run.focus({ preventScroll: true });
      }
    }
    if (!res || !res.ok) {
      setStatus((res && res.error) || t('生成失败，请检查 AI 接口配置'), true);
      return;
    }
    if (output) output.value = (window.XAM&&window.XAM.Text&&window.XAM.Text.sanitizeDraft?window.XAM.Text.sanitizeDraft(res.text):String(res.text||'').trim());
    setStatus(t('完成，内容可编辑；发送前请自行确认'));
  }

  async function copyOutput() {
    const text = (window.XAM&&window.XAM.Text&&window.XAM.Text.sanitizeDraft?window.XAM.Text.sanitizeDraft(($('asOutput')||{}).value):(($('asOutput')||{}).value||'').trim());
    if (!text) { setStatus(t('还没有可复制的内容'), true); return; }
    // 第十六轮 C：writeText 被拒也降级（此前只在 API 缺失时降级）
    if (await copyTextShared(text)) setStatus(t('已复制，可粘贴到 X 的编辑框；不会自动发送'));
    else setStatus(t('复制失败，请手动选中内容'), true);
  }

  function clearAll() {
    const input = $('asInput'), output = $('asOutput');
    if (input) input.value = '';
    if (output) output.value = '';
    setStatus('');
  }

  /* 小推形象选择：五款皮肤（robot-v2 小机器人默认 / fox / crown-ghost /
   * lucky-cat / retro-tv，自定义槽排最后），与工作台设置页同键 aiSpriteSkin。预览走
   * core skinSvg(id,'main')，core 未带皮肤 API 时占位 ✦ 不崩；点选先
   * setSkin 即时刷新本页精灵，再经 options 注入的回调落盘。 */
  const L3 = (zh, en, ja) => { try { const l = G.XAM.I18n && G.XAM.I18n.getLang(); return l === 'en' ? en : l === 'ja' ? ja : zh; } catch (e) { return zh; } };
  const SKIN_FALLBACK = [
    { id: 'fox', name: { zh: '狐狸', en: 'Fox', ja: 'キツネ' } },
    { id: 'robot-v2', name: { zh: '小机器人', en: 'Mini Robot', ja: 'ミニロボット' } },
    { id: 'crown-ghost', name: { zh: '皇冠幽灵', en: 'Crown Ghost', ja: '王冠ゴースト' } },
    { id: 'lucky-cat', name: { zh: '招财猫', en: 'Lucky Cat', ja: '招き猫' } },
    { id: 'retro-tv', name: { zh: '复古小电视', en: 'Retro TV', ja: 'レトロテレビ' } },
  ];
  let curSkin = 'robot-v2';
  let customSvg = '';
  let registeredCustomSvg = null;
  function normSkin(id) {
    // custom 只在 core 已登记自定义图时成立，无图/core 缺失回默认 robot-v2；
    // 五款内置认本地清单（被砍/非法值回默认 robot-v2）
    if (id === 'custom') {
      if (C.normalizeSkin) { try { return C.normalizeSkin(id) === 'custom' ? 'custom' : 'robot-v2'; } catch (e) {} }
      return 'robot-v2';
    }
    if (SKIN_FALLBACK.some((x) => x.id === id)) return id;
    if (Array.isArray(C.SKINS) && C.SKINS.some((x) => x && x.id === id)) return id;
    return 'robot-v2';
  }
  function skinList() {
    const list = ((C.SKINS && C.SKINS.length) ? C.SKINS.slice() : SKIN_FALLBACK.slice())
      .filter((x) => x.id !== 'custom'); // 自定义槽单独渲染在五款之后
    const have = list.map((x) => x.id);
    SKIN_FALLBACK.forEach((x) => { if (have.indexOf(x.id) < 0) list.push(x); });
    return list;
  }
  function registerCustom() {
    if (customSvg === registeredCustomSvg) return;
    registeredCustomSvg = customSvg;
    if (C.registerCustomSkin) { try { C.registerCustomSkin(customSvg); } catch (e) {} }
  }
  // 自定义皮肤眨眼接线（第十九批扩面，options 此前未接）：core 已由
  // options.html 在本文件前加载。variant 清单读 core
  // CUSTOM_BLINK_VARIANTS，逐 variant 只认 src 与正常帧逐字一致的
  // img（启动钮/面板 main、皮肤预览 main、许可区 perk-*），表情/
  // 皇冠派生图不动；周期走 core 默认 4400ms（本页 cp-m-blink 4.4s
  // 同节奏）。已接线打标记防重复渲染叠定时器，皮肤切走/元素移除
  // core 自动停。预览图仅 custom 为当前皮肤时眨（core 门禁），非
  // 当前时只作静态预览。返回本次新接线数。
  function wireCustomBlink(scope) {
    if (!scope || typeof scope.querySelectorAll !== 'function'
      || !C.startCustomBlink || !C.customBlinkFrames) return 0;
    const imgs = Array.from(scope.querySelectorAll('img.xh-custom-skin, img.ws-skin-svg'))
      .filter((img) => img && !img.__xhCustomBlink);
    if (!imgs.length) return 0;
    const variants = Array.isArray(C.CUSTOM_BLINK_VARIANTS)
      && C.CUSTOM_BLINK_VARIANTS.length ? C.CUSTOM_BLINK_VARIANTS : ['main'];
    let wired = 0;
    variants.forEach((variant) => {
      let plan = null;
      try { plan = C.customBlinkFrames(variant); } catch (e) {}
      if (!plan || !plan.frames || !plan.frames[0] || !plan.frames[0].src) return;
      const normalSrc = plan.frames[0].src;
      imgs.forEach((img) => {
        if (img.__xhCustomBlink || img.getAttribute('src') !== normalSrc) return;
        try {
          const handle = C.startCustomBlink(img, { variant });
          if (handle) { img.__xhCustomBlink = handle; wired++; }
        } catch (e) {}
      });
    });
    return wired;
  }
  G.XAM.aiSpriteWireCustomBlink = wireCustomBlink; // options 许可区 perk 行复用
  function refreshSprite() {
    const a = $('asLaunch'), b = $('asPanelSprite');
    if (a) { a.innerHTML = C.SPRITE_SVG; wireCustomBlink(a); }
    if (b) { b.innerHTML = C.SPRITE_SVG; wireCustomBlink(b); }
  }
  function renderSkinPicker(current, custom) {
    const row = $('asSkinRow');
    if (typeof custom === 'string') customSvg = custom;
    registerCustom(); // 先登记自定义图再归一，custom 无图回默认 robot-v2
    curSkin = normSkin(current == null ? curSkin : current);
    if (C.setSkin) { try { C.setSkin(curSkin); } catch (e) {} }
    refreshSprite();
    if (typeof G.XAM.refreshLicPerks === 'function') { try { G.XAM.refreshLicPerks(); } catch (e) {} } // 许可区 perk 随皮肤重建+眨眼
    if (!row) return;
    row.innerHTML = '';
    row.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(72px,1fr));gap:8px;align-items:start;width:100%;min-width:0;box-sizing:border-box';
    skinList().forEach((sk) => {
      const on = sk.id === curSkin;
      const nm = (sk.name && (sk.name[L3('zh', 'en', 'ja')] || sk.name.zh)) || sk.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'as-skin-card' + (on ? ' on' : '');
      btn.dataset.skin = sk.id;
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.setAttribute('aria-label', nm);
      btn.title = nm;
      btn.style.cssText = 'display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:4px;width:100%;min-width:0;box-sizing:border-box;padding:8px 2px;border-radius:14px;cursor:pointer;background:transparent;color:inherit;border:2px solid ' + (on ? '#1d9bf0' : 'rgba(127,127,127,.35)');
      const pv = document.createElement('span');
      pv.style.cssText = 'display:block;width:52px;height:48px;pointer-events:none';
      let svg = '';
      if (C.skinSvg) { try { svg = C.skinSvg(sk.id, 'main') || ''; } catch (e) {} }
      pv.innerHTML = svg || '<span aria-hidden="true" style="display:grid;place-items:center;width:100%;height:100%;font-size:22px">✦</span>';
      const lb = document.createElement('span');
      lb.textContent = nm;
      lb.style.cssText = 'font-size:11px;line-height:1.2;text-align:center;pointer-events:none;max-width:100%;overflow-wrap:anywhere';
      btn.appendChild(pv);
      btn.appendChild(lb);
      btn.addEventListener('click', (e) => { if (e.isTrusted === false) return; pickSkin(sk.id); }); // 合成 click 不换肤不落盘
      row.appendChild(btn);
    });
    // 自定义上传槽（五款之后）：有图预览（img 隔离）+点选+替换/删除，无图上传
    const hasCustom = !!customSvg;
    const customOn = curSkin === 'custom';
    const card = document.createElement('div');
    card.className = 'as-skin-card as-skin-custom' + (customOn ? ' on' : '');
    card.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:4px;width:100%;min-width:0;box-sizing:border-box;padding:8px 2px;border-radius:14px;border:2px solid ' + (customOn ? '#1d9bf0' : 'rgba(127,127,127,.35)');
    const fileInp = document.createElement('input');
    fileInp.type = 'file';
    fileInp.id = 'asSkinCustomFile';
    fileInp.accept = '.svg,image/svg+xml';
    fileInp.hidden = true;
    fileInp.addEventListener('change', (e) => {
      if (e.isTrusted === false) return;
      const f = fileInp.files && fileInp.files[0];
      fileInp.value = '';
      if (f) importCustomSkin(f);
    });
    const mainBtn = document.createElement('button');
    mainBtn.type = 'button';
    mainBtn.dataset.skin = 'custom';
    mainBtn.setAttribute('aria-pressed', customOn ? 'true' : 'false');
    mainBtn.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:4px;width:100%;min-width:0;border:0;background:transparent;color:inherit;cursor:pointer;padding:0;font:inherit';
    const pv = document.createElement('span');
    pv.style.cssText = 'display:block;width:52px;height:48px;pointer-events:none';
    if (hasCustom) {
      let svg = '';
      if (C.skinSvg) { try { svg = C.skinSvg('custom', 'main') || ''; } catch (e) {} }
      pv.innerHTML = svg || '<span aria-hidden="true" style="display:grid;place-items:center;width:100%;height:100%;font-size:22px">✦</span>';
    } else {
      pv.innerHTML = '<span aria-hidden="true" style="display:grid;place-items:center;width:100%;height:100%;font-size:22px;border:1.5px dashed rgba(127,127,127,.5);border-radius:10px;box-sizing:border-box">+</span>';
    }
    const lb = document.createElement('span');
    lb.textContent = hasCustom ? L3('自定义', 'Custom', 'カスタム') : L3('自定义上传', 'Custom upload', 'カスタムアップロード');
    lb.style.cssText = 'font-size:11px;line-height:1.2;text-align:center;pointer-events:none;max-width:100%;overflow-wrap:anywhere';
    mainBtn.appendChild(pv);
    mainBtn.appendChild(lb);
    mainBtn.addEventListener('click', (e) => {
      if (e.isTrusted === false) return; // 合成 click 不换肤/不开文件选择
      if (hasCustom) pickSkin('custom'); else fileInp.click();
    });
    card.appendChild(mainBtn);
    if (hasCustom) {
      const ops = document.createElement('span');
      ops.style.cssText = 'display:flex;gap:8px';
      const mkOp = (txt, fn) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = txt;
        b.style.cssText = 'border:0;background:transparent;color:#1d9bf0;font-size:11px;font-weight:600;cursor:pointer;padding:1px 2px;font:inherit';
        b.addEventListener('click', (e) => { if (e.isTrusted === false) return; fn(); });
        return b;
      };
      ops.appendChild(mkOp(L3('替换', 'Replace', '差し替え'), () => fileInp.click()));
      ops.appendChild(mkOp(L3('删除', 'Delete', '削除'), deleteCustomSkin));
      card.appendChild(ops);
    }
    card.appendChild(fileInp);
    row.appendChild(card);
    const note = document.createElement('div');
    note.style.cssText = 'grid-column:1/-1;width:100%;min-width:0;font-size:12px;line-height:1.5;opacity:.75;overflow-wrap:anywhere';
    note.textContent = L3(
      '给小推换上自定义 SVG：上限 200KB，上传后自动净化（剥脚本/外链）并隔离渲染。图层规范：viewBox 0 0 120 120，图层 id 用 layer-shadow（阴影）/layer-stars（星光）/layer-character（身体）/eyes-default（眼睛）/mouth-default（嘴巴），表情、迷你裁切与徽记叠加会自动派生；无分层时全状态同一张图，靠容器动画弹跳倾斜。',
      'Give XBot a custom SVG (up to 200KB); uploads are sanitized (scripts/external links stripped) and rendered isolated. Layer spec: viewBox 0 0 120 120 with layer ids layer-shadow / layer-stars / layer-character / eyes-default / mouth-default — expressions, mini crop and badges derive automatically. Without layers, one image is used everywhere with container bounce/tilt animation.',
      'XBotにカスタム SVG を設定（200KB まで）。アップロード時に浄化（スクリプト/外部リンク除去）し隔離表示します。レイヤー仕様：viewBox 0 0 120 120、id は layer-shadow / layer-stars / layer-character / eyes-default / mouth-default。表情・ミニ切り抜き・バッジは自動生成。レイヤーが無い場合は全状態同じ画像で、コンテナのアニメーションで動きます。');
    row.appendChild(note);
    wireCustomBlink(row); // 皮肤预览 main 眨眼（custom 当前时）
  }
  // 自定义上传：只读文件文本→core 净化→失败提示中文原因不落盘；
  // 成功经 options 回调同键落盘（aiSpriteCustomSvg + aiSpriteSkin）。
  async function importCustomSkin(file) {
    try {
      if (!(file.size > 0)) { setStatus(L3('文件内容为空，请选择 SVG 文件', 'File is empty — choose an SVG file', 'ファイルが空です。SVG を選んでください'), true); return; }
      if (file.size > 200 * 1024) { setStatus(L3('文件超过 200KB 上限，请压缩或简化图形后重试', 'File exceeds the 200KB limit — simplify the artwork and retry', '200KB を超えています。図形を簡略化して再試行してください'), true); return; }
      const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      if (!C.sanitizeCustomSvg) { setStatus(t('保存失败，请重试'), true); return; }
      const r = C.sanitizeCustomSvg(text);
      if (!r.ok) { setStatus(r.reason, true); return; }
      renderSkinPicker('custom', r.svg);
      if (typeof G.XAM.aiSpriteCustomPick === 'function') G.XAM.aiSpriteCustomPick(r.svg, 'custom');
      setStatus(L3('自定义形象已生效', 'Custom look applied', 'カスタム表示を適用しました'));
    } catch (e) {
      setStatus(L3('读取失败，请确认文件是 UTF-8 编码的 SVG', 'Could not read the file — make sure it is a UTF-8 SVG', '読み込めませんでした。UTF-8 の SVG か確認してください'), true);
    }
  }
  function deleteCustomSkin() {
    const next = curSkin === 'custom' ? 'robot-v2' : curSkin;
    renderSkinPicker(next, '');
    if (typeof G.XAM.aiSpriteCustomPick === 'function') G.XAM.aiSpriteCustomPick('', next);
  }
  function pickSkin(id) {
    const next = normSkin(id);
    renderSkinPicker(next); // setSkin + 本页精灵即时刷新
    if (typeof G.XAM.aiSpriteSkinPick === 'function') G.XAM.aiSpriteSkinPick(next);
  }
  G.XAM.aiSpriteSkinUI = { render: renderSkinPicker, pick: pickSkin, current: () => curSkin };

  function init() {
    if (!$('asLaunch') || !$('asPanel') || !$('asTasks')) return;
    refreshSprite();
    renderSkinPicker(); // 先默认皮肤占位，options fill 读到存量后重渲染
    // 动作只认真实点击：合成 click 不开/关面板、不生成
    //（烧 AI Key）/不写剪贴板/不清内容；原生 button 键盘激活为 trusted。
    const trusted = (fn) => (e) => { if (e.isTrusted !== false) fn(); };
    $('asLaunch').addEventListener('click', trusted(openPanel));
    $('asClose').addEventListener('click', trusted(closePanel));
    $('asReturn').addEventListener('click', trusted(closePanel));
    $('asRun').addEventListener('click', trusted(generate));
    $('asCopy').addEventListener('click', trusted(copyOutput));
    $('asClear').addEventListener('click', trusted(clearAll));
    document.addEventListener('keydown', (e) => {
      // 合成/已处理 Esc 不关层
      if (e.key === 'Escape' && !e.isComposing && e.keyCode !== 229 && e.isTrusted !== false && !e.defaultPrevented && !$('asPanel').hidden) closePanel();
    });
    renderTasks();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
