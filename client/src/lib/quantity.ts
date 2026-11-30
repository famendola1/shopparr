import { DEFAULT_QUANTITY, MAX_QUANTITY } from '../../../shared/types.js';

/** Quantities keep at most two decimals, like the server. */
export function roundQuantity(value: number): number {
  return Math.round(value * 100) / 100;
}

/** True for a number the server accepts: above 0 and at most `MAX_QUANTITY`. */
export function isValidQuantity(value: number): boolean {
  return Number.isFinite(value) && value > 0 && value <= MAX_QUANTITY;
}

/**
 * Turns typed text into a quantity. Accepts `2`, `1.5`, `0,25`. Returns null
 * for empty text, zero, negatives, more than two decimals, or values above
 * `MAX_QUANTITY`.
 */
export function parseQuantity(raw: string): number | null {
  const text = raw.trim().replace(',', '.');
  if (!/^(\d{1,4}(\.\d{0,2})?|\.\d{1,2})$/.test(text)) {
    return null;
  }
  const value = roundQuantity(Number(text));
  return isValidQuantity(value) ? value : null;
}

/** `2` becomes `"2"`, `1.5` becomes `"1.5"`, `0.25` becomes `"0.25"`. */
export function formatQuantity(value: number): string {
  return String(roundQuantity(value));
}

/** Cleans a quantity field as the user types: digits and one decimal point, two decimals. */
export function sanitizeQuantityInput(raw: string): string {
  let out = '';
  let whole = 0;
  let decimals = -1;
  for (const char of raw) {
    if (char >= '0' && char <= '9') {
      if (decimals === -1 && whole < 4) {
        out += char;
        whole += 1;
      } else if (decimals >= 0 && decimals < 2) {
        out += char;
        decimals += 1;
      }
    } else if ((char === '.' || char === ',') && decimals === -1) {
      out += '.';
      decimals = 0;
    }
  }
  return out;
}

/**
 * One press of plus (`1`) or minus (`-1`). The result stays above 0 and at
 * most `MAX_QUANTITY`; when a step would leave that range the value is
 * returned unchanged, so callers can disable the button by comparing.
 */
export function stepQuantity(value: number, direction: 1 | -1): number {
  const current = isValidQuantity(value) ? value : DEFAULT_QUANTITY;
  const next = roundQuantity(current + direction);
  return isValidQuantity(next) ? next : current;
}
