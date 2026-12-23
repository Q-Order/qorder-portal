import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { SnapshotLineDto } from '../../api/generated';
import type { Currency } from '../../shared/currency';
import { decimal, money } from '../../shared/format';
import { quantityWithUnit } from '../../shared/units';
import { cn } from '../../ui/cn';
import { LinkedLineThumb } from '../cart/LineThumb';
import { PackContents } from '../catalog/PackContents';

/** Строка заявки, как её видит клиент: размеры одной линейки одежды (общий `lineKey`) — одна строка. */
export type OrderRow =
  | { kind: 'one'; line: SnapshotLineDto; index: number }
  | { kind: 'line'; key: string; rows: SnapshotLineDto[] }
  | { kind: 'kit'; key: string; name: string; rows: SnapshotLineDto[] };

export function orderRows(lines: SnapshotLineDto[]): OrderRow[] {
  const rows: OrderRow[] = [];
  const groups = new Map<string, SnapshotLineDto[]>();
  lines.forEach((line, index) => {
    if (line.kit) {
      const own = groups.get(line.kit.id);
      if (own) { own.push(line); return; }
      const started = [line];
      groups.set(line.kit.id, started);
      rows.push({ kind: 'kit', key: line.kit.id, name: line.kit.name, rows: started });
      return;
    }
    if (!line.lineKey) { rows.push({ kind: 'one', line, index }); return; }
    const group = groups.get(line.lineKey);
    if (group) { group.push(line); return; }
    const fresh = [line];
    groups.set(line.lineKey, fresh);
    rows.push({ kind: 'line', key: line.lineKey, rows: fresh });
  });
  return rows;
}


/**
 * Название линейки и подписи размеров. У всех строк линейки имя одно — название модели («Пиджак»),
 * чем они различаются, говорит подпись варианта («Чёрный · 48»): её общие части (цвет) — в название,
 * свои — подписью размера. Замена цвета внутри линейки («Мокко · 56») оставляет цвет у размера.
 */
export function lineTitle(rows: SnapshotLineDto[]): { title: string; labels: string[] } {
  const parts = rows.map((row) => row.variantLabel?.split(' · ') ?? []);
  const common = (parts[0] ?? []).filter((part) => parts.every((own) => own.includes(part)));
  const name = rows[0]?.name ?? '';
  const title = [name, ...(rows.length > 1 ? common : [])].join(' · ');
  const labels = parts.map((own, index) => {
    const label = own.filter((part) => rows.length === 1 || !common.includes(part)).join(' · ');
    // Подписи варианта нет (заявка до неё) — размер не узнать, остаётся имя строки.
    return label || rows[index].name;
  });
  return { title, labels };
}

/**
 * Линейка в заявке — одной строкой «Куртка AZA01 чёрная · 2 линейки» (решение владельца 2026-11-14):
 * количество и цена штуки, состав по нажатию, «линейка изменена», если продавец поменял размеры.
 */
export function OrderLineGroup({ rows, currency, offered = false }: {
  rows: SnapshotLineDto[];
  currency: Currency | undefined;
  /** Продавец предложил замену в этой линейке — строка с оттенком, как прочие предложенные. */
  offered?: boolean;
}) {
  const { t } = useTranslation();
  const head = rows[0];
  const { title, labels } = lineTitle(rows);
  const pieces = rows.reduce((sum, row) => sum + row.quantity, 0);
  const amount = rows.reduce((sum, row) => sum + (row.amount ?? (row.price ?? 0) * row.quantity), 0);
  const changed = rows.some((row) => row.lineChanged);
  const members = rows.map((row, index) => ({ key: `${index}`, name: labels[index], quantity: row.quantity, unit: row.unit }));
  return (
    <li data-testid="order-line" data-line={head.lineKey} data-offered={offered ? 'LINE' : undefined}
      className={cn('flex items-center gap-3 py-2.5 text-sm',
        offered && '-mx-2 my-0.5 rounded-[var(--radius-control)] border-0 bg-accent-soft px-2')}>
      <LinkedLineThumb itemId={head.itemId} seed={head.itemId ?? head.name} src={head.imageUrl}
        label={t('orders.openItem', { name: title })} className="size-11" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-semibold text-ink">
          {title} · {t('cart.lines.unitCount', { count: head.lines ?? 1 })}
        </span>
        {changed ? (
          <span data-testid="order-line-changed"
            className="self-start rounded-full bg-sale-soft px-2 py-0.5 text-xs font-extrabold text-sale-ink">
            {t('cart.lineRow.changed')}
          </span>
        ) : null}
        <span className="tabular-nums text-ink-muted">
          {head.price === undefined
            ? t('orders.lineRow.pieces', { pieces })
            : t('orders.lineRow.piecesAt', { pieces, price: money(head.price, currency) })}
        </span>
        <PackContents label={t('cart.lineRow.inside')} members={members} />
      </span>
      <b className="shrink-0 whitespace-nowrap font-bold tabular-nums text-ink">{money(amount, currency)}</b>
    </li>
  );
}

/**
 * Комплект — товары, которые продавец отдаёт вместе за одну цену: состав без цен строк, цена одна,
 * рядом зачёркнуто, сколько вышло бы по отдельности (макет «Комплект · А», 2026-12-23).
 */
export function OrderKit({ name, rows, currency, offered = false, note }: {
  name: string;
  rows: SnapshotLineDto[];
  currency: Currency | undefined;
  /** Продавец предложил в комплекте замену или добавил в него товар. */
  offered?: boolean;
  /** Что ещё сказать о товаре: наличие, «будет к дате», «привезут со склада». */
  note?: (line: SnapshotLineDto) => ReactNode;
}) {
  const { t } = useTranslation();
  const round = (value: number) => Math.round(value * 100) / 100;
  const amount = round(rows.reduce((sum, row) => sum + (row.amount ?? (row.price ?? 0) * row.quantity), 0));
  const usual = round(rows.reduce((sum, row) => sum + Math.max(row.listPrice ?? 0, row.price ?? 0) * row.quantity, 0));
  return (
    <li data-testid="order-kit" data-offered={offered ? 'KIT' : undefined}
      className={cn('my-2 flex flex-col gap-2 rounded-[var(--radius-control)] border border-solid border-accent-ink/40 p-3 text-sm', offered && 'bg-accent-soft')}>
      <span className="flex items-start gap-3">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-semibold text-ink">{name}</span>
          <span className="text-caption text-ink-muted">{t('orders.kit.onePrice', { count: rows.length })}</span>
        </span>
        <span className="flex shrink-0 flex-col items-end whitespace-nowrap tabular-nums">
          <b className="font-bold text-ink">{money(amount, currency)}</b>
          {usual > amount ? <s className="text-caption text-ink-subtle">{money(usual, currency)}</s> : null}
        </span>
      </span>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {rows.map((row, index) => {
          const title = [row.name, row.variantLabel].filter(Boolean).join(' · ');
          return (
            <li key={`${title}-${index}`} data-testid="order-kit-item" className="flex items-center gap-3">
              <LinkedLineThumb itemId={row.itemId} seed={row.itemId ?? row.name} src={row.imageUrl}
                label={t('orders.openItem', { name: title })} className="size-9" />
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-ink">{title}</span>
                {note?.(row)}
              </span>
              <span className="shrink-0 tabular-nums text-ink-muted">{row.unit ? quantityWithUnit(row.quantity, row.unit) : decimal(row.quantity)}</span>
            </li>
          );
        })}
      </ul>
    </li>
  );
}
