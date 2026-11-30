import { MAX_SIZE_VALUE, type SizeUnit } from '../../../shared/types.js';
import { formatCents } from './money';

const usd2 = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const usd3 = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});

/** Keeps only digits and at most one decimal point with up to 3 decimal places. */
export function sanitizeSizeInput(raw: string): string {
  let out = '';
  let seenDot = false;
  let decimals = 0;
  for (const ch of raw) {
    if (ch >= '0' && ch <= '9') {
      if (seenDot) {
        if (decimals >= 3) continue;
        decimals += 1;
      }
      out += ch;
    } else if (ch === '.' && !seenDot) {
      seenDot = true;
      out += out === '' ? '0.' : '.';
    }
  }
  return out;
}

/** Parses a typed size string into a positive number (up to 3 decimals), or null when empty/invalid. */
export function parseSizeInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === '' || trimmed === '.') {
    return null;
  }
  const value = Number(trimmed);
  if (!Number.isFinite(value)) {
    return null;
  }
  const rounded = Math.round((value + Number.EPSILON) * 1000) / 1000;
  if (rounded <= 0 || rounded > MAX_SIZE_VALUE) {
    return null;
  }
  return rounded;
}

export function sizeToInputValue(size: number | null): string {
  return size === null ? '' : String(size);
}

/**
 * Formats the automatic price per unit for a store association.
 *
 * When `priceCents` is null, returns null. When no `sizeValue` is set, the
 * price per unit is just the price of the item (`$3.99 / ea`). When `sizeValue`
 * is set, divides price by size and uses 3 decimals below $0.10 so small per-oz
 * or per-gram unit prices stay readable.
 */
export function formatUnitPrice(
  priceCents: number | null,
  sizeValue: number | null,
  sizeUnit: SizeUnit | null,
): string | null {
  if (priceCents === null) {
    return null;
  }
  if (sizeValue === null || sizeValue <= 0) {
    return `${formatCents(priceCents)} / ea`;
  }
  const perUnit = priceCents / 100 / sizeValue;
  const formatted = perUnit > 0 && perUnit < 0.1 ? usd3.format(perUnit) : usd2.format(perUnit);
  return `${formatted} / ${sizeUnit ?? 'unit'}`;
}
