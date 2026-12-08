'use strict';
// Pure list-view filtering/sorting. No DOM.
const Records = (() => {
  const EditFlow = (typeof module !== 'undefined' && module.exports) ? require('./edit-flow.js') : globalThis.EditFlow;
  const Time = (typeof module !== 'undefined' && module.exports) ? require('./time.js') : globalThis.Time;

  const LEVELS = EditFlow.LEVELS;

  function matchesSearch(r, query) {
    if (!query) return true;
    const q = query.toLowerCase();
    const hay = [r.date, r.title, r.note, ...LEVELS.map(l => r[l])].filter(Boolean).join(' ').toLowerCase();
    return hay.includes(q);
  }

  // filterAndSort(records, { filterDate, searchQuery, sortMode }) — filter by date/search,
  // then sort. sortMode: 'date-desc' (default; date-filtered records sort ascending by start,
  // missing → Infinity; otherwise date-descending then start-descending, missing → 0),
  // 'date-asc', 'start-asc', 'duration-desc' (duration missing → -1).
  const SORT_MODES = ['date-desc', 'date-asc', 'start-asc', 'duration-desc'];

  function filterAndSort(records, { filterDate, searchQuery, sortMode = 'date-desc' } = {}) {
    const parseTime = Time.parseTime;
    const filtered = records.filter(r => (!filterDate || r.date === filterDate) && matchesSearch(r, searchQuery));
    // Default-sorted list (matches the pre-existing 'date-desc' behavior); other modes
    // re-sort this with a stable comparator, preserving tie order.
    const defaultSorted = filterDate
      ? [...filtered].sort((a, b) => (parseTime(a.start) ?? Infinity) - (parseTime(b.start) ?? Infinity))
      : [...filtered].sort((a, b) => b.date.localeCompare(a.date) || (parseTime(b.start) ?? 0) - (parseTime(a.start) ?? 0));
    if (sortMode === 'date-desc') return defaultSorted;
    const dur = r => Time.durationMin(r.start, r.end) ?? -1;
    const cmp = {
      'date-asc': (a, b) => a.date.localeCompare(b.date) || (parseTime(a.start) ?? Infinity) - (parseTime(b.start) ?? Infinity),
      'start-asc': (a, b) => (parseTime(a.start) ?? Infinity) - (parseTime(b.start) ?? Infinity) || a.date.localeCompare(b.date),
      'duration-desc': (a, b) => dur(b) - dur(a),
    }[sortMode];
    return cmp ? [...defaultSorted].sort(cmp) : defaultSorted;
  }

  return { matchesSearch, filterAndSort, SORT_MODES };
})();

globalThis.Records = Records;

if (typeof module !== 'undefined' && module.exports) module.exports = Records;
