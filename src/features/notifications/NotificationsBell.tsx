import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BackTitle } from '../../ui/BackTitle';
import { LoadFailed } from '../../ui/LoadFailed';
import type { TFunction } from 'i18next';
import { Link } from 'react-router-dom';
import { Bell, Check, FileText, MessageCircle, PenLine, ShoppingCart, Sparkles, Tag, Truck, type IconComponent } from '../../ui/icons';
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { PUSH_RECEIVED_EVENT } from '../../shared/webview/bridge';
import {
  getGetPortalNotificationsQueryKey,
  getGetPortalReadNotificationsQueryKey,
  getGetPortalUnreadSummaryQueryKey,
  useGetMyPortalOrders,
  useGetPortalNotifications,
  useGetPortalReadNotifications,
  useReadAllPortalNotifications,
  readPortalNotification,
  useReadPortalNotification,
  type PortalNotificationDto,
} from '../../api/generated';
import { Sheet } from '../../ui/Sheet';
import { cn } from '../../ui/cn';
import { SlidePill } from '../../ui/SlidePill';
import { shortDate } from '../../shared/format';
import { hasOwnSection } from '../shell/messageCounts';

/**
 * Поводы, о которых кабинет сообщает клиенту.
 *
 * Кодом уведомление не показывается никогда: «RENEGOTIATION» ничего не говорит
 * тому, кто заказывает цемент. Неизвестный повод описывается общими словами,
 * а не прячется: сервер умеет присылать больше поводов, чем знает эта
 * страница, и промолчать о заявке хуже, чем сказать о ней неточно.
 *
 * Список известных поводов стоит в коде, а не выводится из словаря: словарь
 * отвечает за слова, а за то, какие поводы экран умеет назвать, — экран.
 */
const KNOWN_REASONS = [
  'RENEGOTIATION',
  'PRICE_NAMED',
  'DEADLINE_SOON',
  'ACCEPTED',
  'QUESTION_ANSWERED',
  'ORDER_ANSWERED',
  'REVIEW_ANSWERED',
  'SUPPORT_ANSWERED',
  'TRANSPORT_RECEIPT_SENT',
  'TRANSPORT_PAYMENT_REJECTED',
  'INVOICE_SENT',
  'NEW_ARRIVALS',
  'PROMO_STARTED',
  'ORDER_GOODS_SHIPPED',
  'ORDER_GOODS_ARRIVED',
  'ORDER_ON_ROUTE',
  'ORDER_DELIVERED',
  'TEMPLATE_READY',
  'BACK_IN_STOCK',
  'REORDER_DUE',
  'DEBT_PAYMENT_CONFIRMED',
  'DEBT_PAYMENT_REJECTED',
  'DEBT_PAYMENT_RECEIVED',
  'DEBT_PAYMENT_DUE',
  'MANAGER_CHANGED',
];

export function reasonOf(kind: string, t: TFunction, detail?: string): string {
  // Причина отклонения — слова продавца: подставляются как есть, без перевода.
  if (kind === 'TRANSPORT_PAYMENT_REJECTED' && detail) return t('notifications.reasons.transportRejectedWith', { reason: detail });
  // Число товаров объявления: «Новые поступления: 30 товаров».
  // Ждавшаяся позиция — названа: «Снова в наличии: Цемент М400».
  if (kind === 'BACK_IN_STOCK' && detail) return t('notifications.reasons.BACK_IN_STOCK_named', { name: detail });
  // Обычный интервал клиента в днях — чтобы напоминание объясняло, почему пришло.
  // «раз в 1 дн.» читалось странно: один день — «каждый день», остальное — со склонением (2026-12-13).
  if (kind === 'REORDER_DUE' && detail) {
    return Number(detail) === 1
      ? t('notifications.reasons.REORDER_DUE_daily')
      : t('notifications.reasons.REORDER_DUE_every', { count: Number(detail) });
  }
  // Имя нового менеджера: клиенту важно, кому он теперь пишет.
  if (kind === 'MANAGER_CHANGED' && detail) return t('notifications.reasons.MANAGER_CHANGED_named', { name: detail });
  if ((kind === 'NEW_ARRIVALS' || kind === 'PROMO_STARTED') && detail) {
    return t(`notifications.reasons.${kind}_count`, { count: Number(detail) });
  }
  return KNOWN_REASONS.includes(kind)
    ? t(`notifications.reasons.${kind}`)
    : t('notifications.reasons.fallback');
}

