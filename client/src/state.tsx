import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { nameKey } from '../../shared/types.js';
import type {
  AppState,
  CatalogItem,
  ListEntry,
  StateEvent,
  StatePatch,
  Store,
} from '../../shared/types.js';
import { ApiRequestError, CLIENT_ID, EVENTS_PATH, errorMessage, getState } from './api';
import { EMPTY_STATE, mergeStatePatch } from './lib/statePatch';
import { toast } from './toast';

export interface MutateOptions {
  /** Skip the error toast. The call still resolves to null on failure. */
  silent?: boolean;
  /** Show this text instead of the server's message when the call fails. */
  errorMessage?: string;
  /** Called with the thrown error when the request fails. */
  onError?: (error: unknown) => void;
}

export interface AppContextValue {
  /** Everything the server knows. Replaced, never mutated in place. */
  state: AppState;
  /** `state.stores`: sorted by name. */
  stores: Store[];
  /** `state.items`: sorted by name. */
  items: CatalogItem[];
  /** `state.entries`: oldest first. */
  entries: ListEntry[];
  /** True until the first `GET /api/state` settles. Pages never render while it is true. */
  loading: boolean;
  /** Message of a failed first load, else null. Pages never render while it is set. */
  loadError: string | null;
  /** Fetches the whole state again. Resolves to false when the request failed. */
  reload: () => Promise<boolean>;
  /** Store for an id. Undefined for null, undefined or an unknown id. */
  storeById: (id: number | null | undefined) => Store | undefined;
  /** Catalog item for an id. Undefined for null, undefined or an unknown id. */
  itemById: (id: number | null | undefined) => CatalogItem | undefined;
  /** Catalog item with this name, ignoring case and extra spaces. */
  itemByNameKey: (name: string) => CatalogItem | undefined;
  /**
   * Runs one API call. On success it merges the response's `state` patch and
   * resolves to the response. On failure it shows the server's message in an
   * error toast and resolves to null. It never throws.
   */
  mutate: <T extends { state?: StatePatch }>(
    call: () => Promise<T>,
    options?: MutateOptions,
  ) => Promise<T | null>;
  /** Shows a toast. See `toast.ts`. */
  toast: typeof toast;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(EMPTY_STATE);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadedRef = useRef(false);
  const inFlightRef = useRef<Promise<boolean> | null>(null);
  // A refetch that started before a mutation finished may carry older data
  // than the mutation's response, so it is dropped and run again.
  const mutationSeqRef = useRef(0);
  const pendingMutationsRef = useRef(0);
  const refetchWantedRef = useRef(false);
  // Answers can arrive out of order (two quick taps on one checkbox). Each
  // mutation takes a start number, and an answer older than the last one
  // merged is not merged.
  const mutationStartRef = useRef(0);
  const appliedStartRef = useRef(0);

  const reload = useCallback((): Promise<boolean> => {
    if (inFlightRef.current) {
      return inFlightRef.current;
    }
    const seq = mutationSeqRef.current;
    if (!loadedRef.current) {
      setLoading(true);
      setLoadError(null);
    }
    const run = (async () => {
      try {
        const next = await getState();
        if (seq !== mutationSeqRef.current || pendingMutationsRef.current > 0) {
          refetchWantedRef.current = true;
          return true;
        }
        loadedRef.current = true;
        setState(next);
        setLoadError(null);
        return true;
      } catch (error) {
        if (!loadedRef.current) {
          setLoadError(errorMessage(error));
        }
        return false;
      } finally {
        inFlightRef.current = null;
        setLoading(false);
      }
    })();
    inFlightRef.current = run;
    return run;
  }, []);

  const flushWantedRefetch = useCallback(() => {
    if (refetchWantedRef.current && pendingMutationsRef.current === 0) {
      refetchWantedRef.current = false;
      void reload();
    }
  }, [reload]);

  useEffect(() => {
    void reload().then(flushWantedRefetch);
  }, [reload, flushWantedRefetch]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void reload().then(flushWantedRefetch);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [reload, flushWantedRefetch]);

  // Live sync over SSE: merge changes broadcast from other tabs or phones,
  // and refetch after a dropped connection reconnects.
  useEffect(() => {
    if (typeof EventSource === 'undefined') {
      return;
    }
    const source = new EventSource(EVENTS_PATH);
    let openedOnce = false;

    const onOpen = () => {
      if (openedOnce) {
        void reload().then(flushWantedRefetch);
        window.dispatchEvent(new Event('shopparr:reconnected'));
      }
      openedOnce = true;
    };

    const onState = (raw: MessageEvent) => {
      let event: StateEvent;
      try {
        event = JSON.parse(String(raw.data)) as StateEvent;
      } catch {
        return;
      }
      if (!event || typeof event !== 'object' || !event.state) {
        return;
      }
      if (event.sourceId === CLIENT_ID) {
        return;
      }
      if (pendingMutationsRef.current > 0) {
        refetchWantedRef.current = true;
        return;
      }
      setState((prev) => mergeStatePatch(prev, event.state));
    };

    source.addEventListener('open', onOpen);
    source.addEventListener('state', onState);
    return () => {
      source.removeEventListener('open', onOpen);
      source.removeEventListener('state', onState);
      source.close();
    };
  }, [reload, flushWantedRefetch]);

  const mutate = useCallback(
    async <T extends { state?: StatePatch }>(
      call: () => Promise<T>,
      options?: MutateOptions,
    ): Promise<T | null> => {
      pendingMutationsRef.current += 1;
      const startSeq = (mutationStartRef.current += 1);
      try {
        const response = await call();
        mutationSeqRef.current += 1;
        const patch = response.state;
        if (startSeq < appliedStartRef.current) {
          // A mutation that started later has already been merged. This answer
          // holds an older copy of the collections, so skip it and resync.
          refetchWantedRef.current = true;
        } else {
          appliedStartRef.current = startSeq;
          if (patch) {
            setState((prev) => mergeStatePatch(prev, patch));
          }
        }
        return response;
      } catch (error) {
        options?.onError?.(error);
        if (!options?.silent) {
          toast(options?.errorMessage ?? errorMessage(error), { kind: 'error' });
        }
        // The row is gone on the server: this tab is stale, so resync.
        if (error instanceof ApiRequestError && error.status === 404) {
          refetchWantedRef.current = true;
        }
        return null;
      } finally {
        pendingMutationsRef.current -= 1;
        flushWantedRefetch();
      }
    },
    [flushWantedRefetch],
  );

  const storeMap = useMemo(
    () => new Map(state.stores.map((store) => [store.id, store])),
    [state.stores],
  );
  const itemMap = useMemo(
    () => new Map(state.items.map((item) => [item.id, item])),
    [state.items],
  );
  const itemNameMap = useMemo(
    () => new Map(state.items.map((item) => [nameKey(item.name), item])),
    [state.items],
  );

  const value = useMemo<AppContextValue>(
    () => ({
      state,
      stores: state.stores,
      items: state.items,
      entries: state.entries,
      loading,
      loadError,
      reload,
      storeById: (id) => (id == null ? undefined : storeMap.get(id)),
      itemById: (id) => (id == null ? undefined : itemMap.get(id)),
      itemByNameKey: (name) => itemNameMap.get(nameKey(name)),
      mutate,
      toast,
    }),
    [state, loading, loadError, reload, storeMap, itemMap, itemNameMap, mutate],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

/** App state, lookups, `mutate` and `toast`. Must be called under `AppProvider`. */
// eslint-disable-next-line react-refresh/only-export-components
export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) {
    throw new Error('useApp() must be used inside <AppProvider>.');
  }
  return value;
}
