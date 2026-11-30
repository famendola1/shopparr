import {
  ANYWHERE_LABEL,
  DEFAULT_QUANTITY,
  MAX_PRICE_CENTS,
  MAX_QUANTITY,
  MAX_SIZE_VALUE,
  NAME_MAX_LENGTH,
  NOTE_MAX_LENGTH,
  SIZE_UNITS,
  STORE_COLORS,
  isSizeUnit,
  isStoreColor,
  nameKey,
  normalizeName,
  type SizeUnit,
  type StoreColor,
} from '../../shared/types.js';
import { HttpError } from './httpHelpers.js';

/** Request bodies after validation. `undefined` always means "field not sent". */
export interface AddEntryInput {
  name: string;
  storeId: number | null | undefined;
  quantity: number;
  note: string;
}

export interface UpdateEntryInput {
  name?: string;
  quantity?: number;
  note?: string;
  priceCents?: number | null;
  storeId?: number | null;
  checked?: boolean;
}

export interface CreateStoreInput {
  name: string;
  color?: StoreColor;
}

export interface UpdateStoreInput {
  name?: string;
  color?: StoreColor;
}

export interface UpdateItemInput {
  name?: string;
}

export interface PutItemStoreInput {
  priceCents?: number | null;
  sizeValue?: number | null;
  sizeUnit?: SizeUnit | null;
  isDefault?: true;
}

type Body = Record<string, unknown>;

function badRequest(message: string): never {
  throw new HttpError(400, message);
}

/**
 * Parses a path id. Anything that is not a positive integer cannot name a row,
 * so it is reported as 404 with the same message as a missing row.
 */
export function parseIdParam(raw: string | undefined, notFoundMessage: string): number {
  if (!raw || !/^[1-9]\d{0,15}$/.test(raw)) {
    throw new HttpError(404, notFoundMessage);
  }
  const id = Number(raw);
  if (!Number.isSafeInteger(id)) {
    throw new HttpError(404, notFoundMessage);
  }
  return id;
}

function requireObject(body: unknown): Body {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    badRequest('The request body must be a JSON object.');
  }
  return body as Body;
}

function has(body: Body, key: string): boolean {
  return Object.hasOwn(body, key) && body[key] !== undefined;
}

/** PATCH bodies must carry at least one field the endpoint understands. */
function requireAnyField(body: Body, fields: readonly string[]): void {
  if (!fields.some((field) => has(body, field))) {
    badRequest(`Nothing to update. Send at least one of: ${fields.join(', ')}.`);
  }
}

function parseName(raw: unknown, label: string): string {
  if (typeof raw !== 'string') {
    badRequest(`${label} name is required.`);
  }
  const name = normalizeName(raw);
  const length = [...name].length;
  if (length === 0) {
    badRequest(`${label} name cannot be empty.`);
  }
  if (length > NAME_MAX_LENGTH) {
    badRequest(`${label} name cannot be longer than ${NAME_MAX_LENGTH} characters.`);
  }
  return name;
}

function parseStoreName(raw: unknown): string {
  const name = parseName(raw, 'Store');
  if (nameKey(name) === nameKey(ANYWHERE_LABEL)) {
    badRequest(`"${ANYWHERE_LABEL}" is a built-in group. Pick another store name.`);
  }
  return name;
}

function parseQuantity(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    badRequest('Quantity must be a number.');
  }
  const rounded = Math.round((raw + Number.EPSILON) * 100) / 100;
  if (rounded <= 0 || rounded > MAX_QUANTITY) {
    badRequest(`Quantity must be more than 0 and at most ${MAX_QUANTITY}.`);
  }
  return rounded;
}

function parsePriceCents(raw: unknown): number | null {
  if (raw === null) return null;
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0 || raw > MAX_PRICE_CENTS) {
    badRequest(`Price must be a whole number of cents from 0 to ${MAX_PRICE_CENTS}, or null.`);
  }
  return raw;
}

/** A store reference in a body. Whether the store exists is checked later (404). */
function parseStoreIdField(raw: unknown): number | null {
  if (raw === null) return null;
  if (typeof raw !== 'number' || !Number.isSafeInteger(raw) || raw <= 0) {
    badRequest('storeId must be a store id or null.');
  }
  return raw;
}

