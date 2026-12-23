import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { ShowcaseCardDto, ShowcasePourDto } from '../../api/generated';
import { useAddToCart } from '../cart/ageGate';
import { lineOf } from '../cart/cartPart';
import { addPart, containerFor, fitsOther, partsOf, volumePrice } from '../cart/pour';
import { cartOf, useCart } from '../cart/useCart';
import { decimal, money } from '../../shared/format';
import { quantityWithUnit } from '../../shared/units';
import { useSupplierCurrency } from '../../supplier/SupplierCurrency';
import { Button } from '../../ui/Button';
import { CheckCircle2 } from '../../ui/icons';
import { cn } from '../../ui/cn';
import { flyToCart } from '../../ui/flyToCart';

const OPTION = cn(
  'min-h-12 cursor-pointer rounded-[var(--radius-control)] border border-solid px-3 py-2 text-left transition-colors duration-200',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-default disabled:opacity-55',
);
const picked = (on: boolean) => (on ? 'border-accent bg-accent-soft shadow-[0_0_0_1px_var(--color-accent)]' : 'border-line bg-surface');
export const STEP = cn(
  'flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-control)] border border-solid border-line bg-surface text-xl leading-none text-accent-ink',
  'transition-all duration-200 active:scale-95 disabled:pointer-events-none disabled:opacity-40',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
);
const MAX_COUNT = 999;

/**
 * Розлив (макет «Розлив у клиента», вариант А, выбор владельца 2026-12-23): сколько налить → во что → сколько раз.
 * Сумма видна до корзины по частям — напиток и бутылки; каждый «В корзину» прибавляет налив к взятым.
 */
