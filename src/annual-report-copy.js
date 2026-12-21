/* 对齐 XGuru 0.1.29 src/store/annual-report/copy.js：照搬为基线，命名空间 XP→XAM、品牌换 X助手；与原版的偏离点见文件内注，勿整文件覆盖。 */
/*
 * 2026 年度数据报告分享文案生成：
 * 1. 按所选海报模板 + 5 种精灵表情语气（自然晒单 / 直接晒数 / 轻松自嘲 / 阶段打卡 / 冲起来）生成可直接发布的 X 文案；
 * 2. 开启「隐藏具体金额」时自动移除所有具体美金数字，改用期数、曝光与蓝V占比表达；
 * 3. 控制在 X 280 加权字符以内（clamp 阈值 275，留安全边际）。
 */
(function (root) {
  'use strict';

  const C = () => (root.XAM && root.XAM.copilot) || null /* 依赖由 manifest 顺序装配，Node 单测须先装配 global.XAM */;
  const PRO_AR = () => {
    if (root.XAM && root.XAM.annualReportPro) return root.XAM.annualReportPro;
    if (typeof require === 'function') {
      try { return null; } catch (_) {}
    }
    return null;
  };
  const HOME = 'https://xhelper.yoxp.com/';

  const COPY_TONES = [
    { id: 'natural', zh: '自然晒单', en: 'Natural', icon: 'humble', recommended: true },
    { id: 'flex', zh: '直接晒数', en: 'Straight flex', icon: 'flex' },
    { id: 'playful', zh: '轻松自嘲', en: 'Playful', icon: 'shock' },
    { id: 'milestone', zh: '阶段打卡', en: 'Milestone', icon: 'milestone' },
    { id: 'hype', zh: '冲起来', en: "Let's go", icon: 'hype' },
  ];

  function fmtImp(n, lang) {
    const v = Math.max(0, Number(n) || 0);
    if (lang === 'en') {
      if (v >= 1e6) return `${(v / 1e6).toFixed(1).replace(/\.0$/, '')}M`;
      if (v >= 1e3) return `${(v / 1e3).toFixed(1).replace(/\.0$/, '')}K`;
      return String(Math.round(v));
    }
    if (v >= 1e4) return `${(v / 1e4).toFixed(1).replace(/\.0$/, '')}万`;
    if (v >= 1e3) return `${(v / 1e3).toFixed(1).replace(/\.0$/, '')}K`;
    return String(Math.round(v));
  }

  function fmtMoney(n) {
    const v = Math.max(0, Number(n) || 0);
    return '$' + v.toLocaleString('en-US', { minimumFractionDigits: v >= 100 ? 0 : 2, maximumFractionDigits: 2 });
  }

  function clampForX(text) {
    const c = C();
    if (!c || typeof c.countXWeightedChars !== 'function') return text;
    if (c.countXWeightedChars(text) <= 275) return text;
    const lines = text.split('\n');
    while (lines.length > 2 && c.countXWeightedChars(lines.join('\n')) > 275) {
      lines.splice(lines.length - 2, 1);
    }
    return lines.join('\n');
  }

  function pickTone(tone, map) {
    return map[tone] || map.natural;
  }

  function buildShareCopy(templateId, stats, opts) {
    const o = opts || {};
    const s = stats || {};
    const lang = o.lang === 'en' || s.lang === 'en' ? 'en' : 'zh';
    const tone = COPY_TONES.some((t) => t.id === o.tone) ? o.tone : 'natural';
    const hideMoney = Boolean(o.hideMoney);
    const link = o.storeUrl || HOME;
    const en = lang === 'en';
    const yr = s.year || '2026';

    const moneyVal = s.yearEarnings > 0 ? s.yearEarnings : s.totalEarnings;
    const impText = fmtImp(s.totalImpressions, lang);
    const impVText = fmtImp(s.verifiedImpressions, lang);
    const pctText = `${Math.round((s.verifiedShare || 0) * 1000) / 10}%`;
    const periods = s.payoutCount || 0;
    const viewsPct = `${s.viewsPct || 0}%`;

    let body = '';

    const proAr = templateId === 'black-gold' ? PRO_AR() : null;
    if (proAr && typeof proAr.buildShareCopy === 'function') {
      body = proAr.buildShareCopy(s, { lang, tone, hideMoney });
    } else if (templateId === 'futu-jackpot' || templateId === 'futu-coffee' || templateId === 'revenue-report') {
      if (hideMoney) {
        body = en
          ? pickTone(tone, {
            natural: `Wrapped up my ${yr} X creator recap — ${periods || 'multiple'} payouts landed, ${impVText} verified views (${pctText} share).`,
            flex: `${yr} X Creator Recap: ${periods || 'Multiple'} payouts received · ${impVText} verified views · ${pctText} verified share.`,
            playful: `Turns out showing up on X all year paid off for ${periods || 'several'} cycles and ${impVText} verified views. Not bad for late-night posts.`,
            milestone: `${yr} X check-in: ${periods || 'several'} payouts recorded, ${impVText} verified views (${pctText} share). Staying consistent in 2027.`,
            hype: `${periods || 'Multiple'} payouts unlocked and ${impVText} verified views in ${yr}! Keeping the momentum rolling into next year!`,
          })
          : pickTone(tone, {
            natural: `翻了下 ${yr} 的 X 创作账单，今年共收到 ${periods || '多'} 期内容奖励，蓝V曝光 ${impVText}（占比 ${pctText}）。`,
            flex: `${yr} X 蓝V战绩：全年 ${periods || '多'} 期收益到账 · 蓝V曝光 ${impVText} · 认证占比 ${pctText}。`,
            playful: `年底算了一笔账，今年在 X 拿了 ${periods || '好几'} 期内容奖励，蓝V曝光 ${impVText}，也算给熬夜发帖一个交代。`,
            milestone: `${yr} X 阶段打卡：全年累计 ${periods || '多'} 期激励到账，蓝V曝光 ${impVText}（占比 ${pctText}），明年继续稳步输出。`,
            hype: `${yr} 在 X 拿下 ${periods || '多'} 期内容奖励、跑出 ${impVText} 蓝V曝光，明年继续火力全开！`,
          });
      } else {
        const mStr = fmtMoney(moneyVal);
        if (templateId === 'futu-coffee') {
          body = en
            ? pickTone(tone, {
              natural: `My ${yr} X creator total: ${mStr} across ${periods || 1} payouts. Steady coffee money from posting.`,
              flex: `${yr} X Payouts: ${mStr} earned across ${periods || 1} cycles with ${impVText} verified views.`,
              playful: `Not quitting my day job yet, but X paid ${mStr} in ${yr} — enough for plenty of good coffee.`,
              milestone: `${yr} check-in: ${mStr} received from X (${periods || 1} payouts). Turning daily notes into steady income.`,
              hype: `Free coffee all year courtesy of X! ${mStr} in ${yr} — aiming way higher next year!`,
            })
            : pickTone(tone, {
              natural: `${yr} X 收益小账单：今年到账 ${mStr}（${periods || 1} 期），蓝V曝光 ${impVText}，顺手把日常思考变现了。`,
              flex: `${yr} X 内容收益：到账 ${mStr}（${periods || 1} 期）· 蓝V曝光 ${impVText} · 占比 ${pctText}。`,
              playful: `不多不少，今年在 X 上拿了 ${mStr}，刚好实现全年咖啡自由。`,
              milestone: `${yr} 小目标达成：X 创作者收益累计到账 ${mStr}，细水长流继续写下去。`,
              hype: `靠日常发帖攒下 ${mStr} 咖啡基金！明年继续在 X 稳步加码！`,
            });
        } else {
          body = en
            ? pickTone(tone, {
              natural: `Looked back at my ${yr} X creator payouts: ${mStr} total across ${periods || 1} cycles, with ${impVText} verified views.`,
              flex: `${yr} X Creator Revenue: ${mStr} total (${periods || 1} payouts) · ${impVText} verified views · ${pctText} verified share.`,
              playful: `Turns out posting on X added up to ${mStr} in ${yr} (${impVText} verified views). Worth showing up every week.`,
              milestone: `${yr} X milestone: ${mStr} earned from ${impVText} verified views (${pctText} share). Onward to 2027.`,
              hype: `${mStr} from X in ${yr}! ${impVText} verified views proved consistency wins — let's run it up in 2027!`,
            })
            : pickTone(tone, {
              natural: `盘了一下 ${yr} 年的 X 内容收益：到账 ${mStr}（共 ${periods || 1} 期），蓝V曝光 ${impVText}、占比 ${pctText}。`,
              flex: `${yr} X 收益战报：累计到账 ${mStr}（${periods || 1} 期）· 蓝V曝光 ${impVText} · 认证占比 ${pctText}。`,
              playful: `真没想到，今年光靠写 X 竟然拿了 ${mStr} 内容奖励，蓝V曝光 ${impVText}（占比 ${pctText}）！`,
              milestone: `${yr} 蓝V年度打卡：累计内容收益 ${mStr}，全年蓝V曝光 ${impVText}（占比 ${pctText}），明年继续冲。`,
              hype: `今年在 X 跑出 ${mStr} 收益、${impVText} 蓝V曝光！把副业干成主业的感觉太爽，明年继续冲！`,
            });
        }
      }
    } else if (templateId === 'futu-sprint') {
      const reached = Boolean(s.viewsReached || (s.viewsPct || 0) >= 100 || s.etaDays === 0);
      const unlocked = Boolean(s.isMonetized || s.tier === 'tierC');
      const views90dText = s.views90d > 0 ? fmtImp(s.views90d, lang) : (unlocked ? '500K+' : '0');
      const vfText = `${s.verifiedFollowers || 0}/${s.followersTarget || 500}`;
      const eta = !reached && s.etaDays != null && s.etaDays > 0 ? s.etaDays : null;
      if (reached) {
        const doneLabelEn = unlocked ? 'X creator payouts unlocked' : 'ready to unlock X payouts';
        const doneLabelZh = unlocked ? '已解锁蓝V内容收益' : '已拿满 500K 开通门槛';
        body = en
          ? pickTone(tone, {
            natural: `${yr} 500K milestone: 100% cleared (${views90dText} 90d verified views, ${vfText} verified followers) — ${doneLabelEn}.`,
            flex: `500K Rewards Gate: 100% complete · ${views90dText} 90d verified views · ${vfText} verified followers · ${unlocked ? 'Payouts unlocked' : 'Gate reached'}.`,
            playful: `Remember stressing over the 500K verified-views gate? Checked the dashboard at 100% (${views90dText} in 90d) — ${doneLabelEn}!`,
            milestone: `${yr} X milestone: 100% of the 500K verified views gate cleared with ${views90dText} 90d views and ${vfText} verified followers.`,
            hype: `100% cleared! ${views90dText} 90-day verified views and ${doneLabelEn} — onward and upward!`,
          })
          : pickTone(tone, {
            natural: `${yr} X 门槛打卡：90 天蓝V曝光达标 100%（${views90dText}，认证粉丝 ${vfText}），${doneLabelZh}。`,
            flex: `500K 收益门槛战绩：达标率 100% · 近 90 天蓝V曝光 ${views90dText} · 认证粉丝 ${vfText} · ${unlocked ? '已开通收益' : '已达标'}。`,
            playful: `以前天天盯着 500K 蓝V门槛算进度，现在进度条直接拉满 100%（近 90 天 ${views90dText}），${doneLabelZh}！`,
            milestone: `${yr} 阶段里程碑：500K 蓝V认证曝光 100% 达成，近 90 天跑出 ${views90dText}，${doneLabelZh}。`,
            hype: `500K 门槛 100% 通关！近 90 天蓝V曝光 ${views90dText}，${doneLabelZh}，继续冲更高收益！`,
          });
      } else {
        body = en
          ? pickTone(tone, {
            natural: `${yr} X rewards sprint: ${viewsPct} toward the 500K verified views gate (${vfText} verified followers).`,
            flex: `500K Rewards Gate Progress: ${viewsPct} views completed · ${vfText} verified followers.`,
            playful: `Sitting at ${viewsPct} of the 500K verified-views gate — ${eta != null ? `about ${eta} days left` : 'almost there'}. Help a creator cross the finish line?`,
            milestone: `Milestone check: ${viewsPct} of 500K verified views reached. Closing in on X creator monetization.`,
            hype: `Already ${viewsPct} through the 500K sprint! One final push to unlock X payouts!`,
          })
          : pickTone(tone, {
            natural: `${yr} 蓝V冲刺进度：近 90 天认证曝光已达 ${viewsPct}（认证粉丝 ${vfText}），稳步冲向 500K。`,
            flex: `500K 开通冲刺面板：认证曝光完成 ${viewsPct} · 认证粉丝 ${vfText}${eta != null ? ` · 预计 ${eta} 天达标` : ''}。`,
            playful: `90 天蓝V曝光已经跑到 ${viewsPct} 了${eta != null ? `，按这周增速还差 ${eta} 天达标` : ''}！距离解锁美金收益只差临门一脚，求互动助攻一把～`,
            milestone: `${yr} 冲刺打卡：500K 蓝V曝光进度来到 ${viewsPct}，继续保持日更节奏拿下开通资格。`,
            hype: `冲刺进度直逼 ${viewsPct}！就差最后这波曝光冲线解锁蓝V收益了，冲起来！`,
          });
      }
    } else if (templateId === 'mbti-persona') {
      const mbti = s.mbti || { code: 'OSVN', title: en ? 'Idea Catcher' : '观点捕手' };
      body = en
        ? pickTone(tone, {
          natural: `My ${yr} X Creator Type is ${mbti.code} (${mbti.title}) — ${s.postCount || 0} posts and ${impText} views this year.`,
          flex: `${yr} X Creator MBTI: ${mbti.code} · ${mbti.title} | ${s.postCount || 0} posts · ${impText} impressions.`,
          playful: `Took my ${yr} X personality test and turned out to be ${mbti.code} (${mbti.title}). Accurate or exposed?`,
          milestone: `${yr} recap check-in: ${mbti.code} (${mbti.title}), ${s.postCount || 0} posts shipped, ${impText} total views.`,
          hype: `Certified ${mbti.code} (${mbti.title}) on X in ${yr}! Bringing ${impText} views of energy into 2027!`,
        })
        : pickTone(tone, {
          natural: `我的 ${yr} X 创作者人格出炉：${mbti.code} · ${mbti.title}，全年输出 ${s.postCount || 0} 条内容、收获 ${impText} 曝光。`,
          flex: `${yr} X 创作人格：${mbti.code}（${mbti.title}）· 全年 ${s.postCount || 0} 帖 · ${impText} 曝光。`,
          playful: `测完才发现我是「${mbti.code} · ${mbti.title}」！今年在 X 写了 ${s.postCount || 0} 条内容，攒下 ${impText} 曝光，还挺准。`,
          milestone: `${yr} 人格存档：${mbti.code} · ${mbti.title}，用 ${s.postCount || 0} 条记录换来 ${impText} 次看见。`,
          hype: `年度人格认证「${mbti.code} · ${mbti.title}」！全年狂揽 ${impText} 曝光，明年继续高频开麦！`,
        });
    } else if (templateId === 'receipt-story') {
      const night = s.latestNight?.time;
      body = en
        ? pickTone(tone, {
          natural: `Printed my ${yr} X receipt: ${s.postCount || 0} posts, ${s.totalLikes || 0} likes, ${s.totalBookmarks || 0} bookmarks${night ? `, latest at ${night}` : ''}.`,
          flex: `${yr} X Receipt: ${s.postCount || 0} posts · ${s.totalLikes || 0} likes · ${s.totalBookmarks || 0} bookmarks · ${s.longestStreak || 0}d streak.`,
          playful: `My ${yr} X receipt is out: ${s.postCount || 0} posts and ${s.totalLikes || 0} likes${night ? `, still posting at ${night}` : ''}. Certified timeline regular.`,
          milestone: `${yr} check-in receipt: ${s.postCount || 0} posts, ${s.longestStreak || 0}-day best streak, ${s.totalBookmarks || 0} bookmarks saved.`,
          hype: `${s.postCount || 0} posts & ${s.totalLikes || 0} likes on my ${yr} X receipt! Let's print an even bigger one next year!`,
        })
        : pickTone(tone, {
          natural: `我的 ${yr} X 年度小票：全年 ${s.postCount || 0} 条动态、${s.totalLikes || 0} 赞、${s.totalBookmarks || 0} 收藏，记录在时间线的每一步。`,
          flex: `${yr} X 年度小票：${s.postCount || 0} 条动态 · ${s.totalLikes || 0} 赞 · ${s.totalBookmarks || 0} 收藏 · 最长连更 ${s.longestStreak || 0} 天。`,
          playful: `打出来一张 ${yr} X 精神股东小票：今年发了 ${s.postCount || 0} 条动态、收获 ${s.totalLikes || 0} 赞${night ? `，最晚一条发在 ${night}` : ''}，夜猫子实锤。`,
          milestone: `${yr} 年度小票打卡：连续输出最长 ${s.longestStreak || 0} 天，写下 ${s.postCount || 0} 条动态，明年继续留档。`,
          hype: `小票拉满！${yr} 在 X 写了 ${s.postCount || 0} 条动态拿了 ${s.totalLikes || 0} 赞，2027 继续刷爆时间线！`,
        });
    } else if (templateId === 'bento-365') {
      body = en
        ? pickTone(tone, {
          natural: `My ${yr} X 365-day recap: ${impText} total views, ${s.activeDays || 0} active days, ${s.longestStreak || 0}-day best streak.`,
          flex: `${yr} X 365 Bento: ${impText} views · ${s.activeDays || 0} active days · ${s.longestStreak || 0}-day longest streak.`,
          playful: `My ${yr} X heatmap proves I spent ${s.activeDays || 0} days on the timeline and racked up ${impText} views. No regrets.`,
          milestone: `${yr} 365-day milestone: ${s.activeDays || 0} active days, ${s.longestStreak || 0}-day streak, ${impText} impressions.`,
          hype: `${s.activeDays || 0} active days & ${impText} views across ${yr}! Turning daily reps into real compounding!`,
        })
        : pickTone(tone, {
          natural: `翻完我的 ${yr} X 365 天创作账单：一共攒下 ${impText} 曝光、发了 ${s.postCount || 0} 条内容，最长连更 ${s.longestStreak || 0} 天。`,
          flex: `${yr} X 365 天账单：总曝光 ${impText} · 活跃 ${s.activeDays || 0} 天 · 最长连续输出 ${s.longestStreak || 0} 天。`,
          playful: `看了一眼 365 天热力图，今年有 ${s.activeDays || 0} 天都泡在 X 上，顺便跑出 ${impText} 曝光，主打一个陪伴。`,
          milestone: `${yr} X 创作打卡：全年活跃 ${s.activeDays || 0} 天、最长连续输出 ${s.longestStreak || 0} 天，收获 ${impText} 曝光。`,
          hype: `${s.activeDays || 0} 天持续输出、跑出 ${impText} 曝光！时间复利太香了，2027 继续日更！`,
        });
    } else {
      // futu-growth
      body = en
        ? pickTone(tone, {
          natural: `${yr} X reach recap: ${impText} total views, ${s.postCount || 0} posts, and ${s.longestStreak || 0}-day longest streak.`,
          flex: `${yr} X Reach Scorecard: ${impText} impressions · ${s.postCount || 0} posts · ${s.longestStreak || 0}-day streak.`,
          playful: `Looked at my ${yr} X scorecard: ${impText} views across ${s.postCount || 0} posts! Still plenty of room to grow next year.`,
          milestone: `${yr} X reach check-in: ${impText} impressions delivered across ${s.postCount || 0} posts. Building step by step.`,
          hype: `${impText} views in ${yr}! Growth curve is warming up — let's push even harder in 2027!`,
        })
        : pickTone(tone, {
          natural: `我的 ${yr} X 曝光战绩：全年累计 ${impText} 曝光，输出 ${s.postCount || 0} 条内容，最长连更 ${s.longestStreak || 0} 天。`,
          flex: `${yr} X 流量起飞榜：全年总曝光 ${impText} · 原创与互动 ${s.postCount || 0} 条 · 最长连更 ${s.longestStreak || 0} 天。`,
          playful: `${yr} 在 X 一共跑出 ${impText} 曝光、写了 ${s.postCount || 0} 条内容！没白天天刷时间线，明年继续卷起来～`,
          milestone: `${yr} 年度成长打卡：用 ${s.postCount || 0} 条内容攒下 ${impText} 曝光，继续打磨好内容。`,
          hype: `${yr} 累计拿下 ${impText} 曝光！流量曲线已经起飞，明年向更高量级冲刺！`,
        });
    }

    const tail = en
      ? `Check your ${yr} X wrap-up with X助手 👉 ${link}\n#X助手 #2026Recap`
      : `装个X助手，一键生成你的 ${yr} X 年度海报 👇\n${link}\n#X助手`;

    return clampForX(`${body}\n\n${tail}`);
  }

  const api = {
    COPY_TONES,
    fmtImp,
    fmtMoney,
    buildShareCopy,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.XAM = Object.assign(root.XAM || {}, { annualReportCopy: api });
})(typeof globalThis !== 'undefined' ? globalThis : this);
