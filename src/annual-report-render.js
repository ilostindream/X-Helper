/* 对齐 XGuru 0.1.29 src/store/annual-report/render.js：照搬为基线，命名空间 XP→XAM、品牌换 X助手；与原版的偏离点见文件内注，勿整文件覆盖。 */
/*
 * 2026 年度数据报告 Canvas 海报渲染引擎：
 * 支持 9 套风格模板（含 Pro 黑金）高保真绘制，内置 3D 盲盒贴纸加载与矢量小精灵兜底、二维码绘制、隐私金额脱敏。
 */
(function (root) {
  'use strict';

  const FONT = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Segoe UI", Roboto, sans-serif';
  const DATA = () => (root.XAM && root.XAM.annualReportData) || null /* 依赖由 manifest 顺序装配，Node 单测须先装配 global.XAM */;
  const COPY = () => (root.XAM && root.XAM.annualReportCopy) || null /* 依赖由 manifest 顺序装配，Node 单测须先装配 global.XAM */;
  const PRO_AR = () => {
    if (root.XAM && root.XAM.annualReportPro) return root.XAM.annualReportPro;
    if (typeof require === 'function') {
      try { return null; } catch (_) {}
    }
    return null;
  };
  const SHARE = () => (root.XAM && root.XAM.share) || null;
  const QR = () => (root.XAM && root.XAM.qr) || null /* 依赖由 manifest 顺序装配，Node 单测须先装配 global.XAM */;

  function getAssetUrl(relPath, opts) {
    if (opts && opts.assetBase) {
      return String(opts.assetBase).replace(/\/+$/, '') + '/' + relPath;
    }
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getURL === 'function') {
        return chrome.runtime.getURL(relPath);
      }
    } catch (_) {}
    return '';
  }

  async function loadImg(url, timeoutMs = 4500) {
    if (!url) return null;
    const S = SHARE();
    if (S && typeof S.loadBitmap === 'function') {
      try {
        const sig = typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(timeoutMs) : undefined;
        return await S.loadBitmap(url, sig);
      } catch (_) {}
    }
    if (typeof Image === 'undefined') return null;
    return await new Promise((resolve) => {
      const img = new Image();
      if (/^https?:/i.test(url)) img.crossOrigin = 'anonymous';
      const timer = setTimeout(() => resolve(null), timeoutMs);
      img.onload = () => { clearTimeout(timer); resolve(img); };
      img.onerror = () => { clearTimeout(timer); resolve(null); };
      img.src = url;
    });
  }

  function rr(g, x, y, w, h, r) {
    const rad = Math.max(0, Math.min(r, w / 2, h / 2));
    g.beginPath();
    g.moveTo(x + rad, y);
    g.arcTo(x + w, y, x + w, y + h, rad);
    g.arcTo(x + w, y + h, x, y + h, rad);
    g.arcTo(x, y + h, x, y, rad);
    g.arcTo(x, y, x + w, y, rad);
    g.closePath();
  }

  function setFont(g, size, weight = 600) {
    g.font = `${weight} ${size}px ${FONT}`;
  }

  function fitText(g, text, maxW) {
    const s = String(text == null ? '' : text);
    if (g.measureText(s).width <= maxW) return s;
    const chars = Array.from(s);
    while (chars.length > 1 && g.measureText(chars.join('') + '…').width > maxW) chars.pop();
    return chars.join('') + '…';
  }

  function wrapLines(g, text, maxW, maxLines) {
    const words = Array.from(String(text || '').replace(/\s+/g, ' ').trim());
    const lines = [];
    let cur = '';
    for (const ch of words) {
      const next = cur + ch;
      if (g.measureText(next).width > maxW && cur) {
        lines.push(cur);
        cur = ch;
        if (lines.length >= maxLines) break;
      } else {
        cur = next;
      }
    }
    if (cur && lines.length < maxLines) lines.push(cur);
    if (lines.length === maxLines && words.length > lines.join('').length) {
      lines[maxLines - 1] = fitText(g, lines[maxLines - 1], maxW);
    }
    return lines;
  }

  function fmtImp(n, lang) {
    return COPY().fmtImp(n, lang);
  }

  function fmtMoney(n, hideMoney) {
    if (hideMoney) return '$*,***';
    const v = Math.max(0, Number(n) || 0);
    return '$' + v.toLocaleString('en-US', { minimumFractionDigits: v >= 1000 ? 0 : 2, maximumFractionDigits: 2 });
  }

  function fmtMoneyExact(n, hideMoney) {
    if (hideMoney) return '$*,***';
    const v = Math.max(0, Number(n) || 0);
    return '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  let activeLogoImg = null;

  function drawQr(g, url, x, y, size, opts) {
    const Q = QR();
    if (!Q || typeof Q.draw !== 'function') return;
    const o = opts || {};
    const merged = o.logo !== undefined ? o : Object.assign({ logo: activeLogoImg }, o);
    Q.draw(g, url || 'https://xhelper.yoxp.com/', x, y, size, merged);
  }

  function drawAvatar(g, img, cx, cy, r, fallbackChar) {
    g.save();
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.closePath();
    g.clip();
    if (img) {
      const iw = img.width || r * 2;
      const ih = img.height || r * 2;
      const scale = Math.max((r * 2) / iw, (r * 2) / ih);
      g.drawImage(img, cx - (iw * scale) / 2, cy - (ih * scale) / 2, iw * scale, ih * scale);
    } else {
      const gr = g.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
      gr.addColorStop(0, '#38bdf8');
      gr.addColorStop(1, '#1d9bf0');
      g.fillStyle = gr;
      g.fillRect(cx - r, cy - r, r * 2, r * 2);
      g.fillStyle = '#ffffff';
      setFont(g, Math.round(r * 0.9), 800);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(fallbackChar || 'X').slice(0, 1).toUpperCase(), cx, cy + 2);
    }
    g.restore();
  }

  function drawVerifiedCheck(g, cx, cy, r, color = '#1d9bf0') {
    g.save();
    g.fillStyle = color;
    g.beginPath();
    const pts = 16;
    for (let i = 0; i < pts; i++) {
      const ang = (i * Math.PI * 2) / pts;
      const rad = i % 2 === 0 ? r : r * 0.84;
      const px = cx + Math.cos(ang) * rad;
      const py = cy + Math.sin(ang) * rad;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.fill();
    g.strokeStyle = color === '#ffffff' ? '#1d9bf0' : '#ffffff';
    g.lineWidth = Math.max(2, r * 0.22);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(cx - r * 0.36, cy + r * 0.04);
    g.lineTo(cx - r * 0.08, cy + r * 0.32);
    g.lineTo(cx + r * 0.4, cy - r * 0.26);
    g.stroke();
    g.restore();
  }

  function drawFallbackSpirit(g, cx, cy, size, accentColor) {
    g.save();
    const s = size / 200;
    g.translate(cx - 100 * s, cy - 90 * s);
    g.scale(s, s);
    const lobes = [[100, 56, 36], [136, 76, 30], [142, 110, 31], [116, 130, 28], [82, 130, 28], [60, 70, 32], [58, 108, 28], [98, 96, 38]];
    const gr = g.createLinearGradient(50, 20, 150, 150);
    gr.addColorStop(0, '#4cc4ff');
    gr.addColorStop(1, '#0977df');
    g.fillStyle = gr;
    for (const [lx, ly, lr] of lobes) {
      g.beginPath();
      g.arc(lx, ly, lr, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#7c3aed';
    g.beginPath();
    g.ellipse(88, 28, 26, 11, -0.22, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffffff';
    rr(g, 83, 74, 12, 24, 6);
    g.fill();
    rr(g, 107, 74, 12, 24, 6);
    g.fill();
    g.strokeStyle = '#ffffff';
    g.lineWidth = 5;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(86, 112);
    g.quadraticCurveTo(100, 124, 114, 112);
    g.stroke();
    if (accentColor) {
      g.fillStyle = accentColor;
      g.beginPath();
      g.arc(162, 46, 10, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  function drawStickerFitted(g, img, cx, cy, maxBox, fallbackColor) {
    if (!img) {
      drawFallbackSpirit(g, cx, cy, maxBox * 0.72, fallbackColor);
      return;
    }
    const iw = img.width || 480;
    const ih = img.height || 480;
    const sc = Math.min(maxBox / iw, maxBox / ih);
    const dw = iw * sc;
    const dh = ih * sc;
    g.save();
    g.shadowColor = 'rgba(0, 0, 0, 0.24)';
    g.shadowBlur = 28;
    g.shadowOffsetY = 14;
    g.drawImage(img, cx - dw / 2, cy - dh / 2, dw, dh);
    g.restore();
  }

  /* ---------- 1. 富途风 4 档位盲盒海报 ---------- */

  function drawFutuPoster(g, W, H, templateId, s, opts, qrUrl, stickerImg) {
    const en = s.lang === 'en';
    const hideMoney = Boolean(opts.hideMoney);
    const sprintReached = Boolean(s.viewsReached || (s.viewsPct || 0) >= 100 || s.etaDays === 0);
    const sprintUnlocked = Boolean(s.isMonetized || s.tier === 'tierC');
    const sprint90dVal = s.views90d > 0
      ? fmtImp(s.views90d, s.lang)
      : (sprintUnlocked ? '500K+' : fmtImp(0, s.lang));
    const sprintEtaLabel = sprintReached
      ? (en ? 'Gate status' : '达标状态')
      : (en ? 'Est. ETA' : '预计达标');
    const sprintEtaVal = sprintUnlocked
      ? (en ? 'Unlocked' : '已开通收益')
      : sprintReached
        ? (en ? 'Reached' : '已达标')
        : (s.etaDays != null && s.etaDays > 0 ? (en ? `${s.etaDays}d` : `${s.etaDays}天`) : (en ? 'In progress' : '冲刺中'));
    const themes = {
      'futu-jackpot': {
        c1: '#f43f5e',
        c2: '#be123c',
        numColor: '#ffffff',
        pillZh: `${s.year} 内容奖励收益`,
        pillEn: `${s.year} Creator Rewards`,
        hero: hideMoney ? `$*,***` : `+${fmtMoneyExact(s.yearEarnings > 0 ? s.yearEarnings : s.totalEarnings, false)}`,
        sloganZh: '今年靠写 X，把副业干成主业！',
        sloganEn: 'Turned daily X writing into real payouts!',
        cols: [
          [en ? 'Verified views' : '全年蓝V曝光', fmtImp(s.verifiedImpressions, s.lang)],
          [en ? 'Verified share' : '蓝V占比', `${Math.round((s.verifiedShare || 0) * 1000) / 10}%`],
          [en ? 'Rate / 1K' : '个人单价', hideMoney ? '***' : (s.rpm ? `$${s.rpm.toFixed(2)}` : '—')],
        ],
        watermark: 'brand',
      },
      'futu-sprint': {
        c1: '#ff7a00',
        c2: '#c2410c',
        numColor: '#ffffff',
        pillZh: '500K 收益达标进度',
        pillEn: '500K Rewards Progress',
        hero: `${sprintReached ? 100 : (s.viewsPct || 0)}%`,
        sloganZh: sprintUnlocked
          ? '已解锁 500K 收益门槛，美金持续入账中！'
          : sprintReached
            ? '500K 蓝V曝光已达标，随时解锁美金收益！'
            : (s.etaDays != null && s.etaDays > 0 ? `冲冲冲，差 ${s.etaDays} 天解锁美金收益！` : '冲冲冲，500K 收益门就在前方！'),
        sloganEn: sprintUnlocked
          ? '500K gate cleared — creator payouts unlocked!'
          : sprintReached
            ? '500K verified views hit — ready for X payouts!'
            : (s.etaDays != null && s.etaDays > 0 ? `${s.etaDays} days away from unlocking X payouts!` : 'Sprinting toward the 500K creator gate!'),
        cols: [
          [en ? '90d Verified' : '90天蓝V曝光', sprint90dVal],
          [en ? 'Verified followers' : '认证粉丝', `${s.verifiedFollowers}/${s.followersTarget}`],
          [sprintEtaLabel, sprintEtaVal],
        ],
        watermark: 'brand',
      },
      'futu-growth': {
        c1: '#1d9bf0',
        c2: '#0369a1',
        numColor: '#ffffff',
        pillZh: `${s.year} 全年曝光战绩`,
        pillEn: `${s.year} Total Reach`,
        hero: `+${fmtImp(s.totalImpressions, s.lang)}`,
        sloganZh: '跟着我，把 X 越写越火！',
        sloganEn: 'Keep shipping, keep growing on X!',
        cols: [
          [en ? 'Total posts' : '全年发帖', en ? String(s.postCount) : `${s.postCount}条`],
          [en ? 'Top post' : '单帖最高', fmtImp(s.topPost?.impressions || 0, s.lang)],
          [en ? 'Best streak' : '最长连更', en ? `${s.longestStreak}d` : `${s.longestStreak}天`],
        ],
        watermark: 'brand',
      },
      'futu-coffee': {
        c1: '#2d333d',
        c2: '#1a1e24',
        numColor: '#fb4d68',
        pillZh: `${s.year} 内容奖励收益`,
        pillEn: `${s.year} Creator Rewards`,
        hero: hideMoney ? `$*,***` : `+${fmtMoneyExact(s.yearEarnings > 0 ? s.yearEarnings : s.totalEarnings, false)}`,
        sloganZh: '不多不少，咖啡自由就好',
        sloganEn: 'Not bad at all — coffee money secured.',
        cols: [
          [en ? 'Payouts' : '全年到账', en ? String(s.payoutCount) : `${s.payoutCount}期`],
          [en ? 'Verified views' : '全年蓝V曝光', fmtImp(s.verifiedImpressions, s.lang)],
          [en ? 'Best streak' : '最长连更', en ? `${s.longestStreak}d` : `${s.longestStreak}天`],
        ],
        watermark: 'badge',
      },
    };
    const cfg = themes[templateId] || themes['futu-growth'];

    const bg = g.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, cfg.c1);
    bg.addColorStop(1, cfg.c2);
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);

    // Subtle background watermark pattern
    g.save();
    if (cfg.watermark === 'badge') {
      g.fillStyle = 'rgba(255,255,255,0.035)';
      g.beginPath();
      g.arc(W * 0.72, H * 0.42, 340, 0, Math.PI * 2);
      g.fill();
    } else {
      g.translate(W / 2, H / 2);
      g.rotate(-0.38);
      g.fillStyle = 'rgba(255,255,255,0.05)';
      setFont(g, 34, 800);
      g.textAlign = 'center';
      for (let y = -H; y < H; y += 220) {
        for (let x = -W; x < W; x += 320) {
          g.fillText('X助手', x, y);
        }
      }
    }
    g.restore();

    // Top-left brand
    g.save();
    drawVerifiedCheck(g, 74, 66, 20, '#ffffff');
    g.fillStyle = '#ffffff';
    setFont(g, 32, 800);
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText(en ? `X助手 · ${s.year} Wrap` : 'X助手', 106, 67);
    g.restore();

    // Hero pill
    const pillText = en ? cfg.pillEn : cfg.pillZh;
    setFont(g, 28, 600);
    const pw = Math.min(480, g.measureText(pillText).width + 64);
    const px = (W - pw) / 2;
    g.save();
    g.strokeStyle = 'rgba(255,255,255,0.62)';
    g.lineWidth = 2.5;
    g.fillStyle = 'rgba(255,255,255,0.08)';
    rr(g, px, 148, pw, 52, 26);
    g.fill();
    g.stroke();
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(pillText, W / 2, 174);
    g.restore();

    // Giant Hero Number (shifted down for balanced breathing room)
    g.save();
    g.fillStyle = cfg.numColor;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = 'rgba(0, 0, 0, 0.16)';
    g.shadowBlur = 18;
    g.shadowOffsetY = 6;
    let fontSize = 148;
    setFont(g, fontSize, 900);
    while (g.measureText(cfg.hero).width > W - 104 && fontSize > 84) {
      fontSize -= 6;
      setFont(g, fontSize, 900);
    }
    g.fillText(cfg.hero, W / 2, 304);
    g.restore();

    // Centerpiece 3D sticker (larger focal scale)
    drawStickerFitted(g, stickerImg, W / 2, 666, 610, '#fbbf24');

    // Slogan
    g.save();
    g.fillStyle = '#ffffff';
    setFont(g, 40, 800);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(fitText(g, en ? cfg.sloganEn : cfg.sloganZh, W - 100), W / 2, 988);
    g.restore();

    // 3-Column Metrics
    const colY = 1048;
    const colW = (W - 120) / 3;
    for (let i = 0; i < 3; i++) {
      const [lbl, val] = cfg.cols[i];
      const cx = 60 + colW * i + colW / 2;
      if (i > 0) {
        g.fillStyle = 'rgba(255,255,255,0.22)';
        g.fillRect(60 + colW * i, colY + 6, 2, 74);
      }
      g.fillStyle = 'rgba(255,255,255,0.78)';
      setFont(g, 24, 500);
      g.textAlign = 'center';
      g.textBaseline = 'top';
      g.fillText(fitText(g, lbl, colW - 24), cx, colY);
      g.fillStyle = '#ffffff';
      setFont(g, 42, 800);
      g.fillText(fitText(g, val, colW - 24), cx, colY + 38);
    }

    // Footer bar
    const fy = H - 144;
    g.fillStyle = 'rgba(255,255,255,0.94)';
    setFont(g, 28, 700);
    g.textAlign = 'left';
    g.textBaseline = 'top';
    g.fillText(`@${s.handle}`, 64, fy + 22);
    g.fillStyle = 'rgba(255,255,255,0.75)';
    setFont(g, 24, 500);
    g.fillText(s.scopeLabel || (en ? `${s.year} X Report` : `${s.year}全年 X 报告`), 64, fy + 62);

    const qs = 108;
    drawQr(g, qrUrl, W - 64 - qs, fy - 2, qs, { pad: 10, bg: '#ffffff', fg: '#0f1419', shadow: true });
    g.fillStyle = 'rgba(255,255,255,0.88)';
    setFont(g, 22, 600);
    g.textAlign = 'right';
    g.fillText(en ? 'Scan for your' : '扫码解锁你的', W - 64 - qs - 28, fy + 22);
    g.fillText(en ? `${s.year} X Wrap` : `${s.year} X 战绩`, W - 64 - qs - 28, fy + 54);
  }

  /* ---------- 2. 蓝V收益战报（冰蓝纯净卡片风） ---------- */

  function drawRevenueReport(g, W, H, s, opts, qrUrl, avatarImg) {
    const en = s.lang === 'en';
    const hideMoney = Boolean(opts.hideMoney);
    const bg = g.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#eef5ff');
    bg.addColorStop(1, '#e1ecfa');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);

    // Header
    drawVerifiedCheck(g, 76, 68, 22, '#1d9bf0');
    g.fillStyle = '#0f1419';
    setFont(g, 32, 800);
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText(en ? `X助手 · ${s.year} Payout Report` : `X助手 · ${s.year} 年度收益战报`, 110, 69);

    drawAvatar(g, avatarImg, 96, 152, 40, s.displayName);
    g.fillStyle = '#0f1419';
    setFont(g, 34, 800);
    g.fillText(fitText(g, s.displayName, 460), 152, 138);
    if (s.isBlueVerified) {
      const nw = g.measureText(fitText(g, s.displayName, 460)).width;
      drawVerifiedCheck(g, 152 + nw + 22, 138, 13, '#1d9bf0');
    }
    g.fillStyle = '#536471';
    setFont(g, 24, 500);
    g.fillText(`@${s.handle} · ${s.scopeLabel}`, 152, 174);

    // Main white card
    g.save();
    g.shadowColor = 'rgba(15,20,25,0.08)';
    g.shadowBlur = 28;
    g.shadowOffsetY = 8;
    g.fillStyle = '#ffffff';
    rr(g, 56, 224, W - 112, 494, 28);
    g.fill();
    g.restore();

    g.fillStyle = '#536471';
    setFont(g, 26, 600);
    g.textAlign = 'left';
    g.textBaseline = 'top';
    g.fillText(en ? `${s.year} Creator Rewards Earned` : `${s.year} 累计内容奖励收益`, 96, 262);

    const moneyTxt = fmtMoneyExact(s.yearEarnings > 0 ? s.yearEarnings : s.totalEarnings, hideMoney);
    g.fillStyle = '#0f1419';
    setFont(g, 82, 900);
    g.fillText(moneyTxt, 96, 306);
    const mw = g.measureText(moneyTxt).width;

    // Payout count pill
    const pillTxt = en ? `${s.payoutCount} payouts` : `全年 ${s.payoutCount} 期到账`;
    setFont(g, 22, 700);
    const pw = g.measureText(pillTxt).width + 34;
    if (96 + mw + 20 + pw < W - 96) {
      g.fillStyle = '#e7f4fd';
      rr(g, 96 + mw + 20, 330, pw, 40, 20);
      g.fill();
      g.fillStyle = '#1d9bf0';
      g.fillText(pillTxt, 96 + mw + 37, 338);
    }

    // Payout bars
    const bars = s.payoutBars.length ? s.payoutBars : [{ date: `${s.year}-12`, amount: 0 }];
    const chartX = 96;
    const chartY = 446;
    const chartW = W - 192;
    const chartH = 192;
    const maxAmt = Math.max(1, ...bars.map((b) => Number(b.amount) || 0));
    const slotW = chartW / bars.length;
    const barW = Math.min(54, slotW * 0.62);

    bars.forEach((b, idx) => {
      const amt = Number(b.amount) || 0;
      const isPeak = s.bestPayout && b.date === s.bestPayout.date && amt > 0;
      const bh = amt > 0 ? Math.max(18, Math.round((amt / maxAmt) * chartH)) : 16;
      const bx = chartX + idx * slotW + (slotW - barW) / 2;
      const by = chartY + chartH - bh;
      g.fillStyle = isPeak ? '#1d9bf0' : '#dce7f3';
      rr(g, bx, by, barW, bh, 10);
      g.fill();

      if (isPeak) {
        g.fillStyle = '#1d9bf0';
        setFont(g, 22, 800);
        g.textAlign = 'center';
        const peakLbl = hideMoney ? `${String(b.date).slice(5)}` : `${fmtMoney(amt, false)} · ${String(b.date).slice(5)}`;
        g.fillText(peakLbl, bx + barW / 2, by - 32);
      }
      g.fillStyle = isPeak ? '#1d9bf0' : '#64748b';
      setFont(g, 19, isPeak ? 700 : 500);
      g.textAlign = 'center';
      if (bars.length <= 8 || idx % 2 === 0 || isPeak) {
        g.fillText(String(b.date).slice(5).replace('-', '/'), bx + barW / 2, chartY + chartH + 14);
      }
    });

    // 3 Metric cards
    const cardW = (W - 112 - 36) / 3;
    const subY = 746;
    const subCards = [
      [en ? 'Verified Views' : '全年蓝V曝光', fmtImp(s.verifiedImpressions, s.lang), '#1d9bf0'],
      [en ? 'Verified Share' : '蓝V曝光占比', `${Math.round((s.verifiedShare || 0) * 1000) / 10}%`, s.verifiedVsAvg ? `${s.verifiedVsAvg}x ${en ? 'avg' : '均值'}` : ''],
      [en ? 'Rate / 1K' : '个人内容单价', hideMoney ? '***' : (s.rpm ? `$${s.rpm.toFixed(2)}` : '—'), en ? 'per 1K verified' : '/ 千次蓝V'],
    ];
    subCards.forEach(([title, val, sub], idx) => {
      const sx = 56 + idx * (cardW + 18);
      g.save();
      g.shadowColor = 'rgba(15,20,25,0.06)';
      g.shadowBlur = 18;
      g.shadowOffsetY = 6;
      g.fillStyle = '#ffffff';
      rr(g, sx, subY, cardW, 204, 24);
      g.fill();
      g.restore();

      g.fillStyle = '#536471';
      setFont(g, 23, 600);
      g.textAlign = 'center';
      g.fillText(title, sx + cardW / 2, subY + 34);
      g.fillStyle = '#0f1419';
      setFont(g, 48, 900);
      g.fillText(fitText(g, val, cardW - 28), sx + cardW / 2, subY + 84);
      if (sub && idx === 1) {
        g.fillStyle = '#dcfce7';
        rr(g, sx + cardW / 2 - 58, subY + 148, 116, 32, 16);
        g.fill();
        g.fillStyle = '#15803d';
        setFont(g, 20, 700);
        g.fillText(sub, sx + cardW / 2, subY + 153);
      } else if (sub && idx === 2) {
        g.fillStyle = '#64748b';
        setFont(g, 20, 500);
        g.fillText(sub, sx + cardW / 2, subY + 150);
      }
    });

    // Top Post card
    const ty = 976;
    g.save();
    g.fillStyle = '#fff9eb';
    g.strokeStyle = '#fde68a';
    g.lineWidth = 2;
    rr(g, 56, ty, W - 112, 174, 24);
    g.fill();
    g.stroke();
    g.restore();

    g.fillStyle = '#fef3c7';
    rr(g, 88, ty + 24, 230, 36, 18);
    g.fill();
    g.fillStyle = '#b45309';
    setFont(g, 20, 700);
    g.textAlign = 'left';
    g.fillText(en ? 'Top Performing Post' : '年度代表爆款 Top 1', 106, ty + 31);

    const topTxt = s.topPost?.text || (en ? 'Sync content analytics to feature your top post.' : '同步内容数据后，这里展示你的年度最高曝光原帖');
    g.fillStyle = '#0f1419';
    setFont(g, 26, 700);
    const tLines = wrapLines(g, topTxt, W - 360, 2);
    tLines.forEach((ln, idx) => g.fillText(ln, 88, ty + 78 + idx * 36));

    g.fillStyle = '#1d9bf0';
    setFont(g, 40, 900);
    g.textAlign = 'right';
    g.fillText(fmtImp(s.topPost?.impressions || 0, s.lang), W - 88, ty + 62);
    g.fillStyle = '#64748b';
    setFont(g, 22, 600);
    g.fillText(en ? 'views' : '曝光', W - 88, ty + 112);

    // Footer
    drawVerifiedCheck(g, 80, H - 84, 24, '#1d9bf0');
    g.fillStyle = '#0f1419';
    setFont(g, 28, 800);
    g.textAlign = 'left';
    g.fillText('X助手', 118, H - 106);
    g.fillStyle = '#536471';
    setFont(g, 22, 500);
    g.fillText(en ? 'Every creator payout tracked locally' : '记录每一份 X 创作收益', 118, H - 68);
    drawQr(g, qrUrl, W - 156, H - 144, 100, { pad: 8, bg: '#ffffff', fg: '#0f1419', shadow: true });
  }

  /* ---------- 3. 创作者 4 字母人格卡（flomo 深海毛玻璃风） ---------- */

  function drawMbtiPoster(g, W, H, s, qrUrl) {
    const en = s.lang === 'en';
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#050814');
    bg.addColorStop(0.6, '#071329');
    bg.addColorStop(1, '#083358');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);

    const glow = g.createRadialGradient(W * 0.72, H * 0.85, 40, W * 0.72, H * 0.85, 580);
    glow.addColorStop(0, 'rgba(29,155,240,0.42)');
    glow.addColorStop(1, 'rgba(29,155,240,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, W, H);

    // Header
    g.fillStyle = '#e2e8f0';
    setFont(g, 26, 700);
    g.textAlign = 'left';
    g.textBaseline = 'top';
    g.fillText(en ? `X助手 ${s.year} X Insight` : `X助手 ${s.year} 年度 X 洞察`, 64, 58);
    g.fillStyle = '#94a3b8';
    g.textAlign = 'right';
    g.fillText(`@${s.handle}`, W - 64, 58);

    // Main Persona Card
    const cardY = 126;
    g.fillStyle = 'rgba(255,255,255,0.06)';
    g.strokeStyle = 'rgba(148,163,184,0.28)';
    g.lineWidth = 2;
    rr(g, 56, cardY, W - 112, 396, 30);
    g.fill();
    g.stroke();

    g.fillStyle = '#94a3b8';
    setFont(g, 26, 500);
    g.textAlign = 'left';
    g.fillText(en ? 'This year on X, you are a' : '今年的你，是一个', 94, cardY + 38);

    // 4-letter badge
    g.fillStyle = 'rgba(29,155,240,0.22)';
    g.strokeStyle = 'rgba(56,189,248,0.45)';
    rr(g, W - 216, cardY + 30, 122, 48, 14);
    g.fill();
    g.stroke();
    g.fillStyle = '#e0f2fe';
    setFont(g, 26, 800);
    g.textAlign = 'center';
    g.fillText(s.mbti.code, W - 155, cardY + 40);

    g.fillStyle = '#ffffff';
    setFont(g, 84, 900);
    g.fillText(fitText(g, s.mbti.title, W - 180), W / 2, cardY + 132);

    g.fillStyle = '#cbd5e1';
    setFont(g, 26, 500);
    const descLines = wrapLines(g, s.mbti.desc, W - 156, 2);
    descLines.forEach((ln, idx) => g.fillText(ln, W / 2, cardY + 258 + idx * 40));

    // 3 middle stat cards
    const midY = 554;
    const mw = (W - 112 - 36) / 3;
    const midStats = [
      [en ? 'Active Days' : '活跃天数', String(s.activeDays || 0)],
      [en ? 'Total Posts' : '全年发帖', String(s.postCount || 0)],
      [en ? 'Total Views' : '累计曝光', fmtImp(s.totalImpressions, s.lang)],
    ];
    midStats.forEach(([lbl, val], idx) => {
      const mx = 56 + idx * (mw + 18);
      g.fillStyle = 'rgba(255,255,255,0.06)';
      g.strokeStyle = 'rgba(148,163,184,0.22)';
      rr(g, mx, midY, mw, 180, 24);
      g.fill();
      g.stroke();
      g.fillStyle = '#ffffff';
      setFont(g, 56, 900);
      g.textAlign = 'center';
      g.fillText(fitText(g, val, mw - 24), mx + mw / 2, midY + 42);
      g.fillStyle = '#94a3b8';
      setFont(g, 24, 500);
      g.fillText(lbl, mx + mw / 2, midY + 120);
    });

    // 2x2 Trait Grid
    const trY = 766;
    const tw = (W - 112 - 22) / 2;
    const th = 190;
    s.mbti.traits.forEach((tr, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const tx = 56 + col * (tw + 22);
      const ty = trY + row * (th + 22);
      g.fillStyle = 'rgba(255,255,255,0.06)';
      g.strokeStyle = 'rgba(148,163,184,0.22)';
      rr(g, tx, ty, tw, th, 24);
      g.fill();
      g.stroke();

      g.fillStyle = '#ffffff';
      setFont(g, 92, 900);
      g.textAlign = 'center';
      g.fillText(tr.letter, tx + 112, ty + 44);

      g.fillStyle = '#94a3b8';
      setFont(g, 24, 600);
      g.textAlign = 'left';
      g.fillText(tr.pair, tx + 196, ty + 56);
      g.fillStyle = '#e2e8f0';
      setFont(g, 32, 700);
      g.fillText(tr.label, tx + 196, ty + 100);
    });

    // Bottom 3 Themes
    const thY = 1206;
    const thW = (W - 112 - 32) / 3;
    s.mbti.themes.forEach((tm, idx) => {
      const x = 56 + idx * (thW + 16);
      g.fillStyle = 'rgba(255,255,255,0.08)';
      g.strokeStyle = 'rgba(148,163,184,0.24)';
      rr(g, x, thY, thW, 92, 22);
      g.fill();
      g.stroke();
      g.fillStyle = '#ffffff';
      setFont(g, 26, 700);
      g.textAlign = 'center';
      g.fillText(fitText(g, tm.label, thW - 24), x + thW / 2, thY + 32);
    });

    // Footer
    drawVerifiedCheck(g, 76, H - 84, 20, '#38bdf8');
    g.fillStyle = '#cbd5e1';
    setFont(g, 26, 700);
    g.textAlign = 'left';
    g.fillText('X助手 · xhelper.yoxp.com', 110, H - 99);
    drawQr(g, qrUrl, W - 166, H - 154, 108, { pad: 8, bg: '#ffffff', fg: '#0f1419' });
  }

  /* ---------- 4. 365 天活跃与创作账单（Bento + 点阵） ---------- */

  function drawSparkle4(g, cx, cy, r, color = '#fbbf24') {
    g.save();
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(cx, cy - r);
    g.quadraticCurveTo(cx + r * 0.16, cy - r * 0.16, cx + r, cy);
    g.quadraticCurveTo(cx + r * 0.16, cy + r * 0.16, cx, cy + r);
    g.quadraticCurveTo(cx - r * 0.16, cy + r * 0.16, cx - r, cy);
    g.quadraticCurveTo(cx - r * 0.16, cy - r * 0.16, cx, cy - r);
    g.closePath();
    g.fill();
    g.restore();
  }

  function drawBubbleYear(g, yearStr, startX, y) {
    const fills = ['#289df5', '#fbbf24', '#38bdf8', '#f87171'];
    const shadows = ['#0369a1', '#b45309', '#0284c7', '#dc2626'];
    const tilts = [-0.07, 0.05, -0.04, 0.07];
    drawSparkle4(g, startX - 18, y + 48, 13, '#fde047');
    let cx = startX + 32;
    Array.from(String(yearStr || '2026')).forEach((ch, idx) => {
      const col = fills[idx % fills.length];
      const sh = shadows[idx % shadows.length];
      const ang = tilts[idx % tilts.length];
      g.save();
      g.translate(cx, y + 44);
      g.rotate(ang);
      setFont(g, 88, 900);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      // 3D extruded bevel
      g.lineJoin = 'round';
      g.lineWidth = 10;
      g.strokeStyle = sh;
      g.strokeText(ch, 0, 5);
      g.fillStyle = sh;
      g.fillText(ch, 0, 5);
      // Main vibrant candy body
      g.lineWidth = 6;
      g.strokeStyle = col;
      g.strokeText(ch, 0, 0);
      g.fillStyle = col;
      g.fillText(ch, 0, 0);
      // Subtle top gloss
      g.fillStyle = 'rgba(255,255,255,0.28)';
      g.fillText(ch, -1.5, -2.5);
      g.restore();
      cx += 62;
    });
    drawSparkle4(g, cx + 2, y + 18, 14, '#fde047');
    drawSparkle4(g, cx - 14, y + 66, 8, '#fbbf24');
  }

  function drawMiniCloudSpirit(g, cx, cy, scale = 1, opts = {}) {
    g.save();
    g.translate(cx, cy);
    g.scale(scale, scale);
    // Volumetric cloud silhouette
    const lobes = [[0, -26, 23], [22, -14, 19], [26, 8, 20], [10, 21, 18], [-10, 21, 18], [-25, 6, 18], [-22, -16, 20], [0, -2, 24]];
    const grad = g.createLinearGradient(-30, -45, 30, 35);
    grad.addColorStop(0, '#58c9ff');
    grad.addColorStop(0.55, '#1d9bf0');
    grad.addColorStop(1, '#0973d6');
    g.fillStyle = grad;
    for (const [lx, ly, lr] of lobes) {
      g.beginPath();
      g.arc(lx, ly, lr, 0, Math.PI * 2);
      g.fill();
    }
    // Soft top highlight
    g.fillStyle = 'rgba(255,255,255,0.22)';
    g.beginPath();
    g.ellipse(-6, -34, 14, 7, -0.25, 0, Math.PI * 2);
    g.fill();
    // Signature purple beret
    g.save();
    g.translate(-10, -44);
    g.rotate(-0.22);
    g.fillStyle = '#7c3aed';
    g.beginPath();
    g.ellipse(0, 0, 20, 8.5, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#a855f7';
    g.beginPath();
    g.arc(-2, -9, 4, 0, Math.PI * 2);
    g.fill();
    g.restore();
    // Rosy cheeks
    g.fillStyle = 'rgba(255,122,162,0.52)';
    g.beginPath();
    g.ellipse(-20, 6, 5, 3.2, 0, 0, Math.PI * 2);
    g.ellipse(20, 6, 5, 3.2, 0, 0, Math.PI * 2);
    g.fill();
    // Pill eyes
    g.fillStyle = '#ffffff';
    rr(g, -13, -15, 8.5, 16.5, 4.2);
    g.fill();
    rr(g, 4.5, -15, 8.5, 16.5, 4.2);
    g.fill();
    // Cheerful smile
    g.strokeStyle = '#ffffff';
    g.lineWidth = 3.6;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-7.5, 10);
    g.quadraticCurveTo(0, 17, 7.5, 10);
    g.stroke();

    if (opts.magnifier) {
      g.save();
      g.translate(22, -2);
      // Handle
      g.strokeStyle = '#d97706';
      g.lineWidth = 5.5;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(8, 10);
      g.lineTo(20, 23);
      g.stroke();
      // Lens & gold frame
      g.fillStyle = 'rgba(224,242,254,0.45)';
      g.strokeStyle = '#fbbf24';
      g.lineWidth = 4.6;
      g.beginPath();
      g.arc(0, 0, 14, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.72)';
      g.lineWidth = 2.2;
      g.beginPath();
      g.arc(0, 0, 9.5, -2.4, -1.1);
      g.stroke();
      g.restore();
    }
    if (opts.sparkles) {
      drawSparkle4(g, -36, -34, 7, '#fde047');
      drawSparkle4(g, 35, -36, 5.5, '#fde047');
    }
    g.restore();
  }

  function drawBentoIcon(g, type, cx, cy, r = 20) {
    g.save();
    const styles = {
      note: { bg: '#e0f2fe', fg: '#0284c7' },
      calendar: { bg: '#dbeafe', fg: '#2563eb' },
      plane: { bg: '#e0f2fe', fg: '#0ea5e9' },
      flame: { bg: '#dcfce7', fg: '#16a34a' },
      trophy: { bg: '#fef3c7', fg: '#d97706' },
      users: { bg: '#ede9fe', fg: '#7c3aed' },
      bars: { bg: '#dbeafe', fg: '#1d9bf0' },
      grid: { bg: '#e0f2fe', fg: '#0284c7' },
      pie: { bg: '#dbeafe', fg: '#1d9bf0' },
      text: { bg: '#1d9bf0', fg: '#ffffff' },
      image: { bg: '#f59e0b', fg: '#ffffff' },
      article: { bg: '#8b5cf6', fg: '#ffffff' },
      video: { bg: '#ef4444', fg: '#ffffff' },
    };
    const st = styles[type] || { bg: '#e0f2fe', fg: '#1d9bf0' };
    g.fillStyle = st.bg;
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fill();

    g.strokeStyle = st.fg;
    g.fillStyle = st.fg;
    g.lineWidth = Math.max(2, r * 0.14);
    g.lineCap = 'round';
    g.lineJoin = 'round';

    if (type === 'note' || type === 'text' || type === 'article') {
      rr(g, cx - r * 0.36, cy - r * 0.42, r * 0.72, r * 0.84, r * 0.14);
      g.stroke();
      g.beginPath();
      g.moveTo(cx - r * 0.2, cy - r * 0.14);
      g.lineTo(cx + r * 0.2, cy - r * 0.14);
      g.moveTo(cx - r * 0.2, cy + r * 0.08);
      g.lineTo(cx + r * 0.2, cy + r * 0.08);
      g.moveTo(cx - r * 0.2, cy + r * 0.28);
      g.lineTo(cx + r * 0.06, cy + r * 0.28);
      g.stroke();
    } else if (type === 'calendar') {
      rr(g, cx - r * 0.42, cy - r * 0.34, r * 0.84, r * 0.72, r * 0.14);
      g.stroke();
      g.beginPath();
      g.moveTo(cx - r * 0.42, cy - r * 0.08);
      g.lineTo(cx + r * 0.42, cy - r * 0.08);
      g.moveTo(cx - r * 0.2, cy - r * 0.48);
      g.lineTo(cx - r * 0.2, cy - r * 0.22);
      g.moveTo(cx + r * 0.2, cy - r * 0.48);
      g.lineTo(cx + r * 0.2, cy - r * 0.22);
      g.stroke();
    } else if (type === 'plane') {
      g.beginPath();
      g.moveTo(cx + r * 0.42, cy - r * 0.36);
      g.lineTo(cx - r * 0.42, cy - r * 0.04);
      g.lineTo(cx - r * 0.04, cy + r * 0.1);
      g.lineTo(cx + r * 0.14, cy + r * 0.42);
      g.closePath();
      g.stroke();
      g.beginPath();
      g.moveTo(cx + r * 0.42, cy - r * 0.36);
      g.lineTo(cx - r * 0.04, cy + r * 0.1);
      g.stroke();
    } else if (type === 'flame') {
      g.beginPath();
      g.moveTo(cx + r * 0.04, cy - r * 0.48);
      g.quadraticCurveTo(cx + r * 0.42, cy - r * 0.08, cx + r * 0.28, cy + r * 0.32);
      g.quadraticCurveTo(cx, cy + r * 0.5, cx - r * 0.28, cy + r * 0.32);
      g.quadraticCurveTo(cx - r * 0.4, cy, cx - r * 0.08, cy - r * 0.18);
      g.quadraticCurveTo(cx - r * 0.04, cy - r * 0.32, cx + r * 0.04, cy - r * 0.48);
      g.fill();
    } else if (type === 'trophy') {
      g.beginPath();
      g.moveTo(cx - r * 0.34, cy - r * 0.34);
      g.lineTo(cx + r * 0.34, cy - r * 0.34);
      g.quadraticCurveTo(cx + r * 0.3, cy + r * 0.12, cx, cy + r * 0.16);
      g.quadraticCurveTo(cx - r * 0.3, cy + r * 0.12, cx - r * 0.34, cy - r * 0.34);
      g.stroke();
      g.beginPath();
      g.moveTo(cx, cy + r * 0.16);
      g.lineTo(cx, cy + r * 0.38);
      g.moveTo(cx - r * 0.24, cy + r * 0.38);
      g.lineTo(cx + r * 0.24, cy + r * 0.38);
      g.stroke();
    } else if (type === 'users') {
      g.beginPath();
      g.arc(cx - r * 0.12, cy - r * 0.18, r * 0.2, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.arc(cx - r * 0.12, cy + r * 0.38, r * 0.32, Math.PI, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.moveTo(cx + r * 0.28, cy - r * 0.18);
      g.lineTo(cx + r * 0.28, cy + r * 0.08);
      g.moveTo(cx + r * 0.15, cy - r * 0.05);
      g.lineTo(cx + r * 0.41, cy - r * 0.05);
      g.stroke();
    } else if (type === 'bars') {
      const hs = [0.36, 0.72, 0.54];
      hs.forEach((h, i) => {
        const bx = cx - r * 0.36 + i * r * 0.28;
        const bh = r * 0.85 * h;
        rr(g, bx, cy + r * 0.36 - bh, r * 0.18, bh, r * 0.06);
        g.fill();
      });
    } else if (type === 'grid') {
      for (let row = -1; row <= 1; row++) {
        for (let col = -1; col <= 1; col++) {
          g.beginPath();
          g.arc(cx + col * r * 0.28, cy + row * r * 0.28, r * 0.09, 0, Math.PI * 2);
          g.fill();
        }
      }
    } else if (type === 'pie') {
      g.beginPath();
      g.arc(cx, cy, r * 0.42, 0.2, Math.PI * 1.65);
      g.lineTo(cx, cy);
      g.closePath();
      g.fill();
      g.beginPath();
      g.moveTo(cx + r * 0.08, cy - r * 0.08);
      g.arc(cx + r * 0.08, cy - r * 0.08, r * 0.34, -Math.PI * 0.45, 0.05);
      g.closePath();
      g.stroke();
    } else if (type === 'image') {
      rr(g, cx - r * 0.42, cy - r * 0.34, r * 0.84, r * 0.68, r * 0.12);
      g.stroke();
      g.beginPath();
      g.arc(cx - r * 0.16, cy - r * 0.1, r * 0.09, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.moveTo(cx - r * 0.32, cy + r * 0.22);
      g.lineTo(cx - r * 0.04, cy - r * 0.04);
      g.lineTo(cx + r * 0.12, cy + r * 0.1);
      g.lineTo(cx + r * 0.24, cy);
      g.lineTo(cx + r * 0.36, cy + r * 0.22);
      g.stroke();
    } else if (type === 'video') {
      rr(g, cx - r * 0.44, cy - r * 0.3, r * 0.88, r * 0.6, r * 0.14);
      g.stroke();
      g.beginPath();
      g.moveTo(cx - r * 0.1, cy - r * 0.14);
      g.lineTo(cx + r * 0.2, cy);
      g.lineTo(cx - r * 0.1, cy + r * 0.14);
      g.closePath();
      g.fill();
    }
    g.restore();
  }

  function drawBentoCardShadow(g, x, y, w, h, r, fill = '#ffffff') {
    g.save();
    g.shadowColor = 'rgba(15, 23, 42, 0.055)';
    g.shadowBlur = 20;
    g.shadowOffsetY = 6;
    g.fillStyle = fill;
    rr(g, x, y, w, h, r);
    g.fill();
    g.restore();
  }

  function drawBento365(g, W, H, s, qrUrl, avatarImg) {
    const en = s.lang === 'en';
    const bg = g.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#f3f8ff');
    bg.addColorStop(1, '#e6f0fe');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);

    // 3D Candy Bubble 2026 + Title
    drawBubbleYear(g, String(s.year || '2026'), 68, 40);
    g.fillStyle = '#0f172a';
    setFont(g, 46, 900);
    g.textAlign = 'left';
    g.textBaseline = 'top';
    g.fillText(en ? 'X Creator Almanac' : '年度 X 创作账单', 64, 134);

    // Top-Right Avatar with cute mini cloud companion
    g.save();
    g.shadowColor = 'rgba(15, 23, 42, 0.12)';
    g.shadowBlur = 14;
    g.shadowOffsetY = 4;
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(W - 122, 92, 50, 0, Math.PI * 2);
    g.fill();
    g.restore();
    drawAvatar(g, avatarImg, W - 122, 92, 46, s.displayName);
    drawMiniCloudSpirit(g, W - 80, 124, 0.45, { magnifier: true });
    g.fillStyle = '#334155';
    setFont(g, 22, 700);
    g.textAlign = 'center';
    g.textBaseline = 'top';
    g.fillText(fitText(g, `@${s.handle}`, 190), W - 122, 152);

    // Top Hero Blue Card with Mini Cloud Mascot & Verified Badge
    const r1Y = 216;
    const blueGrad = g.createLinearGradient(56, r1Y, 668, r1Y + 252);
    blueGrad.addColorStop(0, '#38bdf8');
    blueGrad.addColorStop(0.55, '#1d9bf0');
    blueGrad.addColorStop(1, '#0284c7');
    g.save();
    g.shadowColor = 'rgba(29, 155, 240, 0.28)';
    g.shadowBlur = 24;
    g.shadowOffsetY = 10;
    g.fillStyle = blueGrad;
    rr(g, 56, r1Y, 612, 252, 30);
    g.fill();
    g.restore();

    drawMiniCloudSpirit(g, 152, r1Y + 138, 1.48, { magnifier: true, sparkles: true });
    if (s.isBlueVerified !== false) {
      drawVerifiedCheck(g, 622, r1Y + 46, 20, '#ffffff');
    }

    g.fillStyle = 'rgba(255,255,255,0.9)';
    setFont(g, 24, 600);
    g.textAlign = 'left';
    g.textBaseline = 'top';
    g.fillText(en ? 'Total Views Earned' : '今年累计收获', 248, r1Y + 38);

    const impNum = fmtImp(s.totalImpressions, s.lang);
    let heroSz = 70;
    setFont(g, heroSz, 900);
    while (g.measureText(impNum).width > 300 && heroSz > 48) {
      heroSz -= 4;
      setFont(g, heroSz, 900);
    }
    g.fillStyle = '#ffffff';
    g.fillText(impNum, 248, r1Y + 86);
    const numW = g.measureText(impNum).width;
    if (!en) {
      setFont(g, 28, 700);
      g.fillStyle = 'rgba(255,255,255,0.92)';
      g.fillText('曝光', Math.min(590, 248 + numW + 10), r1Y + 86 + Math.round(heroSz * 0.45));
    }

    if (s.tier !== 'tierA' && s.verifiedImpressions > 0) {
      g.fillStyle = 'rgba(255,255,255,0.92)';
      setFont(g, 23, 600);
      g.fillText(en ? `Verified: ${fmtImp(s.verifiedImpressions, s.lang)}` : `其中蓝V曝光 ${fmtImp(s.verifiedImpressions, s.lang)}`, 248, r1Y + 188);
    }

    // Right 2 mini cards with colored icons
    const rightCards = [
      ['note', en ? 'Total Posts' : '全年发帖', String(s.postCount), en ? 'posts' : '条'],
      ['calendar', en ? 'Best Streak' : '最长连更', String(s.longestStreak), en ? 'days' : '天'],
    ];
    rightCards.forEach(([ic, lbl, val, unit], idx) => {
      const cy = r1Y + idx * 134;
      drawBentoCardShadow(g, 688, cy, W - 56 - 688, 118, 24);
      drawBentoIcon(g, ic, 738, cy + 59, 25);
      g.fillStyle = '#64748b';
      setFont(g, 21, 600);
      g.fillText(lbl, 782, cy + 20);
      g.fillStyle = '#0f172a';
      setFont(g, 42, 900);
      g.fillText(val, 782, cy + 52);
      const vw = g.measureText(val).width;
      g.fillStyle = '#475569';
      setFont(g, 21, 700);
      g.fillText(unit, 782 + vw + 8, cy + 68);
    });

    // 2x2 Mid Cards with circular pastel icons
    const mY = 488;
    const mw = (W - 112 - 20) / 2;
    const avgPerDay = s.activeDays > 0 ? (s.postCount / Math.max(1, s.activeDays)).toFixed(1) : '0';
    const peakStr = s.maxDay ? `${fmtImp(s.maxDay.imp, s.lang)} · ${s.maxDay.date.slice(5).replace('-', '/')}` : '—';
    const mCards = [
      ['plane', en ? 'Posts / Active Day' : '活跃日均发帖', en ? avgPerDay : `${avgPerDay} 条`],
      ['flame', en ? 'Active Days' : '全年活跃天数', en ? `${s.activeDays} days` : `${s.activeDays} 天`],
      ['trophy', en ? 'Peak Day Views' : '单日巅峰曝光', peakStr],
      ['users', en ? 'Followers' : '当前粉丝规模', fmtImp(s.followers, s.lang)],
    ];
    mCards.forEach(([ic, lbl, val], idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 56 + col * (mw + 20);
      const y = mY + row * 124;
      drawBentoCardShadow(g, x, y, mw, 108, 22);
      drawBentoIcon(g, ic, x + 52, y + 54, 24);
      g.fillStyle = '#64748b';
      setFont(g, 21, 600);
      g.fillText(lbl, x + 94, y + 20);
      g.fillStyle = '#0f172a';
      setFont(g, 35, 900);
      g.fillText(fitText(g, val, mw - 120), x + 94, y + 52);
    });

    // Monthly Bar Chart with icon, Y-axis & peak blue pill
    const chY = 744;
    drawBentoCardShadow(g, 56, chY, W - 112, 286, 26);
    drawBentoIcon(g, 'bars', 100, chY + 40, 18);
    g.fillStyle = '#0f172a';
    setFont(g, 28, 800);
    g.fillText(en ? '12-Month Views Trend' : '12个月曝光走势', 130, chY + 24);

    const mMaxRaw = Math.max(...s.monthlyImpressions, 0);
    const mMax = Math.max(1, mMaxRaw);
    const peakM = s.monthlyImpressions.indexOf(mMaxRaw);
    if (mMaxRaw > 0) {
      const peakBadgeTxt = en ? `Peak ${fmtImp(mMaxRaw, s.lang)}` : `峰值 ${fmtImp(mMaxRaw, s.lang)}`;
      setFont(g, 20, 800);
      const pbW = g.measureText(peakBadgeTxt).width + 32;
      g.fillStyle = '#1d9bf0';
      rr(g, W - 88 - pbW, chY + 22, pbW, 38, 19);
      g.fill();
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(peakBadgeTxt, W - 88 - pbW / 2, chY + 41);
      g.textAlign = 'left';
      g.textBaseline = 'top';
    }

    const plotL = 152;
    const plotW = W - 88 - plotL;
    const plotB = chY + 234;
    const plotH = 136;
    [0, 0.5, 1].forEach((ratio) => {
      const ly = plotB - Math.round(plotH * ratio);
      g.save();
      g.strokeStyle = 'rgba(148,163,184,0.22)';
      g.lineWidth = 1.5;
      g.setLineDash([4, 4]);
      g.beginPath();
      g.moveTo(plotL, ly);
      g.lineTo(W - 88, ly);
      g.stroke();
      g.restore();
      g.fillStyle = '#94a3b8';
      setFont(g, 16, 600);
      g.textAlign = 'right';
      g.textBaseline = 'middle';
      g.fillText(ratio === 0 ? '0' : fmtImp(Math.round(mMaxRaw * ratio), s.lang), plotL - 12, ly);
    });
    g.textBaseline = 'top';

    const slot = plotW / 12;
    s.monthlyImpressions.forEach((v, i) => {
      const bh = v > 0 ? Math.max(16, Math.round((v / mMax) * plotH)) : 10;
      const bx = plotL + i * slot + (slot - 34) / 2;
      const by = plotB - bh;
      const barGr = g.createLinearGradient(bx, by, bx, plotB);
      if (i === peakM && v > 0) {
        barGr.addColorStop(0, '#0284c7');
        barGr.addColorStop(1, '#38bdf8');
      } else {
        barGr.addColorStop(0, '#7dd3fc');
        barGr.addColorStop(1, '#bae6fd');
      }
      g.fillStyle = barGr;
      rr(g, bx, by, 34, bh, 12);
      g.fill();
      g.fillStyle = i === peakM && v > 0 ? '#0284c7' : '#64748b';
      setFont(g, 18, i === peakM && v > 0 ? 800 : 600);
      g.textAlign = 'center';
      g.fillText(en ? `${i + 1}` : `${i + 1}月`, bx + 17, plotB + 12);
    });

    // Pre-compute counted dot-matrix totals
    const daysInMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    const yrNum = Number(s.year) || 2026;
    if (yrNum % 4 === 0 && (yrNum % 100 !== 0 || yrNum % 400 === 0)) daysInMonth[1] = 29;
    let peakDots = 0;
    let activeDots = 0;
    let restDots = 0;
    const dotRows = [];
    for (let m = 0; m < 12; m++) {
      const rowStates = [];
      for (let d = 1; d <= daysInMonth[m]; d++) {
        const key = `${yrNum}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const imp = s.dayImpMap.get(key) || 0;
        const active = s.activeDaySet.has(key);
        if (imp >= s.peakCut && imp > 0) {
          peakDots++;
          rowStates.push('#f59e0b');
        } else if (active) {
          activeDots++;
          rowStates.push('#1d9bf0');
        } else {
          restDots++;
          rowStates.push('#cbd5e1');
        }
      }
      dotRows.push(rowStates);
    }

    // 365-Day Dot Matrix with icon + counted legend
    const dY = 1050;
    drawBentoCardShadow(g, 56, dY, W - 112, 348, 26);
    drawBentoIcon(g, 'grid', 100, dY + 40, 18);
    g.fillStyle = '#0f172a';
    setFont(g, 28, 800);
    g.textAlign = 'left';
    g.fillText(en ? '365-Day Activity Matrix' : '365天活跃热力点阵', 130, dY + 24);

    const leg = [
      ['#f59e0b', en ? `Peak ${peakDots}d` : `爆款日 ${peakDots}天`],
      ['#1d9bf0', en ? `Active ${activeDots}d` : `稳定输出 ${activeDots}天`],
      ['#cbd5e1', en ? `Rest ${restDots}d` : `蓄力休息 ${restDots}天`],
    ];
    let lx = W - 90;
    for (let i = leg.length - 1; i >= 0; i--) {
      setFont(g, 19, 600);
      const tw = g.measureText(leg[i][1]).width;
      lx -= tw;
      g.fillStyle = '#475569';
      g.fillText(leg[i][1], lx, dY + 29);
      lx -= 16;
      g.fillStyle = leg[i][0];
      g.beginPath();
      g.arc(lx, dY + 40, 7, 0, Math.PI * 2);
      g.fill();
      lx -= 20;
    }

    const dotStep = (W - 224) / 31;
    for (let m = 0; m < 12; m++) {
      const ry = dY + 84 + m * 20.5;
      g.fillStyle = '#64748b';
      setFont(g, 16, 600);
      g.textAlign = 'right';
      g.fillText(en ? String(m + 1) : `${m + 1}月`, 122, ry - 7);
      dotRows[m].forEach((dotCol, idx) => {
        g.fillStyle = dotCol;
        g.beginPath();
        g.arc(140 + idx * dotStep, ry, 6.2, 0, Math.PI * 2);
        g.fill();
      });
    }

    // Format breakdown with colored circular icons + background bar tracks
    const fY = 1418;
    drawBentoCardShadow(g, 56, fY, W - 112, 214, 26);
    drawBentoIcon(g, 'pie', 100, fY + 36, 17);
    g.fillStyle = '#0f172a';
    setFont(g, 26, 800);
    g.textAlign = 'left';
    g.fillText(en ? 'Content Format Mix' : '内容体裁占比', 130, fY + 22);
    s.formatBreakdown.slice(0, 4).forEach((item, idx) => {
      const by = fY + 64 + idx * 35;
      drawBentoIcon(g, item.key, 102, by + 13, 13);
      const trackX = 128;
      const maxBarW = W - 360 - trackX;
      g.fillStyle = '#f1f5f9';
      rr(g, trackX, by + 1, maxBarW, 24, 12);
      g.fill();
      const bw = Math.max(64, Math.round((Math.max(item.pct, 4) / 100) * maxBarW));
      g.fillStyle = item.color;
      rr(g, trackX, by + 1, bw, 24, 12);
      g.fill();
      g.fillStyle = '#ffffff';
      setFont(g, 14.5, 700);
      g.textBaseline = 'middle';
      g.fillText(`${item.pct}%`, trackX + 12, by + 13.5);
      g.fillStyle = '#334155';
      setFont(g, 19, 600);
      g.textAlign = 'right';
      g.fillText(en ? `${item.labelEn} (${item.count})` : `${item.labelZh} (${item.count}条)`, W - 88, by + 13);
      g.textAlign = 'left';
      g.textBaseline = 'top';
    });

    // Footer (unified clean X助手 footer)
    drawVerifiedCheck(g, 86, H - 70, 22, '#1d9bf0');
    g.fillStyle = '#0f172a';
    setFont(g, 28, 800);
    g.fillText('X助手', 122, H - 92);
    g.fillStyle = '#64748b';
    setFont(g, 22, 500);
    g.fillText(en ? `Generate your ${s.year} X Almanac` : `测测你的 ${s.year} X 创作账单`, 122, H - 54);
    drawQr(g, qrUrl, W - 156, H - 114, 94, { pad: 8, bg: '#ffffff', fg: '#0f172a', shadow: true });
  }

  /* ---------- 5. 精神股东热敏小票 ---------- */

  function drawReceiptPoster(g, W, H, s, qrUrl) {
    const en = s.lang === 'en';
    g.fillStyle = '#1d9bf0';
    g.fillRect(0, 0, W, H);

    // Sawtooth thermal paper
    const px = 42;
    const py = 40;
    const pw = W - 84;
    const ph = H - 80;
    const teeth = 26;
    const step = pw / teeth;
    g.fillStyle = '#faf8f2';
    g.beginPath();
    g.moveTo(px, py + 16);
    for (let i = 0; i < teeth; i++) {
      g.lineTo(px + (i + 0.5) * step, py);
      g.lineTo(px + (i + 1) * step, py + 16);
    }
    g.lineTo(px + pw, py + ph - 16);
    for (let i = teeth; i > 0; i--) {
      g.lineTo(px + (i - 0.5) * step, py + ph);
      g.lineTo(px + (i - 1) * step, py + ph - 16);
    }
    g.closePath();
    g.fill();

    // Receipt Header
    g.fillStyle = '#0f172a';
    setFont(g, 52, 900);
    g.textAlign = 'left';
    g.textBaseline = 'top';
    g.fillText('X助手 × X', 92, 96);

    g.strokeStyle = '#1d9bf0';
    g.lineWidth = 3;
    rr(g, W - 340, 90, 248, 68, 16);
    g.stroke();
    g.fillStyle = '#1d9bf0';
    setFont(g, 24, 900);
    g.textAlign = 'center';
    g.fillText(`${s.year} RECEIPT`, W - 216, 111);

    // Dotted divider
    g.save();
    g.strokeStyle = '#94a3b8';
    g.setLineDash([8, 8]);
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(92, 184);
    g.lineTo(W - 92, 184);
    g.stroke();
    g.restore();

    g.fillStyle = '#475569';
    setFont(g, 23, 700);
    g.textAlign = 'left';
    g.fillText(`# NO. ${s.year}001`, 92, 204);
    g.textAlign = 'right';
    g.fillText(`${s.year}.01.01 - ${s.year}.12.31`, W - 92, 204);

    // Mascot center doodle
    drawFallbackSpirit(g, W / 2, 326, 170, '#fde047');

    g.fillStyle = '#0f172a';
    setFont(g, 30, 800);
    g.textAlign = 'right';
    g.fillText(en ? `@${s.handle} over the past year…` : `@${s.handle} 过去 1 年里，你…`, W - 92, 434);

    const drawBubble = (y, bgCol, fgCol, text, alignLeft = true) => {
      const bw = W - 210;
      const bx = alignLeft ? 92 : W - 92 - bw;
      g.fillStyle = bgCol;
      rr(g, bx, y, bw, 112, 26);
      g.fill();
      g.fillStyle = fgCol;
      setFont(g, 30, 800);
      g.textAlign = 'left';
      const lines = wrapLines(g, text, bw - 56, 2);
      const startY = lines.length === 1 ? y + 39 : y + 22;
      lines.forEach((ln, idx) => g.fillText(ln, bx + 28, startY + idx * 38));
    };

    const charsW = s.totalChars >= 10000 ? `${(s.totalChars / 10000).toFixed(1)}万` : String(s.totalChars || 0);
    drawBubble(
      494,
      '#0f172a',
      '#ffffff',
      en
        ? `Posted ${s.postCount} times · wrote ${s.totalChars} chars · shared ${s.imagePostCount} media posts`
        : `发布了 ${s.postCount} 条动态 · 敲下 ${charsW} 字 · 晒出 ${s.imagePostCount} 条图文`,
      true
    );
    const busyText = s.busiestDay
      ? (en ? `${s.busiestDay.date.slice(5)} was your busiest day with ${s.busiestDay.count} posts` : `${s.busiestDay.date.slice(5)} 是你最上头的一天，连发 ${s.busiestDay.count} 条动态`)
      : (en ? `Kept a ${s.longestStreak}-day posting streak alive` : `今年保持了最长 ${s.longestStreak} 天的连续输出`);
    drawBubble(632, '#fde047', '#0f172a', busyText, false);
    drawBubble(
      770,
      '#0f172a',
      '#ffffff',
      en
        ? `Earned ${s.totalLikes} likes, ${s.totalBookmarks} bookmarks & ${s.totalReplies} replies`
        : `收获 ${s.totalLikes} 个赞 · ${s.totalBookmarks} 次收藏 · ${s.totalReplies} 条评论`,
      true
    );
    const nightText = s.latestNight
      ? (en ? `Latest post fired at ${s.latestNight.time} — certified night owl` : `最晚一条发在凌晨 ${s.latestNight.time}，X 夜猫子实锤`)
      : (en ? `Collected ${fmtImp(s.totalImpressions, s.lang)} total impressions across X` : `在 X 时间线攒下了 ${fmtImp(s.totalImpressions, s.lang)} 次真实曝光`);
    drawBubble(908, '#1d9bf0', '#ffffff', nightText, false);

    // Printed summary lines
    g.fillStyle = '#334155';
    setFont(g, 28, 700);
    g.textAlign = 'left';
    const topSnip = s.topPost?.text ? fitText(g, s.topPost.text, 440) : (en ? 'your standout post' : '年度最火代表作');
    g.fillText(en ? `• Top post: “${topSnip}”` : `• 代表作「${topSnip}」收获 ${fmtImp(s.topPost?.impressions || 0, s.lang)} 曝光`, 96, 1080);
    g.fillText(en ? `• Best streak: ${s.longestStreak} consecutive days` : `• 全年最长连续输出：${s.longestStreak} 天不间断`, 96, 1144);
    g.fillText(en ? '• Every post left a mark on the timeline.' : '• 每一条转发和回复，都在时间线留下印记。', 96, 1208);

    // Barcode on bottom-left
    const bcY = H - 252;
    g.fillStyle = '#0f172a';
    for (let i = 0; i < 42; i++) {
      const bw = (i * 7) % 3 === 0 ? 7 : 3;
      g.fillRect(96 + i * 9, bcY, bw, 92);
    }
    setFont(g, 22, 700);
    g.fillText(`XHELPER-${s.year}`, 96, bcY + 104);

    // QR on bottom-right
    drawQr(g, qrUrl, W - 266, H - 284, 154, { pad: 10, bg: '#ffffff', fg: '#0f172a' });
    g.fillStyle = '#475569';
    setFont(g, 22, 600);
    g.textAlign = 'center';
    g.fillText(en ? 'Get your 2026 X Receipt' : `扫码生成你的 ${s.year} X 小票`, W - 189, H - 108);
  }

  /* ---------- 主渲染入口 ---------- */

  async function renderCanvas(templateId, stats, opts, preloaded) {
    // round11c：qr-core 在 document_idle，极速打开年报时先等就绪再出图，
    // 免得导出的海报静默缺二维码；超时照旧无码出图（既有降级）。
    const qrWait = QR();
    if (qrWait && qrWait.whenReady) await qrWait.whenReady(15000);
    const D = DATA();
    const S = SHARE();
    const o = opts || {};
    const meta = D.getTemplateMeta(templateId);
    const W = meta.width;
    const H = meta.height;

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const g = canvas.getContext('2d');
    if (!g) throw new Error('Canvas 2D context unavailable');

    const qrUrl = o.qrUrl || (S && S.WEBSITE_URL) || 'https://xhelper.yoxp.com/';
    const stickerUrl = meta.sticker ? getAssetUrl(`src/assets/annual-report/spirit-${meta.sticker}.webp`, o) : '';
    const hasOwnAvatar = !preloaded || !('avatarImg' in preloaded);
    const hasOwnLogo = !preloaded || !('logoImg' in preloaded);
    const avatarUrl = hasOwnAvatar && stats?.avatar && /^https:\/\//i.test(stats.avatar) ? stats.avatar : '';
    const Q = QR();
    const logoUrl = hasOwnLogo
      ? ((Q && typeof Q.resolveIconUrl === 'function' ? Q.resolveIconUrl(o) : '') || getAssetUrl('icons/icon128.png', o))
      : '';

    const [stickerImg, avatarImg, logoImg] = await Promise.all([
      stickerUrl ? loadImg(stickerUrl) : Promise.resolve(null),
      hasOwnAvatar ? (avatarUrl ? loadImg(avatarUrl) : Promise.resolve(null)) : Promise.resolve(preloaded.avatarImg || null),
      hasOwnLogo ? (logoUrl ? loadImg(logoUrl) : Promise.resolve(null)) : Promise.resolve(preloaded.logoImg || null),
    ]);

    const prevLogo = activeLogoImg;
    activeLogoImg = logoImg;
    try {
      const drawQrWithLogo = (ctx, url, x, y, size, qOpts) =>
        drawQr(ctx, url, x, y, size, Object.assign({ logo: logoImg }, qOpts));
      const proAr = PRO_AR();
      if (meta.id === 'black-gold' && proAr && typeof proAr.drawBlackGoldPoster === 'function') {
        const renderStats = o.proPreview && typeof proAr.buildSampleStats === 'function'
          ? proAr.buildSampleStats(stats)
          : stats;
        proAr.drawBlackGoldPoster(g, W, H, renderStats, o, qrUrl, avatarImg, {
          rr,
          setFont,
          fitText,
          wrapLines,
          fmtImp,
          fmtMoney,
          fmtMoneyExact,
          drawVerifiedCheck,
          drawAvatar,
          drawQr: drawQrWithLogo,
        });
      } else if (meta.id.startsWith('futu-')) {
        drawFutuPoster(g, W, H, meta.id, stats, o, qrUrl, stickerImg);
      } else if (meta.id === 'revenue-report') {
        drawRevenueReport(g, W, H, stats, o, qrUrl, avatarImg);
      } else if (meta.id === 'mbti-persona') {
        drawMbtiPoster(g, W, H, stats, qrUrl);
      } else if (meta.id === 'bento-365') {
        drawBento365(g, W, H, stats, qrUrl, avatarImg);
      } else {
        drawReceiptPoster(g, W, H, stats, qrUrl);
      }
    } finally {
      activeLogoImg = prevLogo;
      if (stickerImg && typeof stickerImg.close === 'function') stickerImg.close();
      if (hasOwnAvatar && avatarImg && typeof avatarImg.close === 'function') avatarImg.close();
      if (hasOwnLogo && logoImg && typeof logoImg.close === 'function') logoImg.close();
    }

    return canvas;
  }

  function canvasToThumbUrl(srcCanvas, thumbWidth = 216) {
    const tw = Math.max(80, Math.round(thumbWidth));
    const th = Math.max(80, Math.round((srcCanvas.height * tw) / srcCanvas.width));
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = tw;
    thumbCanvas.height = th;
    const tg = thumbCanvas.getContext('2d');
    if (tg) {
      tg.imageSmoothingEnabled = true;
      tg.imageSmoothingQuality = 'high';
      tg.drawImage(srcCanvas, 0, 0, tw, th);
    }
    try {
      let url = thumbCanvas.toDataURL('image/webp', 0.86);
      if (!url.startsWith('data:image/webp')) url = thumbCanvas.toDataURL('image/png');
      return url;
    } finally {
      thumbCanvas.width = 0;
      thumbCanvas.height = 0;
    }
  }

  async function drawAnnualPoster(templateId, stats, opts) {
    const canvas = await renderCanvas(templateId, stats, opts);
    try {
      return await new Promise((resolve, reject) => {
        canvas.toBlob((blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Canvas export failed'));
        }, 'image/png');
      });
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  }

  async function drawAnnualThumb(templateId, stats, opts) {
    const canvas = await renderCanvas(templateId, stats, opts);
    try {
      return canvasToThumbUrl(canvas, opts?.thumbWidth || 216);
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  }

  async function drawAnnualThumbs(templateIds, stats, opts, onThumb) {
    const qrWait = QR();
    if (qrWait && qrWait.whenReady) await qrWait.whenReady(15000);
    const o = opts || {};
    const avatarUrl = stats?.avatar && /^https:\/\//i.test(stats.avatar) ? stats.avatar : '';
    const Q = QR();
    const logoUrl = (Q && typeof Q.resolveIconUrl === 'function' ? Q.resolveIconUrl(o) : '') || getAssetUrl('icons/icon128.png', o);
    const [avatarImg, logoImg] = await Promise.all([
      avatarUrl ? loadImg(avatarUrl) : Promise.resolve(null),
      logoUrl ? loadImg(logoUrl) : Promise.resolve(null),
    ]);
    try {
      for (const id of templateIds || []) {
        if (o.isCancelled && o.isCancelled()) break;
        const perOpts = Array.isArray(o.proPreviewIds)
          ? { ...o, proPreview: o.proPreviewIds.includes(id) }
          : o;
        const canvas = await renderCanvas(id, stats, perOpts, { avatarImg, logoImg });
        let url = '';
        try {
          if (!(o.isCancelled && o.isCancelled())) {
            url = canvasToThumbUrl(canvas, o.thumbWidth || 216);
          }
        } finally {
          canvas.width = 0;
          canvas.height = 0;
        }
        if (o.isCancelled && o.isCancelled()) break;
        if (url && typeof onThumb === 'function') onThumb(id, url);
        await new Promise((r) => setTimeout(r, 0));
      }
    } finally {
      if (avatarImg && typeof avatarImg.close === 'function') avatarImg.close();
      if (logoImg && typeof logoImg.close === 'function') logoImg.close();
    }
  }

  const api = {
    drawAnnualPoster,
    drawAnnualThumb,
    drawAnnualThumbs,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.XAM = Object.assign(root.XAM || {}, { annualReportRender: api });
})(typeof globalThis !== 'undefined' ? globalThis : this);
