import type { Ref } from 'react';
import { NAME_MAX_LENGTH } from '../../../shared/types.js';
import type { Store, StoreColor } from '../../../shared/types.js';
import { ColorPicker } from '../components/ColorPicker';
import { Field, TextField } from '../components/Field';
import { StoreChip } from '../components/StoreChip';
import { cx } from '../lib/cx';
import { storeInitial } from '../lib/storesForm';
import { toneClass } from '../lib/tone';

export interface StoresFieldsProps {
  /** Base for ids: `<idPrefix>-name`, `<idPrefix>-color`, and `data-testid="<idPrefix>-preview"`. */
  idPrefix: string;
  name: string;
  onNameChange: (name: string) => void;
  /** Message under the name field, or null. */
  nameError: string | null;
  nameRef: Ref<HTMLInputElement>;
  color: StoreColor;
  onColorChange: (color: StoreColor) => void;
  /** Name on the preview. Pass a stand-in while the name field is empty. */
  previewName: string;
}

/** The fields a store has, shared by the add sheet and the store sheet, with a live preview. */
export function StoresFields({
  idPrefix,
  name,
  onNameChange,
  nameError,
  nameRef,
  color,
  onColorChange,
  previewName,
}: StoresFieldsProps) {
  const preview: Store = { id: 0, name: previewName, color, createdAt: '' };
  return (
    <>
      <div
        className={cx('stores-preview', toneClass(color))}
        data-testid={`${idPrefix}-preview`}
        aria-hidden="true"
      >
        <span className="tone-swatch">{storeInitial(previewName)}</span>
        <StoreChip store={preview} size="lg" />
        <span className="stores-preview-caption">Preview</span>
      </div>
      <TextField
        id={`${idPrefix}-name`}
        label="Name"
        value={name}
        onChange={onNameChange}
        error={nameError}
        placeholder="For example, Costco"
        maxLength={NAME_MAX_LENGTH}
        autoCapitalize="words"
        enterKeyHint="done"
        inputRef={nameRef}
      />
      <Field label="Color" htmlFor={`${idPrefix}-color`}>
        <ColorPicker id={`${idPrefix}-color`} value={color} onChange={onColorChange} />
      </Field>
    </>
  );
}
