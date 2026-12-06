'use strict';
// Pure aggregation helpers over records. Takes Time as a parameter-free global
// (classic script) or require('./time.js') in CommonJS.
const Aggregate = (() => {
  const Time = (typeof module !== 'undefined' && module.exports) ? require('./time.js') : globalThis.Time;

  function durationOf(r) {
    return Time.durationMin(r.start, r.end);
  }

  function byDuration(recs, level, limit = 8) {
    const m = new Map();
    for (const r of recs) {
      const d = durationOf(r);
      if (d == null) continue;
      const key = r[level] || '(未分類)';
      m.set(key, (m.get(key) || 0) + d);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit);
  }

  function totals(recs) {
    let totalMin = 0, count = 0, bad = 0;
    for (const r of recs) {
      const d = durationOf(r);
      if (d == null) continue;
      count++;
      if (d < 0) bad++;
      totalMin += d;
    }
    return { totalMin, count, bad };
  }

  function daySummary(recs) {
    const days = [...new Set(recs.map(r => r.date))].sort();
    return days.map(day => {
      const dayRecs = recs.filter(r => r.date === day);
      const starts = dayRecs.map(r => Time.parseTime(r.start)).filter(v => v != null);
      const ends = dayRecs.map(r => Time.parseTime(r.end)).filter(v => v != null);
      const total = dayRecs.reduce((a, r) => a + (durationOf(r) ?? 0), 0);
      const titles = dayRecs.map(r => r.title || '(無題)').join(' / ');
      return { day, start: starts.length ? Math.min(...starts) : null, end: ends.length ? Math.max(...ends) : null, total, titles };
    });
  }

  function daysInRange(start, end) {
    const days = [];
    const d = new Date(start + 'T00:00:00');
    const e = new Date(end + 'T00:00:00');
    while (d <= e) { days.push(Time.toStr(d)); d.setDate(d.getDate() + 1); }
    return days;
  }

  function ganttBars(recs, range) {
    const bars = recs
      .map(r => ({ r, s: Time.parseTime(r.start), e: Time.parseTime(r.end) }))
      .filter(x => x.s != null && x.e != null && x.e > x.s && x.e > range.start && x.s < range.end)
      .map(x => ({ ...x, s: Math.max(x.s, range.start), e: Math.min(x.e, range.end) }))
      .sort((a, b) => a.s - b.s);
    return laneAssign(bars);
  }

  // greedy lane assignment over a sorted bar list
  function laneAssign(sortedBars) {
    const lanes = [];
    return sortedBars.map(x => {
      let placed = false;
      for (let i = 0; i < lanes.length; i++) {
        if (lanes[i] <= x.s) { lanes[i] = x.e; x.lane = i; placed = true; break; }
      }
      if (!placed) { x.lane = lanes.length; lanes.push(x.e); }
      return x;
    });
  }

  function axisTicks(range) {
    const ticks = [];
    for (let t = Math.ceil(range.start / 60) * 60; t < range.end; t += 60) ticks.push(t);
    ticks.push(range.end);
    return ticks;
  }

  function gridTicks(range) {
    const ticks = [];
    for (let t = Math.ceil(range.start / 15) * 15; t < range.end; t += 15) ticks.push(t);
    return ticks;
  }


  // Returns a Set of record ids whose time range overlaps another record
  // on the same date. Records missing start/end, or with end <= start, are ignored.
  function overlappingIds(recs) {
    const byDate = new Map();
    for (const r of recs) {
      if (!r || !r.date) continue;
      const s = Time.parseTime(r.start);
      const e = Time.parseTime(r.end, { allowEndOfDay: true });
      if (s == null || e == null || e <= s) continue;
      if (!byDate.has(r.date)) byDate.set(r.date, []);
      byDate.get(r.date).push({ id: r.id, s, e });
    }
    const ids = new Set();
    for (const dayRecs of byDate.values()) {
      for (let i = 0; i < dayRecs.length; i++) {
        for (let j = i + 1; j < dayRecs.length; j++) {
          const a = dayRecs[i], b = dayRecs[j];
          if (a.s < b.e && b.s < a.e) { ids.add(a.id); ids.add(b.id); }
        }
      }
    }
    return ids;
  }

  // Per-day (or per-hour for 'day' period) total minutes over the range.
  // Returns [{ key, label, minutes }] in chronological order.
  function trendBuckets(recs, start, end, period) {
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
    const days = daysInRange(start, end);
    const byDay = new Map(days.map(d => [d, 0]));
    for (const r of recs) {
      if (!byDay.has(r.date)) continue;
      const d = durationOf(r);
      if (d == null) continue;
      byDay.set(r.date, byDay.get(r.date) + d);
    }
    return days.map(d => ({ key: d, label: `${+d.slice(5, 7)}/${+d.slice(8)}`, minutes: byDay.get(d) }));
  }

  return { durationOf, byDuration, totals, daySummary, daysInRange, ganttBars, laneAssign, axisTicks, gridTicks, trendBuckets, overlappingIds };
})();

globalThis.Aggregate = Aggregate;

if (typeof module !== 'undefined' && module.exports) module.exports = Aggregate;
