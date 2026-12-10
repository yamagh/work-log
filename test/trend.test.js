'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Trend = require('../lib/trend.js');

test('empty when no buckets / cumulative <= 0', () => {
  const r = Trend.buildTrend({ raw: [], period: 'week', today: '2026-12-06' });
  assert.strictEqual(r.empty, true);
  assert.strictEqual(r.svg, null);
});

test('cumulative seeds baseline and sums minutes', () => {
  const raw = [{ key: '2026-12-07', label: '12/07', minutes: 60 }, { key: '2026-12-08', label: '12/08', minutes: 30 }];
  const r = Trend.buildTrend({ raw, period: 'week', today: '2026-12-06', avgPerDay: 0, baseline: 100 });
  assert.strictEqual(r.empty, false);
  // cumulative: 100+60=160, 190 — both svg and notes present; avgPerDay=0 so no prediction notes
  assert.ok(r.svg.includes('trend-svg'));
  assert.ok(r.notes.some(n => n.includes('基準に加算')));
});

test('future buckets get prediction — weekends are no longer hardcoded off', () => {
  // 2026-12-07 is a Monday, 2026-12-12 a Saturday: both get prediction now
  const raw = [{ key: '2026-12-07', label: '12/07', minutes: 0 }, { key: '2026-12-12', label: '12/12', minutes: 0 }];
  const r = Trend.buildTrend({ raw, period: 'week', today: '2026-12-06', avgPerDay: 60, baseline: 0 });
  assert.ok(r.svg.includes('trend-dot-pred'));
  assert.ok(r.notes.some(n => n.includes('予測')));
});

test('holiday days are excluded from prediction but keep actual minutes', () => {
  const raw = [
    { key: '2026-12-07', label: '12/07', minutes: 0 },
    { key: '2026-12-08', label: '12/08', minutes: 90 },
  ];
  const holidaysByDay = new Map([['2026-12-08', ['夏休み']]]);
  const r = Trend.buildTrend({ raw, period: 'week', today: '2026-12-06', avgPerDay: 60, baseline: 0, holidaysByDay });
  // 12/07 (future, not off) → predicted; 12/08 (holiday) → no pred, actual kept
  assert.strictEqual((r.svg.match(/<circle/g) || []).length, 2); // one dot per bucket
  assert.ok(r.svg.includes('12/07: 当日 1h 00m（予測 1h 00m を含む） / 累計 1h 00m'));
  assert.ok(r.svg.includes('12/08: 当日 1h 30m（休み） / 累計 2h 30m'));
  assert.ok(r.notes.some(n => n.includes('休みの日は除外')));
});

test('day period: no prediction', () => {
  const raw = [{ key: '05', label: '05:00', minutes: 10 }];
  const r = Trend.buildTrend({ raw, period: 'day', today: '2026-12-06', avgPerDay: 60 });
  assert.strictEqual(r.empty, false);
  assert.ok(!r.notes.some(n => n.includes('予測')));
});

const rec = (date, start, end) => ({ date, start, end, title: 't' });

test('trendBuckets: per-day totals across range', () => {
  const rows = Trend.trendBuckets([
    rec('2026-11-09', '0900', '1100'),
    rec('2026-11-09', '1300', '1500'),
    rec('2026-11-10', '0900', '1000'),
  ], '2026-11-09', '2026-11-10', 'week');
  assert.strictEqual(rows.length, 2);
  assert.strictEqual(rows[0].minutes, 240);
  assert.strictEqual(rows[1].minutes, 60);
});

test('trendBuckets: per-hour buckets for day period', () => {
  const rows = Trend.trendBuckets([
    rec('2026-11-09', '0900', '1030'),
  ], '2026-11-09', '2026-11-09', 'day');
  assert.strictEqual(rows.length, 24);
  assert.strictEqual(rows[9].minutes, 60);
  assert.strictEqual(rows[10].minutes, 30);
  assert.strictEqual(rows.reduce((a, r) => a + r.minutes, 0), 90);
});
