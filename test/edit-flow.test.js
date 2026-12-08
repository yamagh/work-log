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

test('navSteps excludes date when filterDate active and no search', () => {
  const all = EditFlow.navSteps({});
  assert.ok(all.includes('date'));
  const filtered = EditFlow.navSteps({ filterDate: '2026-11-09', searchQuery: '' });
  assert.ok(!filtered.includes('date'));
  assert.ok(filtered.includes('start'));
  const withSearch = EditFlow.navSteps({ filterDate: '2026-11-09', searchQuery: 'x' });
  assert.ok(withSearch.includes('date'));
});

test('defaultStep and hidesDateColumn', () => {
  assert.strictEqual(EditFlow.defaultStep({}), 'date');
  assert.strictEqual(EditFlow.defaultStep({ filterDate: '2026-11-09', searchQuery: '' }), 'start');
  assert.strictEqual(EditFlow.hidesDateColumn({ filterDate: '2026-11-09', searchQuery: 'x' }), false);
  assert.strictEqual(EditFlow.hidesDateColumn({ filterDate: '2026-11-09', searchQuery: '' }), true);
});

test('stepValue reads punk level and plain fields', () => {
  const rec = { date: '2026-11-09', start: '0900', end: '1100', title: 't', l1: 'a', l3: 'b' };
  assert.strictEqual(EditFlow.stepValue(rec, 'punk:l1'), 'a');
  assert.strictEqual(EditFlow.stepValue(rec, 'punk:l3'), 'b');
  assert.strictEqual(EditFlow.stepValue(rec, 'date'), '2026-11-09');
  assert.strictEqual(EditFlow.stepValue(rec, 'title'), 't');
  assert.strictEqual(EditFlow.stepValue(rec, 'note'), '');
  assert.strictEqual(EditFlow.stepValue(rec, 'bogus'), '');
});

test('levelLocked: a level is locked while any upper level is empty', () => {
  assert.strictEqual(EditFlow.levelLocked({ l1: 'a' }, 'l2'), false);
  assert.strictEqual(EditFlow.levelLocked({}, 'l2'), true);
  assert.strictEqual(EditFlow.levelLocked({ l1: 'a', l2: 'b' }, 'l4'), true);
  assert.strictEqual(EditFlow.levelLocked({ l1: 'a', l2: 'b', l3: 'c' }, 'l4'), false);
  assert.strictEqual(EditFlow.levelLocked({}, 'l1'), false);
  assert.strictEqual(EditFlow.levelLocked({}, 'bogus'), false);
});

test('navStepsFor excludes locked punk levels', () => {
  const rec = { l1: 'a' };
  const steps = EditFlow.navStepsFor(rec, {});
  assert.ok(steps.includes('punk:l2'));
  assert.ok(!steps.includes('punk:l3'));
  const empty = EditFlow.navStepsFor({}, {});
  assert.deepStrictEqual(empty.filter(s => s.startsWith('punk:')), ['punk:l1']);
});

test('nextUnlockedStep skips locked levels forward and backward', () => {
  const rec = { l1: 'a' };
  assert.strictEqual(EditFlow.nextUnlockedStep('punk:l2', false, rec), 'title');
  assert.strictEqual(EditFlow.nextUnlockedStep('punk:l1', true, rec), 'end');
  assert.strictEqual(EditFlow.nextUnlockedStep('punk:l5', false, rec), 'title');
});

test('lockedLevelsFor: upper empty levels only', () => {
  const rec = { l1: 'A', l2: '', l3: '', l4: 'x', l5: '' };
  assert.deepStrictEqual(EditFlow.lockedLevelsFor(rec, 'l3'), ['l2']);
  assert.deepStrictEqual(EditFlow.lockedLevelsFor(rec, 'l1'), []);
  assert.deepStrictEqual(EditFlow.lockedLevelsFor(rec, 'bogus'), []);
});

test('lockedAlertMessage: standard wording', () => {
  const rec = { l1: '', l2: 'B' };
  assert.strictEqual(EditFlow.lockedAlertMessage(rec, 'l2'), 'L2 は上位レベル（L1）が未入力のため編集できません');
});

test('applyValue: invalid → invalid reason, rec unchanged', () => {
  const rec = { start: '' };
  const r = EditFlow.applyValue(rec, 'start', 'bogus!!', { parseTime: s => null, fmtTime: v => String(v) });
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.reason, 'invalid');
  assert.strictEqual(rec.start, '');
});

test('applyValue: locked punk → locked reason, rec unchanged', () => {
  const rec = { l1: '', l2: '' };
  const r = EditFlow.applyValue(rec, 'punk:l2', 'X', { parseTime: s => null, fmtTime: v => String(v) });
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.reason, 'locked');
  assert.strictEqual(rec.l2, '');
});

test('applyValue: punk unlocked → applied', () => {
  const rec = { l1: 'A', l2: '' };
  const r = EditFlow.applyValue(rec, 'punk:l2', 'X', { parseTime: s => null, fmtTime: v => String(v) });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(rec.l2, 'X');
});

test('applyValue: generic field applied', () => {
  const rec = { title: '' };
  const r = EditFlow.applyValue(rec, 'title', 'hello', { parseTime: s => null, fmtTime: v => String(v) });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(rec.title, 'hello');
});
