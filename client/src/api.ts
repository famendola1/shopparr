import type {
  AddListEntryRequest,
  AppState,
  ClearCheckedResponse,
  CreateItemRequest,
  CreateItemResponse,
  CreateStoreRequest,
  CreateStoreResponse,
  ItemResponse,
  ListEntryResponse,
  PutItemStoreRequest,
  StateResponse,
  StoreResponse,
  UpdateItemRequest,
  UpdateListEntryRequest,
  UpdateStoreRequest,
} from '../../shared/types.js';

/**
 * Thrown by every function in this file when a request fails.
 * `message` is the server's `error` text, ready to show to the user.
 * `status` is the HTTP status, or 0 when the server could not be reached.
 */
export class ApiRequestError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
  }
}

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

/** Unique per-tab id sent on mutations so this tab ignores its own live-sync echo. */
export const CLIENT_ID: string =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `tab-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`;

/** Live-sync SSE endpoint. */
export const EVENTS_PATH = '/api/events';

function fallbackMessage(status: number): string {
  if (status >= 500) {
    return 'The server is not responding. Try again in a moment.';
  }
  return `Request failed (${status}).`;
}

/** Sends one JSON request. Prefer the typed functions below. */
export async function requestJson<T>(method: Method, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (method !== 'GET') {
    headers['X-Client-Id'] = CLIENT_ID;
  }
  const init: RequestInit = { method, headers };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }

  let res: Response;
  try {
    res = await fetch(path, init);
  } catch {
    throw new ApiRequestError(0, 'Could not reach the server. Check your connection.');
  }

  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const serverMessage =
      data !== null && typeof data === 'object' && 'error' in data ? data.error : undefined;
    throw new ApiRequestError(
      res.status,
      typeof serverMessage === 'string' && serverMessage !== ''
        ? serverMessage
        : fallbackMessage(res.status),
    );
  }
  return data as T;
}

/** The message to show for anything a request can throw. */
export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message !== '') {
    return error.message;
  }
  return 'Something went wrong. Try again.';
}

// Health and state -----------------------------------------------------------

/** `GET /api/health` */
export function getHealth(): Promise<{ ok: true }> {
  return requestJson('GET', '/api/health');
}

/** `GET /api/state` */
export function getState(): Promise<AppState> {
  return requestJson('GET', '/api/state');
}

// List entries ---------------------------------------------------------------

/** `POST /api/list`. Omit `storeId` for the item's default store, pass null for Anywhere. */
export function addListEntry(body: AddListEntryRequest): Promise<ListEntryResponse> {
  return requestJson('POST', '/api/list', body);
}

/** `PATCH /api/list/:id`. Send only the fields that changed. */
export function updateListEntry(
  id: number,
  body: UpdateListEntryRequest,
): Promise<ListEntryResponse> {
  return requestJson('PATCH', `/api/list/${id}`, body);
}

/** `DELETE /api/list/:id` */
export function deleteListEntry(id: number): Promise<StateResponse> {
  return requestJson('DELETE', `/api/list/${id}`);
}

/** `POST /api/list/clear-checked`. `removed` is how many entries were deleted. */
export function clearCheckedEntries(): Promise<ClearCheckedResponse> {
  return requestJson('POST', '/api/list/clear-checked');
}

// Stores ---------------------------------------------------------------------

/** `POST /api/stores`. Find-or-create: `created` is false when the name already existed. */
export function createStore(body: CreateStoreRequest): Promise<CreateStoreResponse> {
  return requestJson('POST', '/api/stores', body);
}

/** `PATCH /api/stores/:id` */
export function updateStore(id: number, body: UpdateStoreRequest): Promise<StoreResponse> {
  return requestJson('PATCH', `/api/stores/${id}`, body);
}

/** `DELETE /api/stores/:id`. Its list entries move to Anywhere. */
export function deleteStore(id: number): Promise<StateResponse> {
  return requestJson('DELETE', `/api/stores/${id}`);
}

// Catalog items --------------------------------------------------------------

/** `POST /api/items`. Find-or-create: `created` is false when the name already existed. */
export function createItem(body: CreateItemRequest): Promise<CreateItemResponse> {
  return requestJson('POST', '/api/items', body);
}

/** `PATCH /api/items/:id` */
export function updateItem(id: number, body: UpdateItemRequest): Promise<ItemResponse> {
  return requestJson('PATCH', `/api/items/${id}`, body);
}

/** `DELETE /api/items/:id`. Entries on the list stay. */
export function deleteItem(id: number): Promise<StateResponse> {
  return requestJson('DELETE', `/api/items/${id}`);
}

/**
 * `PUT /api/items/:id/stores/:storeId`. Creates the association or updates it.
 * Send `{}` to only associate, `{ priceCents }` to set or clear the price,
 * `{ isDefault: true }` to make it the default store.
 */
export function putItemStore(
  itemId: number,
  storeId: number,
  body: PutItemStoreRequest = {},
): Promise<ItemResponse> {
  return requestJson('PUT', `/api/items/${itemId}/stores/${storeId}`, body);
}

/** `DELETE /api/items/:id/stores/:storeId` */
export function deleteItemStore(itemId: number, storeId: number): Promise<ItemResponse> {
  return requestJson('DELETE', `/api/items/${itemId}/stores/${storeId}`);
}