export function PourPurchase({ item, pour, bar }: { item: ShowcaseCardDto; pour: ShowcasePourDto; bar: string }) {
  const { t } = useTranslation();
  const currency = useSupplierCurrency();
  const cart = cartOf(useCart().data);
  const { pour: putPour, isPending } = useAddToCart();
  const [volume, setVolume] = useState(pour.volumes[0].volume);
  // Вписанный объём; пусто (null) — выбран один из готовых.
  const [typed, setTyped] = useState<string | null>(null);
  const [own, setOwn] = useState(false);
  const [count, setCount] = useState(1);

  const amount = typed === null ? volume : Number(typed.replace(',', '.'));
  const container = amount > 0 ? containerFor(pour, amount) : undefined;
  const bottled = container !== undefined && !container.containerSoldOut;
  // Бутылки нет или закончилась — остаётся своя тара, если продавец в неё наливает.
  const mine = pour.ownTare && (own || !bottled);
  const badVolume = typed !== null && typed !== '' && !fitsOther(pour, amount);
  const ready = amount > 0 && (typed === null || fitsOther(pour, amount)) && (mine || bottled);
  const drink = ready ? volumePrice(pour, amount, item.price) * count : 0;
  const tare = ready && !mine ? container!.containerPrice * count : 0;
  const taken = lineOf(cart, item.id, 'RETAIL');
  const soldOut = item.stock === 'OUT_OF_STOCK';

  async function put(shot: Element) {
    const parts = addPart(taken?.pour ? partsOf(taken.pour) : [], { volume: amount, count, containerId: mine ? undefined : container!.containerId });
    if (await putPour(item, parts)) {
      flyToCart(shot);
      setCount(1);
    }
  }

  return (
    <div className="flex flex-col gap-3" data-testid="pour-purchase">
      <section aria-labelledby="pour-volume" className="flex flex-col gap-2">
        <h2 id="pour-volume" className="m-0 text-caption font-semibold text-ink">{t('item.pour.volume')}</h2>
        <div className="grid grid-cols-3 gap-2 lg:grid-cols-4">
          {pour.volumes.map((one) => {
            const on = typed === null && one.volume === volume;
            return (
              <button key={one.containerId} type="button" aria-pressed={on} className={cn(OPTION, picked(on))}
                onClick={() => { setTyped(null); setVolume(one.volume); }}>
                <b className="block text-base font-semibold text-ink">{quantityWithUnit(one.volume, item.unit)}</b>
                <span className="text-caption tabular-nums text-ink-muted">{money(one.price, currency)}</span>
              </button>
            );
          })}
          {pour.otherVolume ? (
            <button type="button" aria-pressed={typed !== null} onClick={() => setTyped(typed ?? '')}
              className={cn(OPTION, picked(typed !== null), typed === null && 'border-dashed')}>
              <b className="block text-caption font-semibold text-accent-ink">{t('item.pour.other')}</b>
              <span className="text-caption text-ink-muted">{t('item.pour.otherNote')}</span>
            </button>
          ) : null}
        </div>
        {typed !== null ? (
          <label className="flex flex-col gap-1 text-caption text-ink-muted">
            {t('item.pour.typed', { unit: item.unit, min: decimal(pour.minVolume), step: decimal(pour.volumeStep) })}
            <input autoFocus inputMode="decimal" value={typed} aria-invalid={badVolume}
              onChange={(event) => setTyped(event.target.value.replace(/[^\d.,]/g, ''))}
              className={cn('h-12 w-full rounded-[var(--radius-control)] border border-solid bg-surface px-3 text-base font-semibold text-ink',
                'focus:outline-none focus:ring-2 focus:ring-accent/40', badVolume ? 'border-unclear' : 'border-line')} />
            {badVolume ? (
              <span role="alert" className="font-semibold text-unclear-ink">
                {t('item.pour.badVolume', { min: quantityWithUnit(pour.minVolume, item.unit), step: quantityWithUnit(pour.volumeStep, item.unit) })}
              </span>
            ) : null}
          </label>
        ) : null}
      </section>

      <section aria-labelledby="pour-tare" className="flex flex-col gap-2">
        <h2 id="pour-tare" className="m-0 text-caption font-semibold text-ink">{t('item.pour.into')}</h2>
        {container ? (
          <button type="button" aria-pressed={!mine} disabled={!bottled} onClick={() => setOwn(false)}
            className={cn(OPTION, picked(!mine && bottled), 'flex items-center gap-3')}>
            <span className="min-w-0 flex-1">
              <b className="block text-caption font-semibold text-ink">{container.containerName}</b>
              <span className="text-caption text-ink-muted">{t(bottled ? 'item.pour.bottleNote' : 'item.pour.bottleOut')}</span>
            </span>
            <b className="shrink-0 text-caption font-semibold tabular-nums text-ink">+{money(container.containerPrice, currency)}</b>
          </button>
        ) : null}
        {pour.ownTare ? (
          <button type="button" aria-pressed={mine} onClick={() => setOwn(true)} className={cn(OPTION, picked(mine), 'flex items-center gap-3')}>
            <span className="min-w-0 flex-1">
              <b className="block text-caption font-semibold text-ink">{t('cart.pour.own')}</b>
              <span className="text-caption text-ink-muted">{t('item.pour.ownNote')}</span>
            </span>
            <b className="shrink-0 text-caption font-semibold tabular-nums text-ink">{money(0, currency)}</b>
          </button>
        ) : null}
        {!container && !pour.ownTare && ready === false && amount > 0 && !badVolume ? (
          <p role="alert" className="m-0 text-caption font-semibold text-unclear-ink">{t('item.pour.noContainer')}</p>
        ) : null}
      </section>

      <div className="flex items-center gap-2.5">
        <span className="min-w-0 flex-1 text-caption">
          <b className="block font-semibold text-ink">{t('item.pour.count')}</b>
          {ready ? <span className="text-ink-muted">{t('item.pour.litres', { amount: quantityWithUnit(Math.round(amount * count * 1000) / 1000, item.unit) })}</span> : null}
        </span>
        <button type="button" className={STEP} aria-label={t('cart.less')} disabled={count <= 1} onClick={() => setCount(count - 1)}>−</button>
        <b aria-live="polite" className="w-8 text-center text-base font-semibold tabular-nums text-ink">{count}</b>
        <button type="button" className={STEP} aria-label={t('cart.more')} disabled={count >= MAX_COUNT} onClick={() => setCount(count + 1)}>+</button>
      </div>

      {ready ? (
        <dl data-testid="pour-sum" className="m-0 flex flex-col gap-1 border-t border-solid border-hairline pt-3 text-caption text-ink-muted">
          <Row name={t('item.pour.drink')} value={money(drink, currency)} />
          <Row name={mine ? t('cart.pour.own') : container!.containerName} value={money(tare, currency)} />
        </dl>
      ) : null}

      {taken?.pour ? (
        <p role="status" className="m-0 flex items-start gap-2.5 rounded-[var(--radius-control)] bg-ok-soft px-3.5 py-3 text-caption font-semibold text-ok-ink">
          <CheckCircle2 aria-hidden="true" className="size-5 shrink-0" />
          <span className="min-w-0 flex-1">{t('item.pour.taken', { list: taken.pour.map((part) =>
            `${quantityWithUnit(part.volume, item.unit)} × ${part.count} (${part.containerName ?? t('cart.pour.own')})`).join(', ') })}</span>
          <Link to="/checkout" className="qo-hit shrink-0 text-ok-ink underline">{t('item.toCart')}</Link>
        </p>
      ) : null}

      <div data-purchase-bar="" className={bar}>
        <p className="m-0 flex items-baseline justify-between gap-3 lg:flex-[1_0_auto]">
          <b className="text-body font-semibold text-ink">{t('item.pour.sum')}</b>
          <b data-testid="item-sum" className="text-title font-extrabold tabular-nums text-ink">{money(drink + tare, currency)}</b>
        </p>
        <Button variant="accent" size="xl" disabled={soldOut || !ready || isPending}
          className="h-13 w-full min-w-0 rounded-[1rem] px-3 text-body lg:h-12 lg:w-auto lg:flex-[1_0_auto]"
          onClick={(event) => void put(document.querySelector('[data-testid="gallery-photo"]') ?? event.currentTarget)}>
          {t(soldOut ? 'catalog.stock.outOfStock' : taken?.pour ? 'item.pour.addMore' : 'item.add')}
        </Button>
      </div>
    </div>
  );
}

export function Row({ name, value }: { name: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt>{name}</dt>
      <dd className="m-0 tabular-nums text-ink">{value}</dd>
    </div>
  );
}
