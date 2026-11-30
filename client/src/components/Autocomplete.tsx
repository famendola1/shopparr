import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import { cx } from '../lib/cx';
import { PopupContainerContext } from './popupContext';

export interface AutocompleteProps<T> {
  /** `id` of the input. The list is `<id>-listbox`, each row `<id>-option-<key>`. */
  id: string;
  /** Text in the input (controlled). */
  value: string;
  onValueChange: (text: string) => void;
  /** Rows to offer, already filtered and ordered by the caller. */
  options: readonly T[];
  /** Stable key for a row. */
  getOptionKey: (option: T) => string | number;
  /** What a row looks like. `active` is true for the highlighted row. */
  renderOption: (option: T, state: { active: boolean }) => ReactNode;
  /** A row was chosen with Enter, a click or a tap. The dropdown closes. */
  onSelect: (option: T) => void;
  /** Enter was pressed with no row highlighted. Receives the current text. */
  onSubmit?: (text: string) => void;
  placeholder?: string;
  /** Accessible name when there is no visible `<label htmlFor={id}>`. */
  ariaLabel?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  /** The text cannot be edited, but the field keeps focus (use while saving). */
  readOnly?: boolean;
  /** Highlight the first row whenever the rows change, so Enter picks it. Default false. */
  autoHighlight?: boolean;
  /** Open the dropdown on focus, before anything is typed. Default true. */
  openOnFocus?: boolean;
  /** Content before the text, inside the box (an icon or a dot). */
  leading?: ReactNode;
  /** Content after the text, inside the box (a spinner, a button). */
  trailing?: ReactNode;
  /** Shown in the dropdown when it is open and there are no rows. Omit to hide the dropdown instead. */
  emptyMessage?: ReactNode;
  /** Red border. */
  invalid?: boolean;
  maxLength?: number;
  enterKeyHint?: 'enter' | 'done' | 'go' | 'next' | 'search' | 'send';
  /** Ref to the `<input>`, for example to focus it again after an add. */
  inputRef?: Ref<HTMLInputElement>;
  /**
   * Element that sets the dropdown's left edge and width. Defaults to the
   * input box. Pass a wider parent when rows need more room than the input has.
   */
  popupWidthRef?: RefObject<HTMLElement | null>;
  onFocus?: (event: FocusEvent<HTMLInputElement>) => void;
  onBlur?: (event: FocusEvent<HTMLInputElement>) => void;
  /** Extra class on the box. */
  className?: string;
}

const GAP = 6;
const MARGIN = 8;
/** Seven 46 px rows plus padding fit without scrolling. */
const MAX_HEIGHT = 336;
const ROW_HEIGHT = 46;
const LIST_PADDING = 12;

interface PopupPosition {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  above: boolean;
}

function measure(anchor: HTMLElement, rows: number, widthAnchor: HTMLElement): PopupPosition {
  const rect = anchor.getBoundingClientRect();
  const widthRect = widthAnchor.getBoundingClientRect();
  const viewport = window.visualViewport;
  const viewTop = viewport ? viewport.offsetTop : 0;
  const viewHeight = viewport ? viewport.height : window.innerHeight;
  const viewWidth = document.documentElement.clientWidth;
  const below = viewTop + viewHeight - rect.bottom - GAP - MARGIN;
  const above = rect.top - viewTop - GAP - MARGIN;
  // Open below when the whole list fits there. Otherwise use the roomier side,
  // so a list near the bottom of a sheet opens upward instead of covering the
  // footer with a cramped, half-cut list.
  const wanted = Math.min(MAX_HEIGHT, Math.max(1, rows) * ROW_HEIGHT + LIST_PADDING);
  const placeAbove = below < wanted && above > below;
  const width = Math.min(Math.max(widthRect.width, 232), viewWidth - MARGIN * 2);
  const left = Math.max(MARGIN, Math.min(widthRect.left, viewWidth - width - MARGIN));
  return {
    top: placeAbove ? rect.top - GAP : rect.bottom + GAP,
    left,
    width,
    maxHeight: Math.max(96, Math.min(MAX_HEIGHT, placeAbove ? above : below)),
    above: placeAbove,
  };
}

function samePosition(a: PopupPosition | null, b: PopupPosition): boolean {
  return (
    a !== null &&
    a.top === b.top &&
    a.left === b.left &&
    a.width === b.width &&
    a.maxHeight === b.maxHeight &&
    a.above === b.above
  );
}

/**
 * Text input with a dropdown of suggestions (an ARIA combobox). Free text is
 * always allowed. Arrow keys move the highlight, Enter picks the highlighted
 * row or submits the text, Escape closes the dropdown.
 *
 * The dropdown is positioned over the page, so it is never clipped by a card
 * or by a `Sheet`'s scroll area, and it flips above the input when there is
 * no room below (for example over the on-screen keyboard).
 */
