import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { cx } from '../lib/cx';
import { acquireModalLayer } from '../lib/modalLayers';
import { Icon } from './Icon';
import { PopupContainerContext } from './popupContext';

export interface SheetProps {
  /** Base for element ids: `<id>`, `<id>-title`, `<id>-close`, `<id>-backdrop`. */
  id: string;
  /** Keep the sheet mounted and toggle this, so it can animate out. */
  open: boolean;
  /** Called by Escape, the backdrop and the close button. Set `open` to false here. */
  onClose: () => void;
  title: ReactNode;
  /** One line under the title. */
  description?: ReactNode;
  children?: ReactNode;
  /** Buttons pinned to the bottom edge. They stay reachable above the keyboard. */
  footer?: ReactNode;
  /** While true the sheet cannot be dismissed. Set it during a request. */
  busy?: boolean;
  /** `sm` is for confirmations, `md` (default) for editors. */
  size?: 'sm' | 'md';
  /** Use `alertdialog` for confirmations. Defaults to `dialog`. */
  role?: 'dialog' | 'alertdialog';
  /**
   * Turns the sheet into a form: Enter in a text field and any
   * `type="submit"` button in the footer call this. The default submit is
   * already prevented.
   */
  onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  /** Element to focus when the sheet opens. Defaults to the sheet itself, so the keyboard stays closed on phones. */
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** Extra control in the header, left of the close button (for example a delete `IconButton`). */
  headerAction?: ReactNode;
}

const CLOSE_MS = 220;

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Bottom sheet on phones, centered dialog on wide screens.
 *
 * Render it always and drive it with `open`. While it animates out it keeps
 * showing the last content it had when open, so the children may depend on
 * state that is already cleared (`{entry && <Form entry={entry} />}`).
 */
export function Sheet(props: SheetProps) {
  const { open } = props;
  const [present, setPresent] = useState(open);
  const lastOpenProps = useRef(props);

  if (open && !present) {
    setPresent(true);
  }

  useEffect(() => {
    if (open) {
      lastOpenProps.current = props;
    }
  });

  useEffect(() => {
    if (open || !present) {
      return;
    }
    const timer = window.setTimeout(() => setPresent(false), prefersReducedMotion() ? 0 : CLOSE_MS);
    return () => window.clearTimeout(timer);
  }, [open, present]);

  if (!open && !present) {
    return null;
  }

  const shown = open ? props : lastOpenProps.current;
  return createPortal(<SheetLayer {...shown} open={open} />, document.body);
}

