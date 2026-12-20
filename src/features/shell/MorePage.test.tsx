import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { MorePage } from './MorePage';
import { MessagesPage } from './MessagesPage';
import { renderScreen } from '../../test/render';
import { get, stubFetch } from '../../test/http';

describe('«Техническая поддержка» — свой раздел в «Ещё»', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('строка ведёт на /support, новый ответ — точкой; в «Сообщениях» её нет', async () => {
    stubFetch([
      get('/api/portal/notifications/summary', [{ supplierId: 'supplier-1', unread: 1 }]),
      get('/api/portal/notifications', [{ id: 'n1', kind: 'SUPPORT_ANSWERED', draftId: 's1', createdAt: '2026-12-19T10:00:00Z' }]),
      get('/api/portal/suppliers', [{ supplierId: 'supplier-1', name: 'Магазин', currency: 'KZT', reviews: true }]),
    ]);

    renderScreen(<MorePage others={0} extras={null} />);

    const link = await screen.findByRole('link', { name: /Техническая поддержка/ });
    expect(link).toHaveAttribute('href', '/support');
    expect(await screen.findByRole('img', { name: 'новый ответ' })).toBeInTheDocument();
  });

  it('в «Сообщениях» только разговор с продавцом', async () => {
    stubFetch([
      get('/api/portal/notifications/summary', []),
      get('/api/portal/notifications', []),
      get('/api/portal/suppliers', [{ supplierId: 'supplier-1', name: 'Магазин', currency: 'KZT', reviews: true }]),
    ]);

    renderScreen(<MessagesPage />);

    expect(await screen.findByRole('link', { name: /Вопросы/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /поддержка/i })).not.toBeInTheDocument();
  });
});
