import { useState, useSyncExternalStore } from 'react';
import { normalizeName } from '../../../shared/types.js';
import type { CatalogItem, ItemStoreLink, SizeUnit, StatePatch } from '../../../shared/types.js';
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
    sizes: createItemsDraftStore<number | null>(enqueue),
    units: createItemsDraftStore<SizeUnit | null>(enqueue),
  };
}

function combineStatuses(...statuses: Array<ItemsSaveStatus | undefined>): ItemsSaveStatus | undefined {
  if (statuses.includes('saving')) return 'saving';
  if (statuses.includes('failed')) return 'failed';
  if (statuses.includes('saved')) return 'saved';
  return undefined;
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
  /** Typed size that is not saved yet. Undefined while the field shows the saved size. */
  sizeDraft: (storeId: number) => number | null | undefined;
  /** Chosen unit that is not saved yet. Undefined while the field shows the saved unit. */
  unitDraft: (storeId: number) => SizeUnit | null | undefined;
  /** Combined save status for a store association's price, size, and unit fields. */
  linkStatus: (storeId: number) => ItemsSaveStatus | undefined;
  priceStatus: (storeId: number) => ItemsSaveStatus | undefined;
  sizeStatus: (storeId: number) => ItemsSaveStatus | undefined;
  editPrice: (storeId: number, cents: number | null) => void;
  editSize: (storeId: number, size: number | null) => void;
  /** `PUT /api/items/:id/stores/:storeId` with the price, unless it is the saved price. Null clears it. */
  savePrice: (link: ItemStoreLink, cents: number | null) => Promise<boolean>;
  /** `PUT /api/items/:id/stores/:storeId` with the size, unless it is the saved size. Null clears it. */
  saveSize: (link: ItemStoreLink, size: number | null) => Promise<boolean>;
  /** `PUT /api/items/:id/stores/:storeId` with the unit, unless it is the saved unit. Null clears it. */
  saveUnit: (link: ItemStoreLink, unit: SizeUnit | null) => Promise<boolean>;

  /** `PUT /api/items/:id/stores/:storeId` with an empty body. */
  addStore: (storeId: number) => Promise<boolean>;
  /** `PUT /api/items/:id/stores/:storeId` with `isDefault: true`. */
  makeDefault: (storeId: number) => Promise<boolean>;
  /** `DELETE /api/items/:id/stores/:storeId`. Any typed drafts for that store are dropped. */
  removeStore: (storeId: number) => Promise<boolean>;
  /** `DELETE /api/items/:id`. */
  deleteItem: () => Promise<boolean>;

  /**
   * Call before closing the sheet. Saves every typed name, price, size, and unit
   * that is still waiting, and drops the ones that cannot be saved: an invalid name,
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
  const sizes = useSyncExternalStore(drafts.sizes.subscribe, drafts.sizes.getSnapshot);
  const units = useSyncExternalStore(drafts.units.subscribe, drafts.units.getSnapshot);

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

  const saveSize = (link: ItemStoreLink, size: number | null) =>
    drafts.sizes.commit(link.storeId, link.sizeValue, size, (value) =>
      send(() => putItemStore(itemId, link.storeId, { sizeValue: value })),
    );

  const saveUnit = (link: ItemStoreLink, unit: SizeUnit | null) =>
    drafts.units.commit(link.storeId, link.sizeUnit, unit, (value) =>
      send(() => putItemStore(itemId, link.storeId, { sizeUnit: value })),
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
      const typedPrices = drafts.prices.getSnapshot();
      const cents = typedPrices.values.get(link.storeId);
      if (cents !== undefined) {
        if (typedPrices.statuses.get(link.storeId) === 'failed') {
          drafts.prices.discard(link.storeId);
        } else {
          saves.push(savePrice(link, cents));
        }
      }

      const typedSizes = drafts.sizes.getSnapshot();
      const size = typedSizes.values.get(link.storeId);
      if (size !== undefined) {
        if (typedSizes.statuses.get(link.storeId) === 'failed') {
          drafts.sizes.discard(link.storeId);
        } else {
          saves.push(saveSize(link, size));
        }
      }

      const typedUnits = drafts.units.getSnapshot();
      const unit = typedUnits.values.get(link.storeId);
      if (unit !== undefined) {
        if (typedUnits.statuses.get(link.storeId) === 'failed') {
          drafts.units.discard(link.storeId);
        } else {
          saves.push(saveUnit(link, unit));
        }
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
    sizeDraft: (storeId) => sizes.values.get(storeId),
    unitDraft: (storeId) => units.values.get(storeId),
    priceStatus: (storeId) => prices.statuses.get(storeId),
    sizeStatus: (storeId) => sizes.statuses.get(storeId),
    linkStatus: (storeId) =>
      combineStatuses(
        prices.statuses.get(storeId),
        sizes.statuses.get(storeId),
        units.statuses.get(storeId),
      ),
    editPrice: (storeId, cents) => drafts.prices.edit(storeId, cents),
    editSize: (storeId, size) => drafts.sizes.edit(storeId, size),
    savePrice,
    saveSize,
    saveUnit,

    addStore: (storeId) => drafts.enqueue(() => send(() => putItemStore(itemId, storeId, {}))),
    makeDefault: (storeId) =>
      drafts.enqueue(() => send(() => putItemStore(itemId, storeId, { isDefault: true }))),
    removeStore: (storeId) => {
      // Dropped now, so closing the sheet cannot save them and bring the store back.
      drafts.prices.discard(storeId);
      drafts.sizes.discard(storeId);
      drafts.units.discard(storeId);
      return drafts.enqueue(async () => {
        const removed = await send(() => deleteItemStore(itemId, storeId));
        // Any saves that were already on their way have finished by now. Forget their statuses.
        drafts.prices.discard(storeId);
        drafts.sizes.discard(storeId);
        drafts.units.discard(storeId);
        return removed;
      });
    },
    deleteItem: () => drafts.enqueue(() => send(() => deleteItem(itemId))),

    flush,
  };
}