function SheetLayer({
  id,
  open,
  onClose,
  title,
  description,
  children,
  footer,
  busy = false,
  size = 'md',
  role = 'dialog',
  onSubmit,
  initialFocusRef,
  headerAction,
}: SheetProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  const [popupContainer, setPopupContainer] = useState<HTMLElement | null>(null);
  // Read before the sheet's own children mount and take focus.
  const [previouslyFocused] = useState<HTMLElement | null>(() =>
    document.activeElement instanceof HTMLElement ? document.activeElement : null,
  );

  const latest = useRef({ onClose, busy, open, initialFocusRef });
  useEffect(() => {
    latest.current = { onClose, busy, open, initialFocusRef };
  });

  // Scroll lock, and Escape for the topmost sheet only.
  useEffect(() => {
    return acquireModalLayer({
      onEscape: () => {
        const state = latest.current;
        if (state.open && !state.busy) {
          state.onClose();
        }
      },
    });
  }, []);

  // Move focus in on open, give it back on close.
  useEffect(() => {
    const panel = panelRef.current;
    const wanted = latest.current.initialFocusRef?.current;
    if (wanted) {
      wanted.focus({ preventScroll: true });
    } else if (panel && !panel.contains(document.activeElement)) {
      panel.focus({ preventScroll: true });
    }
    return () => {
      if (previouslyFocused && previouslyFocused.isConnected) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, [previouslyFocused]);

  // Follow the visual viewport so the sheet sits above the on-screen keyboard.
  useEffect(() => {
    const viewport = window.visualViewport;
    const root = rootRef.current;
    if (!viewport || !root) {
      return;
    }
    const sync = () => {
      root.style.setProperty('--vv-height', `${viewport.height}px`);
      root.style.setProperty('--vv-top', `${viewport.offsetTop}px`);
    };
    sync();
    viewport.addEventListener('resize', sync);
    viewport.addEventListener('scroll', sync);
    return () => {
      viewport.removeEventListener('resize', sync);
      viewport.removeEventListener('scroll', sync);
    };
  }, []);

  // If focus ends up outside the topmost sheet (a control blurred itself, or
  // the user clicked the backdrop area), the next Tab brings it back in.
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      const root = rootRef.current;
      const panel = panelRef.current;
      if (event.key !== 'Tab' || !root || !panel || root.contains(document.activeElement)) {
        return;
      }
      const roots = document.querySelectorAll('.sheet-root');
      if (roots[roots.length - 1] !== root) {
        return;
      }
      event.preventDefault();
      const first = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).find(
        (element) => element.getClientRects().length > 0,
      );
      (first ?? panel).focus();
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, []);

  const requestClose = () => {
    if (!busy && open) {
      onClose();
    }
  };

  // Keep Tab inside the sheet. Events from a sheet stacked on top of this one
  // also bubble here through React, so ignore anything outside our own DOM.
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const root = rootRef.current;
    const panel = panelRef.current;
    if (event.key !== 'Tab' || !root || !panel || !root.contains(event.target as Node)) {
      return;
    }
    const focusable = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (element) => element.getClientRects().length > 0,
    );
    if (focusable.length === 0) {
      event.preventDefault();
      panel.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === panel)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const content = (
    <>
      <div className="sheet-grabber" aria-hidden="true" />
      <header className="sheet-header">
        <div className="sheet-heading">
          <h2 id={`${id}-title`} className="sheet-title">
            {title}
          </h2>
          {description ? (
            <p id={`${id}-description`} className="sheet-description">
              {description}
            </p>
          ) : null}
        </div>
        {headerAction}
        <button
          type="button"
          id={`${id}-close`}
          className="btn btn-icon btn-sm sheet-close"
          aria-label="Close"
          title="Close"
          disabled={busy}
          onClick={requestClose}
        >
          <Icon name="close" size={18} />
        </button>
      </header>
      <div className="sheet-body">{children}</div>
      {footer ? <footer className="sheet-footer">{footer}</footer> : null}
    </>
  );

  return (
    <div
      ref={rootRef}
      id={id}
      className={cx('sheet-root', `sheet-${size}`, !open && 'is-closing')}
      role={role}
      aria-modal="true"
      aria-labelledby={`${id}-title`}
      aria-describedby={description ? `${id}-description` : undefined}
      onKeyDown={handleKeyDown}
    >
      <div className="sheet-backdrop" data-testid={`${id}-backdrop`} onClick={requestClose} />
      <PopupContainerContext.Provider value={popupContainer}>
        {onSubmit ? (
          <form
            ref={(element) => {
              panelRef.current = element;
            }}
            className={cx('sheet-panel', !footer && 'has-no-footer')}
            tabIndex={-1}
            noValidate
            onSubmit={(event) => {
              // A submit from a sheet stacked on top bubbles here through React.
              if (event.target !== event.currentTarget) {
                return;
              }
              event.preventDefault();
              if (!busy) {
                onSubmit(event);
              }
            }}
          >
            {content}
          </form>
        ) : (
          <div
            ref={(element) => {
              panelRef.current = element;
            }}
            className={cx('sheet-panel', !footer && 'has-no-footer')}
            tabIndex={-1}
          >
            {content}
          </div>
        )}
      </PopupContainerContext.Provider>
      <div ref={setPopupContainer} className="sheet-popups" />
    </div>
  );
}
