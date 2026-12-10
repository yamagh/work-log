'use strict';
// Pure import/export logic: serialization and merge semantics. No DOM.
const Transfer = (() => {
  const Util = (typeof module !== 'undefined' && module.exports) ? require('./util.js') : globalThis.Util;
  const Holidays = (typeof module !== 'undefined' && module.exports) ? require('./holidays.js') : globalThis.Holidays;

  function serialize(records, holidays) {
    const data = { version: 2, exportedAt: new Date().toISOString(), records, holidays: holidays || [] };
    return JSON.stringify(data, null, 2);
  }

  // mergeImported(existing, existingHolidays, text) — parses either an envelope
  // ({ records: [...], holidays: [...] }) or a bare record array, merges by id
  // (imported wins: map.set overwrites). Holiday rules are merged the same way
  // when the envelope carries a `holidays` array; otherwise existing ones are kept.
  // Throws on bad JSON or missing records array. Returns
  // { records, count, holidays, holidayCount } where count is the number of
  // records in the imported array and holidayCount the number of holiday rules
  // found in the import (matches the alert wording).
  function mergeImported(existing, existingHolidays, text) {
    const data = JSON.parse(text);
    const arr = Array.isArray(data) ? data : data.records;
    if (!Array.isArray(arr)) throw new Error('records が見つかりません');
    const map = new Map(existing.map(r => [r.id, r]));
    for (const r of arr) {
      if (!r || !r.date) continue;
      const id = r.id || Util.uid();
      map.set(id, { ...r, id });
    }
    let holidays = existingHolidays || [];
    let holidayCount = 0;
    const hArr = Array.isArray(data.holidays) ? data.holidays : null;
    if (hArr) {
      const hmap = new Map(holidays.map(h => [h.id, h]));
      for (const h of hArr) {
        if (!h || typeof h !== 'object' || !Holidays.KINDS.includes(h.kind)) continue;
        const id = h.id || Util.uid();
        hmap.set(id, { ...h, id });
        holidayCount++;
      }
      holidays = [...hmap.values()];
    }
    return { records: [...map.values()], count: arr.length, holidays, holidayCount };
  }

  return { serialize, mergeImported };
})();

globalThis.Transfer = Transfer;

if (typeof module !== 'undefined' && module.exports) module.exports = Transfer;
