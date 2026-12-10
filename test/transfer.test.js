'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Transfer = require('../lib/transfer.js');

test('serialize produces envelope with version, records and holidays', () => {
  const text = Transfer.serialize([{ id: 'a', date: '2026-01-01' }], [{ id: 'h', kind: 'once', date: '2026-12-31' }]);
  const data = JSON.parse(text);
  assert.strictEqual(data.version, 2);
  assert.ok(data.exportedAt);
  assert.strictEqual(data.records.length, 1);
  assert.strictEqual(data.records[0].id, 'a');
  assert.strictEqual(data.holidays.length, 1);
  assert.strictEqual(data.holidays[0].id, 'h');
});

test('serialize defaults holidays to empty array', () => {
  const data = JSON.parse(Transfer.serialize([]));
  assert.deepStrictEqual(data.holidays, []);
});

test('mergeImported merges by id, imported wins', () => {
  const existing = [{ id: 'a', date: '2026-01-01', title: 'old' }];
  const text = JSON.stringify({ records: [{ id: 'a', date: '2026-01-02', title: 'new' }, { id: 'b', date: '2026-01-03' }] });
  const { records, count } = Transfer.mergeImported(existing, [], text);
  assert.strictEqual(count, 2);
  assert.strictEqual(records.length, 2);
  assert.strictEqual(records.find(r => r.id === 'a').title, 'new');
});

test('mergeImported accepts bare array', () => {
  const { records, count } = Transfer.mergeImported([], [], JSON.stringify([{ id: 'x', date: '2026-01-01' }]));
  assert.strictEqual(count, 1);
  assert.strictEqual(records[0].id, 'x');
});

test('mergeImported assigns fresh id to records missing id, and count = imported length', () => {
  const { records, count } = Transfer.mergeImported([], [], JSON.stringify([{ date: '2026-01-01' }]));
  assert.strictEqual(count, 1);
  assert.ok(records[0].id);
});

test('mergeImported assigns distinct fresh ids to id-less records across imports', () => {
  const once = Transfer.mergeImported([], [], JSON.stringify([{ date: '2026-01-01' }]));
  const twice = Transfer.mergeImported(once.records, once.holidays, JSON.stringify([{ date: '2026-01-01' }]));
  const ids = twice.records.map(r => r.id);
  assert.strictEqual(ids.length, 2);
  assert.ok(ids.every(Boolean));
  assert.strictEqual(new Set(ids).size, 2);
});

test('mergeImported skips records without date', () => {
  const { records } = Transfer.mergeImported([], [], JSON.stringify([{ id: 'a' }, { id: 'b', date: '2026-01-01' }]));
  assert.strictEqual(records.length, 1);
  assert.strictEqual(records[0].id, 'b');
});

test('mergeImported throws on invalid JSON or missing records array', () => {
  assert.throws(() => Transfer.mergeImported([], [], 'not json'));
  assert.throws(() => Transfer.mergeImported([], [], JSON.stringify({ foo: 1 })));
});

test('mergeImported merges holidays by id when envelope carries them', () => {
  const existing = [{ id: 'h1', kind: 'once', date: '2026-01-01', name: 'old' }];
  const text = JSON.stringify({
    records: [{ id: 'r', date: '2026-01-01' }],
    holidays: [
      { id: 'h1', kind: 'once', date: '2026-01-02', name: 'new' },
      { id: 'h2', kind: 'weekday', weekdays: [0, 6], freq: 'weekly' },
      { kind: 'bogus' },
    ],
  });
  const { records, count, holidays, holidayCount } = Transfer.mergeImported([], existing, text);
  assert.strictEqual(count, 1);
  assert.strictEqual(records.length, 1);
  assert.strictEqual(holidays.length, 2);
  assert.strictEqual(holidays.find(h => h.id === 'h1').name, 'new');
  assert.ok(holidays.find(h => h.id === 'h2'));
  assert.strictEqual(holidayCount, 2); // bogus kind skipped
});

test('mergeImported keeps existing holidays when envelope has none', () => {
  const existing = [{ id: 'h1', kind: 'once', date: '2026-01-01' }];
  const { holidays, holidayCount } = Transfer.mergeImported([], existing, JSON.stringify({ records: [] }));
  assert.deepStrictEqual(holidays, existing);
  assert.strictEqual(holidayCount, 0);
});

test('mergeImported assigns fresh id to holiday rules missing id', () => {
  const text = JSON.stringify({ records: [], holidays: [{ kind: 'once', date: '2026-12-31' }] });
  const { holidays, holidayCount } = Transfer.mergeImported([], [], text);
  assert.strictEqual(holidayCount, 1);
  assert.ok(holidays[0].id);
});
