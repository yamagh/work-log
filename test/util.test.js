'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Util = require('../lib/util.js');

test('escapeHtml escapes all five specials', () => {
  assert.strictEqual(Util.escapeHtml(`<a href="x">&'</a>`), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
  assert.strictEqual(Util.escapeHtml(''), '');
  assert.strictEqual(Util.escapeHtml(123), '123');
});

test('hashStr is deterministic', () => {
  assert.strictEqual(Util.hashStr('l1:foo'), Util.hashStr('l1:foo'));
  assert.notStrictEqual(Util.hashStr('l1:foo'), Util.hashStr('l1:bar'));
});

test('colorForValue is deterministic and hsl-formatted', () => {
  assert.match(Util.colorForValue('l1', 'foo'), /^hsl\(\d+, 68%, 52%\)$/);
  assert.strictEqual(Util.colorForValue('l1', 'foo'), Util.colorForValue('l1', 'foo'));
});

test('uid generates distinct ids', () => {
  assert.notStrictEqual(Util.uid(), Util.uid());
});
