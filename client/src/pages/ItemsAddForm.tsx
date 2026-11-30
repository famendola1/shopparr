import { useRef, useState, type FormEvent } from 'react';
import { NAME_MAX_LENGTH } from '../../../shared/types.js';
import { Button } from '../components/Button';
import { TextField } from '../components/Field';
import { itemsNameError } from '../lib/itemsCatalog';

export interface ItemsAddFormProps {
  /**
   * Find or create the item with this name and open it. Resolves to false
   * when the request failed, so the typed name stays in the field.
   */
  onAdd: (name: string) => Promise<boolean>;
}

/** Adds an item to the catalog by name: one field and an Add button. */
export function ItemsAddForm({ onAdd }: ItemsAddFormProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) {
      return;
    }
    const problem = itemsNameError(name);
    setError(problem);
    if (problem !== null) {
      inputRef.current?.focus();
      return;
    }
    setBusy(true);
    const added = await onAdd(name);
    setBusy(false);
    if (added) {
      setName('');
    }
  };

  return (
    <form
      id="items-add-form"
      className="items-add"
      aria-label="Add an item"
      noValidate
      onSubmit={(event) => void submit(event)}
    >
      <TextField
        id="items-add-input"
        inputRef={inputRef}
        icon="plus"
        value={name}
        onChange={(text) => {
          setName(text);
          setError(null);
        }}
        placeholder="New item name"
        ariaLabel="New item name"
        maxLength={NAME_MAX_LENGTH}
        enterKeyHint="done"
        error={error ?? undefined}
      />
      <Button id="items-add-submit" type="submit" variant="primary" busy={busy}>
        Add
      </Button>
    </form>
  );
}
