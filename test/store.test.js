'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Store = require('../lib/store.js');
const Time = require('../lib/time.js');

function fakeStorage(init) {
  const map = new Map(Object.entries(init || {}));
  return {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k),
  };
}

test('loadRecords handles missing, invalid, and wrapped shapes', () => {
  assert.deepStrictEqual(Store.loadRecords(fakeStorage()), []);
  assert.deepStrictEqual(Store.loadRecords(fakeStorage({ 'work-log-records-v1': 'not json' })), []);
  assert.deepStrictEqual(Store.loadRecords(fakeStorage({ 'work-log-records-v1': '{"records":[{"id":"a"}]}' })), [{ id: 'a' }]);
  assert.deepStrictEqual(Store.loadRecords(fakeStorage({ 'work-log-records-v1': '[{"id":"b"}]' })), [{ id: 'b' }]);
});

test('saveRecords round-trips', () => {
  const s = fakeStorage();
  Store.saveRecords(s, [{ id: 'x' }]);
  assert.deepStrictEqual(Store.loadRecords(s), [{ id: 'x' }]);
});

test('loadAggPeriod falls back to week', () => {
  assert.strictEqual(Store.loadAggPeriod(fakeStorage()), 'week');
  assert.strictEqual(Store.loadAggPeriod(fakeStorage({ 'work-log-agg-period': 'month' })), 'month');
  assert.strictEqual(Store.loadAggPeriod(fakeStorage({ 'work-log-agg-period': 'bogus' })), 'week');
});

test('loadFilterDate validates format', () => {
  assert.strictEqual(Store.loadFilterDate(fakeStorage()), '');
  assert.strictEqual(Store.loadFilterDate(fakeStorage({ 'work-log-filter-date': '2026-11-09' })), '2026-11-09');
  assert.strictEqual(Store.loadFilterDate(fakeStorage({ 'work-log-filter-date': '11/09' })), '');
});

test('loadColorLevel validates against levels', () => {
  const levels = ['l1','l2','l3','l4','l5'];
  assert.strictEqual(Store.loadColorLevel(fakeStorage(), levels), 'l1');
  assert.strictEqual(Store.loadColorLevel(fakeStorage({ 'work-log-color-level': 'l3' }), levels), 'l3');
  assert.strictEqual(Store.loadColorLevel(fakeStorage({ 'work-log-color-level': 'l9' }), levels), 'l1');
});

test('loadTableWide / saveTableWide', () => {
  const s = fakeStorage();
  assert.strictEqual(Store.loadTableWide(s), false);
  Store.saveTableWide(s, true);
  assert.strictEqual(Store.loadTableWide(s), true);
});

test('loadTimelineRange validates and round-trips', () => {
  const s = fakeStorage();
  assert.deepStrictEqual(Store.loadTimelineRange(s, Time.parseTime), { start: 540, end: 1080 });
  Store.saveTimelineRange(s, { start: 360, end: 1320 }, Time.fmtTime);
  assert.deepStrictEqual(Store.loadTimelineRange(s, s2 => Time.parseTime(s2, { allowEndOfDay: true })), { start: 360, end: 1320 });
});

test('loadTimelineRange rejects inverted ranges', () => {
  const s = fakeStorage({ 'work-log-timeline-range': JSON.stringify({ start: '1200', end: '0600' }) });
  assert.deepStrictEqual(Store.loadTimelineRange(s, Time.parseTime), { start: 540, end: 1080 });
});

function fakeStorageWithKeys(init) {
  const map = new Map(Object.entries(init || {}));
  const api = {
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k),
    key: i => [...map.keys()][i] ?? null,
  };
  Object.defineProperty(api, 'length', { get: () => map.size });
  return api;
}

test('loadView/saveView round-trip with fallback', () => {
  assert.strictEqual(Store.loadView(fakeStorage()), 'list');
  const s = fakeStorage();
  Store.saveView(s, 'agg');
  assert.strictEqual(Store.loadView(s), 'agg');
  Store.saveView(s, 'bogus');
  assert.strictEqual(Store.loadView(s), 'list');
});

test('loadTheme/saveTheme round-trip with fallback', () => {
  assert.strictEqual(Store.loadTheme(fakeStorage()), 'light');
  const s = fakeStorage();
  Store.saveTheme(s, 'dark');
  assert.strictEqual(Store.loadTheme(s), 'dark');
  Store.saveTheme(s, 'bogus');
  assert.strictEqual(Store.loadTheme(s), 'light');
});

test('clearAll removes only work-log-* keys', () => {
  const s = fakeStorageWithKeys({
    'work-log-records-v1': '[]',
    'work-log-view': 'agg',
    'other-app-key': 'keep',
  });
  Store.clearAll(s);
  assert.strictEqual(s.getItem('work-log-records-v1'), null);
  assert.strictEqual(s.getItem('work-log-view'), null);
  assert.strictEqual(s.getItem('other-app-key'), 'keep');
});

test('loadHolidays/saveHolidays round-trip and filter invalid kinds', () => {
  const s = fakeStorage();
  assert.deepStrictEqual(Store.loadHolidays(s), []);
  const rules = [{ id: 'a', kind: 'once', date: '2026-12-31' }, { id: 'b', kind: 'bogus' }, 'junk'];
  Store.saveHolidays(s, rules);
  assert.deepStrictEqual(Store.loadHolidays(s), [{ id: 'a', kind: 'once', date: '2026-12-31' }]);
});

test('loadHolidays tolerates wrapped shape and invalid JSON', () => {
  assert.deepStrictEqual(Store.loadHolidays(fakeStorage({ 'work-log-holidays-v1': 'not json' })), []);
  assert.deepStrictEqual(
    Store.loadHolidays(fakeStorage({ 'work-log-holidays-v1': JSON.stringify({ holidays: [{ id: 'a', kind: 'weekday', weekdays: [0, 6], freq: 'weekly' }] }) })),
    [{ id: 'a', kind: 'weekday', weekdays: [0, 6], freq: 'weekly' }],
  );
});
