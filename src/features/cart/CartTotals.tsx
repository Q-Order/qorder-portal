import { positionCount } from './cartPart';
import { useTranslation } from 'react-i18next';
import type { CartDto, CartTareDto } from '../../api/generated';
import { decimal, money } from '../../shared/format';
import { quantityWithUnit } from '../../shared/units';
import { useSupplierCurrency } from '../../supplier/SupplierCurrency';
import { isPieceUnit } from '../catalog/soldBy';
import { useCountUp } from '../../ui/motion/useCountUp';

/**
 * Подпись строки «Товары» по макету «Каталог v2».
 *
 * Штуки складываются, только когда штучные все строки: «5 мешков и 3 штуки»
 * в сумме не дают «8 шт.», и такое число врало бы о заказанном. Тогда
 * считаются строки — «3 позиции».
 */
function goodsLabel(cart: CartDto, t: ReturnType<typeof useTranslation>['t']): string {
  const lines = cart.lines;
  // Оптовая строка целыми упаковками считается упаковками: «4 упаковки», а не «40 шт.».
  const packs = lines.map((line) => line.mode === 'WHOLESALE' && line.split && line.split.packs > 0 && !line.split.rest ? line.split : undefined);
  const unit = packs[0]?.packUnit;
  if (unit && packs.every((pack) => pack?.packUnit === unit)) {
    return t('cart.goodsAmount', { amount: quantityWithUnit(packs.reduce((sum, pack) => sum + pack!.packs, 0), unit) });
  }
  if (lines.length > 0 && packs.every((pack) => !pack) && lines.every((line) => isPieceUnit(line.unit))) {
    const pieces = lines.reduce((sum, line) => sum + line.quantity, 0);
    return t('cart.goodsPieces', { amount: decimal(pieces) });
  }
  return t('checkout.summary.goodsCount', { count: positionCount(lines) });
}

/**
 * Ставка для строки «в т.ч. НДС 16%»: только когда она у всех строк одна.
 * При разных ставках процент в подписи был бы неправдой о части товаров,
 * и строка остаётся без него — сумма всё равно верная, сервер сложил её
 * по ставкам.
 */
function commonVatRate(cart: CartDto): number | undefined {
  const rates = new Set(cart.lines.map((line) => line.vatRate ?? null));
  if (rates.size !== 1) return undefined;
  const [rate] = rates;
  return rate ?? undefined;
}

/** «Товары, 5 шт.» — сумма строк до скидки на заявку. */
export function GoodsLine({ cart, className }: { cart: CartDto; className?: string }) {
  const { t } = useTranslation();
  const currency = useSupplierCurrency();
  // Сумма досчитывается до новой — видно, что позиция легла в заявку.
  const goods = useCountUp(cart.goodsTotal ?? cart.total);
  const row = className ?? 'flex justify-between gap-2 text-body text-ink-muted';
  const saved = cart.saleSavings ?? 0;
  return (
    <>
      {/* Своя цена или распродажа: сколько вышло бы без них — иначе «Ваша выгода» взята ниоткуда. */}
      {saved > 0 ? (
        <div className={row} data-testid="cart-regular">
          <span>{t('cart.regularTotal')}</span>
          <span className="tabular-nums">{money((cart.goodsTotal ?? cart.total) + saved, currency)}</span>
        </div>
      ) : null}
      <div className={row} data-testid="cart-goods">
        <span>{goodsLabel(cart, t)}</span>
        <span data-testid="goods-total" className="tabular-nums text-ink">
          {money(goods, currency)}
        </span>
      </div>
    </>
  );
}

/** Есть ли что сказать о НДС: продавец указал его в настройках, и сервер посчитал сумму. */
export function hasVat(cart: CartDto | undefined): cart is CartDto & { vatAmount: number } {
  return Boolean(cart?.vatPayer) && cart?.vatAmount != null;
}

/**
 * НДС товаров, как его напишет счёт: «в т.ч. НДС 16%», когда продавец
 * считает налог в цене (`vatIncluded`), и «НДС 16%», когда он прибавлен сверху. Сумму считает сервер: округление и раскладка скидки по ставкам
 * должны совпасть со счётом до тиына, а второй расчёт в браузере однажды
 * разошёлся бы с ним. Нет суммы — нет и строки: «НДС 0 тенге» читалось бы
 * как нулевая ставка, а не как «поставщик ставку не ведёт».
 *
 * Продавец не плательщик НДС — о налоге ни слова (решение владельца 2026-12-15).
 */
export function VatLine({ cart }: { cart: CartDto }) {
  const { t } = useTranslation();
  const currency = useSupplierCurrency();
  if (!hasVat(cart)) return null;
  const rate = commonVatRate(cart);
  return (
    <div className="flex justify-between gap-2 text-body text-ink-muted" data-testid="cart-vat">
      <span>
        {cart.vatIncluded
          ? rate === undefined ? t('cart.vatInsideAny') : t('cart.vatInside', { rate: decimal(rate) })
          : rate === undefined ? t('cart.vat') : t('cart.vatRate', { rate: decimal(rate) })}
      </span>
      <span className="tabular-nums text-ink">{money(cart.vatAmount, currency)}</span>
    </div>
  );
}

/** Залог за возвратную тару: в сумму товаров не входит, но платится вместе с ней. */
export function depositOf(cart: CartDto | undefined): number {
  return (cart?.lines ?? []).reduce((sum, line) => (line.tares ?? []).reduce((all, tare) => all + tare.amount, sum), 0);
}

/**
 * «Залог за тару · Кег 30 л × 2 — 30 000» и чем он кончится: залог вернут, когда тару сдадут.
 * Постоянному клиенту продавца залога нет — строка напоминает только, что тару надо вернуть.
 */
export function DepositLine({ cart }: { cart: CartDto }) {
  return <TareDeposit tares={cart.lines.flatMap((line) => line.tares ?? [])} />;
}

/** То же по готовому списку тары — для отправленной заявки. */
export function TareDeposit({ tares: all }: { tares: CartTareDto[] }) {
  const { t } = useTranslation();
  const currency = useSupplierCurrency();
  const byName = new Map<string, { qty: number; days?: number }>();
  for (const tare of all) {
    const was = byName.get(tare.name);
    byName.set(tare.name, { qty: (was?.qty ?? 0) + tare.qty, days: was?.days ?? tare.returnDays });
  }
  if (byName.size === 0) return null;
  const deposit = all.reduce((sum, tare) => sum + tare.amount, 0);
  const tares = [...byName].map(([name, { qty }]) => `${name} × ${decimal(qty)}`).join(', ');
  const days = [...byName.values()].map((tare) => tare.days).find((value) => value != null);
  return (
    <div className="flex flex-col gap-0.5" data-testid="cart-deposit">
      <div className="flex justify-between gap-2 text-body text-ink-muted">
        <span>{t(deposit > 0 ? 'cart.tare.deposit' : 'cart.tare.noDeposit', { tares })}</span>
        <span className="tabular-nums text-ink">{deposit > 0 ? money(deposit, currency) : t('cart.tare.free')}</span>
      </div>
      <p className="m-0 text-caption text-ink-muted">
        {deposit > 0
          ? days != null ? t('cart.tare.backIn', { count: days }) : t('cart.tare.back')
          : days != null ? t('cart.tare.returnIn', { count: days }) : t('cart.tare.return')}
      </p>
    </div>
  );
}
