import assert from 'node:assert/strict';
import test from 'node:test';
import {
  OFFLINE_CHECKS_KEY,
  dequeueCheck,
  enqueueCheck,
  loadQueuedChecks,
  pruneQueuedChecks,
  queuedChecksMap,
  saveQueuedChecks,
} from '../src/lib/offlineQueue.ts';

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
  };
}

test('enqueueCheck appends new entries and coalesces repeated taps on the same entry', () => {
  let q = enqueueCheck([], 1, true, 100);
  q = enqueueCheck(q, 2, false, 200);
  q = enqueueCheck(q, 1, false, 300);
  assert.deepEqual(q, [
    { entryId: 2, checked: false, queuedAt: 200 },
    { entryId: 1, checked: false, queuedAt: 300 },
  ]);
});

test('dequeueCheck removes one entry and returns the same array when absent', () => {
  const q = enqueueCheck(enqueueCheck([], 1, true, 100), 2, false, 200);
  assert.equal(dequeueCheck(q, 99), q);
  assert.deepEqual(dequeueCheck(q, 1), [{ entryId: 2, checked: false, queuedAt: 200 }]);
});

test('pruneQueuedChecks drops entries that are no longer on the list', () => {
  const q = enqueueCheck(enqueueCheck([], 1, true, 100), 2, false, 200);
  assert.equal(pruneQueuedChecks(q, new Set([1, 2, 3])), q);
  assert.deepEqual(pruneQueuedChecks(q, new Set([2])), [
    { entryId: 2, checked: false, queuedAt: 200 },
  ]);
});

test('loadQueuedChecks and saveQueuedChecks round-trip and tolerate corrupt storage', () => {
  const storage = memoryStorage();
  assert.deepEqual(loadQueuedChecks(storage), []);

  const q = enqueueCheck(enqueueCheck([], 3, true, 100), 5, false, 200);
  saveQueuedChecks(q, storage);
  assert.deepEqual(loadQueuedChecks(storage), q);
  assert.deepEqual(
    queuedChecksMap(q),
    new Map([
      [3, true],
      [5, false],
    ]),
  );

  saveQueuedChecks([], storage);
  assert.equal(storage.getItem(OFFLINE_CHECKS_KEY), null);

  storage.setItem(OFFLINE_CHECKS_KEY, 'not-json');
  assert.deepEqual(loadQueuedChecks(storage), []);

  storage.setItem(
    OFFLINE_CHECKS_KEY,
    JSON.stringify([
      { entryId: 4, checked: true, queuedAt: 10 },
      { entryId: 4, checked: false, queuedAt: 20 },
      { entryId: -1, checked: true, queuedAt: 30 },
      'garbage',
    ]),
  );
  assert.deepEqual(loadQueuedChecks(storage), [{ entryId: 4, checked: true, queuedAt: 10 }]);
});
