import { useRef, useState } from 'react';
import { DEFAULT_QUANTITY, NAME_MAX_LENGTH, NOTE_MAX_LENGTH } from '../../../shared/types.js';
import type { ListEntry } from '../../../shared/types.js';
import { deleteListEntry, updateListEntry } from '../api';
import { Button } from '../components/Button';
import { Field, TextField } from '../components/Field';
import { PriceInput } from '../components/PriceInput';
import { QuantityStepper } from '../components/QuantityStepper';
import { Sheet } from '../components/Sheet';
import { StorePicker } from '../components/StorePicker';
import {
  buildEntryPatch,
  draftFromEntry,
  entryLineTotalCents,
  entryNameError,
  entryNoteError,
  priceFollowsStore,
  type EntryDraft,
} from '../lib/listEntry';
import { formatCents } from '../lib/money';
import { useApp } from '../state';

export interface ListEntrySheetProps {
  /** The entry to edit. Null keeps the sheet closed. */
  entry: ListEntry | null;
  onClose: () => void;
  /** A save moved the entry to another store. */
  onMoved: (entry: ListEntry) => void;
}

/**
 * Editor for one list entry: name, quantity, price and store, plus removing
 * it. Save sends one `PATCH` with only the fields that changed.
 */
export function ListEntrySheet({ entry, onClose, onMoved }: ListEntrySheetProps) {
  const { mutate, toast } = useApp();
  const nameRef = useRef<HTMLInputElement>(null);
  const noteRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<EntryDraft | null>(null);
  const [seenId, setSeenId] = useState<number | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [pending, setPending] = useState<'save' | 'remove' | null>(null);

  // Start a fresh draft each time the sheet opens for an entry.
  const openId = entry?.id ?? null;
  if (openId !== seenId) {
    setSeenId(openId);
    if (entry) {
      setDraft(draftFromEntry(entry));
      setNameError(null);
      setNoteError(null);
    }
  }

  const edit = (fields: Partial<Omit<EntryDraft, 'base'>>) => {
    setDraft((current) => (current ? { ...current, ...fields } : current));
  };

  const save = async () => {
    if (!draft || pending) {
      return;
    }
    const error = entryNameError(draft.name);
    const noteErr = entryNoteError(draft.note);
    setNameError(error);
    setNoteError(noteErr);
    if (error) {
      nameRef.current?.focus();
      return;
    }
    if (noteErr) {
      noteRef.current?.focus();
      return;
    }
    const patch = buildEntryPatch(draft);
    if (Object.keys(patch).length === 0) {
      onClose();
      return;
    }
    setPending('save');
    const response = await mutate(() => updateListEntry(draft.base.id, patch));
    setPending(null);
    if (response) {
      onClose();
      if (patch.storeId !== undefined) {
        onMoved(response.entry);
      }
    }
  };

  const remove = async () => {
    if (!draft || pending) {
      return;
    }
    setPending('remove');
    const response = await mutate(() => deleteListEntry(draft.base.id));
    setPending(null);
    if (response) {
      toast(`Removed ${draft.base.name} from the list`, { kind: 'success' });
      onClose();
    }
  };

  const totalCents =
    draft && draft.quantity !== DEFAULT_QUANTITY ? entryLineTotalCents(draft) : null;

  return (
    <Sheet
      id="list-entry-sheet"
      open={entry !== null}
      onClose={onClose}
      title="Edit list entry"
      description="Edits change only this entry. Choosing a store also remembers that store for the item."
      busy={pending !== null}
      onSubmit={() => void save()}
      footer={
        <>
          <Button id="list-entry-sheet-cancel" disabled={pending !== null} onClick={onClose}>
            Cancel
          </Button>
          <Button
            id="list-entry-sheet-save"
            variant="primary"
            type="submit"
            busy={pending === 'save'}
            disabled={pending === 'remove'}
          >
            Save
          </Button>
        </>
      }
    >
      {draft ? (
        <div className="stack" key={draft.base.id}>
          <TextField
            id="list-entry-sheet-name"
            label="Name"
            inputRef={nameRef}
            value={draft.name}
            onChange={(name) => {
              edit({ name });
              setNameError(null);
            }}
            maxLength={NAME_MAX_LENGTH}
            error={nameError}
            enterKeyHint="done"
          />
          <div className="list-entry-sheet-pair">
            <Field label="Quantity" htmlFor="list-entry-sheet-quantity">
              <QuantityStepper
                id="list-entry-sheet-quantity"
                value={draft.quantity}
                onChange={(quantity) => edit({ quantity })}
              />
            </Field>
            <Field
              label="Price each"
              htmlFor="list-entry-sheet-price"
              hint={totalCents !== null ? `Total ${formatCents(totalCents)}` : undefined}
            >
              <PriceInput
                id="list-entry-sheet-price"
                value={draft.priceCents}
                onChange={(priceCents) => edit({ priceCents })}
              />
            </Field>
          </div>
          <TextField
            id="list-entry-sheet-note"
            label="Note or unit"
            inputRef={noteRef}
            value={draft.note}
            onChange={(note) => {
              edit({ note });
              setNoteError(null);
            }}
            placeholder="e.g. 2 lb, unsalted, organic"
            maxLength={NOTE_MAX_LENGTH}
            error={noteError}
            enterKeyHint="done"
          />
          <Field
            label="Store"
            htmlFor="list-entry-sheet-store"
            hint={
              priceFollowsStore(draft)
                ? 'The price follows the new store unless you set your own.'
                : undefined
            }
          >
            <StorePicker
              id="list-entry-sheet-store"
              value={draft.storeId}
              onChange={(storeId) => edit({ storeId })}
              allowAnywhere
            />
          </Field>
          <Button
            id="list-entry-sheet-remove"
            className="list-entry-sheet-remove"
            variant="danger-ghost"
            icon="trash"
            busy={pending === 'remove'}
            disabled={pending === 'save'}
            onClick={() => void remove()}
          >
            Remove from list
          </Button>
        </div>
      ) : null}
    </Sheet>
  );
}
