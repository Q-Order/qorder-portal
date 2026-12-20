import type { PortalNotificationDto } from '../../api/generated';

/**
 * Непрочитанное по строкам «Сообщений» (решение владельца 2026-12-19): каждое уведомление считается
 * ровно в одной строке, и число на вкладке — их сумма, без «невидимых» слагаемых.
 */
export interface MessageCounts {
  questions: number;
  reviews: number;
  /** Всё остальное: заявки, долг, акции, «пора повторить». */
  notifications: number;
  /** Ответы поддержки Q-Order: к разговору с продавцом не относятся и в `total` не входят. */
  support: number;
  total: number;
}

/** Есть ли у уведомления своя строка «Сообщений» — тогда в «Уведомлениях» оно не считается. */
export function hasOwnSection(notification: PortalNotificationDto): boolean {
  return notification.kind === 'QUESTION_ANSWERED' || notification.kind === 'REVIEW_ANSWERED'
    || notification.kind === 'SUPPORT_ANSWERED';
}

export function messageCounts(notifications: PortalNotificationDto[]): MessageCounts {
  let questions = 0;
  let reviews = 0;
  let support = 0;
  for (const notification of notifications) {
    if (notification.kind === 'QUESTION_ANSWERED') questions += 1;
    else if (notification.kind === 'REVIEW_ANSWERED') reviews += 1;
    else if (notification.kind === 'SUPPORT_ANSWERED') support += 1;
  }
  const rest = notifications.length - questions - reviews - support;
  return { questions, reviews, notifications: rest, support, total: questions + reviews + rest };
}

/** Уведомления о самой заявке — те, что гасит её открытие. */
export function isAboutOrder(notification: PortalNotificationDto, orderId: string): boolean {
  return notification.draftId === orderId
    && notification.kind !== 'QUESTION_ANSWERED' && notification.kind !== 'REVIEW_ANSWERED';
}
