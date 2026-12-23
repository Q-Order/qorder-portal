import { useTranslation } from 'react-i18next';
import type { CartLineDto } from '../../api/generated';
import type { Currency } from '../../shared/currency';
import { money } from '../../shared/format';
import { quantityWithUnit } from '../../shared/units';
import { kegFits, kegLine, kegName, kegRequest, stepKeg } from './kegs';
import { STEP } from './PourRows';
import { useSetCartLine } from './useCart';

/** Кеги в строке корзины: каждый вид со своим счётчиком. «−» до нуля убирает вид, последний — всю строку. */
export function KegRows({ line, currency }: { line: CartLineDto; currency: Currency | undefined }) {
  const { t } = useTranslation();
  const setLine = useSetCartLine();
  const kegs = kegLine(line) ?? [];
  const change = (packQty: number, delta: 1 | -1) => setLine.mutate({ itemId: line.itemId,
    data: kegRequest(kegs.map((keg) => (keg.packQty === packQty ? { ...keg, count: stepKeg(keg.from, keg.count, delta) } : keg)), line.mode) });
  return (
    <div data-testid="keg-rows" className="flex flex-col gap-1.5">
      {line.priceChanged ? <p className="text-caption font-medium text-unclear-ink">{t('cart.kegs.changed')}</p> : null}
      {kegs.map((keg) => {
        const name = kegName(keg.unit, quantityWithUnit(keg.packQty, line.unit));
        return (
          <div key={keg.packQty} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span className="min-w-0 flex-1 text-caption text-ink-muted">
              <b className="font-semibold text-ink">{name}</b>
              <span className="block tabular-nums">{money(keg.price * keg.count, currency)}</span>
              {/* Полных стало меньше, чем набрано: заявку не запрещаем — продавец предложит замену. */}
              {kegFits(keg.full, keg.count) ? null : (
                <span className="block font-medium text-unclear-ink">
                  {keg.full?.available ? t('cart.kegs.only', { count: keg.full.count }) : t('item.kegs.fullNone')}
                </span>
              )}
            </span>
            <span className="flex items-center gap-1.5">
              <button type="button" className={STEP} disabled={setLine.isPending} onClick={() => change(keg.packQty, -1)}
                aria-label={t('cart.kegs.less', { name })}>−</button>
              <b aria-live="polite" className="w-7 text-center text-body font-extrabold tabular-nums text-ink">{keg.count}</b>
              <button type="button" className={STEP} disabled={setLine.isPending || !kegFits(keg.full, keg.count + 1)} onClick={() => change(keg.packQty, 1)}
                aria-label={t('cart.kegs.more', { name })}>+</button>
            </span>
          </div>
        );
      })}
    </div>
  );
}
