import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { SupportPage } from './SupportPage';
import { destinationOf } from '../notifications/NotificationsBell';
import { QueryClient } from '@tanstack/react-query';
import { getGetPortalUnreadSummaryQueryKey } from '../../api/generated';
import { renderScreen } from '../../test/render';
import { get, method, stubFetch } from '../../test/http';

const TICKET = { id: 't1', number: 142, kind: 'BUG', status: 'IN_PROGRESS', source: 'CUSTOMER', text: 'Не открывается корзина',
  createdAt: '2026-12-01T10:00:00Z', unread: true, awaitingPlatform: false };

function bodyOf(calls: { url: string; init?: RequestInit }[], path: string) {
  const call = calls.find((one) => one.url.includes(path) && one.init?.method === 'POST');
  return call ? JSON.parse(String(call.init?.body)) : undefined;
}

describe('кабинет: поддержка Q-Order', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('развилка: о товаре — продавцу в «Вопросы», о приложении — обращение платформе', async () => {
    const { calls } = stubFetch([
      method('POST', '/api/portal/support', { ...TICKET, unread: false }, 201),
      get('/api/portal/support', []),
    ]);
    renderScreen(<SupportPage />);

    expect(screen.getByRole('link', { name: /Вопрос о товаре, цене или доставке/ })).toHaveAttribute('href', '/questions');
    const options = within(screen.getByLabelText('Что случилось')).getAllByRole('option').map((o) => o.textContent);
    expect(options).toEqual(['ошибка', 'жалоба', 'рекомендация', 'пожелание', 'другая причина']);

    await userEvent.selectOptions(screen.getByLabelText('Что случилось'), 'COMPLAINT');
    await userEvent.type(screen.getByLabelText('Опишите'), '  Долго грузится  ');
    await userEvent.click(screen.getByRole('button', { name: 'Отправить' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Спасибо!');
    expect(bodyOf(calls, '/api/portal/support')).toMatchObject({ kind: 'COMPLAINT', text: 'Долго грузится',
      context: { browser: expect.any(String) } });
  });

  it('в списке — номер, состояние и новый ответ', async () => {
    stubFetch([get('/api/portal/support', [TICKET])]);
    renderScreen(<SupportPage />);

    const link = await screen.findByRole('link', { name: /Не открывается корзина/ });
    expect(link).toHaveAttribute('href', '/support/t1');
    expect(link).toHaveTextContent('№ 142 · ошибка');
    expect(link).toHaveTextContent('в работе · новый ответ');
  });

  it('переписка своим экраном: ответ поддержки, удалённый снимок, ответ клиента', async () => {
    const { calls } = stubFetch([
      method('POST', '/api/portal/support/t1/messages', TICKET),
      get('/api/portal/support/t1', { ...TICKET, messages: [
        { id: 'm1', fromPlatform: false, text: 'Не открывается корзина', fileIds: [], createdAt: TICKET.createdAt },
        { id: 'm2', fromPlatform: true, text: 'Какой браузер?', createdAt: '2026-12-01T12:00:00Z' },
      ] }),
      get('/api/portal/support', [TICKET]),
      get('/api/portal/notifications', []),
    ]);
    renderScreen(<Routes><Route path="/support/:ticketId" element={<SupportPage />} /></Routes>, { route: '/support/t1' });

    expect(await screen.findByText('Какой браузер?')).toBeInTheDocument();
    expect(screen.getByText('Снимок удалён по сроку хранения')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Ваш ответ'), 'Хром');
    await userEvent.click(screen.getByRole('button', { name: 'Отправить' }));
    expect(bodyOf(calls, '/api/portal/support/t1/messages')).toEqual({ text: 'Хром' });
  });

  it('открытие гасит число у магазина: сводка непрочитанного перечитывается', async () => {
    const invalidate = vi.spyOn(QueryClient.prototype, 'invalidateQueries');
    stubFetch([
      get('/api/portal/support/t1', { ...TICKET, messages: [] }),
      get('/api/portal/support', [TICKET]),
      get('/api/portal/notifications', []),
    ]);
    renderScreen(<Routes><Route path="/support/:ticketId" element={<SupportPage />} /></Routes>, { route: '/support/t1' });

    expect(await screen.findByText(/№ 142/)).toBeInTheDocument();
    expect(invalidate.mock.calls.map(([filters]) => filters?.queryKey))
      .toContainEqual(getGetPortalUnreadSummaryQueryKey());
    invalidate.mockRestore();
  });

  it('в закрытое не пишут', async () => {
    stubFetch([
      get('/api/portal/support/t1', { ...TICKET, status: 'CLOSED', messages: [] }),
      get('/api/portal/support', []),
      get('/api/portal/notifications', []),
    ]);
    renderScreen(<Routes><Route path="/support/:ticketId" element={<SupportPage />} /></Routes>, { route: '/support/t1' });

    expect(await screen.findByText(/напишите новое/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Ваш ответ')).toBeNull();
  });

  it('уведомление об ответе ведёт в переписку обращения', () => {
    expect(destinationOf('SUPPORT_ANSWERED', 't1')).toBe('/support/t1');
  });
});
