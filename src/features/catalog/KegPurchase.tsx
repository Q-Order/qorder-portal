import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { ShowcaseCardDto } from '../../api/generated';
import { useAddToCart } from '../cart/ageGate';
import { lineOf } from '../cart/cartPart';
import { kegFits, kegLine, kegName, kegRequest, kegsOf, kegTier, stepKeg, type Keg } from '../cart/kegs';
import type { SaleMode } from '../cart/ModeSwitch';
import { cartOf, useCart, useSetCartLine } from '../cart/useCart';
import { money } from '../../shared/format';
import { quantityWithUnit, unitPer } from '../../shared/units';
import { useSupplierCurrency } from '../../supplier/SupplierCurrency';
import { Button } from '../../ui/Button';
import { cn } from '../../ui/cn';
import { flyToCart } from '../../ui/flyToCart';
import { Row, STEP } from './PourPurchase';
import { RestockButton } from './RestockButton';

/**
 * Кеги (макет «Кеги у клиента», вариант А, выбор владельца 2026-12-23): у каждого вида своя цена, залог и счётчик.
 * Залог виден до корзины отдельной строкой. Уже в корзине — счётчики меняют её сразу.
 */
export function KegPurchase({ item, mode, bar }: { item: ShowcaseCardDto; mode?: SaleMode; bar: string }) {
  const { t } = useTranslation();
  const currency = useSupplierCurrency();
  const cart = cartOf(useCart().data);
  const { kegs: putKegs, isPending } = useAddToCart();
  const setLine = useSetCartLine();
  const [wanted, setWanted] = useState<Record<number, number>>({});
  const kegs = kegsOf(item);
  const unit = item.wholesale!.pieceUnit;
  const inCart = lineOf(cart, item.id, mode);
  const taken = kegLine(inCart);
  const countOf = (keg: Keg) => (taken ? taken.find((part) => part.packQty === keg.packQty)?.count : wanted[keg.packQty]) ?? 0;
  const parts = kegs.map((keg) => ({ keg, packQty: keg.packQty, count: countOf(keg) }));
  const goods = parts.reduce((sum, { keg, count }) => sum + kegTier(keg, count).price * count, 0);
  const deposit = parts.reduce((sum, { keg, count }) => sum + keg.deposit * count, 0);
  const amount = kegRequest(parts).quantity;
  const soldOut = item.stock === 'OUT_OF_STOCK';
  const days = item.terms?.tare?.returnDays;
  const paid = kegs.some((keg) => keg.deposit > 0);

  function step(keg: Keg, delta: 1 | -1) {
    const count = stepKeg(keg.tiers[0].from, countOf(keg), delta);
    if (!taken) { setWanted({ ...wanted, [keg.packQty]: count }); return; }
    setLine.mutate({ itemId: item.id, data: kegRequest(parts.map((part) => (part.keg === keg ? { ...part, count } : part)), 'WHOLESALE') });
    // Убрали последнюю — выбор начинается заново, а не с того, что клали в прошлый раз.
    setWanted({});
  }

  return (
    <section aria-labelledby="kegs-title" data-testid="keg-purchase" className="flex flex-col gap-3">
      <h2 id="kegs-title" className="m-0 text-caption font-semibold text-ink">{t('item.kegs.title')}</h2>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {parts.map(({ keg, count }) => {
          const tier = kegTier(keg, count);
          const name = kegName(keg.unit, quantityWithUnit(keg.packQty, unit));
          return (
            <li key={keg.packQty} data-testid="keg" className={cn('flex flex-col gap-1.5 rounded-[var(--radius-control)] border border-solid bg-surface px-3 py-2.5',
              'transition-colors duration-200', count > 0 ? 'border-accent' : 'border-line')}>
              <div className="flex items-baseline justify-between gap-3">
                <b className="min-w-0 text-base font-semibold text-ink">{name}</b>
                <span className="flex shrink-0 items-baseline gap-1.5 tabular-nums">
                  {tier.oldPrice !== undefined ? <s className="text-caption text-ink-faint">{money(tier.oldPrice, currency)}</s> : null}
                  <b className="text-base font-semibold text-ink">{money(tier.price, currency)}</b>
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <span className="flex min-w-0 flex-1 flex-col text-caption text-ink-muted">
                  {keg.full ? (
                    <span data-testid="keg-full" className={cn('font-semibold', keg.full.available ? 'text-accent-ink' : 'text-unclear-ink')}>
                      {!keg.full.available ? t('item.kegs.fullNone') : keg.full.count == null ? t('item.kegs.fullSome')
                        : t('item.kegs.fullCount', { count: keg.full.count })}
                    </span>
                  ) : null}
                  <span>{money(Math.round(tier.price / keg.packQty), currency)} {t('catalog.priceNote.perUnit', { unit: unitPer(unit) })}</span>
                  <span>{keg.deposit > 0 ? t('item.kegs.deposit', { amount: money(keg.deposit, currency) }) : t('cart.tare.free')}</span>
                  {tier.yours ? <span className="font-semibold text-accent">{t('catalog.yourPrice')}</span> : null}
                  {keg.tiers[0].from > 1 ? <span>{t('item.kegs.least', { count: keg.tiers[0].from })}</span> : null}
                  {keg.tiers.filter((next) => next.from > Math.max(count, keg.tiers[0].from)).map((next) => (
                    <span key={next.from} className="text-accent-ink">{t('item.kegs.tier', { count: next.from, price: money(next.price, currency) })}</span>
                  ))}
                </span>
                <button type="button" className={STEP} disabled={count === 0 || setLine.isPending} onClick={() => step(keg, -1)}
                  aria-label={t('cart.kegs.less', { name })}>−</button>
                <b aria-live="polite" className="w-8 text-center text-base font-semibold tabular-nums text-ink">{count}</b>
                <button type="button" className={STEP} disabled={soldOut || setLine.isPending || !kegFits(keg.full, stepKeg(keg.tiers[0].from, count, 1))} onClick={() => step(keg, 1)}
                  aria-label={t('cart.kegs.more', { name })}>+</button>
              </div>
              {/* Весь товар кончился — кнопка одна, под карточкой; здесь — когда нет только этого объёма. */}
              {keg.full && !keg.full.available && !soldOut ? <span><RestockButton itemId={item.id} packQty={keg.packQty} /></span> : null}
            </li>
          );
        })}
      </ul>
      <p className="m-0 text-caption text-ink-muted">
        {paid ? days != null ? t('cart.tare.backIn', { count: days }) : t('cart.tare.back')
          : days != null ? t('cart.tare.returnIn', { count: days }) : t('cart.tare.return')}
      </p>
      {amount > 0 ? (
        <dl data-testid="keg-sum" className="m-0 flex flex-col gap-1 border-t border-solid border-hairline pt-3 text-caption text-ink-muted">
          <Row name={t('item.kegs.goods', { amount: quantityWithUnit(amount, unit) })} value={money(goods, currency)} />
          {deposit > 0 ? <Row name={t('item.kegs.back')} value={money(deposit, currency)} /> : null}
        </dl>
      ) : null}
      <div data-purchase-bar="" className={bar}>
        <p className="m-0 flex items-baseline justify-between gap-3 lg:flex-[1_0_auto]">
          <b className="text-body font-semibold text-ink">{t('item.pour.sum')}</b>
          <b data-testid="item-sum" className="text-title font-extrabold tabular-nums text-ink">{money(goods + deposit, currency)}</b>
        </p>
        {taken ? (
          <Link to="/checkout" className={cn('flex h-13 w-full items-center justify-center rounded-[1rem] bg-accent px-3 text-body font-bold text-on-accent lg:h-12 lg:w-auto lg:flex-[1_0_auto] lg:px-6',
            'transition-opacity duration-200 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2')}>
            {t('item.toCart')}
          </Link>
        ) : (
          <Button variant="accent" size="xl" disabled={soldOut || amount === 0 || isPending}
            className="h-13 w-full min-w-0 rounded-[1rem] px-3 text-body lg:h-12 lg:w-auto lg:flex-[1_0_auto]"
            onClick={async (event) => {
              const shot = document.querySelector('[data-testid="gallery-photo"]') ?? event.currentTarget;
              if (await putKegs(item, parts)) flyToCart(shot);
            }}>
            {t(soldOut ? 'catalog.stock.outOfStock' : 'item.add')}
          </Button>
        )}
      </div>
    </section>
  );
}
