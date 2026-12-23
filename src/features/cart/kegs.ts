import type { CartLineDto, FullKegsDto, ItemSaleTerms, PackPart, ShowcaseWholesaleDto } from '../../api/generated';
import type { SaleMode } from './ModeSwitch';
import { tierFor } from './wholesale';

/** Вид тары в карточке: кег 30 л — цена по ступеням и свой залог. */
export type Keg = { unit: string; packQty: number; tiers: ShowcaseWholesaleDto['tiers']; deposit: number; full?: FullKegsDto };

type Item = { terms?: ItemSaleTerms; wholesale?: ShowcaseWholesaleDto };

/** Товар берут целыми кегами: оптовая заявка и возвратная тара. */
export function soldByKegs(item: Item, mode?: SaleMode): boolean {
  return !!item.terms?.tare && !!item.wholesale && !item.wholesale.linePieces && (mode === 'WHOLESALE' || !item.wholesale.retail);
}

/** Все виды от маленькой к большой: в таком порядке их и сравнивают. */
export function kegsOf(item: Item): Keg[] {
  const { wholesale, terms } = item;
  if (!wholesale) return [];
  const deposit = terms?.tare?.deposit ?? 0;
  return [
    { unit: wholesale.unit, packQty: wholesale.packQty, tiers: wholesale.tiers, deposit, full: wholesale.full },
    ...(wholesale.more ?? []).map((pack) => ({ unit: pack.unit, packQty: pack.packQty, tiers: pack.tiers, deposit: pack.tareDeposit ?? deposit, full: pack.full })),
  ].filter((keg) => keg.tiers.length > 0).sort((a, b) => a.packQty - b.packQty);
}

/** Ступень вида при таком числе; не взяли — первая: её цену и показываем. */
export const kegTier = (keg: Keg, count: number) => tierFor(keg.tiers, count) ?? keg.tiers[0];

/** «+» с нуля сразу даёт наименьшее разрешённое, «−» с него — ноль. */
export function stepKeg(least: number, count: number, delta: 1 | -1): number {
  if (delta > 0) return Math.max(count + 1, least);
  return count - 1 < least ? 0 : count - 1;
}

/** Хватит ли полных на столько: продавец их не считал или числа не показывает — не мешаем. */
export const kegFits = (full: FullKegsDto | undefined, count: number) => !full || (full.available && (full.count == null || count <= full.count));

/** Строка корзины, взятая кегами, — её состав; у остальных пусто. Розничный остаток — значит, не кеги. */
export function kegLine(line: CartLineDto | undefined): { unit: string; packQty: number; count: number; price: number; from: number; full?: FullKegsDto }[] | undefined {
  const split = line?.split;
  if (!split || !line.tares?.length || split.rest > 0) return undefined;
  return [
    { unit: split.packUnit, packQty: split.packQty, count: split.packs, price: split.packPrice, from: split.packFrom, full: split.full },
    ...(split.more ?? []).map((part) => ({ unit: part.packUnit, packQty: part.packQty, count: part.packs, price: part.packPrice, from: part.packFrom, full: part.full })),
  ].filter((part) => part.count > 0).sort((a, b) => a.packQty - b.packQty);
}

/** Запрос корзине: виды и сколько; ничего не взяли — строка убирается. */
export function kegRequest(parts: PackPart[], mode?: SaleMode) {
  const packs = parts.filter((part) => part.count > 0).map(({ packQty, count }) => ({ packQty, count }));
  const quantity = packs.reduce((sum, part) => sum + part.packQty * part.count, 0);
  return packs.length > 0 ? { quantity, mode, packs } : { quantity: 0, mode };
}

/** «Кег · 30 л»: единица и вложение — так виды отличаются даже с одним названием единицы. */
export const kegName = (unit: string, amount: string) => `${unit.charAt(0).toUpperCase()}${unit.slice(1)} · ${amount}`;
