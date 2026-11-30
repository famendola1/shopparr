import assert from 'node:assert/strict';
import test from 'node:test';
import { MAX_QUANTITY } from '../../shared/types.js';
import {
  formatQuantity,
  isValidQuantity,
  parseQuantity,
  roundQuantity,
  sanitizeQuantityInput,
  stepQuantity,
} from '../src/lib/quantity.ts';

test('parseQuantity accepts whole numbers and decimals', () => {
  assert.equal(parseQuantity('2'), 2);
  assert.equal(parseQuantity('1.5'), 1.5);
  assert.equal(parseQuantity('0,25'), 0.25);
  assert.equal(parseQuantity('.5'), 0.5);
  assert.equal(parseQuantity('3.'), 3);
  assert.equal(parseQuantity(' 12 '), 12);
  assert.equal(parseQuantity(String(MAX_QUANTITY)), MAX_QUANTITY);
});

test('parseQuantity rejects values the server would reject', () => {
  for (const bad of ['', '0', '0.00', '-1', 'abc', '1.234', '10000', '9999.5', '1e2', '.']) {
    assert.equal(parseQuantity(bad), null, bad);
  }
});

test('formatQuantity drops trailing zeros', () => {
  assert.equal(formatQuantity(1), '1');
  assert.equal(formatQuantity(1.5), '1.5');
  assert.equal(formatQuantity(0.25), '0.25');
  assert.equal(formatQuantity(2.1000000001), '2.1');
});

test('roundQuantity and isValidQuantity follow the shared limits', () => {
  assert.equal(roundQuantity(1.005), 1);
  assert.equal(roundQuantity(2.345), 2.35);
  assert.equal(isValidQuantity(0), false);
  assert.equal(isValidQuantity(0.01), true);
  assert.equal(isValidQuantity(MAX_QUANTITY), true);
  assert.equal(isValidQuantity(MAX_QUANTITY + 1), false);
  assert.equal(isValidQuantity(Number.NaN), false);
});

test('stepQuantity moves by one and stays in range', () => {
  assert.equal(stepQuantity(1, 1), 2);
  assert.equal(stepQuantity(2, -1), 1);
  assert.equal(stepQuantity(1.5, 1), 2.5);
  assert.equal(stepQuantity(1.5, -1), 0.5);
  assert.equal(stepQuantity(1, -1), 1, 'never reaches zero');
  assert.equal(stepQuantity(0.5, -1), 0.5);
  assert.equal(stepQuantity(MAX_QUANTITY, 1), MAX_QUANTITY);
  assert.equal(stepQuantity(MAX_QUANTITY - 0.5, 1), MAX_QUANTITY - 0.5);
});

test('sanitizeQuantityInput keeps four digits, one point and two decimals', () => {
  assert.equal(sanitizeQuantityInput('12'), '12');
  assert.equal(sanitizeQuantityInput('1,5'), '1.5');
  assert.equal(sanitizeQuantityInput('1.555'), '1.55');
  assert.equal(sanitizeQuantityInput('123456'), '1234');
  assert.equal(sanitizeQuantityInput('x2y'), '2');
});
