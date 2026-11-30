import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatUnitPrice,
  parseSizeInput,
  sanitizeSizeInput,
  sizeToInputValue,
} from '../src/lib/unitPrice.ts';

test('sanitizeSizeInput allows digits and up to 3 decimals', () => {
  assert.equal(sanitizeSizeInput('64'), '64');
  assert.equal(sanitizeSizeInput('1.75'), '1.75');
  assert.equal(sanitizeSizeInput('.5'), '0.5');
  assert.equal(sanitizeSizeInput('12.3456'), '12.345');
  assert.equal(sanitizeSizeInput('1.2.3'), '1.23');
  assert.equal(sanitizeSizeInput('16 oz'), '16');
});

test('parseSizeInput parses positive numbers and rejects zero, negative, or oversized values', () => {
  assert.equal(parseSizeInput(''), null);
  assert.equal(parseSizeInput('   '), null);
  assert.equal(parseSizeInput('.'), null);
  assert.equal(parseSizeInput('0'), null);
  assert.equal(parseSizeInput('-2'), null);
  assert.equal(parseSizeInput('64'), 64);
  assert.equal(parseSizeInput('1.75'), 1.75);
  assert.equal(parseSizeInput('100000'), 100_000);
  assert.equal(parseSizeInput('100001'), null);
  assert.equal(sizeToInputValue(null), '');
  assert.equal(sizeToInputValue(16.5), '16.5');
});

test('formatUnitPrice falls back to item price when size is missing, and divides when present', () => {
  assert.equal(formatUnitPrice(null, 64, 'oz'), null);
  assert.equal(formatUnitPrice(null, null, null), null);

  // No size: price per unit is just the price of the item.
  assert.equal(formatUnitPrice(399, null, null), '$3.99 / ea');
  assert.equal(formatUnitPrice(399, null, 'oz'), '$3.99 / ea');
  assert.equal(formatUnitPrice(0, null, null), '$0.00 / ea');

  // With size: price divided by size, 2 decimals >= $0.10 and 3 decimals below $0.10.
  assert.equal(formatUnitPrice(899, 64, 'oz'), '$0.14 / oz');
  assert.equal(formatUnitPrice(399, 1, 'lb'), '$3.99 / lb');
  assert.equal(formatUnitPrice(500, 100, 'g'), '$0.050 / g');
  assert.equal(formatUnitPrice(1000, 4, null), '$2.50 / unit');
  assert.equal(formatUnitPrice(0, 16, 'oz'), '$0.00 / oz');
});
