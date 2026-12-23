import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import '../../i18n';
import type { PortalCustomerTare } from '../../api/generated';
import { TareReturn } from './TareReturn';

const ask = vi.fn();
const cancel = vi.fn();
let tare: PortalCustomerTare;
vi.mock('@tanstack/react-query', async (importOriginal) => ({
  ...await importOriginal<typeof import('@tanstack/react-query')>(),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));
vi.mock('../../supplier/SupplierCurrency', () => ({ useSupplierCurrency: () => undefined }));
vi.mock('../../api/generated', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../api/generated')>(),
  useGetPortalTare: () => ({ data: { status: 200, data: tare } }),
  useAskPortalTareReturn: () => ({ mutate: ask, isPending: false, isError: false }),
  useCancelPortalTareReturn: () => ({ mutate: cancel, isPending: false, isError: false }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  tare = { rows: [
    { name: 'Кег 30 л', atClient: 2, deposit: 15000, held: 30000 },
    { name: 'Кег 50 л', atClient: 1, deposit: 20000, held: 0 },
  ] };
});

it('окно: вписано всё, что у клиента; залог — не больше внесённого; уходит выбранное', async () => {
  render(<TareReturn />);
  await userEvent.click(screen.getByRole('button', { name: 'Хочу сдать пустые' }));
  const form = within(screen.getByRole('dialog'));
  expect(form.getByRole('button', { name: 'Прибавить: Кег 30 л' })).toBeDisabled();
  expect(form.getByText('Залог вернём').parentElement).toHaveTextContent(/30\s000/);
  await userEvent.click(form.getByRole('button', { name: 'Убавить: Кег 50 л' }));
  await userEvent.click(form.getByRole('button', { name: 'Убавить: Кег 30 л' }));
  expect(form.getByText('Залог вернём').parentElement).toHaveTextContent(/15\s000/);
  await userEvent.click(form.getByRole('radio', { name: /Привезу сам/ }));
  await userEvent.click(form.getByRole('button', { name: 'Сообщить продавцу' }));
  expect(ask).toHaveBeenCalledWith({ data: { way: 'SELF', items: { 'Кег 30 л': 1 } } });
});

it('уже попросил — видно что и как, можно отменить; тары нет — блока нет', async () => {
  tare = { ...tare, ask: { way: 'COURIER', items: { 'Кег 30 л': 2 }, askedAt: '2026-12-23T05:00:00Z' } };
  const view = render(<TareReturn />);
  expect(screen.getByRole('status')).toHaveTextContent('Кег 30 л × 2');
  expect(screen.getByRole('status')).toHaveTextContent('Заберёт водитель');
  await userEvent.click(screen.getByRole('button', { name: 'Отменить' }));
  expect(cancel).toHaveBeenCalled();
  tare = { rows: [] };
  view.rerender(<TareReturn key="empty" />);
  expect(screen.queryByTestId('tare-return')).toBeNull();
});
