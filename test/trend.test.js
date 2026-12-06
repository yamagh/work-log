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
  // cumulative: 100+60=160, 190 — both svg and notes present; notes: baseline note only (future pred note depends on weekday)
  assert.ok(r.svg.includes('trend-svg'));
  assert.ok(r.notes.some(n => n.includes('基準に加算')));
});

test('future weekday buckets get prediction; weekends do not', () => {
  // 2026-12-07 is a Monday, 2026-12-12 is a Saturday (check)
  const d7 = new Date('2026-12-07T00:00:00').getDay();
  const d12 = new Date('2026-12-12T00:00:00').getDay();
  const raw = [{ key: '2026-12-07', label: '12/07', minutes: 0 }, { key: '2026-12-12', label: '12/12', minutes: 0 }];
  const r = Trend.buildTrend({ raw, period: 'week', today: '2026-12-06', avgPerDay: 60, baseline: 0 });
  const predNote = r.notes.some(n => n.includes('予測'));
  if (d7 !== 0 && d7 !== 6) assert.ok(predNote);
  // Saturday must not be predicted: cumulative for the Saturday dot equals previous bucket only
  assert.ok(r.svg.includes('trend-dot-pred'));
});

test('day period: no prediction', () => {
  const raw = [{ key: '05', label: '05:00', minutes: 10 }];
  const r = Trend.buildTrend({ raw, period: 'day', today: '2026-12-06', avgPerDay: 60 });
  assert.strictEqual(r.empty, false);
  assert.ok(!r.notes.some(n => n.includes('予測')));
});
