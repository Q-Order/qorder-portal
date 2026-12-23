import type { CartLineDto, CartPourDto, PourPart, ShowcasePourDto } from '../../api/generated';

/** Десятые литров складываются без «0,30000000000000004». */
const round = (value: number, digits = 4) => Math.round(value * 10 ** digits) / 10 ** digits;

export function litresOf(parts: { volume: number; count: number }[]): number {
  return round(parts.reduce((sum, part) => sum + part.volume * part.count, 0));
}

/** Состав из корзины — обратно в запрос. */
export function partsOf(pour: CartPourDto[]): PourPart[] {
  return pour.map(({ containerId, volume, count }) => ({ containerId, volume, count }));
}

/** Прибавить налив: такой же объём в такую же тару не множит строки, а растит счёт. */
export function addPart(parts: PourPart[], added: PourPart): PourPart[] {
  const same = (part: PourPart) => part.volume === added.volume && (part.containerId ?? null) === (added.containerId ?? null);
  return parts.some(same)
    ? parts.map((part) => (same(part) ? { ...part, count: part.count + added.count } : part))
    : [...parts, added];
}

/** Бутылки под розлив строки: своих строк в корзине у них нет. */
export function taresOf(lines: CartLineDto[], line: CartLineDto): CartLineDto[] {
  return line.pour ? lines.filter((one) => one.pourFor === line.itemId) : [];
}

/** Сумма строки вместе с её бутылками. */
export function withTares(lines: CartLineDto[], line: CartLineDto): number {
  return taresOf(lines, line).reduce((sum, one) => sum + one.total, line.total);
}

/** Годится ли вписанный объём: не меньше минимума и по шагу продавца. */
export function fitsOther(pour: ShowcasePourDto, volume: number): boolean {
  const steps = volume / pour.volumeStep;
  return volume >= pour.minVolume && Math.abs(steps - Math.round(steps)) < 1e-6;
}

/** Тара под объём: своя у обычного, у «другого» — самая маленькая, куда он влезает. Закончившуюся не берём. */
export function containerFor(pour: ShowcasePourDto, volume: number) {
  const exact = pour.volumes.find((one) => one.volume === volume);
  return exact ?? pour.volumes.find((one) => one.volume > volume && !one.containerSoldOut);
}

/** Цена напитка за объём — тем же правилом, что у сервера: своя цена объёма, иначе по литру. */
export function volumePrice(pour: ShowcasePourDto, volume: number, litre: number): number {
  return pour.volumes.find((one) => one.volume === volume)?.price ?? round(volume * litre, 2);
}