function parseColor(raw: unknown): StoreColor {
  if (!isStoreColor(raw)) {
    badRequest(`Color must be one of: ${STORE_COLORS.join(', ')}.`);
  }
  return raw;
}

function parseNote(raw: unknown): string {
  if (typeof raw !== 'string') {
    badRequest('Note must be text.');
  }
  const note = normalizeName(raw);
  if ([...note].length > NOTE_MAX_LENGTH) {
    badRequest(`Note cannot be longer than ${NOTE_MAX_LENGTH} characters.`);
  }
  return note;
}

export function parseAddEntry(raw: unknown): AddEntryInput {
  const body = requireObject(raw);
  return {
    name: parseName(body.name, 'Item'),
    storeId: has(body, 'storeId') ? parseStoreIdField(body.storeId) : undefined,
    quantity: has(body, 'quantity') ? parseQuantity(body.quantity) : DEFAULT_QUANTITY,
    note: has(body, 'note') ? parseNote(body.note) : '',
  };
}

export function parseUpdateEntry(raw: unknown): UpdateEntryInput {
  const body = requireObject(raw);
  requireAnyField(body, ['name', 'quantity', 'note', 'priceCents', 'storeId', 'checked']);
  const input: UpdateEntryInput = {};
  if (has(body, 'name')) input.name = parseName(body.name, 'Item');
  if (has(body, 'quantity')) input.quantity = parseQuantity(body.quantity);
  if (has(body, 'note')) input.note = parseNote(body.note);
  if (has(body, 'priceCents')) input.priceCents = parsePriceCents(body.priceCents);
  if (has(body, 'storeId')) input.storeId = parseStoreIdField(body.storeId);
  if (has(body, 'checked')) {
    if (typeof body.checked !== 'boolean') {
      badRequest('checked must be true or false.');
    }
    input.checked = body.checked;
  }
  return input;
}

export function parseCreateStore(raw: unknown): CreateStoreInput {
  const body = requireObject(raw);
  const input: CreateStoreInput = { name: parseStoreName(body.name) };
  if (has(body, 'color')) input.color = parseColor(body.color);
  return input;
}

export function parseUpdateStore(raw: unknown): UpdateStoreInput {
  const body = requireObject(raw);
  requireAnyField(body, ['name', 'color']);
  const input: UpdateStoreInput = {};
  if (has(body, 'name')) input.name = parseStoreName(body.name);
  if (has(body, 'color')) input.color = parseColor(body.color);
  return input;
}

export function parseCreateItem(raw: unknown): { name: string } {
  const body = requireObject(raw);
  return { name: parseName(body.name, 'Item') };
}

export function parseUpdateItem(raw: unknown): UpdateItemInput {
  const body = requireObject(raw);
  requireAnyField(body, ['name']);
  return { name: parseName(body.name, 'Item') };
}

function parseSizeValue(raw: unknown): number | null {
  if (raw === null) return null;
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    badRequest('Size must be a number or null.');
  }
  const rounded = Math.round((raw + Number.EPSILON) * 1000) / 1000;
  if (rounded <= 0 || rounded > MAX_SIZE_VALUE) {
    badRequest(`Size must be more than 0 and at most ${MAX_SIZE_VALUE}.`);
  }
  return rounded;
}

function parseSizeUnit(raw: unknown): SizeUnit | null {
  if (raw === null) return null;
  if (!isSizeUnit(raw)) {
    badRequest(`Unit must be one of: ${SIZE_UNITS.join(', ')}.`);
  }
  return raw;
}

/** An empty body is valid here: it only makes sure the association exists. */
export function parsePutItemStore(raw: unknown): PutItemStoreInput {
  const body = requireObject(raw ?? {});
  const input: PutItemStoreInput = {};
  if (has(body, 'priceCents')) input.priceCents = parsePriceCents(body.priceCents);
  if (has(body, 'sizeValue')) input.sizeValue = parseSizeValue(body.sizeValue);
  if (has(body, 'sizeUnit')) input.sizeUnit = parseSizeUnit(body.sizeUnit);
  if (has(body, 'isDefault')) {
    if (body.isDefault !== true) {
      badRequest('isDefault can only be true. To change the default, mark another store.');
    }
    input.isDefault = true;
  }
  return input;
}
