import { useSyncExternalStore } from 'react';
import type { QueryClient } from '@tanstack/react-query';
import { currentSupplierId } from './supplier';

/**
 * Точка самовывоза, выбранная клиентом в шапке: по её складу витрина и корзина считают
 * наличие. Хранится в браузере отдельно для каждого продавца; без хранилища (частное окно) —
 * в памяти до перезагрузки. На сервер уходит заголовком X-Pickup-Point из api/client.
 */
/** Выбор клиента, хранимый для каждого продавца отдельно: точка самовывоза, магазин. */
function choice(prefix: string) {
  const memory = new Map<string, string | null>();
  const listeners = new Set<() => void>();
  const key = () => {
    const supplier = currentSupplierId();
    return supplier ? prefix + supplier : null;
  };
  const current = (): string | null => {
    const k = key();
    if (!k) return null;
    if (memory.has(k)) return memory.get(k) ?? null;
    try {
      return window.localStorage.getItem(k);
    } catch {
      return null;
    }
  };
  const set = (id: string | null): void => {
    const k = key();
    if (!k) return;
    memory.set(k, id);
    try {
      if (id === null) window.localStorage.removeItem(k);
      else window.localStorage.setItem(k, id);
    } catch {
      // Хранилище недоступно: выбор живёт в памяти до перезагрузки.
    }
    listeners.forEach((listener) => listener());
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  const useChoice = (onChange?: () => void): [string | null, (id: string | null) => void] => {
    const value = useSyncExternalStore(subscribe, current, () => null);
    return [value, (id) => {
      if (id === current()) return;
      set(id);
      onChange?.();
    }];
  };
  return { current, set, useChoice };
}

const pickup = choice('qo.portal.pickupPoint.');
/**
 * Магазин, выбранный клиентом, когда в его городе их несколько (режим «Филиалы»): по нему витрина
 * считает наличие и цены. На сервер уходит заголовком X-Sale-Point из api/client.
 */
const salePoint = choice('qo.portal.salePoint.');

export const currentPickupPoint = pickup.current;
export const setPickupPoint = pickup.set;
export const currentSalePoint = salePoint.current;
export const setSalePoint = salePoint.set;

/** Перезапрос витрины, карточки и корзины: их наличие зависит от точки. */
export function refetchStockViews(queryClient: QueryClient) {
  void queryClient.invalidateQueries({
    predicate: (query) => /^\/api\/portal\/(catalog|cart)/.test(String(query.queryKey[0] ?? '')),
  });
}

/** Выбранная точка и её смена; {@code onChange} — после смены (перезапрос наличия). */
export function usePickupPoint(onChange?: () => void): [string | null, (id: string | null) => void] {
  return pickup.useChoice(onChange);
}

/** Выбранный магазин и его смена; {@code onChange} — после смены. */
export function useSalePoint(onChange?: () => void): [string | null, (id: string | null) => void] {
  return salePoint.useChoice(onChange);
}
