'use strict';
const test = require('node:test');
const assert = require('node:assert');
const EditFlow = require('../lib/edit-flow.js');
const Time = require('../lib/time.js');

const deps = { parseTime: Time.parseTime, fmtTime: Time.fmtTime };

test('EDITABLE_STEPS order: date, start, end, punk levels, title, note', () => {
  assert.deepStrictEqual(EditFlow.EDITABLE_STEPS,
    ['date', 'start', 'end', 'punk:l1', 'punk:l2', 'punk:l3', 'punk:l4', 'punk:l5', 'title', 'note']);
});

test('stepField/stepLevel derive field and level from punk steps', () => {
  assert.strictEqual(EditFlow.stepField('punk:l3'), 'punk');
  assert.strictEqual(EditFlow.stepLevel('punk:l3'), 'l3');
  assert.strictEqual(EditFlow.stepField('date'), 'date');
  assert.strictEqual(EditFlow.stepLevel('date'), undefined);
});

test('nextStep navigates forward and backward, null at ends', () => {
  assert.strictEqual(EditFlow.nextStep('date', false), 'start');
  assert.strictEqual(EditFlow.nextStep('note', false), null);
  assert.strictEqual(EditFlow.nextStep('date', true), null);
  assert.strictEqual(EditFlow.nextStep('punk:l1', true), 'end');
  assert.strictEqual(EditFlow.nextStep('punk:l5', false), 'title');
  assert.strictEqual(EditFlow.nextStep('bogus', false), null);
});

test('validateEdit: date requires YYYY-MM-DD', () => {
  assert.deepStrictEqual(EditFlow.validateEdit('date', '2026-12-06', deps), { ok: true, normalized: '2026-12-06' });
  assert.strictEqual(EditFlow.validateEdit('date', '12/06/2026', deps).ok, false);
});

test('validateEdit: start/end normalizes via parseTime/fmtTime', () => {
  assert.deepStrictEqual(EditFlow.validateEdit('start', '09:45', deps), { ok: true, normalized: '0945' });
  assert.deepStrictEqual(EditFlow.validateEdit('start', '', deps), { ok: true, normalized: '' });
  assert.strictEqual(EditFlow.validateEdit('start', '99:99', deps).ok, false);
});

test('validateEdit: title/note trims', () => {
  assert.deepStrictEqual(EditFlow.validateEdit('title', '  hello  ', deps), { ok: true, normalized: 'hello' });
});
