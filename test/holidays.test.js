'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Holidays = require('../lib/holidays.js');

// 2026-12-14 is a Monday, 2026-12-19 a Saturday, 2026-12-20 a Sunday.

test('once rule matches only its date', () => {
  const rules = [{ id: 'a', kind: 'once', date: '2026-12-31' }];
  assert.strictEqual(Holidays.isHoliday('2026-12-31', rules), true);
  assert.strictEqual(Holidays.isHoliday('2026-12-30', rules), false);
});

test('range rule is inclusive on both ends', () => {
  const rules = [{ id: 'a', kind: 'range', start: '2026-12-28', end: '2027-01-04' }];
  assert.strictEqual(Holidays.isHoliday('2026-12-28', rules), true);
  assert.strictEqual(Holidays.isHoliday('2027-01-04', rules), true);
  assert.strictEqual(Holidays.isHoliday('2026-12-27', rules), false);
  assert.strictEqual(Holidays.isHoliday('2027-01-05', rules), false);
});

test('weekday weekly rule matches selected weekdays', () => {
  const rules = [{ id: 'a', kind: 'weekday', weekdays: [0, 6], freq: 'weekly' }];
  assert.strictEqual(Holidays.isHoliday('2026-12-19', rules), true);  // Sat
  assert.strictEqual(Holidays.isHoliday('2026-12-20', rules), true);  // Sun
  assert.strictEqual(Holidays.isHoliday('2026-12-14', rules), false); // Mon
});

test('weekday biweekly rule is anchored forward with even parity', () => {
  // anchor 2026-12-14 (Mon): week 0 = 12/14..12/20, week 1 = 12/21..12/27 (off), week 2 = on
  const rules = [{ id: 'a', kind: 'weekday', weekdays: [1], freq: 'biweekly', anchor: '2026-12-14' }];
  assert.strictEqual(Holidays.isHoliday('2026-12-14', rules), true);  // anchor week
  assert.strictEqual(Holidays.isHoliday('2026-12-21', rules), false); // week 1 → not off
  assert.strictEqual(Holidays.isHoliday('2026-12-28', rules), true);  // week 2 → off
  assert.strictEqual(Holidays.isHoliday('2026-12-13', rules), false); // before anchor → never off
});

test('weekday rule honours validity window', () => {
  const rules = [{ id: 'a', kind: 'weekday', weekdays: [6], freq: 'weekly', from: '2027-01-01', to: '2027-03-31' }];
  assert.strictEqual(Holidays.isHoliday('2026-12-19', rules), false); // before window
  assert.strictEqual(Holidays.isHoliday('2027-01-02', rules), true);  // Sat inside window
  assert.strictEqual(Holidays.isHoliday('2027-04-03', rules), false); // after window
});

test('monthday rule: numeric day, start, end', () => {
  const num = [{ id: 'a', kind: 'monthday', day: 15 }];
  assert.strictEqual(Holidays.isHoliday('2026-12-15', num), true);
  assert.strictEqual(Holidays.isHoliday('2026-12-16', num), false);
  const start = [{ id: 'b', kind: 'monthday', day: 'start' }];
  assert.strictEqual(Holidays.isHoliday('2026-12-01', start), true);
  assert.strictEqual(Holidays.isHoliday('2026-12-02', start), false);
  const end = [{ id: 'c', kind: 'monthday', day: 'end' }];
  assert.strictEqual(Holidays.isHoliday('2026-12-31', end), true);
  assert.strictEqual(Holidays.isHoliday('2027-02-28', end), true);  // non-leap Feb
  assert.strictEqual(Holidays.isHoliday('2028-02-29', end), true);  // leap Feb
  assert.strictEqual(Holidays.isHoliday('2027-02-27', end), false);
});

test('yearly rule matches month/day, skips impossible dates', () => {
  const rules = [{ id: 'a', kind: 'yearly', month: 5, day: 3 }];
  assert.strictEqual(Holidays.isHoliday('2026-05-03', rules), true);
  assert.strictEqual(Holidays.isHoliday('2026-05-04', rules), false);
  assert.strictEqual(Holidays.isHoliday('2027-05-03', rules), true);
  const feb29 = [{ id: 'b', kind: 'yearly', month: 2, day: 29 }];
  assert.strictEqual(Holidays.isHoliday('2028-02-29', feb29), true);  // leap
  assert.strictEqual(Holidays.isHoliday('2027-02-28', feb29), false); // not leap → no match
});

test('rulesForDate returns all matches; unknown kinds never match', () => {
  const rules = [
    { id: 'a', kind: 'once', date: '2026-12-19' },
    { id: 'b', kind: 'weekday', weekdays: [6], freq: 'weekly' },
    { id: 'c', kind: 'bogus' },
  ];
  const matched = Holidays.rulesForDate('2026-12-19', rules);
  assert.deepStrictEqual(matched.map(r => r.id), ['a', 'b']);
});

test('mapByDay builds date → names map, skipping non-holiday days', () => {
  const rules = [{ id: 'a', kind: 'range', start: '2026-12-19', end: '2026-12-20', name: '冬休み' }];
  const m = Holidays.mapByDay(['2026-12-18', '2026-12-19', '2026-12-20'], rules);
  assert.strictEqual(m.size, 2);
  assert.deepStrictEqual(m.get('2026-12-19'), ['冬休み']);
  assert.ok(!m.has('2026-12-18'));
});

