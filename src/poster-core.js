/* 本地数据海报 · 纯逻辑层（v1.9.155，干净室自写）
 * 只做纯数据变换：把已采集的收益/浏览数据整理成 1080×1350 竖版海报的绘图指令。
 * 硬边界：不生成二维码、不发布、不填入任何发帖框、不上传；
 * 绘图由调用方用 canvas 执行后仅 toBlob 保存到本地。本层无 DOM/网络/存储。 */
(function (root) {
  'use strict';
  const W = 1080, H = 1350;
  const finite = (v) => typeof v === 'number' && Number.isFinite(v);
  const count = (v) => (finite(v) && v > 0 ? v : 0);

  const palette = {
    light: { bg: '#f6f7f9', card: '#ffffff', tx: '#1a1f26', mute: '#6b7480', line: '#e6e9ed', accent: '#0d7fd4', bar: '#1d9bf0' },
    dark: { bg: '#16181c', card: '#202327', tx: '#e7e9ea', mute: '#8b98a5', line: '#2f3336', accent: '#1d9bf0', bar: '#1d9bf0' },
  };

  function fmt(n) {
    const v = count(n);
    if (v >= 99995000) return (v / 1e8).toFixed(1).replace(/\.0$/, '') + '亿';
    if (v >= 1e4) return (v / 1e4).toFixed(1).replace(/\.0$/, '') + '万';
    return String(Math.round(v));
  }

  /** 从 daily {'yyyy-mm-dd':{impV}} 取最近 N 天的逐日认证浏览，按日期升序 */
  function dailySeries(daily, days, nowMs) {
    const n = finite(days) && days > 0 ? days : 14;
    const now = finite(nowMs) ? nowMs : Date.now();
    const out = [];
    for (let i = n - 1; i >= 0; i--) {
      const d = new Date(now - i * 86400000).toISOString().slice(0, 10);
      const v = daily && daily[d] && finite(daily[d].impV) ? daily[d].impV : 0;
      out.push({ date: d, value: Math.max(0, v) });
    }
    return out;
  }

  /** Top3 帖：从 posts [{text,views,...}] 取浏览最高的 3 条，文本截断 */
  function topThree(posts) {
    return (Array.isArray(posts) ? posts : [])
      .filter((p) => p && typeof p === 'object')
      .slice().sort((a, b) => count(b.views) - count(a.views))
      .slice(0, 3)
      .map((p) => ({ text: String(p.text || '').replace(/\s+/g, ' ').slice(0, 40) || '（无文字）', views: count(p.views) }));
  }

  /**
   * 生成海报绘图指令（纯数据，不含 canvas 调用）。
   * @returns {{width:number,height:number,theme:object,stats:Array,series:Array,top:Array,footer:string}}
   */
  function buildModel(input) {
    const o = input || {};
    const theme = palette[o.theme === 'dark' ? 'dark' : 'light'];
    return {
      width: W, height: H, theme,
      title: String(o.title || '创作者收益进度').slice(0, 24),
      stats: [
        { label: '认证粉丝', value: fmt(o.verifiedFollowers) + ' / 500' },
        { label: '90 天认证浏览', value: fmt(o.verifiedImpressions90d) + ' / 50万' },
        { label: '个人 RPM', value: finite(o.rpm) ? '$' + o.rpm.toFixed(3) : '—' },
      ],
      series: dailySeries(o.daily, o.days || 14, o.nowMs),
      top: topThree(o.posts),
      mood: String(o.mood || '').slice(0, 40),
      footer: '𝕏-Helper · 数据仅存本机',
    };
  }

  /** 计算波形/柱状图的绘图坐标（纯函数，供绘制层消费） */
  function chartGeometry(model, x, y, w, h) {
    const series = (model && model.series) || [];
    const max = series.reduce((m, p) => Math.max(m, p.value), 0) || 1;
    const n = series.length || 1;
    const gap = w / n;
    const pts = series.map((p, i) => ({
      x: x + gap * i + gap / 2,
      y: y + h - (p.value / max) * h,
      value: p.value, date: p.date,
    }));
    return { points: pts, max, gap: Math.max(2, gap - 4) };
  }

  const api = { W, H, palette, fmt, dailySeries, topThree, buildModel, chartGeometry };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.XAM = root.XAM || {};
  root.XAM.PosterCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
