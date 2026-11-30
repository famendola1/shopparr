import { ANYWHERE_LABEL, NAME_MAX_LENGTH, nameKey, normalizeName } from '../../../shared/types.js';
import type { Store, StoreColor, UpdateStoreRequest } from '../../../shared/types.js';

/**
 * Checks a typed store name against the server's rules. Returns the message
 * to show under the field, or null when the name can be sent.
 */
export function validateStoreName(raw: string): string | null {
  const name = normalizeName(raw);
  // Count characters the way the server does, so an emoji is one, not two.
  const length = [...name].length;
  if (length === 0) {
    return 'Enter a name for the store.';
  }
  if (length > NAME_MAX_LENGTH) {
    return `Use ${NAME_MAX_LENGTH} characters or fewer.`;
  }
  if (nameKey(name) === nameKey(ANYWHERE_LABEL)) {
    return `"${ANYWHERE_LABEL}" is the built-in group for entries with no store. Pick another name.`;
  }
  return null;
}

/**
 * The `PATCH` body that turns `store` into the edited name and color, holding
 * only the fields that changed. Null when nothing changed, so no request is
 * needed. Extra spaces do not count as a change; a change of case does.
 */
export function buildStorePatch(
  store: Pick<Store, 'name' | 'color'>,
  name: string,
  color: StoreColor,
): UpdateStoreRequest | null {
  const patch: UpdateStoreRequest = {};
  const nextName = normalizeName(name);
  if (nextName !== store.name) {
    patch.name = nextName;
  }
  if (color !== store.color) {
    patch.color = color;
  }
  return patch.name === undefined && patch.color === undefined ? null : patch;
}

/** The letter shown inside a store's swatch: its first character, in upper case. */
export function storeInitial(name: string): string {
  const [first] = normalizeName(name);
  return first ? first.toLocaleUpperCase() : '?';
}
