'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Pagination = require('../lib/pagination.js');

test('totalPages: at least 1, rounds up', () => {
  assert.strictEqual(Pagination.totalPages(0, 20), 1);
  assert.strictEqual(Pagination.totalPages(1, 20), 1);
  assert.strictEqual(Pagination.totalPages(21, 20), 2);
});

test('clampPage: clamps to [1, total]', () => {
  assert.strictEqual(Pagination.clampPage(0, 5), 1);
  assert.strictEqual(Pagination.clampPage(6, 5), 5);
  assert.strictEqual(Pagination.clampPage(3, 5), 3);
});

test('slicePage: returns the right window', () => {
  const items = [1,2,3,4,5];
  assert.deepStrictEqual(Pagination.slicePage(items, 1, 2), [1,2]);
  assert.deepStrictEqual(Pagination.slicePage(items, 3, 2), [5]);
});

test('pageForIndex: 1-based page of index', () => {
  assert.strictEqual(Pagination.pageForIndex(0, 20), 1);
  assert.strictEqual(Pagination.pageForIndex(19, 20), 1);
  assert.strictEqual(Pagination.pageForIndex(20, 20), 2);
});
