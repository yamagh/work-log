'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Visual = require('../lib/visual.js');

const recs = [
  { id: 'a', date: '2026-11-01', start: '0900' },
  { id: 'b', date: '2026-11-02', start: '1000' },
  { id: 'c', date: '2026-11-03', start: '1100' },
];
const steps = ['date', 'start', 'title'];

test('visualInfo: row mode selects all rows in range', () => {
  const info = Visual.visualInfo({ sorted: recs, steps, visual: { mode: 'row', anchorId: 'a', anchorStep: 'date', focusId: 'c', focusStep: 'date' } });
  assert.deepStrictEqual([...info.rowSet], ['a', 'b', 'c']);
  assert.strictEqual(info.cellSet.size, 0);
});

test('visualInfo: cell mode selects cells across range', () => {
  const info = Visual.visualInfo({ sorted: recs, steps, visual: { mode: 'cell', anchorId: 'a', anchorStep: 'start', focusId: 'b', focusStep: 'title' } });
  assert.deepStrictEqual([...info.cellSet].sort(), ['a|start', 'a|title', 'b|start', 'b|title']);
});

test('visualInfo: unknown anchor/focus → null', () => {
  const info = Visual.visualInfo({ sorted: recs, steps, visual: { mode: 'cell', anchorId: 'x', anchorStep: 'date', focusId: 'a', focusStep: 'date' } });
  assert.strictEqual(info, null);
});

test('visualInfo: unknown step falls back to steps[0]', () => {
  const info = Visual.visualInfo({ sorted: recs, steps, visual: { mode: 'cell', anchorId: 'a', anchorStep: 'bogus', focusId: 'a', focusStep: 'bogus' } });
  assert.deepStrictEqual([...info.cellSet], ['a|date']);
});

test('moveFocus: clamps row and step', () => {
  const v = { mode: 'cell', anchorId: 'a', anchorStep: 'date', focusId: 'c', focusStep: 'title' };
  const r = Visual.moveFocus({ sorted: recs, steps, visual: v, dRow: 5, dStep: 5 });
  assert.strictEqual(r.focusId, 'c');
  assert.strictEqual(r.focusStep, 'title');
  const r2 = Visual.moveFocus({ sorted: recs, steps, visual: v, dRow: -99, dStep: -99 });
  assert.strictEqual(r2.focusId, 'a');
  assert.strictEqual(r2.focusStep, 'date');
});

test('moveFocus: missing focusId → starts at 0', () => {
  const v = { mode: 'cell', anchorId: 'a', anchorStep: 'date', focusId: 'x', focusStep: 'date' };
  const r = Visual.moveFocus({ sorted: recs, steps, visual: v, dRow: 0, dStep: 1 });
  assert.strictEqual(r.focusId, 'a');
  assert.strictEqual(r.focusStep, 'start');
});

test('jumpTo: top/bottom', () => {
  assert.strictEqual(Visual.jumpTo({ sorted: recs, target: 'top' }).focusId, 'a');
  assert.strictEqual(Visual.jumpTo({ sorted: recs, target: 'bottom' }).focusId, 'c');
  assert.strictEqual(Visual.jumpTo({ sorted: [], target: 'top' }), null);
});

test('visualCells: flat cells in sorted order', () => {
  const info = Visual.visualInfo({ sorted: recs, steps, visual: { mode: 'cell', anchorId: 'a', anchorStep: 'date', focusId: 'b', focusStep: 'start' } });
  const cells = Visual.visualCells(info);
  assert.deepStrictEqual(cells.map(c => c.rec.id + '|' + c.step), ['a|date', 'a|start', 'b|date', 'b|start']);
});
