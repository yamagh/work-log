'use strict';
// localStorage persistence. Pure-ish: takes a storage-like object so tests can inject a fake.
const Store = (() => {
  const Holidays = (typeof module !== 'undefined' && module.exports) ? require('./holidays.js') : globalThis.Holidays;
  const KEYS = {
    records: 'work-log-records-v1',
    holidays: 'work-log-holidays-v1',
    aggPeriod: 'work-log-agg-period',
    filterDate: 'work-log-filter-date',
    colorLevel: 'work-log-color-level',
    tableWide: 'work-log-table-wide',
    timelineRange: 'work-log-timeline-range',
    view: 'work-log-view',
    theme: 'work-log-theme',
  };

  function loadRecords(storage) {
    try {
      const raw = storage.getItem(KEYS.records);
      if (!raw) return [];
      const data = JSON.parse(raw);
      return Array.isArray(data) ? data : (data.records || []);
    } catch { return []; }
  }

  function saveRecords(storage, records) {
    storage.setItem(KEYS.records, JSON.stringify(records));
  }

  function loadAggPeriod(storage) {
    const v = storage.getItem(KEYS.aggPeriod);
    return ['day', 'week', 'month'].includes(v) ? v : 'week';
  }

  function loadFilterDate(storage) {
    const v = storage.getItem(KEYS.filterDate);
    return /^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : '';
  }

  function loadColorLevel(storage, levels) {
    const v = storage.getItem(KEYS.colorLevel);
    return levels.includes(v) ? v : levels[0];
  }

  function savePrefs(storage, { aggPeriod, filterDate, colorLevel }) {
    storage.setItem(KEYS.aggPeriod, aggPeriod);
    storage.setItem(KEYS.filterDate, filterDate);
    storage.setItem(KEYS.colorLevel, colorLevel);
  }

  function loadTableWide(storage) {
    return storage.getItem(KEYS.tableWide) === '1';
  }

  function saveTableWide(storage, v) {
    storage.setItem(KEYS.tableWide, v ? '1' : '0');
  }

  function loadTimelineRange(storage, parseTimeFull) {
    try {
      const raw = storage.getItem(KEYS.timelineRange);
      if (!raw) return { start: 540, end: 1080 };
      const d = JSON.parse(raw);
      const st = parseTimeFull(d.start), en = parseTimeFull(d.end);
      if (st == null || en == null || st >= en) return { start: 540, end: 1080 };
      return { start: st, end: en };
    } catch { return { start: 540, end: 1080 }; }
  }

  function saveTimelineRange(storage, range, fmtTime) {
    storage.setItem(KEYS.timelineRange, JSON.stringify({ start: fmtTime(range.start), end: fmtTime(range.end) }));
  }

  function loadView(storage) {
    const v = storage.getItem(KEYS.view);
    return v === 'agg' ? 'agg' : 'list';
  }

  function saveView(storage, v) {
    storage.setItem(KEYS.view, v === 'agg' ? 'agg' : 'list');
  }

  function loadTheme(storage) {
    const v = storage.getItem(KEYS.theme);
    return v === 'dark' ? 'dark' : 'light';
  }

  function saveTheme(storage, v) {
    storage.setItem(KEYS.theme, v === 'dark' ? 'dark' : 'light');
  }

  // Wipe every work-log-* key (prefix match, so stale/foreign keys go too).
  function clearAll(storage) {
    const keys = [];
    for (let i = 0; i < storage.length; i++) keys.push(storage.key(i));
    for (const k of keys) if (k && k.startsWith('work-log-')) storage.removeItem(k);
  }

  function loadHolidays(storage) {
    try {
      const raw = storage.getItem(KEYS.holidays);
      if (!raw) return [];
      const data = JSON.parse(raw);
      const arr = Array.isArray(data) ? data : (data && Array.isArray(data.holidays) ? data.holidays : null);
      if (!arr) return [];
      // Normalize through validateRule so malformed rules (bad dates, missing
      // anchor, out-of-range days) are dropped instead of silently persisted.
      const out = [];
      for (const r of arr) {
        if (!r || typeof r !== 'object') continue;
        const result = Holidays.validateRule({ ...r, id: r.id || '' });
        if (result.ok) out.push(r); // keep the stored rule as-is; only drop invalid ones
      }
      return out;
    } catch { return []; }
  }

  function saveHolidays(storage, rules) {
    storage.setItem(KEYS.holidays, JSON.stringify(rules || []));
  }

  return { KEYS, loadRecords, saveRecords, loadHolidays, saveHolidays, loadAggPeriod, loadFilterDate, loadColorLevel, savePrefs, loadTableWide, saveTableWide, loadTimelineRange, saveTimelineRange, loadView, saveView, loadTheme, saveTheme, clearAll };
})();

globalThis.Store = Store;

if (typeof module !== 'undefined' && module.exports) module.exports = Store;
