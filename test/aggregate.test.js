'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Aggregate = require('../lib/aggregate.js');

const rec = (date, start, end, extra = {}) => ({ date, start, end, title: 't', ...extra });

test('byDuration aggregates and sorts, limited to 8', () => {
  const recs = [
    rec('2026-11-09', '0900', '1200', { l1: 'a' }),
    rec('2026-11-09', '1300', '1500', { l1: 'a' }),
    rec('2026-11-09', '0900', '1100', { l1: 'b' }),
    rec('2026-11-09', '', '', { l1: 'c' }), // no duration, skipped
  ];
  const rows = Aggregate.byDuration(recs, 'l1');
  assert.deepStrictEqual(rows[0], ['a', 180 + 120]);
  assert.deepStrictEqual(rows[1], ['b', 120]);
});

test('byDuration groups missing level under (未分類)', () => {
  const rows = Aggregate.byDuration([rec('2026-11-09', '0900', '1000', { l1: '' })], 'l1');
  assert.deepStrictEqual(rows, [['(未分類)', 60]]);
});

test('totals counts bad (negative duration) records', () => {
  const t = Aggregate.totals([rec('2026-11-09', '1200', '0900'), rec('2026-11-09', '0900', '1200')]);
  assert.deepStrictEqual(t, { totalMin: 0, count: 2, bad: 1 });
});

test('daySummary computes per-day rows', () => {
  const rows = Aggregate.daySummary([
    rec('2026-11-09', '0900', '1100', { title: 'x' }),
    rec('2026-11-09', '1200', '1300', { title: 'y' }),
    rec('2026-11-10', '0900', '1000', { title: 'z' }),
  ]);
  assert.strictEqual(rows.length, 2);
  assert.strictEqual(rows[0].day, '2026-11-09');
  assert.strictEqual(rows[0].start, 9 * 60);
  assert.strictEqual(rows[0].end, 13 * 60);
  assert.strictEqual(rows[0].total, 120 + 60);
  assert.strictEqual(rows[0].titles, 'x / y');
});

test('daysInRange iterates inclusive range', () => {
  assert.deepStrictEqual(Aggregate.daysInRange('2026-11-01', '2026-11-03'), ['2026-11-01', '2026-11-02', '2026-11-03']);
});

test('ganttBars clamps to range and assigns lanes', () => {
  const range = { start: 8 * 60, end: 18 * 60 };
  const bars = Aggregate.ganttBars([
    rec('2026-11-09', '0700', '0900'),  // clamped start to 08:00
    rec('2026-11-09', '0800', '1000'),  // overlaps first → lane 1
    rec('2026-11-09', '1000', '1100'),  // after first → lane 0
    rec('2026-11-09', '1900', '2000'),  // outside range → dropped
  ], range);
  assert.strictEqual(bars.length, 3);
  assert.strictEqual(bars[0].s, 8 * 60);
  assert.strictEqual(bars[0].lane, 0);
  assert.strictEqual(bars[1].lane, 1);
  assert.strictEqual(bars[2].lane, 0);
});

test('axisTicks and gridTicks', () => {
  const range = { start: 0, end: 1440 };
  const axis = Aggregate.axisTicks(range);
  assert.strictEqual(axis[0], 0);
  assert.strictEqual(axis[axis.length - 1], 1440);
  assert.strictEqual(Aggregate.gridTicks(range).length, 96); // 0..1425
});

test('trendBuckets: per-day totals across range', () => {
  const rows = Aggregate.trendBuckets([
    rec('2026-11-09', '0900', '1100'),
    rec('2026-11-09', '1300', '1500'),
    rec('2026-11-10', '0900', '1000'),
  ], '2026-11-09', '2026-11-10', 'week');
  assert.strictEqual(rows.length, 2);
  assert.strictEqual(rows[0].minutes, 240);
  assert.strictEqual(rows[1].minutes, 60);
});

test('trendBuckets: per-hour buckets for day period', () => {
  const rows = Aggregate.trendBuckets([
    rec('2026-11-09', '0900', '1030'),
  ], '2026-11-09', '2026-11-09', 'day');
  assert.strictEqual(rows.length, 24);
  assert.strictEqual(rows[9].minutes, 60);
  assert.strictEqual(rows[10].minutes, 30);
  assert.strictEqual(rows.reduce((a, r) => a + r.minutes, 0), 90);
});

test('overlappingIds flags records whose ranges intersect on the same date', () => {
  const recs = [
    rec('2026-11-09', '0900', '1100', { id: 'a' }),
    rec('2026-11-09', '1000', '1200', { id: 'b' }),
    rec('2026-11-09', '1200', '1300', { id: 'c' }), // touches b at 1200, no overlap
    rec('2026-11-10', '0900', '1200', { id: 'd' }), // different date
    rec('2026-11-09', '1400', '1500', { id: 'e' }),
  ];
  const ids = Aggregate.overlappingIds(recs);
  assert.deepStrictEqual([...ids].sort(), ['a', 'b']);
});

test('overlappingIds ignores invalid records', () => {
  const recs = [
    rec('2026-11-09', '', '', { id: 'a' }),
    rec('2026-11-09', '1200', '0900', { id: 'b' }),
    rec('2026-11-09', '0900', '2400', { id: 'c' }),
    rec('2026-11-09', '1000', '1100', { id: 'd' }),
  ];
  const ids = Aggregate.overlappingIds(recs);
  assert.deepStrictEqual([...ids].sort(), ['c', 'd']);
});
