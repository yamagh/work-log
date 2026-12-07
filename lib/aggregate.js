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

  return { durationOf, byDuration, totals, daySummary, overlappingIds };
})();

globalThis.Aggregate = Aggregate;

if (typeof module !== 'undefined' && module.exports) module.exports = Aggregate;
