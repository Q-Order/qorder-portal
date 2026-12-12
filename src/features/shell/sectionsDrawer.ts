import { useSyncExternalStore } from 'react';

/**
 * «Все разделы» — выплывающей панелью справа (просьба владельца 2026-12-13), а не страницей:
 * открывают из шапки монитора и с плитки «Главной», рисует оболочка. Состояние модулем, как у корзины.
 */
let open = false;
const listeners = new Set<() => void>();

function set(next: boolean) {
  open = next;
  listeners.forEach((listener) => listener());
}

export const openSections = () => set(true);
export const closeSections = () => set(false);

export function useSectionsOpen(): boolean {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => open);
}
