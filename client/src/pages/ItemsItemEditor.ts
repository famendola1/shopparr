import { useState, useSyncExternalStore } from 'react';
import { normalizeName } from '../../../shared/types.js';
import type { CatalogItem, ItemStoreLink, StatePatch } from '../../../shared/types.js';
import { deleteItem, deleteItemStore, putItemStore, updateItem } from '../api';
import { itemsNameError } from '../lib/itemsCatalog';
import {
  createItemsDraftStore,
  createItemsQueue,
  type ItemsSaveStatus,
} from '../lib/itemsDrafts';
import { useApp } from '../state';

/** The name is the only field of its draft store. */
const NAME_KEY = 0;

function createDrafts() {
  const enqueue = createItemsQueue();
  return {
    enqueue,
    names: createItemsDraftStore<string>(enqueue),
    prices: createItemsDraftStore<number | null>(enqueue),
  };
}

export interface ItemsItemEditor {
  /** Typed name that is not saved yet. Undefined while the field shows the saved name. */
  nameDraft: string | undefined;
  nameStatus: ItemsSaveStatus | undefined;
  editName: (text: string) => void;
  discardName: () => void;
  /** `PATCH /api/items/:id`, unless `name` is the saved name. Pass a valid, normalized name. */
  saveName: (item: CatalogItem, name: string) => Promise<boolean>;

  /** Typed price that is not saved yet. Undefined while the field shows the saved price. */
  priceDraft: (storeId: number) => number | null | undefined;
  priceStatus: (storeId: number) => ItemsSaveStatus | undefined;
  editPrice: (storeId: number, cents: number | null) => void;
  /** `PUT /api/items/:id/stores/:storeId` with the price, unless it is the saved price. Null clears it. */
  savePrice: (link: ItemStoreLink, cents: number | null) => Promise<boolean>;

  /** `PUT /api/items/:id/stores/:storeId` with an empty body. */
  addStore: (storeId: number) => Promise<boolean>;
  /** `PUT /api/items/:id/stores/:storeId` with `isDefault: true`. */
  makeDefault: (storeId: number) => Promise<boolean>;
  /** `DELETE /api/items/:id/stores/:storeId`. A typed price for that store is dropped. */
  removeStore: (storeId: number) => Promise<boolean>;
  /** `DELETE /api/items/:id`. */
  deleteItem: () => Promise<boolean>;

  /**
   * Call before closing the sheet. Saves every typed name and price that is
   * still waiting, and drops the ones that cannot be saved: an invalid name,
   * and values whose last save already failed (the user was told). Returns
   * null when nothing had to be sent, else a promise that is false when a
   * save failed.
   */
  flush: (item: CatalogItem) => Promise<boolean> | null;
}

/**
 * Everything the item sheet sends to the server. Fields save by themselves,
 * so each one has a draft and a save status, and all requests of one sheet
 * run one at a time: an answer can never carry older data than the one before.
 */
export function useItemsItemEditor(itemId: number): ItemsItemEditor {
  const { mutate } = useApp();
  const [drafts] = useState(createDrafts);
  const names = useSyncExternalStore(drafts.names.subscribe, drafts.names.getSnapshot);
  const prices = useSyncExternalStore(drafts.prices.subscribe, drafts.prices.getSnapshot);

  // `mutate` toasts a failure and merges the answer into the app state.
  const send = async <T extends { state?: StatePatch }>(call: () => Promise<T>) =>
    (await mutate(call)) !== null;

  const saveName = (item: CatalogItem, name: string) =>
    drafts.names.commit(NAME_KEY, item.name, name, (value) =>
      send(() => updateItem(itemId, { name: value })),
    );

  const savePrice = (link: ItemStoreLink, cents: number | null) =>
    drafts.prices.commit(link.storeId, link.priceCents, cents, (value) =>
      send(() => putItemStore(itemId, link.storeId, { priceCents: value })),
    );

  const flush = (item: CatalogItem) => {
    const saves: Promise<boolean>[] = [];
    const typedName = drafts.names.getSnapshot().values.get(NAME_KEY);
    if (typedName !== undefined) {
      const failed = drafts.names.getSnapshot().statuses.get(NAME_KEY) === 'failed';
      if (failed || itemsNameError(typedName) !== null) {
        drafts.names.discard(NAME_KEY);
      } else {
        saves.push(saveName(item, normalizeName(typedName)));
      }
    }
    for (const link of item.stores) {
      const typed = drafts.prices.getSnapshot();
      const cents = typed.values.get(link.storeId);
      if (cents === undefined) {
        continue;
      }
      if (typed.statuses.get(link.storeId) === 'failed') {
        drafts.prices.discard(link.storeId);
      } else {
        saves.push(savePrice(link, cents));
      }
    }
    if (saves.length === 0) {
      return null;
    }
    return Promise.all(saves).then((results) => results.every(Boolean));
  };

  return {
    nameDraft: names.values.get(NAME_KEY),
    nameStatus: names.statuses.get(NAME_KEY),
    editName: (text) => drafts.names.edit(NAME_KEY, text),
    discardName: () => drafts.names.discard(NAME_KEY),
    saveName,

    priceDraft: (storeId) => prices.values.get(storeId),
    priceStatus: (storeId) => prices.statuses.get(storeId),
    editPrice: (storeId, cents) => drafts.prices.edit(storeId, cents),
    savePrice,

    addStore: (storeId) => drafts.enqueue(() => send(() => putItemStore(itemId, storeId, {}))),
    makeDefault: (storeId) =>
      drafts.enqueue(() => send(() => putItemStore(itemId, storeId, { isDefault: true }))),
    removeStore: (storeId) => {
      // Dropped now, so closing the sheet cannot save it and bring the store back.
      drafts.prices.discard(storeId);
      return drafts.enqueue(async () => {
        const removed = await send(() => deleteItemStore(itemId, storeId));
        // A price save that was already on its way has finished by now. Forget its status.
        drafts.prices.discard(storeId);
        return removed;
      });
    },
    deleteItem: () => drafts.enqueue(() => send(() => deleteItem(itemId))),

    flush,
  };
}
