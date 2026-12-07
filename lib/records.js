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

  // filterAndSort(records, { filterDate, searchQuery }) — date-filtered records sort
  // ascending by start (missing → Infinity); otherwise date-descending then start-descending
  // (missing → 0).
  function filterAndSort(records, { filterDate, searchQuery } = {}) {
    const filtered = records.filter(r => (!filterDate || r.date === filterDate) && matchesSearch(r, searchQuery));
    const parseTime = Time.parseTime;
    if (filterDate) {
      return [...filtered].sort((a, b) => (parseTime(a.start) ?? Infinity) - (parseTime(b.start) ?? Infinity));
    }
    return [...filtered].sort((a, b) => b.date.localeCompare(a.date) || (parseTime(b.start) ?? 0) - (parseTime(a.start) ?? 0));
  }

  return { matchesSearch, filterAndSort };
})();

globalThis.Records = Records;

if (typeof module !== 'undefined' && module.exports) module.exports = Records;
