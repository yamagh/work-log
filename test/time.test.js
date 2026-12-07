'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Time = require('../lib/time.js');

test('parseTime parses compact and colon formats', () => {
  assert.strictEqual(Time.parseTime('0945'), 9 * 60 + 45);
  assert.strictEqual(Time.parseTime('09:45'), 9 * 60 + 45);
  assert.strictEqual(Time.parseTime('9:45'), 9 * 60 + 45);
  assert.strictEqual(Time.parseTime('2359'), 23 * 60 + 59);
});

test('parseTime rejects invalid input', () => {
  assert.strictEqual(Time.parseTime(''), null);
  assert.strictEqual(Time.parseTime(null), null);
  assert.strictEqual(Time.parseTime('2360'), null);
  assert.strictEqual(Time.parseTime('2460'), null);
  assert.strictEqual(Time.parseTime('abc'), null);
});

test('parseTime allows 24:00 only with allowEndOfDay', () => {
  assert.strictEqual(Time.parseTime('2400'), null);
  assert.strictEqual(Time.parseTime('24:00', { allowEndOfDay: true }), 1440);
  assert.strictEqual(Time.parseTime('24:15', { allowEndOfDay: true }), null);
});

test('fmtTime / fmtTimeColon', () => {
  assert.strictEqual(Time.fmtTime(9 * 60 + 5), '0905');
  assert.strictEqual(Time.fmtTime(null), '');
  assert.strictEqual(Time.fmtTimeColon(9 * 60 + 5), '09:05');
  assert.strictEqual(Time.fmtTimeColon(1440), '24:00');
  assert.strictEqual(Time.fmtTimeColon(null), '');
});

test('fmtDuration', () => {
  assert.strictEqual(Time.fmtDuration(45), '45m');
  assert.strictEqual(Time.fmtDuration(75), '1h 15m');
  assert.strictEqual(Time.fmtDuration(-30), '30m');
  assert.strictEqual(Time.fmtDuration(null), '—');
});

test('durationMin', () => {
  assert.strictEqual(Time.durationMin('0900', '1200'), 180);
  assert.strictEqual(Time.durationMin('1200', '0900'), -180);
  assert.strictEqual(Time.durationMin('0900', ''), null);
});

test('periodRange', () => {
  assert.deepStrictEqual(Time.periodRange('day', '2026-11-09'), { start: '2026-11-09', end: '2026-11-09' });
  // 2026-11-09 is a Monday
  assert.deepStrictEqual(Time.periodRange('week', '2026-11-09'), { start: '2026-11-09', end: '2026-11-15' });
  assert.deepStrictEqual(Time.periodRange('month', '2026-11-09'), { start: '2026-11-01', end: '2026-11-30' });
  assert.deepStrictEqual(Time.periodRange('month', '2026-02-09'), { start: '2026-02-01', end: '2026-02-28' });
});

test('shiftDate', () => {
  assert.strictEqual(Time.shiftDate('2026-11-01', -1), '2026-10-31');
  assert.strictEqual(Time.shiftDate('2026-03-01', 1), '2026-03-02');
});

test('fmtDate: same-year omits year as m/d, other years show yyyy/mm/dd', () => {
  const y = new Date().getFullYear();
  assert.strictEqual(Time.fmtDate(`${y}-12-06`), '12/6');
  assert.strictEqual(Time.fmtDate(`${y}-01-15`), '1/15');
  assert.strictEqual(Time.fmtDate('2025-12-06'), '2025/12/06');
  assert.strictEqual(Time.fmtDate(''), '');
});

test('daysInRange iterates inclusive range', () => {
  assert.deepStrictEqual(Time.daysInRange('2026-11-01', '2026-11-03'), ['2026-11-01', '2026-11-02', '2026-11-03']);
});
