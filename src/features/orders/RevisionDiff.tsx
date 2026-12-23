import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import type { SnapshotDiffDto } from '../../api/generated';
import type { Currency } from '../../shared/currency';
import { decimal, money } from '../../shared/format';

/**
 * Чем предложенное отличается от отправленного.
 *
 * Отличия названы словами, а не подсвечены цветом: цвет не читается вслух,
 * не переживает чёрно-белую печать и ничего не значит для человека, который
 * смотрит в телефон на солнце. Показать два состава рядом и не сказать, что
 * именно изменилось, — значит просить сравнивать построчно.
 *
 * Отличия стоят списком в самой заявке: там на них смотрят перед тем, как
 * согласиться. Строка списка заявок говорит только, что случилось
 * (`answerText` в myOrdersModel).
 */
export function RevisionDiff({ diff, currency }: {
  diff: SnapshotDiffDto[];
  /** Валюта заявки: цены разбора изменений идут в ней, а не в валюте открытого магазина. */
  currency: Currency | undefined;
}) {
  const { t } = useTranslation();
  if (diff.length === 0) return null;

  return (
    <ul className="mt-2 flex list-disc flex-col gap-1 pl-5" data-testid="diff">
      {diff.map((change, index) => (
        <li key={`${change.kind}-${change.name}-${index}`} className="text-sm text-ink">
          {describe(change, currency, t)}
        </li>
      ))}
    </ul>
  );
}

/**
 * Одно отличие человеческой фразой.
 *
 * Позиция отделена тире, а не двоеточием: в строке списка фразы идут подряд
 * через запятую, и двоеточие внутри каждой превратило бы предложение
 * в перечень оговорок.
 */
function describe(change: SnapshotDiffDto, currency: Currency | undefined, t: TFunction): string {
  const price = change.now === undefined ? undefined : money(change.now, currency);
  switch (change.kind) {
    case 'LINE_ADDED':
      return change.now === undefined
        ? t('orders.diff.added', { name: change.name })
        : t('orders.diff.addedAmount', { name: change.name, amount: decimal(change.now) });
    case 'LINE_REMOVED':
      return t('orders.diff.removed', { name: change.name });
    case 'LINE_REPLACED':
      return t(price === undefined ? 'orders.diff.replaced' : 'orders.diff.replacedPrice', { was: change.replacedName ?? '', name: change.name, price });
    case 'QUANTITY_CHANGED':
      return t('orders.diff.quantity', { name: change.name, was: decimal(change.was ?? 0), now: decimal(change.now ?? 0) });
    case 'PRICE_CHANGED':
      return t('orders.diff.price', { name: change.name, was: money(change.was ?? 0, currency), now: money(change.now ?? 0, currency) });
    case 'TOTAL_AGREED':
      return t('orders.diff.agreedTotal', { amount: price ?? '' });
    case 'PRICE_NAMED': {
      // Сервер называет грузчиков русским словом — это метка строки, а не подпись.
      const what = change.name === 'Грузчики' ? t('checkout.summary.loaders') : t('orders.diff.delivery', { name: change.name });
      return t(price === undefined ? 'orders.diff.named' : 'orders.diff.namedPrice', { what, price });
    }
    case 'DELIVERY_CHANGED':
      // Без сумм — срок «будет …» или перевозчик: название уже говорит само.
      if (change.was == null && change.now == null) return change.name;
      return t(price === undefined ? 'orders.diff.delivery' : 'orders.diff.deliveryPrice', { name: change.name, price });
  }
}
