'use strict';
// Pure trend-chart construction: future-day prediction, cumulative sums,
// nice-max ticks and SVG string building. No DOM. Takes raw buckets
// Owns trendBuckets (per-day/per-hour buckets) so it is testable without record fixtures.
const Trend = (() => {
  const Time = (typeof module !== 'undefined' && module.exports) ? require('./time.js') : globalThis.Time;
  const Util = (typeof module !== 'undefined' && module.exports) ? require('./util.js') : globalThis.Util;

  // trendBuckets(recs, start, end, period) — per-day (or per-hour for 'day' period)
  // total minutes over the range. Returns [{ key, label, minutes }] chronological.
  function trendBuckets(recs, start, end, period) {
    const durationOf = r => Time.durationMin(r.start, r.end);
    if (period === 'day') {
      const mins = new Array(24).fill(0);
      for (const r of recs) {
        const s = Time.parseTime(r.start);
        const e = Time.parseTime(r.end, { allowEndOfDay: true });
        if (s == null || e == null || e <= s) continue;
        for (let t = s; t < e; t++) mins[Math.floor(t / 60)] += 1;
      }
      return mins.map((m, i) => ({ key: String(i).padStart(2, '0'), label: `${String(i).padStart(2, '0')}:00`, minutes: m }));
    }
    const days = Time.daysInRange(start, end);
    const byDay = new Map(days.map(d => [d, 0]));
    for (const r of recs) {
      if (!byDay.has(r.date)) continue;
      const d = durationOf(r);
      if (d == null) continue;
      byDay.set(r.date, byDay.get(r.date) + d);
    }
    return days.map(d => ({ key: d, label: `${+d.slice(5, 7)}/${+d.slice(8)}`, minutes: byDay.get(d) }));
  }

  // buildTrend({ raw, period, today, avgPerDay, baseline, holidaysByDay })
  //   raw: [{ key, label, minutes }] in chronological order
  //   today: 'YYYY-MM-DD'; period: 'day'|'week'|'month'; baseline: minutes to seed cumulative
  //   holidaysByDay: Map date → rule names; holiday days get no prediction
  //   (weekends are no longer hardcoded — holidays are explicit rules).
  //   Returns { empty, svg, notes: string[] } — empty=true when nothing to draw.
  function buildTrend({ raw, period, today, avgPerDay = 0, baseline = 0, holidaysByDay = new Map() }) {
    const fmtDuration = Time.fmtDuration, escapeHtml = Util.escapeHtml;
    const withPred = raw.map(b => {
      const off = holidaysByDay.has(b.key);
      let pred = 0;
      if (period !== 'day' && b.key > today && avgPerDay > 0 && !off) pred = avgPerDay;
      return { ...b, actual: b.minutes, pred, off, minutes: b.minutes + pred };
    });
    let run = baseline;
    const buckets = withPred.map(b => { run += b.minutes; return { ...b, cumulative: run }; });
    const max = buckets.length ? buckets[buckets.length - 1].cumulative : 0;
    if (max <= 0) return { empty: true, svg: null, notes: [] };

    const W = 760, H = 200, padL = 52, padR = 12, padT = 14, padB = 28;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const n = buckets.length;
    const slot = plotW / n;

    const niceMax = [60, 120, 180, 240, 360, 480, 720, 960, 1440, 2160, 2880].find(x => x >= max) || Math.ceil(max / 60) * 60;
    const ticks = [0, 1, 2, 3, 4].map(i => Math.round(niceMax * i / 4));

    const x = i => padL + slot * i + slot / 2;
    const y = m => padT + plotH - (m / niceMax) * plotH;
    const labelEvery = Math.ceil(n / 12);

    let svg = `<svg class="trend-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="合計時間の推移（累計）">`;
    for (const t of ticks) {
      svg += `<line x1="${padL}" y1="${y(t)}" x2="${W - padR}" y2="${y(t)}" class="trend-grid"/>`;
      svg += `<text x="${padL - 6}" y="${y(t) + 3.5}" class="trend-tick" text-anchor="end">${t === 0 ? '0' : fmtDuration(t)}</text>`;
    }

    const pts = buckets.map((b, i) => `${x(i).toFixed(1)},${y(b.cumulative).toFixed(1)}`);
    const areaPath = `M ${x(0).toFixed(1)},${y(0).toFixed(1)} L ${pts.join(' L ')} L ${x(n - 1).toFixed(1)},${y(0).toFixed(1)} Z`;
    svg += `<path d="${areaPath}" class="trend-area"/>`;
    svg += `<polyline points="${pts.join(' ')}" class="trend-line"/>`;
    for (let i = 0; i < n; i++) {
      const b = buckets[i];
      const predNote = b.pred > 0 ? `（予測 ${fmtDuration(b.pred)} を含む）` : '';
      const offNote = b.off ? '（休み）' : '';
      svg += `<circle cx="${x(i).toFixed(1)}" cy="${y(b.cumulative).toFixed(1)}" r="3.5" class="trend-dot${b.pred > 0 ? ' trend-dot-pred' : ''}"><title>${escapeHtml(b.label)}: 当日 ${fmtDuration(b.minutes)}${predNote}${offNote} / 累計 ${fmtDuration(b.cumulative)}</title></circle>`;
      if (i % labelEvery === 0 || i === n - 1) {
        svg += `<text x="${x(i).toFixed(1)}" y="${H - 8}" class="trend-label" text-anchor="middle">${escapeHtml(b.label)}</text>`;
      }
    }
    svg += '</svg>';

    const notes = [];
    if (baseline > 0) notes.push(`※ この週の前の週までの作業時間（${fmtDuration(baseline)}）を累計の基準に加算`);
    if (buckets.some(b => b.pred > 0)) notes.push('※ 未来の日付は1日あたり平均を予測として加算（休みの日は除外）');
    return { empty: false, svg, notes };
  }

  return { buildTrend, trendBuckets };
})();

globalThis.Trend = Trend;

if (typeof module !== 'undefined' && module.exports) module.exports = Trend;
