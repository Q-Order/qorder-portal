import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { BranchNote } from './BranchNote';
import { renderScreen } from '../../test/render';
import { get, stubFetch } from '../../test/http';
import { currentSalePoint, setSalePoint } from '../../supplier/pickupPoint';
import { setCurrentSupplierId } from '../../supplier/supplier';

describe('филиал клиента', () => {
  it('показывает город филиала и ведёт в профиль', async () => {
    stubFetch([get('/api/portal/branch', { name: 'Шымкент-склад', placeName: 'Шымкент' })]);
    renderScreen(<BranchNote />, { supplierId: 'supplier-1' });

    const link = await screen.findByRole('link', { name: /Филиал: Шымкент/ });
    expect(link).toHaveAttribute('href', '/profile');
  });

  it('без города склада — по названию склада', async () => {
    stubFetch([get('/api/portal/branch', { name: 'Склад на Райымбека' })]);
    renderScreen(<BranchNote />, { supplierId: 'supplier-1' });

    expect(await screen.findByText('Филиал: Склад на Райымбека')).toBeInTheDocument();
  });

  it('магазин без филиалов или ошибка — ничего', async () => {
    stubFetch([get('/api/portal/branch', {})]);
    const { container } = renderScreen(<BranchNote />, { supplierId: 'supplier-1' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(container).toBeEmptyDOMElement();
  });

  it('в городе два магазина — клиент выбирает свой', async () => {
    setCurrentSupplierId('supplier-1');
    setSalePoint(null);
    const { calls } = stubFetch([get('/api/portal/branch', {
      id: 'sp-1', name: 'Абая', placeName: 'Шымкент',
      choices: [{ id: 'sp-1', name: 'Абая' }, { id: 'sp-2', name: 'ТЦ Мега' }],
    })]);
    renderScreen(<BranchNote />, { supplierId: 'supplier-1' });

    const select = await screen.findByRole('combobox', { name: 'Ваш магазин' });
    expect(select).toHaveValue('sp-1');
    fireEvent.change(select, { target: { value: 'sp-2' } });

    expect(currentSalePoint()).toBe('sp-2');
    await waitFor(() => expect(new Headers(calls[calls.length - 1].init?.headers).get('X-Sale-Point')).toBe('sp-2'));
  });

  it('один магазин в городе — выбора нет', async () => {
    stubFetch([get('/api/portal/branch', { id: 'sp-1', name: 'Абая', placeName: 'Шымкент' })]);
    renderScreen(<BranchNote />, { supplierId: 'supplier-1' });

    expect(await screen.findByText('Филиал: Шымкент')).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).toBeNull();
  });
});
