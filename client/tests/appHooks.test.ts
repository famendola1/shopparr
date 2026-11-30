import assert from 'node:assert/strict';
import test from 'node:test';
import { NAV_ITEMS, navItemFor, resolveRoute } from '../src/hooks/useAppRouter.ts';
import {
  acquireModalLayer,
  escapeTopModalLayer,
  getModalLayerCount,
} from '../src/lib/modalLayers.ts';
import { dismissToast, getToasts, subscribeToasts, toast } from '../src/toast.ts';
import { cx } from '../src/lib/cx.ts';

test('resolveRoute maps known paths and ignores trailing slashes', () => {
  assert.equal(resolveRoute('/'), '/');
  assert.equal(resolveRoute(''), '/');
  assert.equal(resolveRoute('/items'), '/items');
  assert.equal(resolveRoute('/items/'), '/items');
  assert.equal(resolveRoute('/stores'), '/stores');
  assert.equal(resolveRoute('/stores//'), '/stores');
});

test('resolveRoute falls back to the list for unknown paths', () => {
  assert.equal(resolveRoute('/nope'), '/');
  assert.equal(resolveRoute('/items/12'), '/');
  assert.equal(resolveRoute('/Items'), '/');
  assert.equal(resolveRoute('/api/state'), '/');
});

test('NAV_ITEMS covers the three pages with unique ids', () => {
  assert.deepEqual(
    NAV_ITEMS.map((item) => item.route),
    ['/', '/items', '/stores'],
  );
  assert.equal(new Set(NAV_ITEMS.map((item) => item.navId)).size, NAV_ITEMS.length);
  for (const item of NAV_ITEMS) {
    assert.ok(item.title.startsWith('Shopparr'));
    assert.ok(item.description.length > 20);
    assert.equal(navItemFor(item.route), item);
  }
});

test('modal layers send Escape to the topmost layer only', () => {
  const log: string[] = [];
  assert.equal(escapeTopModalLayer(), false);

  const releaseSheet = acquireModalLayer({ onEscape: () => log.push('sheet') });
  const releaseConfirm = acquireModalLayer({ onEscape: () => log.push('confirm') });
  assert.equal(getModalLayerCount(), 2);

  assert.equal(escapeTopModalLayer(), true);
  assert.deepEqual(log, ['confirm']);

  releaseConfirm();
  releaseConfirm();
  assert.equal(getModalLayerCount(), 1);
  escapeTopModalLayer();
  assert.deepEqual(log, ['confirm', 'sheet']);

  releaseSheet();
  assert.equal(getModalLayerCount(), 0);
  assert.equal(escapeTopModalLayer(), false);
});

test('modal layers can be released out of order', () => {
  const log: string[] = [];
  const releaseFirst = acquireModalLayer({ onEscape: () => log.push('first') });
  const releaseSecond = acquireModalLayer({ onEscape: () => log.push('second') });
  releaseFirst();
  escapeTopModalLayer();
  assert.deepEqual(log, ['second']);
  releaseSecond();
  assert.equal(getModalLayerCount(), 0);
});

test('toast queue adds, dedupes, caps and dismisses', () => {
  for (const item of getToasts()) {
    dismissToast(item.id);
  }
  let notified = 0;
  const unsubscribe = subscribeToasts(() => {
    notified += 1;
  });

  const first = toast('Saved');
  assert.equal(getToasts().length, 1);
  assert.equal(getToasts()[0].kind, 'info');
  assert.equal(getToasts()[0].duration, 4000);

  const error = toast('Name is required.', { kind: 'error' });
  assert.equal(getToasts()[1].duration, 6000);

  const repeat = toast('Saved');
  assert.notEqual(repeat, first);
  assert.deepEqual(
    getToasts().map((item) => item.message),
    ['Name is required.', 'Saved'],
    'a repeated message moves to the end instead of stacking',
  );

  toast('One');
  toast('Two');
  assert.deepEqual(
    getToasts().map((item) => item.message),
    ['Saved', 'One', 'Two'],
    'only the newest three stay',
  );

  dismissToast(error);
  dismissToast(repeat);
  assert.deepEqual(
    getToasts().map((item) => item.message),
    ['One', 'Two'],
  );
  assert.ok(notified >= 5);

  unsubscribe();
  const before = notified;
  toast('Three');
  assert.equal(notified, before);
  for (const item of getToasts()) {
    dismissToast(item.id);
  }
});

test('cx joins truthy class names', () => {
  assert.equal(cx('a', false, null, undefined, 'b', ''), 'a b');
});
