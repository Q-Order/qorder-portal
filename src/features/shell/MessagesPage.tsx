import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useGetPortalNotifications, useGetPortalUnreadSummary } from '../../api/generated';
import { Bell, ChevronRight, ClipboardList, MessageCircleQuestion, Star } from '../../ui/icons';
import { cn } from '../../ui/cn';
import { BackTitle } from '../../ui/BackTitle';
import { useCurrentShop, useShops } from './Shops';
import { messageCounts } from './messageCounts';

/**
 * «Сообщения» (решение владельца 2026-10-30, «Вариант Б» — макет SimplePicMessages): вопросы продавцу,
 * отзывы и уведомления крупными карточками. «Мои заявки» — тоже здесь, первой строкой (просьба владельца
 * 2026-12-20), без своего числа: новое по заявкам считается в «Уведомлениях».
 *
 * У каждого раздела — сколько в нём нового. Число гаснет, когда новое прочитано: ветку вопроса
 * открыли, «Мои отзывы» открыли.
 */
export function MessagesPage() {
  const { t } = useTranslation();
  const reviews = useCurrentShop()?.reviews;
  const { supplierId, unreadOf } = useShops();
  const summary = useGetPortalUnreadSummary();
  const notifications = useGetPortalNotifications();
  const list = notifications.data?.status === 200 ? notifications.data.data : [];
  const counts = messageCounts(list);
  // Точное число — из сводки: список сервер отдаёт не длиннее ста свежих (2026-11-16),
  // и при 130 непрочитанных здесь стояло бы «100». Сводка считает всё — строки со своим разделом вычитаем.
  const rest = summary.data?.status === 200 && supplierId
    ? Math.max(0, unreadOf(supplierId) - counts.questions - counts.reviews - counts.support)
    : counts.notifications;
  const row = (to: string, icon: typeof Bell, label: string, count: number, warm = false) => {
    const Icon = icon;
    return (
      <li>
        <Link to={to} aria-label={count > 0 ? `${label}, ${t('shell.unread', { count })}` : undefined}
          className={cn(
            'flex min-h-14 items-center gap-3 rounded-[var(--radius-tile)] border-2 border-solid px-3 py-2 text-ink no-underline',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
            warm ? 'border-hit-soft bg-hit-soft/50' : 'border-hairline bg-surface hover:border-line',
          )}>
          <span aria-hidden="true" className={cn('flex size-10 shrink-0 items-center justify-center rounded-[0.75rem]',
            warm ? 'bg-surface text-hit-ink' : 'bg-ok-soft text-shop-ink')}>
            <Icon className="size-5" />
          </span>
          <b className="min-w-0 flex-1 text-lead font-extrabold">{label}</b>
          {count > 0 ? (
            <span data-testid={`messages-count-${to.slice(1)}`} aria-hidden="true"
              className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-sale px-2 text-caption font-extrabold text-on-sale">
              {count}
            </span>
          ) : null}
          <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-ink-faint" />
        </Link>
      </li>
    );
  };
  return (
    <div className="flex flex-col gap-3 pb-20">
      <BackTitle title={t('shell.tabs.messages')} subtitle={t('messages.subtitle')} />
      {/* Монитор — столбец строк у левого края, 1024 (2026-12-13: 768 оставлял полэкрана пустым, плитки в ряд не подошли). */}
      <ul className="m-0 flex list-none flex-col gap-2 p-0 lg:max-w-5xl">
        {row('/orders', ClipboardList, t('more.myOrders'), 0)}
        {row('/questions', MessageCircleQuestion, t('shell.sections.questions'), counts.questions)}
        {reviews ? row('/reviews', Star, t('shell.sections.reviews'), counts.reviews) : null}
        {row('/notifications', Bell, t('notifications.title'), rest, true)}
      </ul>
    </div>
  );
}
