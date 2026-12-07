'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Tree = require('../lib/tree.js');

const recs = [
  { id: '1', date: '2026-11-01', start: '0900', end: '1100', l1: 'A', l2: 'X', l3: '', l4: '', l5: '', title: '', note: '' },
  { id: '2', date: '2026-11-01', start: '0900', end: '1200', l1: 'A', l2: 'Y', l3: '', l4: '', l5: '', title: '', note: '' },
  { id: '3', date: '2026-11-01', start: '1000', end: '1100', l1: 'B', l2: 'X', l3: '', l4: '', l5: '', title: '', note: '' },
];

test('chartMax returns max duration across all levels', () => {
  // l1: A = 120+180=300, B = 60 → max 300; l2: X = 120+60=180, Y=180 → max 180
  const m = Tree.chartMax('l1', recs);
  assert.strictEqual(m, 300);
});

test('buildTreeHtml renders rows with drill toggles', () => {
  const { html, max } = Tree.buildTreeHtml({ level: 'l1', recs, expanded: new Set() });
  assert.ok(max >= 300);
  assert.ok(html.includes('data-key="l1:A"'));
  assert.ok(html.includes('data-key="l1:B"'));
  assert.ok(html.includes('▸'));
  assert.ok(!html.includes('tree-children'));
});

test('buildTreeHtml renders children when expanded', () => {
  const { html } = Tree.buildTreeHtml({ level: 'l1', recs, expanded: new Set(['l1:A']) });
  assert.ok(html.includes('tree-children'));
  assert.ok(html.includes('data-key="l2:X"'));
  assert.ok(html.includes('▾'));
});

test('buildTreeHtml escapes HTML in labels', () => {
  const evil = [{ id: '9', date: '2026-11-01', start: '0900', end: '1000', l1: '<script>', l2: '', l3: '', l4: '', l5: '', title: '', note: '' }];
  const { html } = Tree.buildTreeHtml({ level: 'l1', recs: evil, expanded: new Set() });
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;'));
});

test('buildTreeHtml returns empty html for empty input', () => {
  const { html, max } = Tree.buildTreeHtml({ level: 'l1', recs: [], expanded: new Set() });
  assert.strictEqual(html, '');
  assert.strictEqual(max, 1);
});

test('buildTreeModel returns structured rows with children', () => {
  const { max, rows } = Tree.buildTreeModel({ level: 'l1', recs, expanded: new Set(['l1:A']) });
  assert.ok(max >= 300);
  const a = rows.find(n => n.label === 'A');
  assert.strictEqual(a.canDrill, true);
  assert.strictEqual(a.isOpen, true);
  assert.ok(a.children.length > 0);
  assert.strictEqual(a.children[0].level, 'l2');
  const b = rows.find(n => n.label === 'B');
  assert.strictEqual(b.isOpen, false);
  assert.deepStrictEqual(b.children, []);
});
