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

test('filterAndSort: sortMode date-asc', () => {
  const out = Records.filterAndSort(recs, { sortMode: 'date-asc' });
  assert.deepStrictEqual(out.map(r => r.id), ['2', '1', '3']);
});

test('filterAndSort: sortMode start-asc', () => {
  const out = Records.filterAndSort(recs, { sortMode: 'start-asc' });
  assert.deepStrictEqual(out.map(r => r.id), ['1', '2', '3']);
});

test('filterAndSort: sortMode duration-desc (missing duration last)', () => {
  const out = Records.filterAndSort([
    { id: 'a', date: '2026-11-02', start: '0900', end: '1000' },
    { id: 'b', date: '2026-11-01', start: '0900', end: '1200' },
    { id: 'c', date: '2026-11-03', start: '', end: '' },
  ], { sortMode: 'duration-desc' });
  assert.deepStrictEqual(out.map(r => r.id), ['b', 'a', 'c']);
});
