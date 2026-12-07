'use strict';
// Pure time/date/format helpers. Classic script: attaches to globalThis.Time
// and also supports CommonJS require for tests.
const Time = (() => {
  function pad2(n) { return String(n).padStart(2, '0'); }

  function toStr(d) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function todayStr() { return toStr(new Date()); }

  // daysInRange(start, end) — inclusive list of 'YYYY-MM-DD' strings.
  function daysInRange(start, end) {
    const days = [];
    const d = new Date(start + 'T00:00:00');
    const e = new Date(end + 'T00:00:00');
    while (d <= e) { days.push(toStr(d)); d.setDate(d.getDate() + 1); }
    return days;
  }

  function shiftDate(d, days) {
    const dt = new Date(d + 'T00:00:00');
    dt.setDate(dt.getDate() + days);
    return toStr(dt);
  }

  // fmtDate(d) — yyyy-mm-dd → yyyy/mm/dd; omit year when same as current year (m/d).
  function fmtDate(d) {
    if (!d) return '';
    const m = d.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return d;
    const y = +m[1], mo = +m[2], day = +m[3];
    if (y === new Date().getFullYear()) return `${mo}/${day}`;
    return `${y}/${pad2(mo)}/${pad2(day)}`;
  }

  function fmtDateLabel(d) {
    const dt = new Date(d + 'T00:00:00');
    return `${dt.getFullYear()}/${pad2(dt.getMonth() + 1)}/${pad2(dt.getDate())} (${['日','月','火','水','木','金','土'][dt.getDay()]})`;
  }

  function dayOfWeek(d) {
    const dt = new Date(d + 'T00:00:00');
    return ['日','月','火','水','木','金','土'][dt.getDay()];
  }

  // parseTime(s, { allowEndOfDay }) — parses "0945" or "09:45" into minutes.
  // allowEndOfDay permits 24:00 (=1440) for end times.
  function parseTime(s, opts) {
    if (!s) return null;
    const m = s.trim().match(/^(\d{1,2}):?(\d{2})$/);
    if (!m) return null;
    const h = +m[1], min = +m[2];
    if (min > 59) return null;
    if (h === 24 && min === 0 && opts && opts.allowEndOfDay) return 1440;
    if (h > 23) return null;
    return h * 60 + min;
  }

  function fmtTime(min) {
    if (min == null) return '';
    return `${pad2(Math.floor(min / 60))}${pad2(min % 60)}`;
  }

  function fmtTimeColon(min) {
    if (min == null) return '';
    if (min >= 1440) return '24:00';
    return `${pad2(Math.floor(min / 60))}:${pad2(min % 60)}`;
  }

  function fmtDuration(min) {
    if (min == null) return '—';
    const abs = Math.abs(min);
    const h = Math.floor(abs / 60), m = abs % 60;
    return h > 0 ? `${h}h ${pad2(m)}m` : `${m}m`;
  }

  function durationMin(start, end) {
    const s = parseTime(start), e = parseTime(end);
    if (s == null || e == null) return null;
    return e - s;
  }

  function periodRange(period, anchor) {
    const d = new Date(anchor + 'T00:00:00');
    if (period === 'day') return { start: anchor, end: anchor };
    if (period === 'week') {
      const day = d.getDay();
      const diff = (day + 6) % 7;
      const start = new Date(d); start.setDate(d.getDate() - diff);
      const end = new Date(start); end.setDate(start.getDate() + 6);
      return { start: toStr(start), end: toStr(end) };
    }
    const start = `${anchor.slice(0, 7)}-01`;
    const endD = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    return { start, end: toStr(endD) };
  }

  return { pad2, toStr, todayStr, daysInRange, shiftDate, fmtDate, fmtDateLabel, dayOfWeek, parseTime, fmtTime, fmtTimeColon, fmtDuration, durationMin, periodRange };
})();

globalThis.Time = Time;

if (typeof module !== 'undefined' && module.exports) module.exports = Time;
