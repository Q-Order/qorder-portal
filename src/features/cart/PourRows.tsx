import { useTranslation } from 'react-i18next';
import type { CartLineDto, PourPart } from '../../api/generated';
import type { Currency } from '../../shared/currency';
import { money } from '../../shared/format';
import { quantityWithUnit } from '../../shared/units';
import { cn } from '../../ui/cn';
import { litresOf, partsOf } from './pour';
import { useSetCartLine } from './useCart';

export const STEP = cn(
  'qo-hit flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-[calc(var(--radius-control)*5/7)] border-[1.5px] border-line bg-surface text-lg leading-none text-ink',
  'transition-all duration-200 hover:border-ink active:scale-95 disabled:pointer-events-none disabled:opacity-40',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
);

/**
 * Розлив в строке корзины: каждый налив — объём, во что и сколько, а под ними бутылки со своей ценой.
 * «−» до нуля убирает налив; последний — всю строку.
 */
export function PourRows({ line, tares, currency, editable = false }: {
  line: CartLineDto;
  tares: CartLineDto[];
  currency: Currency | undefined;
  editable?: boolean;
}) {
  const { t } = useTranslation();
  const setLine = useSetCartLine();
  const pour = line.pour ?? [];

  function change(index: number, delta: number) {
    const parts: PourPart[] = partsOf(pour)
      .map((part, at) => (at === index ? { ...part, count: part.count + delta } : part))
      .filter((part) => part.count > 0);
    setLine.mutate({ itemId: line.itemId, data: parts.length > 0
      ? { quantity: litresOf(parts), mode: line.mode, pour: parts } : { quantity: 0, mode: line.mode } });
  }

  return (
    <div data-testid="pour-rows" className="flex flex-col gap-1.5">
      {line.priceChanged ? <p className="text-caption font-medium text-unclear-ink">{t('cart.pour.changed')}</p> : null}
      {pour.map((part, index) => {
        const volume = quantityWithUnit(part.volume, line.unit);
        const into = part.containerName ?? t('cart.pour.own');
        return (
          <div key={`${part.volume}:${part.containerId ?? ''}`} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span className="min-w-0 flex-1 text-caption text-ink-muted">
              <b className="font-semibold text-ink">{volume}{editable ? '' : ` × ${part.count}`}</b> · {into}
              <span className="block tabular-nums">{money(part.total, currency)}</span>
            </span>
            {editable ? (
              <span className="flex items-center gap-1.5">
                <button type="button" className={STEP} disabled={setLine.isPending} onClick={() => change(index, -1)}
                  aria-label={t('cart.pour.less', { volume, into })}>−</button>
                <b aria-live="polite" className="w-7 text-center text-body font-extrabold tabular-nums text-ink">{part.count}</b>
                <button type="button" className={STEP} disabled={setLine.isPending} onClick={() => change(index, 1)}
                  aria-label={t('cart.pour.more', { volume, into })}>+</button>
              </span>
            ) : null}
          </div>
        );
      })}
      {tares.map((tare) => (
        <p key={tare.itemId} data-testid="pour-tare" className="flex justify-between gap-3 text-caption text-ink-muted">
          <span>{tare.name} × {tare.quantity}</span>
          <span className="tabular-nums">{money(tare.total, currency)}</span>
        </p>
      ))}
    </div>
  );
}
