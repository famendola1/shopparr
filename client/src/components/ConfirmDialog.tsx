import type { ReactNode } from 'react';
import { Button } from './Button';
import { Sheet } from './Sheet';

export interface ConfirmDialogProps {
  /** Base for element ids: `<id>`, `<id>-confirm`, `<id>-cancel`. */
  id: string;
  open: boolean;
  title: string;
  /** What will happen. Plain text or a few short paragraphs. */
  message: ReactNode;
  /** Defaults to "Confirm". */
  confirmLabel?: string;
  /** Defaults to "Cancel". */
  cancelLabel?: string;
  /** Red confirm button, for deletes. */
  danger?: boolean;
  /** Spinner on the confirm button; the dialog cannot be dismissed. */
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** A small confirmation sheet. It can be opened on top of another `Sheet`. */
export function ConfirmDialog({
  id,
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Sheet
      id={id}
      open={open}
      onClose={onCancel}
      title={title}
      size="sm"
      role="alertdialog"
      busy={busy}
      footer={
        <>
          <Button id={`${id}-cancel`} variant="secondary" disabled={busy} onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button
            id={`${id}-confirm`}
            variant={danger ? 'danger' : 'primary'}
            busy={busy}
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="confirm-message">{message}</div>
    </Sheet>
  );
}