/**
 * Куда ведёт плашка.
 *
 * Ответ на вопрос лежит в разделе вопросов, объявления — в своих разделах,
 * всё остальное — в самой заявке.
 * Плашка, отправившая человека не туда, хуже отсутствующей: он ищет
 * и не находит, а новость считает потерянной.
 */
/** Повод, которому для перехода предмет не нужен: раздел один на магазин. */
export function opensWithoutSubject(kind: string): boolean {
  return kind === 'QUESTION_ANSWERED' || kind === 'REVIEW_ANSWERED' || kind === 'NEW_ARRIVALS' || kind === 'PROMO_STARTED' || kind === 'TEMPLATE_READY'
    || kind.startsWith('DEBT_PAYMENT_') || kind === 'MANAGER_CHANGED';
}

export function destinationOf(kind: string, draftId: string): string {
  if (kind === 'NEW_ARRIVALS') return '/catalog?novelty=1';
  if (kind === 'PROMO_STARTED') return '/promotions';
  // Шаблон по расписанию уже разложен в корзину — клиенту остаётся проверить и отправить.
  if (kind === 'TEMPLATE_READY') return '/checkout';
  // Оплата долга — подтверждена, отклонена (причина там же) или принята у кассы: всё видно в «Долге».
  if (kind.startsWith('DEBT_PAYMENT_')) return '/debt';
  // Предмет — позиция: в её карточку, где её и заказывают.
  if (kind === 'BACK_IN_STOCK') return `/catalog/${draftId}`;
  // Ответ продавца — в свою ветку (draftId — id ветки); без него — к списку вопросов.
  if (kind === 'QUESTION_ANSWERED') return draftId ? `/questions/${draftId}` : '/questions';
  // Ответ поддержки Q-Order — в переписку обращения (draftId — id обращения).
  if (kind === 'SUPPORT_ANSWERED') return draftId ? `/support/${draftId}` : '/support';
  // Ответ на отзыв — в «Мои отзывы»: открыв их, клиент его и прочитал.
  if (kind === 'REVIEW_ANSWERED') return '/reviews';
  // Новый менеджер ведёт те же заказы — к ним.
  if (kind === 'MANAGER_CHANGED') return '/orders';
  return `/orders/${draftId}`;
}

/**
 * Колокольчик в шапке кабинета.
 *
 * Со счётчиком: значок без числа не отличает «ничего нового» от «два
 * пересогласования», и человек открывает его каждый раз впустую.
 *
 * Прочитанным уведомление становится по переходу к заявке, а не по открытию
 * листа: открыл, отвлёкся, закрыл — и повод исчез, не будучи прочитанным.
 *
 * `active` выключает запрос, пока неизвестно, есть ли у клиента поставщик:
 * уведомления принадлежат поставщику, и в кабинете, который ещё не открыли,
 * запрос за ними возвращает отказ.
 */
