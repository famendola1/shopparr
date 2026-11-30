import type { Request, Response } from 'express';
import type { StateEvent, StatePatch } from '../../shared/types.js';

const HEARTBEAT_MS = 25_000;

/**
 * Manages live Server-Sent Events (SSE) connections for `GET /api/events`.
 *
 * When any client mutates data, the server broadcasts the resulting
 * `StatePatch` to all connected clients so other open tabs and phones update
 * immediately.
 */
export class EventHub {
  private readonly clients = new Set<Response>();
  private heartbeat: ReturnType<typeof setInterval> | null = null;

  get clientCount(): number {
    return this.clients.size;
  }

  subscribe(req: Request, res: Response): void {
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    res.write('retry: 3000\n: connected\n\n');
    this.clients.add(res);
    this.ensureHeartbeat();

    const cleanup = () => {
      this.clients.delete(res);
      if (this.clients.size === 0) {
        this.stopHeartbeat();
      }
    };
    req.on('close', cleanup);
    res.on('error', cleanup);
  }

  broadcast(state: StatePatch, sourceId?: string): void {
    if (this.clients.size === 0) {
      return;
    }
    const payload: StateEvent = sourceId ? { state, sourceId } : { state };
    const chunk = `event: state\ndata: ${JSON.stringify(payload)}\n\n`;
    this.writeAll(chunk);
  }

  /** Ends all open streams so the HTTP server can shut down cleanly. */
  close(): void {
    this.stopHeartbeat();
    for (const res of this.clients) {
      try {
        res.end();
      } catch {
        // Ignore write errors while closing.
      }
    }
    this.clients.clear();
  }

  private writeAll(chunk: string): void {
    for (const res of this.clients) {
      if (res.writableEnded || res.destroyed) {
        this.clients.delete(res);
        continue;
      }
      try {
        res.write(chunk);
      } catch {
        this.clients.delete(res);
      }
    }
    if (this.clients.size === 0) {
      this.stopHeartbeat();
    }
  }

  private ensureHeartbeat(): void {
    if (this.heartbeat !== null) {
      return;
    }
    this.heartbeat = setInterval(() => {
      this.writeAll(': ping\n\n');
    }, HEARTBEAT_MS);
    this.heartbeat.unref();
  }

  private stopHeartbeat(): void {
    if (this.heartbeat !== null) {
      clearInterval(this.heartbeat);
      this.heartbeat = null;
    }
  }
}
