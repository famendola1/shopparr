import { MAX_PRICE_CENTS } from '../../../shared/types.js';

const currencyFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
});

/** `349` becomes `"$3.49"`. Use for every price the user reads. */
export function formatCents(cents: number): string {
  return currencyFormatter.format(cents / 100);
}

/** `349` becomes `"3.49"`: the text a price field shows for a stored value. */
export function centsToInputValue(cents: number): string {
  return (cents / 100).toFixed(2);
}

/**
 * Turns what a user typed into integer cents.
 *
 * Accepts `3`, `3.4`, `3.49`, `.5`, `$3.49`, `1,234.50` and a decimal comma
 * (`3,49`). Returns null for empty text and for anything that is not a price:
 * letters, negatives, more than two decimals, or more than `MAX_PRICE_CENTS`.
 */
export function parseDollars(raw: string): number | null {
  let text = raw.replace(/\s+/g, '');
  if (text.startsWith('$')) {
    text = text.slice(1);
  }
  if (text === '') {
    return null;
  }
  if (/^\d{1,3}(,\d{3})+(\.\d{0,2})?$/.test(text)) {
    text = text.replace(/,/g, '');
  } else {
    text = text.replace(',', '.');
  }
  const match = /^(\d{0,9})(?:\.(\d{0,2}))?$/.exec(text);
  if (!match) {
    return null;
  }
  const whole = match[1];
  const fraction = match[2] ?? '';
  if (whole === '' && fraction === '') {
    return null;
  }
  const cents = Number(whole || '0') * 100 + Number(fraction.padEnd(2, '0'));
  return cents <= MAX_PRICE_CENTS ? cents : null;
}

/**
 * Cleans a price field as the user types: digits and one decimal point only
 * (a comma becomes a point), at most two decimals.
 */
export function sanitizeDollarInput(raw: string): string {
  let out = '';
  let decimals = -1;
  for (const char of raw) {
    if (char >= '0' && char <= '9') {
      if (decimals === -1) {
        out += char;
      } else if (decimals < 2) {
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

/** Price times quantity, rounded to whole cents. Use for every line total. */
export function lineTotalCents(priceCents: number, quantity: number): number {
  return Math.round(priceCents * quantity);
}