test('mapByDay keeps empty name arrays for unnamed rules', () => {
  const rules = [{ id: 'a', kind: 'once', date: '2026-12-19' }];
  const m = Holidays.mapByDay(['2026-12-19'], rules);
  assert.deepStrictEqual(m.get('2026-12-19'), []);
});

test('describeRule formats validity window (from-only / to-only / both)', () => {
  assert.match(Holidays.describeRule({ kind: 'weekday', weekdays: [1], freq: 'weekly', from: '2027-01-01' }), /（2027-01-01〜）/);
  assert.match(Holidays.describeRule({ kind: 'weekday', weekdays: [1], freq: 'weekly', to: '2027-03-31' }), /（〜2027-03-31）/);
  assert.match(Holidays.describeRule({ kind: 'weekday', weekdays: [1], freq: 'weekly', from: '2027-01-01', to: '2027-03-31' }), /（2027-01-01〜2027-03-31）/);
});

test('validateRule accepts and normalizes each kind', () => {
  const once = Holidays.validateRule({ kind: 'once', date: '2026-12-31', name: '  大晦日 ' });
  assert.strictEqual(once.ok, true);
  assert.strictEqual(once.rule.name, '大晦日');
  assert.strictEqual(once.rule.date, '2026-12-31');

  const range = Holidays.validateRule({ kind: 'range', start: '2026-12-28', end: '2027-01-04' });
  assert.strictEqual(range.ok, true);
  assert.strictEqual(range.rule.start, '2026-12-28');

  const wd = Holidays.validateRule({ kind: 'weekday', weekdays: [6, 0, 6], freq: 'biweekly', anchor: '2026-12-14' });
  assert.strictEqual(wd.ok, true);
  assert.deepStrictEqual(wd.rule.weekdays, [0, 6]); // sorted + deduped
  assert.strictEqual(wd.rule.anchor, '2026-12-14');

  const md = Holidays.validateRule({ kind: 'monthday', day: 'end' });
  assert.strictEqual(md.ok, true);
  assert.strictEqual(md.rule.day, 'end');

  const yr = Holidays.validateRule({ kind: 'yearly', month: '5', day: '3', from: '2026-01-01' });
  assert.strictEqual(yr.ok, true);
  assert.strictEqual(yr.rule.month, 5);
  assert.strictEqual(yr.rule.day, 3);
  assert.strictEqual(yr.rule.from, '2026-01-01');
});

test('validateRule rejects invalid input with Japanese errors', () => {
  assert.strictEqual(Holidays.validateRule({ kind: 'once' }).ok, false);
  assert.strictEqual(Holidays.validateRule({ kind: 'once', date: '2026-12-31' }).ok, true);
  assert.match(Holidays.validateRule({ kind: 'range', start: '2027-01-04', end: '2026-12-28' }).error, /終了日/);
  assert.match(Holidays.validateRule({ kind: 'weekday', weekdays: [] }).error, /曜日/);
  assert.match(Holidays.validateRule({ kind: 'weekday', weekdays: [9] }).error, /曜日/);
  assert.match(Holidays.validateRule({ kind: 'monthday', day: 29 }).error, /月初・月末/);
  assert.match(Holidays.validateRule({ kind: 'yearly', month: 13, day: 1 }).error, /月/);
  assert.match(Holidays.validateRule({ kind: 'yearly', month: 2, day: 30 }).error, /該当する日/);
  assert.match(Holidays.validateRule({ kind: 'weekday', weekdays: [1], from: '2027-01-01', to: '2026-01-01' }).error, /有効期間/);
  assert.match(Holidays.validateRule({ kind: 'weekday', weekdays: [1], freq: 'biweekly' }).error, /基準日/); // biweekly requires anchor
  assert.match(Holidays.validateRule({ kind: 'weekday', weekdays: [1], freq: 'biweekly', anchor: 'not-a-date' }).error, /基準日/);
  assert.strictEqual(Holidays.validateRule({ kind: 'bogus' }).ok, false);
  assert.strictEqual(Holidays.validateRule(null).ok, false);
});

test('describeRule summarizes each kind', () => {
  assert.strictEqual(Holidays.describeRule({ kind: 'once', date: '2026-12-31' }), '2026-12-31');
  assert.strictEqual(Holidays.describeRule({ kind: 'range', start: '2026-12-28', end: '2027-01-04' }), '2026-12-28 〜 2027-01-04');
  assert.strictEqual(Holidays.describeRule({ kind: 'weekday', weekdays: [0, 6], freq: 'weekly' }), '毎週 日・土');
  assert.match(Holidays.describeRule({ kind: 'weekday', weekdays: [1], freq: 'biweekly', anchor: '2026-12-14' }), /隔週 月（基準 2026-12-14）/);
  assert.strictEqual(Holidays.describeRule({ kind: 'monthday', day: 'start' }), '毎月 月初');
  assert.strictEqual(Holidays.describeRule({ kind: 'monthday', day: 15 }), '毎月 15日');
  assert.strictEqual(Holidays.describeRule({ kind: 'monthday', day: 'end' }), '毎月 月末');
  assert.strictEqual(Holidays.describeRule({ kind: 'yearly', month: 5, day: 3 }), '毎年 5/3');
  assert.match(Holidays.describeRule({ kind: 'weekday', weekdays: [6], freq: 'weekly', from: '2026-01-01', to: '2026-12-31' }), /（2026-01-01〜2026-12-31）/);
  assert.strictEqual(Holidays.describeRule({ kind: 'bogus' }), '（不明なルール）');
});