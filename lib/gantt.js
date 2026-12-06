'use strict';
// Pure gantt chart model: axis/grid ticks, per-day lane layout, bar geometry
// and text. No DOM. Composes Aggregate helpers (daysInRange, ganttBars,
// axisTicks, gridTicks); keeps them in Aggregate.
const Gantt = (() => {
  const Time = (typeof module !== 'undefined' && module.exports) ? require('./time.js') : globalThis.Time;
  const Util = (typeof module !== 'undefined' && module.exports) ? require('./util.js') : globalThis.Util;
  const Aggregate = (typeof module !== 'undefined' && module.exports) ? require('./aggregate.js') : globalThis.Aggregate;

  // buildGanttModel({ start, end, inRange, range, colorLevel })
  //   range: { start, end } in minutes; colorLevel: e.g. 'l1'
  //   Returns { empty, span, rows: [{ day, label, heightPx, trackTitle, gridLefts: [], bars: [...] }], axisTicks: [{ leftPct, label }] }
  function buildGanttModel({ start, end, inRange, range, colorLevel }) {
    const span = range.end - range.start;
    const pct = t => ((t - range.start) / span * 100);
    const days = Aggregate.daysInRange(start, end);

    const axisTicks = Aggregate.axisTicks(range).map(t => ({ leftPct: pct(t), label: Time.fmtTimeColon(t) }));
    const gridTicks = Aggregate.gridTicks(range).map(t => ({ leftPct: pct(t) }));

    if (!inRange.length) {
      return { empty: true, span, axisTicks, gridTicks, rows: [] };
    }

    const rows = [];
    for (const day of days) {
      const bars = Aggregate.ganttBars(inRange.filter(r => r.date === day), range);
      const laneCount = Math.max(1, bars.reduce((m, x) => Math.max(m, x.lane + 1), 0));
      const dt = new Date(day + 'T00:00:00');
      const label = `${dt.getMonth() + 1}/${dt.getDate()}(${Time.dayOfWeek(day)})`;
      const trackTitle = bars.length
        ? `${Time.fmtDateLabel(day)}: 記録 ${bars.length}件`
        : `${Time.fmtDateLabel(day)}: 未記録`;
      rows.push({
        day,
        label,
        heightPx: laneCount * 12 + 8,
        trackTitle,
        gridLefts: gridTicks.map(g => g.leftPct),
        bars: bars.map(x => {
          const lvVal = x.r[colorLevel] || '(未設定)';
          return {
            leftPct: pct(x.s),
            widthPct: (x.e - x.s) / span * 100,
            topPx: x.lane * 12 + 4,
            background: Util.colorForValue(colorLevel, lvVal),
            title: `${Time.fmtDateLabel(day)} ${Time.fmtTimeColon(x.s)}–${Time.fmtTimeColon(x.e)} ${Time.fmtDuration(x.e - x.s)}\n${x.r.title || '(無題)'}\n${colorLevel.toUpperCase()}: ${lvVal}`,
          };
        }),
      });
    }
    return { empty: false, span, axisTicks, gridTicks, rows };
  }

  return { buildGanttModel };
})();

globalThis.Gantt = Gantt;

if (typeof module !== 'undefined' && module.exports) module.exports = Gantt;
