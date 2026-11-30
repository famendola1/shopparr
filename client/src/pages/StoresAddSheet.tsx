import { useRef, useState } from 'react';
import { normalizeName } from '../../../shared/types.js';
import type { StoreColor } from '../../../shared/types.js';
import { createStore } from '../api';
import { Button } from '../components/Button';
import { Sheet } from '../components/Sheet';
import { pickStoreColor } from '../lib/storeColor';
import { validateStoreName } from '../lib/storesForm';
import { useApp } from '../state';
import { StoresFields } from './StoresFields';

export interface StoresAddSheetProps {
  open: boolean;
  onClose: () => void;
  /** A store was created. Called with its id before the sheet closes. */
  onCreated: (storeId: number) => void;
}

/**
 * Sheet that adds a store. The page gives it a new `key` each time it opens,
 * so the name starts empty and the color starts at the one the server would
 * pick for the stores that exist at that moment.
 */
export function StoresAddSheet({ open, onClose, onCreated }: StoresAddSheetProps) {
  const { stores, mutate, toast } = useApp();
  const [name, setName] = useState('');
  const [color, setColor] = useState<StoreColor>(() => pickStoreColor(stores));
  const [nameError, setNameError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  const rejectName = (message: string) => {
    setNameError(message);
    nameRef.current?.focus();
  };

  const changeName = (next: string) => {
    setName(next);
    setNameError(null);
  };

  const submit = async () => {
    const problem = validateStoreName(name);
    if (problem) {
      rejectName(problem);
      return;
    }
    setSaving(true);
    const response = await mutate(() => createStore({ name: normalizeName(name), color }));
    setSaving(false);
    if (!response) {
      return;
    }
    // The endpoint is find-or-create: an existing store comes back untouched.
    if (!response.created) {
      rejectName(`A store named "${response.store.name}" already exists.`);
      return;
    }
    toast(`Added ${response.store.name}`, { kind: 'success' });
    onCreated(response.store.id);
    onClose();
  };

  return (
    <Sheet
      id="stores-add-sheet"
      open={open}
      onClose={onClose}
      title="Add store"
      busy={saving}
      onSubmit={() => void submit()}
      initialFocusRef={nameRef}
      footer={
        <>
          <Button id="stores-add-cancel" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button id="stores-add-save" variant="primary" type="submit" busy={saving}>
            Add store
          </Button>
        </>
      }
    >
      <StoresFields
        idPrefix="stores-add"
        name={name}
        onNameChange={changeName}
        nameError={nameError}
        nameRef={nameRef}
        color={color}
        onColorChange={setColor}
        previewName={normalizeName(name) || 'New store'}
      />
    </Sheet>
  );
}