export function NotificationsBell({
  active = true,
  dot = false,
  className,
}: {
  active?: boolean;
  /**
   * Точка вместо числа — в шапке шаблона продавца, как в макете: число там
   * спорило бы со счётчиком корзины рядом. Само число не теряется — оно
   * в имени кнопки («Уведомления: 3 новых»).
   */
  dot?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const [opened, setOpened] = useState(false);
  const notifications = useGetPortalNotifications({ query: { enabled: active } });
  const queryClient = useQueryClient();

  // В приложении push сообщает о новом сразу — колокольчик и сводка перечитываются.
  useEffect(() => {
    const onPush = () => {
      void queryClient.invalidateQueries({ queryKey: getGetPortalNotificationsQueryKey() });
      void queryClient.invalidateQueries({ queryKey: getGetPortalUnreadSummaryQueryKey() });
    };
    window.addEventListener(PUSH_RECEIVED_EVENT, onPush);
    return () => window.removeEventListener(PUSH_RECEIVED_EVENT, onPush);
  }, [queryClient]);
  const list = notifications.data?.status === 200 ? notifications.data.data : [];

  const label = list.length > 0
    ? t('notifications.withCount', { count: list.length })
    : t('notifications.title');

  return (
    <>
      <button
        type="button"
        aria-label={label}
        onClick={() => setOpened(true)}
        className={cn(
          'relative inline-flex size-11 items-center justify-center rounded-[var(--radius-control)]',
          'text-ink-muted transition-all duration-300 hover:bg-ink/5 active:scale-95',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand',
          className,
        )}
      >
        <Bell className="size-5" aria-hidden="true" />
        {list.length > 0 && dot && (
          <span
            data-testid="notifications-dot"
            aria-hidden="true"
            className="absolute right-2 top-2 size-2 rounded-full bg-accent ring-2 ring-surface"
          />
        )}
        {list.length > 0 && !dot && (
          <span
            data-testid="notifications-count"
            aria-hidden="true"
            className="absolute right-1.5 top-1.5 min-w-4 rounded-full bg-accent px-1 text-2xs font-semibold leading-4 text-on-accent"
          >
            {/* Список сервер отдаёт не длиннее ста: больше 99 — «99+», как у колокольчика менеджера. */}
            {list.length > 99 ? '99+' : list.length}
          </span>
        )}
      </button>

      <Sheet open={opened} onOpenChange={setOpened} title={t('notifications.title')}>
        {list.length === 0 ? (
          <p className="text-sm text-ink-subtle">{t('notifications.empty')}</p>
        ) : (
          <div className="flex flex-col gap-1">
          <ReadAllButton />
          <ul className="flex flex-col divide-y divide-hairline">
            {list.map((notification) => (
              <li key={notification.id}>
                <NotificationRow
                  notification={notification}
                  onFollowed={() => setOpened(false)}
                />
              </li>
            ))}
          </ul>
          </div>
        )}
      </Sheet>
    </>
  );
}

/** После отметки прочитанным список, сводка и «Прочитанные» говорят одно и то же. */
function refreshNotifications(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: getGetPortalNotificationsQueryKey() });
  void queryClient.invalidateQueries({ queryKey: getGetPortalUnreadSummaryQueryKey() });
  void queryClient.invalidateQueries({ queryKey: getGetPortalReadNotificationsQueryKey() });
}

/** «Отметить все прочитанными» — над списком непрочитанного (окно колокольчика и вкладка «Новые»). */
/**
 * «Отметить все прочитанными». С `ids` — только эти: экран «Уведомлений» не показывает ответы на вопросы,
 * отзывы и поддержку, и гасить их невидимо нельзя — у них свои разделы со своими числами.
 */
function ReadAllButton({ ids }: { ids?: string[] }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const readAll = useReadAllPortalNotifications({ mutation: { onSuccess: () => refreshNotifications(queryClient) } });
  // ponytail: по запросу на уведомление — сервер не умеет «прочитать эти»; при сотнях — метод на список id.
  const readSome = useMutation({
    mutationFn: (list: string[]) => Promise.all(list.map((id) => readPortalNotification(id))),
    onSettled: () => refreshNotifications(queryClient),
  });
  const pending = readAll.isPending || readSome.isPending;
  return (
    <button type="button" disabled={pending} onClick={() => (ids ? readSome.mutate(ids) : readAll.mutate())}
      className="inline-flex min-h-9 items-center gap-1.5 self-end rounded-[var(--radius-control)] px-2 text-caption font-semibold text-accent-ink hover:bg-accent-soft disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
      <Check aria-hidden="true" className="size-4" />
      {t('notifications.readAll')}
    </button>
  );
}

type Box = 'new' | 'read' | 'archive';

/**
 * «Уведомления» экраном (из «Всех разделов»): «Новые», «Прочитанные» (30 дней) и «Архив»
 * (ещё 3 месяца, дальше сервер стирает) — решение владельца 2026-12-11.
 */
