import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { refetchStockViews, useSalePoint } from '../../supplier/pickupPoint';
import { useGetPortalBranch } from '../../api/generated';
import { cn } from '../../ui/cn';
import { MapPin } from '../../ui/icons';

/**
 * «Филиал: Шымкент» — откуда клиент видит наличие (режим магазина «Филиалы»).
 * Ведёт в профиль: там меняется город, а с ним и филиал. В городе несколько магазинов — выбор своего.
 * Магазин без филиалов — ничего.
 */
export function BranchNote({ className }: { className?: string }) {
  const { t } = useTranslation();
  const query = useGetPortalBranch({ query: { staleTime: 60_000, retry: false } });
  const branch = query.data?.status === 200 ? query.data.data : undefined;
  const name = branch?.placeName || branch?.name;
  const queryClient = useQueryClient();
  const [, choose] = useSalePoint(() => {
    void queryClient.invalidateQueries({ predicate: (q) => String(q.queryKey[0] ?? '').startsWith('/api/portal/branch') });
    refetchStockViews(queryClient);
  });
  if (!name) return null;
  const choices = branch?.choices ?? [];
  if (choices.length > 1) {
    // В городе несколько магазинов — клиент выбирает свой: наличие и цены витрины — его.
    return (
      <label className={cn('inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-ok-soft px-3 text-caption font-bold text-shop-ink', className)}>
        <MapPin aria-hidden="true" className="size-4" />
        <span className="sr-only">{t('city.salePoint')}</span>
        <select aria-label={t('city.salePoint')} value={branch?.id ?? ''} onChange={(e) => choose(e.target.value)}
          className="min-w-0 border-0 bg-transparent font-bold text-shop-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          {choices.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
    );
  }
  return (
    <Link to="/profile" title={t('city.branchHint')}
      className={cn('inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-ok-soft px-3 text-caption font-bold text-shop-ink no-underline',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent', className)}>
      <MapPin aria-hidden="true" className="size-4" />
      {t('city.branch', { name })}
    </Link>
  );
}
