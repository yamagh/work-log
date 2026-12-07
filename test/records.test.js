'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Records = require('../lib/records.js');

const recs = [
  { id: '1', date: '2026-11-02', start: '0900', title: 'alpha', note: '', l1: 'A', l2: '', l3: '', l4: '', l5: '' },
  { id: '2', date: '2026-11-01', start: '1000', title: 'beta', note: '', l1: 'B', l2: '', l3: '', l4: '', l5: '' },
  { id: '3', date: '2026-11-02', start: '', title: 'gamma', note: 'alpha note', l1: 'A', l2: '', l3: '', l4: '', l5: '' },
];

test('filterAndSort: no filter → date desc, start desc, missing start last', () => {
  const out = Records.filterAndSort(recs, {});
  assert.deepStrictEqual(out.map(r => r.id), ['1', '3', '2']);
});

test('filterAndSort: filterDate sorts ascending by start, missing start last', () => {
  const out = Records.filterAndSort(recs, { filterDate: '2026-11-02' });
  assert.deepStrictEqual(out.map(r => r.id), ['1', '3']);
});

test('filterAndSort: search matches title/note/date/levels case-insensitively', () => {
  const out = Records.filterAndSort(recs, { searchQuery: 'ALPHA' });
  assert.deepStrictEqual(out.map(r => r.id).sort(), ['1', '3']);
});

test('filterAndSort: combined filter + search', () => {
  const out = Records.filterAndSort(recs, { filterDate: '2026-11-02', searchQuery: 'beta' });
  assert.deepStrictEqual(out, []);
});
