import assert from 'node:assert/strict';
import test from 'node:test';
import { MAX_PRICE_CENTS } from '../../shared/types.js';
import {
  centsToInputValue,
  formatCents,
  lineTotalCents,
  parseDollars,
  sanitizeDollarInput,
} from '../src/lib/money.ts';

test('formatCents formats whole cents as US dollars', () => {
  assert.equal(formatCents(0), '$0.00');
  assert.equal(formatCents(5), '$0.05');
  assert.equal(formatCents(349), '$3.49');
  assert.equal(formatCents(120000), '$1,200.00');
  assert.equal(formatCents(MAX_PRICE_CENTS), '$100,000.00');
});

test('centsToInputValue gives the plain text a price field shows', () => {
  assert.equal(centsToInputValue(349), '3.49');
  assert.equal(centsToInputValue(300), '3.00');
  assert.equal(centsToInputValue(5), '0.05');
});

test('parseDollars accepts the ways people type a price', () => {
  assert.equal(parseDollars('3'), 300);
  assert.equal(parseDollars('3.4'), 340);
  assert.equal(parseDollars('3.49'), 349);
  assert.equal(parseDollars('3.'), 300);
  assert.equal(parseDollars('.5'), 50);
  assert.equal(parseDollars('0'), 0);
  assert.equal(parseDollars(' $3.49 '), 349);
  assert.equal(parseDollars('3,49'), 349);
  assert.equal(parseDollars('1,234.50'), 123450);
  assert.equal(parseDollars('1,234'), 123400);
  assert.equal(parseDollars('100000'), MAX_PRICE_CENTS);
});

test('parseDollars has no floating point drift', () => {
  assert.equal(parseDollars('0.29'), 29);
  assert.equal(parseDollars('1.15'), 115);
  assert.equal(parseDollars('19.99'), 1999);
  assert.equal(parseDollars('4.35'), 435);
});

test('parseDollars returns null for empty text', () => {
  assert.equal(parseDollars(''), null);
  assert.equal(parseDollars('   '), null);
  assert.equal(parseDollars('$'), null);
  assert.equal(parseDollars('.'), null);
});

test('parseDollars rejects bad input', () => {
  for (const bad of ['abc', '-1', '1e3', '3.499', '1.2.3', '3,4,5', '1,23.00', '$-2', '+5', 'NaN']) {
    assert.equal(parseDollars(bad), null, bad);
  }
  assert.equal(parseDollars('100000.01'), null);
  assert.equal(parseDollars('9999999999'), null);
});

test('sanitizeDollarInput keeps digits, one point and two decimals', () => {
  assert.equal(sanitizeDollarInput('3.49'), '3.49');
  assert.equal(sanitizeDollarInput('3,49'), '3.49');
  assert.equal(sanitizeDollarInput('$3.499'), '3.49');
  assert.equal(sanitizeDollarInput('1.2.3'), '1.23');
  assert.equal(sanitizeDollarInput('abc'), '');
  assert.equal(sanitizeDollarInput('.'), '.');
  assert.equal(sanitizeDollarInput('-12'), '12');
});

test('lineTotalCents rounds price times quantity to whole cents', () => {
  assert.equal(lineTotalCents(349, 2), 698);
  assert.equal(lineTotalCents(199, 1.5), 299);
  assert.equal(lineTotalCents(333, 0.33), 110);
  assert.equal(lineTotalCents(0, 4), 0);
});
