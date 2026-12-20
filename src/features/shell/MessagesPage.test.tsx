import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { MessagesPage } from './MessagesPage';
import { messageCounts } from './messageCounts';
import { renderScreen } from '../../test/render';
import { get, stubFetch } from '../../test/http';

const note = (kind: string, draftId?: string) => ({ id: `${kind}-${draftId}`, kind, draftId, createdAt: '2026-11-03T10:00:00Z' });

describe('«Сообщения»: сколько нового в каждом разделе', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('каждое уведомление — в одной строке: вопросы, отзывы, поддержка, остальное — в «Уведомлениях»', () => {
    expect(messageCounts([
      note('RENEGOTIATION', 'o1'), note('ORDER_ANSWERED', 'o1'), note('ACCEPTED', 'o2'),
      note('QUESTION_ANSWERED', 'q1'), note('REVIEW_ANSWERED', 'r1'),
      note('DEBT_PAYMENT_RECEIVED'), note('PROMO_STARTED'),
      note('SUPPORT_ANSWERED', 's1'),
    ] as never)).toEqual({ questions: 1, reviews: 1, notifications: 5, support: 1, total: 7 });
  });

  it('у разделов — свои числа; прочитанного раздела число не показывает', async () => {
    stubFetch([
      get('/api/portal/notifications/summary', [{ supplierId: 'supplier-1', unread: 3 }]),
      get('/api/portal/notifications', [note('RENEGOTIATION', 'o1'), note('ORDER_ANSWERED', 'o2'), note('QUESTION_ANSWERED', 'q1')]),
      get('/api/portal/suppliers', [{ supplierId: 'supplier-1', name: 'Магазин', currency: 'KZT', reviews: true }]),
    ]);

    renderScreen(<MessagesPage />);

    expect(await screen.findByTestId('messages-count-questions')).toHaveTextContent('1');
    // Ответ на вопрос уже в «Вопросах» — в «Уведомлениях» его второй раз не считаем.
    expect(screen.getByTestId('messages-count-notifications')).toHaveTextContent('2');
    // «Мои заявки» — строкой без числа: новое по заявкам считается в «Уведомлениях».
    expect(screen.getByRole('link', { name: /Мои заявки/ })).toHaveAttribute('href', '/orders');
    expect(screen.queryByTestId('messages-count-orders')).not.toBeInTheDocument();
    expect(screen.queryByTestId('messages-count-reviews')).not.toBeInTheDocument();
  });

  // Список сервер отдаёт не длиннее ста свежих: число уведомлений — из сводки, а не длиной списка.
  it('число уведомлений — из сводки непрочитанного за вычетом ответов на вопросы', async () => {
    // Сводка — первой: заглушки сравнивают адрес вхождением, и список перехватил бы и её.
    stubFetch([
      get('/api/portal/notifications/summary', [{ supplierId: 'supplier-1', unread: 130 }]),
      get('/api/portal/notifications', [note('RENEGOTIATION', 'o1'), note('ORDER_ANSWERED', 'o2'), note('QUESTION_ANSWERED', 'q1')]),
      get('/api/portal/suppliers', [{ supplierId: 'supplier-1', name: 'Магазин', currency: 'KZT', reviews: true }]),
    ]);

    renderScreen(<MessagesPage />);

    expect(await screen.findByTestId('messages-count-notifications')).toHaveTextContent('129');
  });
});
