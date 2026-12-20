import { useGetPortalOverview } from '../../api/generated';
import { buildOverview, type Overview } from './overviewModel';

/** Сводка по всем магазинам, разложенная на дела и сообщения; пока не пришла — undefined. */
export function useAllShops(enabled = true): Overview | undefined {
  const query = useGetPortalOverview({ query: { enabled } });
  if (query.data?.status !== 200) return undefined;
  return buildOverview(query.data.data, localToday());
}

/** Что нового у магазина так же, как на «Всех магазинах»: дела (с платежами к сроку) и сообщения. */
export type ShopSplit = { tasks: number; messages: number };

/**
 * Разбивка нового по магазинам: «4 дела и 5 сообщений» — те же числа, что во вкладках «Дела» и
 * «Сообщения» (решение владельца 2026-12-19). Пока сводка не пришла — undefined.
 */
export function useShopSplit(enabled = true): (supplierId: string) => ShopSplit | undefined {
  // Сводка тяжёлая (долг по каждому магазину): окно выбора магазина спрашивает её только открытым.
  const overview = useAllShops(enabled);
  return (supplierId) => overview && {
    tasks: overview.open.filter((task) => task.supplierId === supplierId).length,
    messages: overview.messages.find((row) => row.supplierId === supplierId)?.items.length ?? 0,
  };
}

export function localToday(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

