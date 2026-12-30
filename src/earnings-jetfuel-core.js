/* 原创内容奖励页 Jetfuel 二进制解析层（干净室自写，纯函数、无 DOM/网络/存储）
 * X 的 /i/jfapi/creators/original_content_rewards 返回的是二进制帧：
 *   0x00 <LEB128 varint 长度> <UTF-8 字节>
 * 不是 JSON。捕获层把 arrayBuffer 转成 base64 传进来，本层抽出可读字符串序列，
 * 再按「金额 + 紧邻日期」配对出每期实发、累计收益与下次发放日。
 * 容错原则：帧不合法/文本对不上就返回空结果，绝不猜数。 */
(function (root) {
  'use strict';
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const MONEY_RE = /^\$\s?([\d,]+(?:\.\d{1,2})?)$/;
  const EN_DATE_RE = /^([A-Z][a-z]{2,8})\.? (\d{1,2}), (\d{4})$/;
  const ZH_DATE_RE = /^(\d{4})年(\d{1,2})月(\d{1,2})日$/;
  // 收益页标签词表（三语并列，简繁都认）：回退行解析专用，主路径在
  // earnings-sync-core 的 parseRewardsLines 有同套口径。
  const labelRe = (tokens) => new RegExp(tokens.join('|'), 'i');
  const TOTAL_LABEL = labelRe(['累计', '累計', '总计', '總計', 'Total', 'Lifetime', 'All[- ]time']);
  const NEXT_LABEL = labelRe(['下次', 'Next']);
  const PAUSED_RE = labelRe(['暂停', '暫停', '已停用', 'suspended', 'paused']);
  const APPLY_RE = new RegExp('^(' + ['申请', '申請', '立即申请', '立即申請', 'Apply', 'Apply now', 'Join'].join('|') + ')$', 'i');
  const PENDING_RE = labelRe(['审核中', '審核中', '正在审核', '正在審核', 'Under review', 'In review', 'Pending']);
  const NOT_ELIGIBLE_RE = labelRe(['check back later', 'few steps away from joining', 'to enroll,\\s*you must',
    '稍后再回来查看', '稍后再查看', '稍後再回來查看', '稍後再查看', '离加入.*奖励.*还有', '離加入.*獎勵.*還有',
    '再完成幾個步驟.*原創內容獎勵', '要加入.*必须', '要加入.*必須']);
  // 严格 UTF-8 解码：非法字节整段丢弃，不用替换符拼凑可读文本。
  const utf8Decoder = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8', { fatal: true }) : null;

  const pad = (n) => String(n).padStart(2, '0');

  function parseMoney(s) {
    const m = MONEY_RE.exec(String(s).trim());
    if (!m) return null;
    const n = Number(m[1].replace(/,/g, ''));
    return Number.isFinite(n) ? n : null;
  }

  /** "Dec 18, 2026" / "2026年12月18日" / "2026-12-18" → "2026-12-18" */
  function validYmd(y, mo, d) {
    y = Number(y); mo = Number(mo); d = Number(d);
    if (!(y >= 2000 && y <= 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return null;
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return y + '-' + pad(mo) + '-' + pad(d);
  }

  function parseDate(s) {
    s = String(s).trim();
    let m = EN_DATE_RE.exec(s);
    if (m) {
      const mi = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
      if (mi >= 0) return validYmd(m[3], mi + 1, m[2]);
    }
    m = ZH_DATE_RE.exec(s);
    if (m) return validYmd(m[1], m[2], m[3]);
    m = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(s);
    if (m) return validYmd(m[1], m[2], m[3]);
    return null;
  }

  function decodeBase64Bytes(b64) {
    if (typeof b64 !== 'string' || !b64) return null;
    try {
      if (typeof atob === 'function') {
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return bytes;
      }
      if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(b64, 'base64'));
    } catch (e) { return null; }
    return null;
  }

  function toUint8Array(input) {
    if (!input) return null;
    if (input instanceof Uint8Array) return input;
    if (typeof ArrayBuffer !== 'undefined') {
      if (input instanceof ArrayBuffer) return new Uint8Array(input);
      if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    }
    return null;
  }

  function utf8Decode(slice) {
    if (utf8Decoder) return utf8Decoder.decode(slice);
    // 无 TextDecoder 时的兜底：逐字节解 UTF-8（覆盖 ASCII 与常见 BMP 汉字）
    let s = '';
    for (let i = 0; i < slice.length; i++) {
      const c = slice[i];
      if (c < 0x80) s += String.fromCharCode(c);
      else if (c >= 0xc0 && c < 0xe0 && i + 1 < slice.length) { s += String.fromCharCode(((c & 0x1f) << 6) | (slice[++i] & 0x3f)); }
      else if (c >= 0xe0 && c < 0xf0 && i + 2 < slice.length) {
        s += String.fromCharCode(((c & 0x0f) << 12) | ((slice[i + 1] & 0x3f) << 6) | (slice[i + 2] & 0x3f)); i += 2;
      } else s += String.fromCharCode(c);
    }
    return s;
  }

  function isHtmlHead(buf) {
    let i = 0;
    while (i < buf.length && (buf[i] === 0x20 || buf[i] === 0x09 || buf[i] === 0x0a || buf[i] === 0x0d)) i++;
    if (i + 2 > buf.length) return false;
    let head = '';
    const end = Math.min(buf.length, i + 5);
    for (let k = i; k < end; k++) head += String.fromCharCode(buf[k]);
    const lower = head.toLowerCase();
    return lower.startsWith('<!') || lower.startsWith('<html');
  }

  /** 从二进制里抽 0x00 + LEB128 长度 + UTF-8 有效载荷的可读字符串 */
  function extractJetfuelStrings(input) {
    const buf = toUint8Array(input);
    if (!buf || !buf.length || isHtmlHead(buf)) return [];
    const out = [];
    let i = 0;
    while (i < buf.length - 2) {
      if (buf[i] === 0x00) {
        let len = 0, shift = 0, j = i + 1, ok = false;
        while (j < buf.length && shift <= 21) {
          const b = buf[j++];
          len |= (b & 0x7f) << shift;
          if ((b & 0x80) === 0) { ok = true; break; }
          shift += 7;
        }
        if (ok && len >= 1 && len <= 4096 && j + len <= buf.length) {
          const slice = buf.subarray(j, j + len);
          let hasCtrl = false;
          for (let k = 0; k < slice.length; k++) {
            const c = slice[k];
            if (c < 0x20 && c !== 0x09 && c !== 0x0a && c !== 0x0d) { hasCtrl = true; break; }
          }
          if (!hasCtrl) {
            let s = '';
            try { s = utf8Decode(slice).trim(); } catch (e) { s = ''; } // 非法 UTF-8 整段丢弃（原版同）
            if (s && /[A-Za-z0-9$\u4e00-\u9fff]/.test(s)) { out.push(s); i = j + len; continue; }
          }
        }
      }
      i++;
    }
    return out;
  }

  // 累计金额：与「累计/Total」标签相邻（上或下一行）的第一个金额。
  function adjacentTotal(lines) {
    for (let i = 0; i < lines.length; i++) {
      const v = parseMoney(lines[i]);
      if (v != null && (TOTAL_LABEL.test(lines[i + 1] || '') || TOTAL_LABEL.test(lines[i - 1] || ''))) return v;
    }
    return null;
  }
  // 下次发放：标签行之后 3 行内第一个日期，返回日期与其行号（发放记录从其后扫）。
  function nextPayoutScan(lines) {
    for (let i = 0; i < lines.length; i++) {
      if (!NEXT_LABEL.test(lines[i])) continue;
      for (let j = i + 1; j <= Math.min(i + 3, lines.length - 1); j++) {
        const d = parseDate(lines[j]);
        if (d) return { date: d, idx: j };
      }
    }
    return { date: null, idx: -1 };
  }
  // 发放记录：紧挨着的「金额 + 日期」对，成对消费不重叠。
  function payoutPairs(lines, fromIdx) {
    const pairs = [];
    for (let i = Math.max(0, fromIdx); i < lines.length - 1; i++) {
      const amount = parseMoney(lines[i]);
      const date = amount != null ? parseDate(lines[i + 1]) : null;
      if (amount != null && date) { pairs.push({ date, amount }); i++; }
    }
    return pairs;
  }
  /** 收益页文字行 → { status, total, nextPayoutDate, payouts } */
  function parseOcrLines(lines) {
    lines = (Array.isArray(lines) ? lines : []).map((l) => String(l == null ? '' : l).trim()).filter(Boolean);
    const out = { status: 'unknown', total: null, totalSource: null, nextPayoutDate: null, payouts: [] };
    out.total = adjacentTotal(lines);
    const next = nextPayoutScan(lines);
    out.nextPayoutDate = next.date;
    out.payouts = payoutPairs(lines, next.idx + 1);
    // 累计来源标记：页面直给累计标 rewards；只有发放记录时合计标 payouts。
    if (out.total != null) out.totalSource = 'rewards';
    else if (out.payouts.length) {
      out.total = Math.round(out.payouts.reduce((s, p) => s + p.amount, 0) * 100) / 100;
      out.totalSource = 'payouts';
    }
    // 状态判定按序命中即定：暂停（且无发放记录）→ 已开通（有累计/记录/
    // 下次日）→ 审核中 → 可申请 → 未达标。回退路径无达标进度，
    // 未达标只认文案标签。
    const anyLine = (re) => lines.some((l) => re.test(l));
    const statusRules = [
      ['paused', () => anyLine(PAUSED_RE) && !out.payouts.length],
      ['enrolled', () => out.total != null || out.payouts.length > 0 || !!out.nextPayoutDate],
      ['pending', () => anyLine(PENDING_RE)],
      ['eligible', () => anyLine(APPLY_RE)],
      ['not_eligible', () => anyLine(NOT_ELIGIBLE_RE)],
    ];
    const hit = statusRules.find(([, test]) => test());
    if (hit) out.status = hit[0];
    return out;
  }

  /** 入口：base64 字符串或 Uint8Array → 结构化收益数据。
   * 文字行解析复用 earnings-sync-core 的 parseRewardsLines（状态标签/达标进度全套口径），
   * 并补 needsPremium / analyticsLocked（classifyProgress/isAnalyticsPaywall 同源）；
   * 同步核心未加载时（如 Node 单测直引本文件）回退内置 parseOcrLines，不丢数据。 */
  function parseOcrJetfuel(input) {
    const empty = { status: 'unknown', total: null, nextPayoutDate: null, payouts: [], progress: [], needsPremium: null, analyticsLocked: false };
    const buf = typeof input === 'string' ? decodeBase64Bytes(input) : toUint8Array(input);
    if (!buf || !buf.length) return empty;
    const lines = extractJetfuelStrings(buf);
    if (!lines.length) return empty;
    const SC = root.XAM && root.XAM.EarningsSyncCore;
    const out = SC && typeof SC.parseRewardsLines === 'function'
      ? Object.assign({}, empty, SC.parseRewardsLines(lines))
      : Object.assign({}, empty, parseOcrLines(lines));
    if (!Array.isArray(out.progress)) out.progress = [];
    if (SC && typeof SC.isAnalyticsPaywall === 'function') {
      out.analyticsLocked = !!SC.isAnalyticsPaywall('', lines);
    }
    if (out.needsPremium == null) {
      out.needsPremium = out.analyticsLocked
        || lines.some((l) => /订阅\s*x\s*premium|需要.*蓝V|premium required|needs premium/i.test(l))
        ? true : null;
    }
    if (out.status === 'enrolled') { out.needsPremium = false; out.analyticsLocked = false; }
    return out;
  }

  const api = {
    parseMoney, parseDate, decodeBase64Bytes, extractJetfuelStrings,
    parseOcrLines, parseOcrJetfuel,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.XAM = root.XAM || {};
  root.XAM.JetfuelCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
