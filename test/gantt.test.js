'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Gantt = require('../lib/gantt.js');

const range = { start: 0, end: 1440 };
const rec = (date, start, end, extra = {}) => ({ id: Math.random().toString(36).slice(2), date, start, end, title: 't', ...extra });

test('empty when no records', () => {
  const m = Gantt.buildGanttModel({ start: '2026-12-06', end: '2026-12-06', inRange: [], range, colorLevel: 'l1' });
  assert.strictEqual(m.empty, true);
  assert.deepStrictEqual(m.rows, []);
  assert.ok(m.axisTicks.length > 0);
});

test('row geometry: heightPx, label, trackTitle, bars', () => {
  const recs = [rec('2026-12-06', '0900', '1200', { l1: 'a' })];
  const m = Gantt.buildGanttModel({ start: '2026-12-06', end: '2026-12-06', inRange: recs, range, colorLevel: 'l1' });
  assert.strictEqual(m.empty, false);
  assert.strictEqual(m.rows.length, 1);
  const row = m.rows[0];
  assert.strictEqual(row.heightPx, 20); // 1 lane * 12 + 8
  assert.match(row.label, /12\/6/);
  assert.match(row.trackTitle, /記録 1件/);
  assert.strictEqual(row.bars.length, 1);
  const bar = row.bars[0];
  assert.ok(bar.leftPct > 0 && bar.widthPct > 0);
  assert.match(bar.title, /09:00–12:00/);
  assert.match(bar.title, /L1: a/);
  assert.ok(bar.background.startsWith('hsl('));
});

test('unrecorded days get empty rows with 未記録 title', () => {
  const m = Gantt.buildGanttModel({ start: '2026-12-06', end: '2026-12-08', inRange: [], range, colorLevel: 'l1' });
  // inRange empty → empty flag; instead test with a record only on day 2
  const recs = [rec('2026-12-07', '0900', '1000', { l1: 'a' })];
  const m2 = Gantt.buildGanttModel({ start: '2026-12-06', end: '2026-12-08', inRange: recs, range, colorLevel: 'l1' });
  assert.strictEqual(m2.rows.length, 3);
  assert.strictEqual(m2.rows[0].bars.length, 0);
  assert.match(m2.rows[0].trackTitle, /未記録/);
  assert.strictEqual(m2.rows[1].bars.length, 1);
});

test('overlapping bars share lanes correctly', () => {
  const recs = [
    rec('2026-12-06', '0900', '1200', { l1: 'a' }),
    rec('2026-12-06', '1000', '1300', { l1: 'b' }),
  ];
  const m = Gantt.buildGanttModel({ start: '2026-12-06', end: '2026-12-06', inRange: recs, range, colorLevel: 'l1' });
  assert.strictEqual(m.rows[0].bars.length, 2);
  assert.notStrictEqual(m.rows[0].bars[0].topPx, m.rows[0].bars[1].topPx);
  assert.strictEqual(m.rows[0].heightPx, 2 * 12 + 8);
});

test('holiday days get off=true rows with 休み in trackTitle', () => {
  const recs = [rec('2026-12-07', '0900', '1000', { l1: 'a' })];
  const holidaysByDay = new Map([['2026-12-06', ['冬休み']], ['2026-12-08', []]]);
  const m = Gantt.buildGanttModel({ start: '2026-12-06', end: '2026-12-08', inRange: recs, range, colorLevel: 'l1', holidaysByDay });
  assert.strictEqual(m.rows.length, 3);
  assert.strictEqual(m.rows[0].off, true);
  assert.match(m.rows[0].trackTitle, /休み（冬休み）/);
  assert.strictEqual(m.rows[1].off, false);
  assert.doesNotMatch(m.rows[1].trackTitle, /休み/);
  assert.strictEqual(m.rows[2].off, true);
  assert.match(m.rows[2].trackTitle, /未記録 休み$/);
});

test('rows are not off when holidaysByDay is omitted', () => {
  const m = Gantt.buildGanttModel({ start: '2026-12-06', end: '2026-12-06', inRange: [rec('2026-12-06', '0900', '1000')], range, colorLevel: 'l1' });
  assert.strictEqual(m.rows[0].off, false);
});

test('ganttBars clamps to range and assigns lanes', () => {
  const range = { start: 8 * 60, end: 18 * 60 };
  const bars = Gantt.ganttBars([
    { id: 'a', date: '2026-11-09', start: '0700', end: '0900' },  // clamped start to 08:00
    { id: 'b', date: '2026-11-09', start: '0800', end: '1000' },  // overlaps first → lane 1
    { id: 'c', date: '2026-11-09', start: '1000', end: '1100' },  // after first → lane 0
    { id: 'd', date: '2026-11-09', start: '1900', end: '2000' },  // outside range → dropped
  ], range);
  assert.strictEqual(bars.length, 3);
  assert.strictEqual(bars[0].s, 8 * 60);
  assert.strictEqual(bars[0].lane, 0);
  assert.strictEqual(bars[1].lane, 1);
  assert.strictEqual(bars[2].lane, 0);
});

test('axisTicks and gridTicks', () => {
  const range = { start: 0, end: 1440 };
  const axis = Gantt.axisTicks(range);
  assert.strictEqual(axis[0], 0);
  assert.strictEqual(axis[axis.length - 1], 1440);
  assert.strictEqual(Gantt.gridTicks(range).length, 96); // 0..1425
});

test('display range expands to fit records outside configured range', () => {
  const range = { start: 9 * 60, end: 18 * 60 };
  const recs = [rec('2026-12-06', '0700', '2000', { l1: 'a' })];
  const m = Gantt.buildGanttModel({ start: '2026-12-06', end: '2026-12-06', inRange: recs, range, colorLevel: 'l1' });
  assert.strictEqual(m.empty, false);
  const bar = m.rows[0].bars[0];
  assert.strictEqual(bar.leftPct, 0);
  assert.strictEqual(bar.widthPct, 100);
});
