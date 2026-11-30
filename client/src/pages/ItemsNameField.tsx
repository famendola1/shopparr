import { useState, type FocusEvent } from 'react';
import { NAME_MAX_LENGTH, normalizeName } from '../../../shared/types.js';
import type { CatalogItem } from '../../../shared/types.js';
import { Button } from '../components/Button';
import { TextField } from '../components/Field';
import { itemsNameError } from '../lib/itemsCatalog';
import type { ItemsSaveStatus } from '../lib/itemsDrafts';
import { itemsDismissKeyboard } from './ItemsKeyboard';

export interface ItemsNameFieldProps {
  item: CatalogItem;
  /** Typed name that is not saved yet. Undefined while the field shows the saved name. */
  draft: string | undefined;
  status: ItemsSaveStatus | undefined;
  onEdit: (text: string) => void;
  /** Go back to the saved name. */
  onDiscard: () => void;
  /** Save this valid, normalized name. */
  onSave: (name: string) => void;
}

/**
 * Renames the item. The name saves on Enter, on the Save button that appears
 * while it differs from the saved one, and when focus leaves the field.
 */
export function ItemsNameField({
  item,
  draft,
  status,
  onEdit,
  onDiscard,
  onSave,
}: ItemsNameFieldProps) {
  const [problem, setProblem] = useState<string | null>(null);
  const dirty = draft !== undefined && normalizeName(draft) !== item.name;
  const saving = status === 'saving';

  const edit = (text: string) => {
    setProblem(null);
    onEdit(text);
  };

  const save = () => {
    if (draft === undefined) {
      return;
    }
    const error = itemsNameError(draft);
    setProblem(error);
    if (error === null) {
      onSave(normalizeName(draft));
    }
  };

  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    // Focus moved to the Save button: its click saves.
    if (event.currentTarget.contains(event.relatedTarget)) {
      return;
    }
    // A failed save is not repeated just because focus moved on.
    if (draft === undefined || status === 'failed') {
      return;
    }
    if (normalizeName(draft) === '') {
      // An emptied field that is left alone goes back to the saved name.
      setProblem(null);
      onDiscard();
      return;
    }
    save();
  };

  let error: string | undefined;
  if (problem !== null) {
    error = problem;
  } else if (status === 'failed') {
    error = `Not saved. Try another name, or close to keep "${item.name}".`;
  }

  return (
    <div className="items-name" onBlur={handleBlur}>
      <TextField
        id="items-sheet-name"
        label="Name"
        value={draft ?? item.name}
        onChange={edit}
        maxLength={NAME_MAX_LENGTH}
        enterKeyHint="done"
        onEnter={() => {
          save();
          itemsDismissKeyboard();
        }}
        error={error}
        hint={
          status === 'saved' && !dirty ? (
            <span id="items-sheet-name-status" role="status">
              <strong className="items-saved-word">Saved.</strong> Entries already on your list
              keep the old name.
            </span>
          ) : undefined
        }
        trailing={
          dirty || saving ? (
            <Button
              id="items-sheet-name-save"
              size="sm"
              variant="ghost"
              busy={saving}
              onClick={save}
            >
              Save
            </Button>
          ) : undefined
        }
      />
    </div>
  );
}
