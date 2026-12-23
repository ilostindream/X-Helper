/* X助手 —— 关系梳理纯逻辑真源（mutual.js 注入层与 options.js 设置页共用）
 * 分类/筛选/排序口径只此一处：此前 options.js 自带一份 classify/filtered 复制，
 * 两处口径靠注释对齐、已产生漂移风险，现统一委托本文件。
 * 无 DOM、无 chrome API、无请求；可被测试 vm 切片加载。
 */
(() => {
  'use strict';
  const PAGE = 100;
  /* PURE:BEGIN */
  const DAY = 86400000;
  const RESTRICTED = ['fake_account', 'timeout', 'suspended'];
  function accountState(u) {
    if (!u) return 'unknown';
    if (RESTRICTED.indexOf(u.interstitial) >= 0) return 'restricted';
    if (u.followingCount === 0) return 'cleared';
    // 数值字符串 '0'（接口漂移）同样是清零；缺失保持 real 既有兜底
    if (u.followingCount === '0') return 'cleared';
    return 'real';
  }
  function isRealUnfollow(u) { return accountState(u) === 'real'; }

  function indexUsers(list) {
    const out = {};
    // 名单数组变对象 map（存储形状）时取 values 恢复整批，不全空分类
    const rows = Array.isArray(list) ? list
      : (list && typeof list === 'object' ? Object.values(list) : []);
    for (let i = 0; i < rows.length; i++) {
      const u = rows[i];
      if (u && u.id) out[String(u.id)] = u;
    }
    return out;
  }

  // 一次扫描直接分成 6 类。following=我关注的人（带 followedBy），followers=关注我的人，
  // everMutual={id:ts} 以前互关过的时间，stars={id:1} 本地特别关注标记。
  function classify(following, followers, everMutual, stars) {
    const fol = indexUsers(following), fan = indexUsers(followers);
    const out = { all: [], following: [], followers: [], mutual: [], notback: [], idont: [], ever: [], star: [] };
    const seen = {};
    for (const id in fol) {
      if (!Object.prototype.hasOwnProperty.call(fol, id)) continue;
      const u = Object.assign({}, fol[id], { id, side: 'following' });
      seen[id] = 1;
      out.all.push(u); out.following.push(u);
      if (u.followedBy === true) out.mutual.push(u);
      else if (u.followedBy === false) out.notback.push(u);   // 明确未回关才算；null(读不到)不猜
      if (everMutual && everMutual[id] && u.followedBy === false) out.ever.push(u);
      if (stars && stars[id]) out.star.push(u);
    }
    for (const id in fan) {
      if (!Object.prototype.hasOwnProperty.call(fan, id)) continue;
      const u = Object.assign({}, fan[id], { id, side: 'follower' });
      // v1.9.94：关注列表与粉丝列表走的不是同一条通道（关注通常走 GraphQL，粉丝在编号
      // 失效时走 v1.1），字段覆盖不一样。同一个账号的认证状态只有一个真值，
      // 所以任一来源为真即真；缺的注册时间/粉丝数也能顺手补上。零请求。
      const f = fol[id];
      if (f) {
        if (f.blue === true) u.blue = true;
        if (f.verified === true) u.verified = true;
        if (typeof u.createdAt !== 'number' && typeof f.createdAt === 'number') u.createdAt = f.createdAt;
        if (typeof u.followers !== 'number' && typeof f.followers === 'number') u.followers = f.followers;
      }
      if (!seen[id]) out.all.push(u);
      out.followers.push(u);
      if (!fol[id]) out.idont.push(u);                // TA 关注我，我没关注 TA
      if (stars && stars[id]) {
        const hit = out.star.some((x) => x.id === id);
        if (!hit) out.star.push(u);
      }
    }
    return out;
  }

  // 查询时段：days<=0 表示全部；自定义由 UI 传入具体天数
  function filterPeriod(list, days, now) {
    const rows = Array.isArray(list) ? list : [];
    const d = Number(days);
    if (!isFinite(d) || d <= 0) return rows.slice();
    const since = (now || Date.now()) - d * DAY;
    // v1.9.101：统一走「firstSeen 优先」。这里内联而不调 seenAt()——本函数会被
    // 测试单独切片加载，调用切片外的函数会 ReferenceError；口径与 seenAt 保持一致。
    return rows.filter((u) => {
      const f = u && u.firstSeen, d = u && u.detectedAt;
      const at = (typeof f === 'number' && f > 0) ? f
        : (typeof d === 'number' && d > 0 ? d : 0);
      return at >= since;
    });
  }

  // 一次算好所有切点（每个账号只比大小，不重复算日期）
  function verifyCtx(opts, now) {
    const o = opts || {};
    const t = now || Date.now();
    // 粉丝数上限：勾多个取最严格（最小）阈值；粉丝数未知的记录排除
    const caps = [];
    if (o.ff10000) caps.push(10000);
    // v1.9.98：5000/2000 阈值下调为 1000/500（内部 key 沿用历史名，不改）。
    if (o.ff5000) caps.push(1000);
    if (o.ff2000) caps.push(500);
    // v1.9.78 注册时间筛选：只留注册不足 N 年的新号；注册时间读不到（null）的排除，
    // 否则「小于 N 年」会把老号也算进来。
    // v1.9.101 原「注册超过 10 年」改为「注册不足 3 年」，与「不足 1 年」合并计算，
    // 同时勾选取更宽松的 3 年。按日历减年，避免用 365 天近似累积出几天误差。
    let newYears = 0;
    if (o.acc1y) newYears = Math.max(newYears, 1);
    if (o.acc3y) newYears = Math.max(newYears, 3);
    let accCut = 0;
    if (newYears) {
      const d = new Date(t);
      d.setFullYear(d.getFullYear() - newYears);
      accCut = d.getTime();
    }
    // 老号档只剩「超过 15 年」
    let oldCut = 0;
    if (o.old15y) {
      const d = new Date(t);
      d.setFullYear(d.getFullYear() - 15);
      oldCut = d.getTime();
    }
    // v1.9.81「超过 1 年未更新」：靠深度检测拿到的 lastActive（最后一条推文时间）。
    // lastActive === 0 表示查过、确实一条推文都没有 —— 同样算「未更新」。
    return {
      o, t,
      cap: caps.length ? Math.min.apply(null, caps) : 0,
      accCut,
      oldCut,
      idleCut: o.inactive1y ? t - 365 * DAY : 0,
      // v1.9.82「回复互动」：次数 = 对方主动（回复/@我）+ 我主动（我回复/@他）。
      // 只认深度检测补查到的数字；没查过的账号不参与筛选（不猜成 0）。
      reply10: !!o.reply10,
      reply0: !!o.reply0,
      // v1.9.79 疑似封号：只认 X 自己给出的受限标记（suspended/fake_account/timeout）。
      // 不把「关注数 0」算进来——新注册的正常号也可能是 0，会误伤。
      suspect: !!o.suspect,
      all: !o.blue && !o.other && !o.none
    };
  }
  // v1.9.101：关系首次进入结果集的时间。优先 firstSeen（本地历史首次出现时间），
  // detectedAt 只作旧数据兜底——旧版每轮扫描都把它覆写成 now，拿它判「近 48 小时」
  // 会把所有账号都过滤掉，查询时段 1/3/7 天也因此全部失真。
  function seenAt(u) {
    const f = u && u.firstSeen, d = u && u.detectedAt;
    if (typeof f === 'number' && Number.isFinite(f) && f > 0) return f;
    if (typeof d === 'number' && Number.isFinite(d) && d > 0) return d;
    return 0;
  }
  // 单账号判定。skipDeep=true 时跳过「最后发推」「互动次数」这两条——深度检测还在
  // 排队查它，此时字段必然未知，若照常判会把它全排除掉，导致永远没有候选。
  function verifyMatch(u, c, skipDeep) {
    if (!u || typeof u !== 'object' || !c || typeof c !== 'object' || !c.o) return false;
    if (c.cap && !(Number.isFinite(u.followers) && u.followers >= 0 && u.followers < c.cap)) return false;
    if (c.accCut && !(typeof u.createdAt === 'number' && u.createdAt > c.accCut && Number.isFinite(u.createdAt))) return false;
    if (c.oldCut && !(typeof u.createdAt === 'number' && u.createdAt < c.oldCut && u.createdAt > 0 && Number.isFinite(u.createdAt))) return false;
    if (c.suspect && RESTRICTED.indexOf(u.interstitial) < 0) return false;
    if (c.o.protect48 && seenAt(u) > c.t - 2 * DAY) return false;
    if (c.idleCut && !skipDeep) {
      // NaN/负数按没查过：此前 typeof NaN==='number' 且比较全 false，
      // 被误判为一年以上停更（0 才是查过且从未发推）
      const ts = Number.isFinite(u.lastActive) && u.lastActive >= 0 ? u.lastActive : null;
      if (ts === null) return false;                 // 没查过的一律排除，不猜
      if (ts !== 0 && ts >= c.idleCut) return false; // 一年内发过推 → 不算停更
    }
    if ((c.reply10 || c.reply0) && !skipDeep) {
      const n = Number.isFinite(u.replyN) && u.replyN >= 0 ? u.replyN : null;
      if (n === null) return false;                  // 没查过的一律排除，不猜
      if (c.reply10 && !(n > 10)) return false;
      if (c.reply0 && n !== 0) return false;
    }
    if (c.all) return true;
    const blue = !!u.blue, verified = !!u.verified;
    if (c.o.blue && blue) return true;
    if (c.o.other && verified && !blue) return true;
    if (c.o.none && !blue && !verified) return true;
    return false;
  }
  function filterVerify(list, opts, now) {
    const c = verifyCtx(opts, now);
    return (Array.isArray(list) ? list : []).filter((u) => u && verifyMatch(u, c, false));
  }
  // v1.9.81 深度检测候选：除「最后发推」外的条件全部生效（用同一份 verifyMatch，
  // 不另写一套，避免两处口径走偏），TTL 内刚查过的跳过，少粉丝的排前面
  // （停更号通常粉丝也少，先查更可能命中的，撞上限时优先拿到有用结果）。
  function deepCandidates(list, opts, activity, now, ttl) {
    const c = verifyCtx(opts, now);
    const act = activity || {};
    const keep = typeof ttl === 'number' ? ttl : 7 * DAY;
    // 勾了互动筛选时，旧记录若没有互动字段（以前只查过发推时间）不能当「查过了」跳过，
    // 否则会永远凑不出候选
    const needRep = c.reply10 || c.reply0;
    const out = (Array.isArray(list) ? list : []).filter((u) => {
      if (!u || !u.id) return false;
      if (!verifyMatch(u, c, true)) return false;
      const a = act[u.id];
      if (a && typeof a.at === 'number' && c.t - a.at < keep && (!needRep || a.hasRep)) return false;
      return true;
    });
    const fan = (u) => (typeof u.followers === 'number' ? u.followers : Infinity);
    out.sort((a, b) => fan(a) - fan(b));
    return out;
  }

  function filterSort(list, query, ignored) {
    const q = String(query || '').trim().toLowerCase();
    const ig = ignored || {};
    let out = (Array.isArray(list) ? list : []).filter((u) => u && u.id && !ig[u.id]);
    if (q) out = out.filter((u) =>
      String(u.handle || '').toLowerCase().indexOf(q) >= 0 ||
      String(u.name || '').toLowerCase().indexOf(q) >= 0);
    out.sort((a, b) => seenAt(b) - seenAt(a));
    return out;
  }

  function paginate(list, page, size) {
    const rows = Array.isArray(list) ? list : [];
    const n = Math.max(1, parseInt(size, 10) || PAGE);
    const total = Math.ceil(rows.length / n) || 1;
    const p = Math.min(Math.max(0, parseInt(page, 10) || 0), total - 1);
    return { rows: rows.slice(p * n, p * n + n), page: p, total: total };
  }

  const esc = (typeof window !== 'undefined' && window.XAM && window.XAM.Text && window.XAM.Text.esc) || ((s) => String(s == null ? '' : s).replace(/[\u202a-\u202e\u2066-\u2069]/g, '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))); // 统一口径 text-core
  /* PURE:END */
  const api = { accountState, isRealUnfollow, classify, filterPeriod, filterVerify,
    verifyCtx, verifyMatch, seenAt, deepCandidates, filterSort, paginate, esc, indexUsers, RESTRICTED, DAY };
  if (typeof window !== 'undefined') { window.XAM = window.XAM || {}; window.XAM.MutualCore = api; }
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof globalThis !== 'undefined') { globalThis.XAM = globalThis.XAM || {}; globalThis.XAM.MutualCore = api; }
})();
