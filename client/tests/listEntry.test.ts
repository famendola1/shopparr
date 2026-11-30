import assert from 'node:assert/strict';
import test from 'node:test';
import type { ListEntry } from '../../shared/types.js';
import {
  buildEntryPatch,
  draftFromEntry,
  entryLineTotalCents,
  entryMetaText,
  entryNameError,
  entryNoteError,
  priceFollowsStore,
} from '../src/lib/listEntry.ts';

function entry(fields: Partial<ListEntry> = {}): ListEntry {
  return {
    id: 7,
    itemId: 3,
    name: 'Milk',
    quantity: 1,
    note: '',
    priceCents: 389,
    storeId: 2,
    checked: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...fields,
  };
}

test('entryLineTotalCents multiplies price by quantity and rounds to cents', () => {
  assert.equal(entryLineTotalCents({ priceCents: 399, quantity: 2 }), 798);
  assert.equal(entryLineTotalCents({ priceCents: 333, quantity: 1.5 }), 500);
  assert.equal(entryLineTotalCents({ priceCents: 0, quantity: 3 }), 0);
  assert.equal(entryLineTotalCents({ priceCents: null, quantity: 3 }), null);
});

test('entryMetaText shows quantity when not 1 and appends any note', () => {
  assert.equal(entryMetaText({ priceCents: 399, quantity: 2, note: '' }), '2 × $3.99');
  assert.equal(entryMetaText({ priceCents: 250, quantity: 1.5, note: '' }), '1.5 × $2.50');
  assert.equal(entryMetaText({ priceCents: null, quantity: 3, note: '' }), 'Qty 3');
  assert.equal(entryMetaText({ priceCents: 399, quantity: 1, note: '' }), null);
  assert.equal(entryMetaText({ priceCents: null, quantity: 1, note: '' }), null);
  assert.equal(entryMetaText({ priceCents: 399, quantity: 1, note: 'unsalted' }), 'unsalted');
  assert.equal(entryMetaText({ priceCents: 399, quantity: 2, note: '2 lb' }), '2 × $3.99 · 2 lb');
  assert.equal(entryMetaText({ priceCents: null, quantity: 2, note: '  organic  ' }), 'Qty 2 · organic');
});

test('entryNoteError allows empty notes and rejects notes over the limit', () => {
  assert.equal(entryNoteError(''), null);
  assert.equal(entryNoteError('2 lb, unsalted'), null);
  assert.equal(entryNoteError('x'.repeat(120)), null);
  assert.equal(entryNoteError('x'.repeat(121)), 'Note can be at most 120 characters.');
});

test('entryNameError requires a name within the length limit', () => {
  assert.equal(entryNameError('Milk'), null);
  assert.equal(entryNameError('x'.repeat(80)), null);
  assert.equal(entryNameError(`  ${'x'.repeat(80)}  `), null);
  assert.equal(entryNameError(''), 'Name is required.');
  assert.equal(entryNameError('   '), 'Name is required.');
  assert.equal(entryNameError('x'.repeat(81)), 'Name can be at most 80 characters.');
});

test('an untouched draft produces an empty patch', () => {
  assert.deepEqual(buildEntryPatch(draftFromEntry(entry())), {});
  assert.deepEqual(buildEntryPatch({ ...draftFromEntry(entry()), name: '  Milk ' }), {});
});

test('the patch holds only the fields that changed', () => {
  const draft = draftFromEntry(entry());
  assert.deepEqual(buildEntryPatch({ ...draft, name: ' Whole   milk ' }), { name: 'Whole milk' });
  assert.deepEqual(buildEntryPatch({ ...draft, quantity: 2 }), { quantity: 2 });
  assert.deepEqual(buildEntryPatch({ ...draft, note: '  2 lb  ' }), { note: '2 lb' });
  assert.deepEqual(buildEntryPatch({ ...draft, priceCents: 425 }), { priceCents: 425 });
  assert.deepEqual(buildEntryPatch({ ...draft, name: 'Oat milk', quantity: 3, priceCents: 0 }), {
    name: 'Oat milk',
    quantity: 3,
    priceCents: 0,
  });
});

test('a store change with an untouched price leaves priceCents out', () => {
  const draft = draftFromEntry(entry());
  const toStore = buildEntryPatch({ ...draft, storeId: 5 });
  assert.deepEqual(toStore, { storeId: 5 });
  assert.equal('priceCents' in toStore, false);

  const toAnywhere = buildEntryPatch({ ...draft, storeId: null });
  assert.deepEqual(toAnywhere, { storeId: null });
  assert.equal('priceCents' in toAnywhere, false);

  const unpriced = draftFromEntry(entry({ priceCents: null, storeId: null }));
  assert.deepEqual(buildEntryPatch({ ...unpriced, storeId: 2 }), { storeId: 2 });
});

test('a typed price travels with a store change', () => {
  const draft = draftFromEntry(entry());
  assert.deepEqual(buildEntryPatch({ ...draft, storeId: 5, priceCents: 500 }), {
    storeId: 5,
    priceCents: 500,
  });
});

test('a cleared price is sent as null', () => {
  const draft = draftFromEntry(entry());
  assert.deepEqual(buildEntryPatch({ ...draft, priceCents: null }), { priceCents: null });
  assert.deepEqual(buildEntryPatch({ ...draft, priceCents: null, storeId: 5 }), {
    priceCents: null,
    storeId: 5,
  });
});

test('the patch compares with the entry as it was when the sheet opened', () => {
  const draft = draftFromEntry(entry({ quantity: 2 }));
  assert.equal(draft.base.quantity, 2);
  assert.deepEqual(buildEntryPatch({ ...draft, quantity: 1 }), { quantity: 1 });
});

test('priceFollowsStore is true only for a store change with an untouched price', () => {
  const draft = draftFromEntry(entry());
  assert.equal(priceFollowsStore(draft), false);
  assert.equal(priceFollowsStore({ ...draft, storeId: 5 }), true);
  assert.equal(priceFollowsStore({ ...draft, storeId: null }), true);
  assert.equal(priceFollowsStore({ ...draft, storeId: 5, priceCents: 500 }), false);
  assert.equal(priceFollowsStore({ ...draft, priceCents: null }), false);
});