export function NotificationsPage() {
  const { t } = useTranslation();
  const [box, setBox] = useState<Box>('new');
  const unread = useGetPortalNotifications();
  const history = useGetPortalReadNotifications({ archived: box === 'archive' }, { query: { enabled: box !== 'new' } });
  // Ответы на вопросы, отзывы и поддержку живут в своих разделах «Сообщений» — здесь их не повторяем.
  const all = unread.data?.status === 200 ? unread.data.data : [];
  const fresh = all.filter((notification) => !hasOwnSection(notification));
  const list = box === 'new' ? fresh : history.data?.status === 200 ? history.data.data : [];
  const loading = box !== 'new' && history.isPending;
  // Сбой — не «пусто»: иначе ошибка сервера читалась бы как «Архив пуст».
  const failed = box !== 'new' && !history.isPending && history.data?.status !== 200;
  return (
    <div className="flex flex-col gap-4">
      <BackTitle title={t('notifications.title')}
        subtitle={fresh.length > 0 ? t('notifications.withCount', { count: fresh.length }) : undefined} />
      <div role="tablist" aria-label={t('notifications.title')} className="relative grid grid-cols-3 gap-1 rounded-[var(--radius-control)] bg-sunk p-1 lg:self-start">
        <SlidePill className="rounded-[calc(var(--radius-control)-4px)] bg-surface shadow-soft" />
        {(['new', 'read', 'archive'] as const).map((key) => (
          <button key={key} type="button" role="tab" aria-selected={box === key} onClick={() => setBox(key)}
            className={cn(
              'relative inline-flex min-h-9 items-center justify-center gap-1.5 rounded-[calc(var(--radius-control)-4px)] px-3 text-caption font-semibold',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
              box === key ? 'text-ink' : 'text-ink-muted hover:text-ink',
            )}>
            {t(`notifications.box.${key}`)}
            {key === 'new' && fresh.length > 0 && (
              <span className="min-w-4 rounded-full bg-accent px-1 text-2xs leading-4 text-on-accent">{fresh.length > 99 ? '99+' : fresh.length}</span>
            )}
          </button>
        ))}
      </div>
      {box === 'archive' && <p className="m-0 text-caption text-ink-muted">{t('notifications.archiveNote')}</p>}
      {loading ? null : failed ? <LoadFailed onRetry={() => void history.refetch()} /> : list.length === 0 ? (
        <p className="rounded-[var(--radius-card)] border-2 border-line bg-surface p-4 text-ink-muted">{t(`notifications.emptyBox.${box}`)}</p>
      ) : (
        <div className="flex flex-col gap-1">
          {box === 'new' && <ReadAllButton ids={fresh.length < all.length ? fresh.map((notification) => notification.id) : undefined} />}
          <ul className="flex flex-col divide-y-2 divide-hairline rounded-[var(--radius-card)] border-2 border-line bg-surface px-2">
            {list.map((notification) => (
              <li key={notification.id}><NotificationRow notification={notification} unread={box === 'new'} onFollowed={() => undefined} /></li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Значок повода: уведомления узнают по нему с одного взгляда (макеты «Кабинет клиента 2.0»). */
export const LOOKS: Record<string, { icon: IconComponent; tone: string }> = {
  RENEGOTIATION: { icon: PenLine, tone: 'bg-sale-soft text-sale-ink' },
  PRICE_NAMED: { icon: PenLine, tone: 'bg-sale-soft text-sale-ink' },
  DEADLINE_SOON: { icon: PenLine, tone: 'bg-sale-soft text-sale-ink' },
  ACCEPTED: { icon: Check, tone: 'bg-ok-soft text-ok-ink' },
  QUESTION_ANSWERED: { icon: MessageCircle, tone: 'bg-sage-soft text-accent-ink' },
  ORDER_ANSWERED: { icon: MessageCircle, tone: 'bg-sage-soft text-accent-ink' },
  TRANSPORT_RECEIPT_SENT: { icon: FileText, tone: 'bg-accent-soft text-accent-ink' },
  TRANSPORT_PAYMENT_REJECTED: { icon: FileText, tone: 'bg-sale-soft text-sale-ink' },
  INVOICE_SENT: { icon: FileText, tone: 'bg-accent-soft text-accent-ink' },
  NEW_ARRIVALS: { icon: Sparkles, tone: 'bg-sage-soft text-accent-ink' },
  PROMO_STARTED: { icon: Tag, tone: 'bg-sale-soft text-sale-ink' },
  ORDER_GOODS_SHIPPED: { icon: Truck, tone: 'bg-accent-soft text-accent-ink' },
  ORDER_GOODS_ARRIVED: { icon: Check, tone: 'bg-ok-soft text-ok-ink' },
  ORDER_ON_ROUTE: { icon: Truck, tone: 'bg-accent-soft text-accent-ink' },
  ORDER_DELIVERED: { icon: Check, tone: 'bg-ok-soft text-ok-ink' },
  TEMPLATE_READY: { icon: ShoppingCart, tone: 'bg-sage-soft text-accent-ink' },
  BACK_IN_STOCK: { icon: Bell, tone: 'bg-ok-soft text-ok-ink' },
  REORDER_DUE: { icon: ShoppingCart, tone: 'bg-accent-soft text-accent-ink' },
  MANAGER_CHANGED: { icon: MessageCircle, tone: 'bg-sage-soft text-accent-ink' },
};

function NotificationRow({
  notification,
  onFollowed,
  unread = true,
}: {
  notification: PortalNotificationDto;
  onFollowed: () => void;
  /** Прочитанное — без точки и без «Отметить как прочитано», переход его не трогает. */
  unread?: boolean;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const read = useReadPortalNotification({
    mutation: {
      onSuccess: () => {
        // Список уведомлений и сводка непрочитанного обязаны говорить одно
        // и то же: сводку читают счётчики у поставщиков (в шапке и в списке
        // «Поставщики»), и без её инвалидации колокольчик гаснет, а те
        // счётчики остаются прежними — то самое расхождение, которого ради
        // них и не должно быть.
        refreshNotifications(queryClient);
      },
    },
  });

  // Номер заявки рядом с датой: три «Продавец изменил заявку» подряд иначе не различить (2026-12-13).
  // Список заявок тот же, что у «Заявок», — запрос общий, лишнего не идёт.
  const to = destinationOf(notification.kind, notification.draftId);
  const orders = useGetMyPortalOrders();
  const number = to.startsWith('/orders/') && orders.data?.status === 200
    ? orders.data.data.find((order) => order.id === notification.draftId)?.orderNumber
    : undefined;
  const look = LOOKS[notification.kind] ?? { icon: Bell, tone: 'bg-sunk text-ink-muted' };
  const Icon = look.icon;
  return (
    <div className="flex flex-col">
    <Link
      to={to}
      onClick={() => {
        if (unread) read.mutate({ id: notification.id });
        onFollowed();
      }}
      className={cn(
        'flex min-h-12 items-start gap-3 rounded-[var(--radius-control)] px-2 py-2',
        'transition-colors duration-200 hover:bg-canvas active:scale-[.98]',
      )}
    >
      <span aria-hidden="true" className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl', look.tone)}>
        <Icon className="size-5" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-body font-semibold text-ink">{reasonOf(notification.kind, t, notification.detail)}</span>
        <span className="text-caption text-ink-subtle">
          {shortDate(notification.createdAt)}
          {number ? ` · ${t('notifications.orderNumber', { number })}` : null}
        </span>
      </span>
      {unread && <span aria-hidden="true" className="mt-2 size-2 shrink-0 rounded-full bg-sale" />}
    </Link>
    {unread && (
      <button type="button" disabled={read.isPending} onClick={() => read.mutate({ id: notification.id })}
        className="-mt-1 mb-1 ml-[3.25rem] inline-flex min-h-8 items-center gap-1 self-start rounded-[var(--radius-control)] px-1.5 text-caption font-semibold text-accent-ink hover:bg-accent-soft disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
        <Check aria-hidden="true" className="size-3.5" />
        {t('notifications.markRead')}
      </button>
    )}
    </div>
  );
}
