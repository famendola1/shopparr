import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { StateEvent } from '../../shared/types.js';
import { EventHub } from '../src/index.js';
import { startApp } from './helpers.js';

interface ParsedSse {
  event: string;
  data: string;
}

/** Reads SSE frames from a fetch response stream until `predicate` matches or timeout. */
async function readEvents(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  count: number,
  timeoutMs = 3000,
): Promise<ParsedSse[]> {
  const decoder = new TextDecoder();
  const found: ParsedSse[] = [];
  let buffer = '';

  const deadline = Date.now() + timeoutMs;
  while (found.length < count) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      throw new Error(`Timed out waiting for ${count} SSE event(s); got ${found.length}`);
    }
    const result = await Promise.race([
      reader.read(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('SSE read timeout')), remaining),
      ),
    ]);
    if (result.done) {
      break;
    }
    buffer += decoder.decode(result.value, { stream: true });
    let boundary = buffer.indexOf('\n\n');
    while (boundary !== -1) {
      const frame = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const lines = frame.split('\n').filter((line) => !line.startsWith(':'));
      let event = 'message';
      const dataLines: string[] = [];
      for (const line of lines) {
        if (line.startsWith('event:')) {
          event = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trim());
        }
      }
      if (dataLines.length > 0) {
        found.push({ event, data: dataLines.join('\n') });
      }
      boundary = buffer.indexOf('\n\n');
    }
  }
  return found;
}

test('GET /api/events streams state patches with sourceId to connected clients', async () => {
  const events = new EventHub();
  const app = await startApp({ events });
  const abort = new AbortController();
  try {
    const res = await fetch(`${app.base}/api/events`, { signal: abort.signal });
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type') ?? '', /^text\/event-stream/);
    assert.ok(res.body);

    const reader = res.body.getReader();
    // Read the initial retry/connected comment so the server has registered the client.
    const firstChunk = await reader.read();
    assert.equal(firstChunk.done, false);
    assert.equal(events.clientCount, 1);

    const pending = readEvents(reader, 2);

    const addRes = await fetch(`${app.base}/api/list`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client-Id': 'phone-a' },
      body: JSON.stringify({ name: 'Oat milk' }),
    });
    assert.equal(addRes.status, 201);
    const { entry } = (await addRes.json()) as { entry: { id: number } };

    const patchRes = await fetch(`${app.base}/api/list/${entry.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'X-Client-Id': 'phone-b' },
      body: JSON.stringify({ checked: true }),
    });
    assert.equal(patchRes.status, 200);

    const received = await pending;
    assert.equal(received.length, 2);
    assert.equal(received[0].event, 'state');
    const first = JSON.parse(received[0].data) as StateEvent;
    assert.equal(first.sourceId, 'phone-a');
    assert.equal(first.state.entries?.length, 1);
    assert.equal(first.state.entries?.[0].name, 'Oat milk');
    assert.equal(first.state.items?.length, 1);

    assert.equal(received[1].event, 'state');
    const second = JSON.parse(received[1].data) as StateEvent;
    assert.equal(second.sourceId, 'phone-b');
    assert.equal(second.state.entries?.[0].checked, true);

    abort.abort();
  } finally {
    await app.close();
  }
});

test('no-op find-or-create and empty clear-checked do not broadcast events', async () => {
  const events = new EventHub();
  const app = await startApp({ events });
  const abort = new AbortController();
  try {
    await app.store('Costco');

    const res = await fetch(`${app.base}/api/events`, { signal: abort.signal });
    assert.ok(res.body);
    const reader = res.body.getReader();
    await reader.read(); // initial connected comment

    // Existing store (created: false) and clear-checked with 0 checked should stay quiet.
    await app.ok('POST', '/api/stores', { name: 'costco' }, 200);
    await app.ok('POST', '/api/list/clear-checked', undefined, 200);

    // Then perform a real change and verify it is the first event received.
    const pending = readEvents(reader, 1);
    await app.store('Target');
    const [evt] = await pending;
    const payload = JSON.parse(evt.data) as StateEvent;
    assert.deepEqual(
      payload.state.stores?.map((s) => s.name),
      ['Costco', 'Target'],
    );

    abort.abort();
  } finally {
    await app.close();
  }
});

test('EventHub.close ends open streams so shutdown does not hang', async () => {
  const events = new EventHub();
  const app = await startApp({ events });
  try {
    const res = await fetch(`${app.base}/api/events`);
    assert.ok(res.body);
    const reader = res.body.getReader();
    await reader.read();
    assert.equal(events.clientCount, 1);

    events.close();
    assert.equal(events.clientCount, 0);
    const end = await reader.read();
    assert.equal(end.done, true);
  } finally {
    await app.close();
  }
});
