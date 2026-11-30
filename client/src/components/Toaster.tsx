import { useEffect, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { dismissToast, getToasts, subscribeToasts, type ToastItem } from '../toast';
import { Icon, type IconName } from './Icon';

const KIND_ICON: Record<ToastItem['kind'], IconName> = {
  info: 'info',
  success: 'check',
  error: 'alert',
};

function Toast({ item }: { item: ToastItem }) {
  useEffect(() => {
    const timer = window.setTimeout(() => dismissToast(item.id), item.duration);
    return () => window.clearTimeout(timer);
  }, [item.id, item.duration]);

  return (
    <div
      className={`toast toast-${item.kind}`}
      role={item.kind === 'error' ? 'alert' : 'status'}
      data-testid={`toast-${item.kind}`}
    >
      <span className="toast-icon" aria-hidden="true">
        <Icon name={KIND_ICON[item.kind]} size={18} strokeWidth={2.2} />
      </span>
      <p className="toast-message">{item.message}</p>
      <button
        type="button"
        id={`toast-${item.id}-dismiss`}
        className="toast-dismiss"
        aria-label="Dismiss"
        onClick={() => dismissToast(item.id)}
      >
        <Icon name="close" size={16} />
      </button>
    </div>
  );
}

/**
 * Renders the toast queue. Mounted once in `App.tsx`; pages call `useApp().toast(...)`.
 *
 * It portals to `document.body`, like `Sheet` does. `#root` is its own stacking
 * context, so a toast left inside it would sit under every open sheet.
 */
export function Toaster() {
  const items = useSyncExternalStore(subscribeToasts, getToasts);
  return createPortal(
    <div id="toaster" className="toaster" role="region" aria-label="Notifications">
      {items.map((item) => (
        <Toast key={item.id} item={item} />
      ))}
    </div>,
    document.body,
  );
}
