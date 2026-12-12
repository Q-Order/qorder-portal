import { Check } from '../../ui/icons';
import { useTranslation } from 'react-i18next';
import { cn } from '../../ui/cn';
import { useChanged } from '../../ui/useChanged';
import type { OrderKind } from './myOrdersModel';
import type { PortalTransferDto } from '../../api/generated';

/**
 * Четыре этапа идущей заявки — «Отправлена → Продавец проверяет →
 * Подтверждена → Можно забирать», как в макете «Мои заявки».
 *
 * Строка «Где сейчас заявка» называет только текущий шаг; шкала отвечает
 * на вопрос, который задают продавцу по телефону чаще всего: «а дальше
 * что и долго ли ещё?». Когда ход за клиентом, второй шаг так и назван —
 * «Нужен ваш ответ»: заявка стоит на нём, пока клиент не ответит.
 */
const CURRENT: Partial<Record<OrderKind, number>> = { review: 1, answer: 1, accepted: 2, ready: 3 };

/** Есть ли у заявки этого вида полоса этапов (у отменённой, полученной и т. п. — нет). */
export const hasStages = (kind: OrderKind) => CURRENT[kind] !== undefined;

export function OrderStages({ kind, delivery }: { kind: OrderKind; delivery: boolean }) {
  const { t } = useTranslation();
  const current = CURRENT[kind];
  // Заявка перешла на следующий этап, пока экран открыт: пройденный и новый кружки подпрыгивают.
  const moved = useChanged(current);
  if (current === undefined) return null;

  const steps = [
    t('orders.stages.sent'),
    kind === 'answer' ? t('orders.stages.answer') : t('orders.stages.checking'),
    t('orders.stages.accepted'),
    delivery ? t('orders.stages.readyDelivery') : t('orders.stages.ready'),
  ];

  // Кружки с галочками («Вариант Б», макет SimplePicOrderReady): пройденные — цветом магазина,
  // текущий — жёлтым с обводкой. Подпись переносится внутри своей колонки — по слогам, если длинная.
  // Заливка линии дорастает до текущего этапа, от текущего расходятся волны (`qo-stage-*` в index.css).
  return (
    <ol aria-label={t('orders.stages.label')} className="relative m-0 grid list-none grid-cols-4 p-0 pt-1">
      <span aria-hidden="true" className="absolute left-[12.5%] top-[calc(0.25rem+1.25rem)] h-1 w-3/4 -translate-y-1/2 bg-line" />
      <span aria-hidden="true" className="qo-stage-fill absolute left-[12.5%] top-[calc(0.25rem+1.25rem)] h-1 -translate-y-1/2 bg-shop"
        style={{ width: `${current * 25}%` }} />
      {steps.map((step, index) => {
        const done = index < current;
        const now = index === current;
        return (
          <li key={step} aria-current={now ? 'step' : undefined} className="relative flex min-w-0 flex-col items-center gap-1.5 px-0.5 text-center">
            <span aria-hidden="true" className={cn(
              'relative flex size-10 items-center justify-center rounded-full',
              moved && (now || index === current - 1) && 'animate-pop',
              done ? 'bg-shop text-on-shop' : now ? 'bg-hit-soft text-hit-ink ring-4 ring-hit-ink/25' : 'border-2 border-line bg-surface',
            )}>
              {done ? <Check className="size-5" /> : now ? <span className="size-2.5 rounded-full bg-current" /> : null}
              {now ? <span className="qo-stage-pulse absolute inset-0 rounded-full" /> : null}
            </span>
            <span className={cn(
              'hyphens-auto text-caption leading-tight [overflow-wrap:anywhere]',
              now ? 'font-extrabold text-ink' : done ? 'font-bold text-ink' : 'text-ink-muted',
            )}>
              {step}
            </span>
            {now ? <span className="sr-only">{t('orders.stages.now')}</span> : null}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Что везут с других складов и где оно сейчас (docs/backend.md §18.46): города, а не склады.
 * «Готовим к отправке из Алматы» → «Выехало из Алматы в Шымкент 18.12, ожидается к 20.12» → «Прибыло в Шымкент 19.12».
 * {@code names} — названия строк предложения по порядку: перемещение называет свои строки номерами.
 */
export function OrderTransfers({ transfers, names }: { transfers?: PortalTransferDto[]; names: string[] }) {
  const { t, i18n } = useTranslation();
  if (!transfers || transfers.length === 0) return null;
  const day = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(i18n.language);
  const at = (instant?: string) => (instant ? new Date(instant).toLocaleDateString(i18n.language) : '');
  const place = (city?: string) => city ?? t('orders.transfers.otherWarehouse');
  const text = (transfer: PortalTransferDto) => {
    const wait = transfer.eta ? t('orders.transfers.eta', { date: day(transfer.eta) }) : t('orders.transfers.noEta');
    if (transfer.state === 'RECEIVED') return t('orders.transfers.arrived', { to: place(transfer.toCity), date: at(transfer.receivedAt) });
    if (transfer.state === 'SHIPPED') {
      return t('orders.transfers.shipped', { from: place(transfer.fromCity), to: place(transfer.toCity), date: at(transfer.shippedAt), wait });
    }
    return t('orders.transfers.preparing', { from: place(transfer.fromCity), wait });
  };
  return (
    <ul aria-label={t('orders.transfers.title')} data-testid="order-transfers" className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
      {transfers.map((transfer, index) => {
        const goods = transfer.lineNos.map((no) => names[no - 1]).filter(Boolean).join(', ');
        return (
          <li key={index} className={cn('rounded-[var(--radius-control)] px-3 py-2', transfer.state === 'RECEIVED' ? 'bg-ok-soft text-ok-ink' : 'bg-hit-soft text-hit-ink')}>
            {goods ? `${goods}: ${text(transfer)}` : text(transfer)}
          </li>
        );
      })}
    </ul>
  );
}
