'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

interface CacheEntry<T> {
  data: T;
  updatedAt: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();
const inflightRequests = new Map<string, Promise<unknown>>();

export interface UseDataCacheResult<T> {
  data: T | null;
  isLoading: boolean;
  isRevalidating: boolean;
  error: string | null;
  updatedAt: number | null;
  refresh: () => Promise<void>;
}

/**
 * Stale-while-revalidate client cache hook without polling, intervals, or Realtime.
 * Deduplicates concurrent in-flight requests for the same cache key.
 */
export function useDataCache<T>(
  key: string,
  fetcher: () => Promise<T>,
  enabled: boolean = true
): UseDataCacheResult<T> {
  const [state, setState] = useState<{
    key: string;
    data: T | null;
    updatedAt: number | null;
    isLoading: boolean;
    isRevalidating: boolean;
    error: string | null;
  }>(() => {
    const cached = memoryCache.get(key) as CacheEntry<T> | undefined;
    return {
      key,
      data: cached?.data ?? null,
      updatedAt: cached?.updatedAt ?? null,
      isLoading: enabled && !cached,
      isRevalidating: false,
      error: null,
    };
  });

  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  }, [fetcher]);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const execute = useCallback(
    async (isManual: boolean) => {
      if (!enabled) return;

      const existing = memoryCache.get(key) as CacheEntry<T> | undefined;
      setState((prev) => ({
        key,
        data: existing ? existing.data : prev.key === key ? prev.data : null,
        updatedAt: existing ? existing.updatedAt : prev.key === key ? prev.updatedAt : null,
        isLoading: !existing,
        isRevalidating: Boolean(existing),
        error: null,
      }));

      try {
        let promise = inflightRequests.get(key) as Promise<T> | undefined;
        if (!promise || isManual) {
          promise = fetcherRef.current();
          inflightRequests.set(key, promise);
        }

        const result = await promise;
        const now = Date.now();
        memoryCache.set(key, { data: result, updatedAt: now });

        if (mountedRef.current) {
          setState({
            key,
            data: result,
            updatedAt: now,
            isLoading: false,
            isRevalidating: false,
            error: null,
          });
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Erro ao carregar dados.';
        if (mountedRef.current) {
          setState((prev) => ({
            ...prev,
            key,
            isLoading: false,
            isRevalidating: false,
            error: message,
          }));
        }
      } finally {
        inflightRequests.delete(key);
      }
    },
    [enabled, key]
  );

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const timer = Promise.resolve().then(() => {
      if (!cancelled) {
        void execute(false);
      }
    });
    void timer;
    return () => {
      cancelled = true;
    };
  }, [enabled, execute]);

  const refresh = useCallback(async () => {
    await execute(true);
  }, [execute]);

  const cachedForKey = memoryCache.get(key) as CacheEntry<T> | undefined;
  const effectiveData =
    state.key === key ? state.data : cachedForKey?.data ?? null;
  const effectiveUpdatedAt =
    state.key === key ? state.updatedAt : cachedForKey?.updatedAt ?? null;
  const effectiveLoading =
    state.key === key ? state.isLoading : enabled && !cachedForKey;

  return {
    data: effectiveData,
    isLoading: effectiveLoading,
    isRevalidating: state.key === key ? state.isRevalidating : false,
    error: state.key === key ? state.error : null,
    updatedAt: effectiveUpdatedAt,
    refresh,
  };
}
