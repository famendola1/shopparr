import { useEffect, useRef, useState } from 'react';
import { STORE_COLORS, normalizeName } from '../../../shared/types.js';
import type { StoreColor } from '../../../shared/types.js';
import { deleteStore, updateStore } from '../api';
import { Button, IconButton } from '../components/Button';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Sheet } from '../components/Sheet';
import { buildStorePatch, validateStoreName } from '../lib/storesForm';
import { describeStoreDeletion, describeStoreUsage, type StoreUsage } from '../lib/storesUsage';
import { useApp } from '../state';
import { StoresFields } from './StoresFields';

export interface StoresStoreSheetProps {
  /** Store to edit. Null while the sheet is closed. */
  storeId: number | null;
  /** What uses that store right now. */
  usage: StoreUsage;
  onClose: () => void;
}

/**
 * Sheet that renames, recolors or deletes one store. The page gives it a new
 * `key` each time it opens, so the fields start from the store as it is then.
 * Everything else it shows is read from the app state on every render.
 */
export function StoresStoreSheet({ storeId, usage, onClose }: StoresStoreSheetProps) {
  const { storeById, mutate, toast } = useApp();
  const store = storeById(storeId);
  const [name, setName] = useState(store?.name ?? '');
  const [color, setColor] = useState<StoreColor>(store?.color ?? STORE_COLORS[0]);
  const [nameError, setNameError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  // The store is gone (deleted here or on another device): nothing is left to edit.
  const storeGone = storeId !== null && !store;
  useEffect(() => {
    if (storeGone) {
      onClose();
    }
  }, [storeGone, onClose]);

  const changeName = (next: string) => {
    setName(next);
    setNameError(null);
  };

  const save = async () => {
    if (!store) {
      return;
    }
    const problem = validateStoreName(name);
    if (problem) {
      setNameError(problem);
      nameRef.current?.focus();
      return;
    }
    const patch = buildStorePatch(store, name, color);
    if (!patch) {
      onClose();
      return;
    }
    setSaving(true);
    const response = await mutate(() => updateStore(store.id, patch));
    setSaving(false);
    // A failure (for example a name another store has) is toasted by mutate. The sheet stays open.
    if (response) {
      toast(`Saved ${response.store.name}`, { kind: 'success' });
      onClose();
    }
  };

  const remove = async () => {
    if (!store) {
      return;
    }
    setDeleting(true);
    const response = await mutate(() => deleteStore(store.id));
    setDeleting(false);
    if (response) {
      setConfirming(false);
      toast(`Deleted ${store.name}`, { kind: 'success' });
      onClose();
    }
  };

  return (
    <>
      <Sheet
        id="stores-sheet"
        open={store !== undefined}
        onClose={onClose}
        title={store?.name ?? ''}
        description={<span className="num">{describeStoreUsage(usage)}</span>}
        busy={saving}
        onSubmit={() => void save()}
        headerAction={
          <IconButton
            id="stores-sheet-delete"
            icon="trash"
            label="Delete store"
            variant="danger-ghost"
            size="sm"
            disabled={saving}
            onClick={() => setConfirming(true)}
          />
        }
        footer={
          <>
            <Button id="stores-sheet-cancel" disabled={saving} onClick={onClose}>
              Cancel
            </Button>
            <Button id="stores-sheet-save" variant="primary" type="submit" busy={saving}>
              Save
            </Button>
          </>
        }
      >
        <StoresFields
          idPrefix="stores-sheet"
          name={name}
          onNameChange={changeName}
          nameError={nameError}
          nameRef={nameRef}
          color={color}
          onColorChange={setColor}
          previewName={normalizeName(name) || (store?.name ?? '')}
        />
      </Sheet>
      <ConfirmDialog
        id="stores-delete"
        open={confirming && store !== undefined}
        title={`Delete ${store?.name ?? 'store'}?`}
        message={describeStoreDeletion(usage).map((line) => (
          <p key={line.key}>
            {line.emphasis ? <strong>{line.emphasis}</strong> : null}
            {line.emphasis ? ' ' : null}
            {line.text}
          </p>
        ))}
        confirmLabel="Delete store"
        danger
        busy={deleting}
        onConfirm={() => void remove()}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
}
