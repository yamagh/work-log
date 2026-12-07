'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Transfer = require('../lib/transfer.js');

test('serializeRecords produces envelope with version and records', () => {
  const text = Transfer.serializeRecords([{ id: 'a', date: '2026-01-01' }]);
  const data = JSON.parse(text);
  assert.strictEqual(data.version, 1);
  assert.ok(data.exportedAt);
  assert.strictEqual(data.records.length, 1);
  assert.strictEqual(data.records[0].id, 'a');
});

test('mergeImported merges by id, imported wins', () => {
  const existing = [{ id: 'a', date: '2026-01-01', title: 'old' }];
  const text = JSON.stringify({ records: [{ id: 'a', date: '2026-01-02', title: 'new' }, { id: 'b', date: '2026-01-03' }] });
  const { records, count } = Transfer.mergeImported(existing, text);
  assert.strictEqual(count, 2);
  assert.strictEqual(records.length, 2);
  assert.strictEqual(records.find(r => r.id === 'a').title, 'new');
});

test('mergeImported accepts bare array', () => {
  const { records, count } = Transfer.mergeImported([], JSON.stringify([{ id: 'x', date: '2026-01-01' }]));
  assert.strictEqual(count, 1);
  assert.strictEqual(records[0].id, 'x');
});

test('mergeImported assigns fresh id to records missing id, and count = imported length', () => {
  const { records, count } = Transfer.mergeImported([], JSON.stringify([{ date: '2026-01-01' }]));
  assert.strictEqual(count, 1);
  assert.ok(records[0].id);
});

test('mergeImported assigns distinct fresh ids to id-less records across imports', () => {
  const once = Transfer.mergeImported([], JSON.stringify([{ date: '2026-01-01' }]));
  const twice = Transfer.mergeImported(once.records, JSON.stringify([{ date: '2026-01-01' }]));
  const ids = twice.records.map(r => r.id);
  assert.strictEqual(ids.length, 2);
  assert.ok(ids.every(Boolean));
  assert.strictEqual(new Set(ids).size, 2);
});

test('mergeImported skips records without date', () => {
  const { records } = Transfer.mergeImported([], JSON.stringify([{ id: 'a' }, { id: 'b', date: '2026-01-01' }]));
  assert.strictEqual(records.length, 1);
  assert.strictEqual(records[0].id, 'b');
});

test('mergeImported throws on invalid JSON or missing records array', () => {
  assert.throws(() => Transfer.mergeImported([], 'not json'));
  assert.throws(() => Transfer.mergeImported([], JSON.stringify({ foo: 1 })));
});
