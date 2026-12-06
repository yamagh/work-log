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
