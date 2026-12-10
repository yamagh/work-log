'use strict';
// Pure gantt chart model: axis/grid ticks, per-day lane layout, bar geometry
// and text. No DOM. Owns gantt geometry (ganttBars, axisTicks, gridTicks).
const Gantt = (() => {
  const Time = (typeof module !== 'undefined' && module.exports) ? require('./time.js') : globalThis.Time;
  const Util = (typeof module !== 'undefined' && module.exports) ? require('./util.js') : globalThis.Util;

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

  function axisTicksLocal(range) {
    const ticks = [];
    for (let t = Math.ceil(range.start / 60) * 60; t < range.end; t += 60) ticks.push(t);
    ticks.push(range.end);
    return ticks;
  }

  function gridTicksLocal(range) {
    const ticks = [];
    for (let t = Math.ceil(range.start / 15) * 15; t < range.end; t += 15) ticks.push(t);
    return ticks;
  }

  // buildGanttModel({ start, end, inRange, range, colorLevel, holidaysByDay })
  //   range: { start, end } in minutes; colorLevel: e.g. 'l1'
  //   holidaysByDay: Map date → rule names; matching days get off=true rows
  //   Returns { empty, span, rows: [{ day, label, off, heightPx, trackTitle, gridLefts: [], bars: [...] }], axisTicks: [{ leftPct, label }] }
  function buildGanttModel({ start, end, inRange, range, colorLevel, holidaysByDay = new Map() }) {
    // 設定範囲を超える記録があれば、記録が収まるよう表示範囲を拡張する
    let effStart = range.start, effEnd = range.end;
    for (const r of inRange) {
      const s = Time.parseTime(r.start), e = Time.parseTime(r.end);
      if (s == null || e == null || e <= s) continue;
      if (s < effStart) effStart = s;
      if (e > effEnd) effEnd = e;
    }
    const effRange = { start: effStart, end: effEnd };
    const span = effRange.end - effRange.start;
    const pct = t => ((t - effRange.start) / span * 100);
    const days = Time.daysInRange(start, end);

    const axisTicks = axisTicksLocal(effRange).map(t => ({ leftPct: pct(t), label: Time.fmtTimeColon(t) }));
    const gridTicks = gridTicksLocal(effRange).map(t => ({ leftPct: pct(t) }));

    if (!inRange.length) {
      return { empty: true, span, axisTicks, gridTicks, rows: [] };
    }

    const rows = [];
    for (const day of days) {
      const bars = ganttBars(inRange.filter(r => r.date === day), effRange);
      const laneCount = Math.max(1, bars.reduce((m, x) => Math.max(m, x.lane + 1), 0));
      const dt = new Date(day + 'T00:00:00');
      const label = `${dt.getMonth() + 1}/${dt.getDate()}(${Time.dayOfWeek(day)})`;
      const offNames = holidaysByDay.get(day) || [];
      const off = holidaysByDay.has(day);
      const offSuffix = off ? ` 休み${offNames.length ? `（${offNames.join('、')}）` : ''}` : '';
      const trackTitle = (bars.length
        ? `${Time.fmtDateLabel(day)}: 記録 ${bars.length}件`
        : `${Time.fmtDateLabel(day)}: 未記録`) + offSuffix;
      rows.push({
        day,
        label,
        off,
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

  return { buildGanttModel, ganttBars, axisTicks: axisTicksLocal, gridTicks: gridTicksLocal };
})();

globalThis.Gantt = Gantt;

if (typeof module !== 'undefined' && module.exports) module.exports = Gantt;
