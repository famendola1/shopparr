/**
 * Toast queue. A tiny store outside React so any module can call `toast()`.
 * `components/Toaster.tsx` renders it and owns the dismiss timers.
 */

export type ToastKind = 'info' | 'success' | 'error';

export interface ToastOptions {
  /** Defaults to `info`. */
  kind?: ToastKind;
  /** Milliseconds on screen. Defaults to 4000, or 6000 for errors. */
  duration?: number;
}

export interface ToastItem {
  id: number;
  message: string;
  kind: ToastKind;
  duration: number;
}

const MAX_VISIBLE = 3;

let items: readonly ToastItem[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function emit(next: readonly ToastItem[]): void {
  items = next;
  for (const listener of listeners) {
    listener();
  }
}

/** Shows a toast and returns its id. Repeating a visible message restarts it instead of stacking. */
export function toast(message: string, options: ToastOptions = {}): number {
  const kind = options.kind ?? 'info';
  const duration = options.duration ?? (kind === 'error' ? 6000 : 4000);
  const item: ToastItem = { id: nextId++, message, kind, duration };
  const rest = items.filter((other) => other.message !== message || other.kind !== kind);
  emit([...rest, item].slice(-MAX_VISIBLE));
  return item.id;
}

export function dismissToast(id: number): void {
  if (items.some((item) => item.id === id)) {
    emit(items.filter((item) => item.id !== id));
  }
}

export function getToasts(): readonly ToastItem[] {
  return items;
}

export function subscribeToasts(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