export function Autocomplete<T>({
  id,
  value,
  onValueChange,
  options,
  getOptionKey,
  renderOption,
  onSelect,
  onSubmit,
  placeholder,
  ariaLabel,
  autoFocus,
  disabled,
  readOnly,
  autoHighlight = false,
  openOnFocus = true,
  leading,
  trailing,
  emptyMessage,
  invalid,
  maxLength,
  enterKeyHint,
  inputRef,
  popupWidthRef,
  onFocus,
  onBlur,
  className,
}: AutocompleteProps<T>) {
  const anchorRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const container = useContext(PopupContainerContext);

  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(autoHighlight ? 0 : -1);
  const [position, setPosition] = useState<PopupPosition | null>(null);

  // Reset the highlight when the set of rows changes, not on every render.
  const signature = options.map(getOptionKey).join('\u0001');
  const [seenSignature, setSeenSignature] = useState(signature);
  if (signature !== seenSignature) {
    setSeenSignature(signature);
    setActiveIndex(autoHighlight ? 0 : -1);
  }

  const hasRows = options.length > 0;
  const rowCount = options.length;
  const showing = open && !disabled && (hasRows || emptyMessage != null);
  const active = showing && activeIndex >= 0 && activeIndex < options.length ? activeIndex : -1;
  const listboxId = `${id}-listbox`;
  const optionId = (option: T) => `${id}-option-${getOptionKey(option)}`;

  const reposition = useCallback(() => {
    const anchor = anchorRef.current;
    if (!anchor) {
      return;
    }
    const next = measure(anchor, rowCount, popupWidthRef?.current ?? anchor);
    setPosition((prev) => (samePosition(prev, next) ? prev : next));
  }, [rowCount, popupWidthRef]);

  useLayoutEffect(() => {
    if (!showing) {
      return;
    }
    reposition();
    const viewport = window.visualViewport;
    window.addEventListener('scroll', reposition, true);
    window.addEventListener('resize', reposition);
    viewport?.addEventListener('resize', reposition);
    viewport?.addEventListener('scroll', reposition);
    return () => {
      window.removeEventListener('scroll', reposition, true);
      window.removeEventListener('resize', reposition);
      viewport?.removeEventListener('resize', reposition);
      viewport?.removeEventListener('scroll', reposition);
    };
  }, [showing, reposition]);

  useEffect(() => {
    if (active < 0) {
      return;
    }
    listRef.current
      ?.querySelector<HTMLElement>('[data-active="true"]')
      ?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const select = (option: T) => {
    setOpen(false);
    onSelect(option);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) {
      return;
    }
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        if (!hasRows) {
          return;
        }
        event.preventDefault();
        if (!showing) {
          setOpen(true);
          if (active < 0) {
            setActiveIndex(event.key === 'ArrowDown' ? 0 : options.length - 1);
          }
          return;
        }
        const step = event.key === 'ArrowDown' ? 1 : -1;
        const from = active < 0 ? (step === 1 ? -1 : 0) : active;
        setActiveIndex((from + step + options.length) % options.length);
        return;
      }
      case 'Enter':
        if (active >= 0) {
          event.preventDefault();
          select(options[active]);
        } else if (onSubmit) {
          event.preventDefault();
          setOpen(false);
          onSubmit(value);
        }
        return;
      case 'Escape':
        if (showing) {
          // Keep this Escape from also closing the sheet around us.
          event.preventDefault();
          event.stopPropagation();
          setOpen(false);
        }
        return;
      case 'Tab':
        setOpen(false);
        return;
      default:
    }
  };

  const popupStyle: CSSProperties | undefined = position
    ? {
        top: position.top,
        left: position.left,
        width: position.width,
        maxHeight: position.maxHeight,
      }
    : undefined;

  const popup =
    showing && position ? (
      <div
        ref={listRef}
        id={listboxId}
        role="listbox"
        aria-label={ariaLabel ?? placeholder ?? 'Suggestions'}
        className={cx('popup', position.above && 'is-above')}
        style={popupStyle}
        // Keep focus in the input when a row is pressed.
        onMouseDown={(event) => event.preventDefault()}
      >
        {hasRows ? (
          options.map((option, index) => {
            const isActive = index === active;
            return (
              <div
                key={getOptionKey(option)}
                id={optionId(option)}
                data-testid={optionId(option)}
                role="option"
                aria-selected={isActive}
                data-active={isActive}
                className="popup-option"
                onPointerMove={() => {
                  if (!isActive) {
                    setActiveIndex(index);
                  }
                }}
                onClick={() => select(option)}
              >
                {renderOption(option, { active: isActive })}
              </div>
            );
          })
        ) : (
          <div className="popup-empty" role="presentation">
            {emptyMessage}
          </div>
        )}
      </div>
    ) : null;

  return (
    <>
    <div
      ref={anchorRef}
      className={cx(
        'input-wrap',
        'combo',
        invalid && 'is-invalid',
        disabled && 'is-disabled',
        className,
      )}
      onMouseDown={(event) => {
        // Clicking the box padding or an icon focuses the input.
        const input = anchorRef.current?.querySelector('input');
        if (input && event.target !== input && !(event.target as Element).closest('button')) {
          event.preventDefault();
          input.focus();
        }
      }}
    >
      {leading ? <span className="input-affix">{leading}</span> : null}
      <input
        ref={inputRef}
        id={id}
        type="text"
        role="combobox"
        aria-expanded={showing}
        aria-controls={listboxId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? optionId(options[active]) : undefined}
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        autoComplete="off"
        autoCapitalize="sentences"
        autoCorrect="off"
        spellCheck={false}
        autoFocus={autoFocus}
        disabled={disabled}
        readOnly={readOnly}
        maxLength={maxLength}
        enterKeyHint={enterKeyHint}
        placeholder={placeholder}
        value={value}
        onChange={(event) => {
          onValueChange(event.target.value);
          setOpen(true);
        }}
        onKeyDown={handleKeyDown}
        onFocus={(event) => {
          if (openOnFocus) {
            setOpen(true);
          }
          onFocus?.(event);
        }}
        onClick={() => {
          if (openOnFocus) {
            setOpen(true);
          }
        }}
        onBlur={(event) => {
          setOpen(false);
          onBlur?.(event);
        }}
      />
      {trailing}
    </div>
    {popup ? createPortal(popup, container ?? document.body) : null}
    </>
  );
}
