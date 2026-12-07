'use strict';
// Pure import/export logic: serialization and merge semantics. No DOM.
const Transfer = (() => {
  const Util = (typeof module !== 'undefined' && module.exports) ? require('./util.js') : globalThis.Util;

  function serializeRecords(records) {
    const data = { version: 1, exportedAt: new Date().toISOString(), records };
    return JSON.stringify(data, null, 2);
  }

  // mergeImported(existing, text) — parses either an envelope ({ records: [...] })
  // or a bare array, merges by id (existing wins on conflict? no — imported wins,
  // matching current app behavior: map.set overwrites). Throws on bad JSON or
  // missing records array. Returns { records, count } where count is the number
  // of records in the imported array (matches the alert wording).
  function mergeImported(existing, text) {
    const data = JSON.parse(text);
    const arr = Array.isArray(data) ? data : data.records;
    if (!Array.isArray(arr)) throw new Error('records が見つかりません');
    const map = new Map(existing.map(r => [r.id, r]));
    for (const r of arr) {
      if (!r || !r.date) continue;
      const id = r.id || Util.uid();
      map.set(id, { ...r, id });
    }
    return { records: [...map.values()], count: arr.length };
  }

  return { serializeRecords, mergeImported };
})();

globalThis.Transfer = Transfer;

if (typeof module !== 'undefined' && module.exports) module.exports = Transfer;
