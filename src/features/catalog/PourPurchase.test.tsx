import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ShowcaseCardDto, ShowcasePourDto } from '../../api/generated';
import { CartLines } from '../cart/CartLines';
import { addPart, containerFor, fitsOther, volumePrice } from '../cart/pour';
import { PourPurchase } from './PourPurchase';
import { renderScreen } from '../../test/render';
import { get, method, stubFetch } from '../../test/http';

const pour: ShowcasePourDto = {
  volumes: [
    { containerId: 'b1', containerName: 'Бутылка 1 л', volume: 1, price: 1000, containerPrice: 80, containerSoldOut: false },
    { containerId: 'b15', containerName: 'Бутылка 1,5 л', volume: 1.5, price: 1500, containerPrice: 100, containerSoldOut: false },
    { containerId: 'b3', containerName: 'Бутылка 3 л', volume: 3, price: 2900, containerPrice: 150, containerSoldOut: true },
  ],
  ownTare: true, otherVolume: true, minVolume: 0.1, volumeStep: 0.1,
};
const item = { id: 'drink', name: 'Лимонад', unit: 'л', price: 1000, pour } as unknown as ShowcaseCardDto;
const line = {
  itemId: 'drink', name: 'Лимонад', quantity: 6, unit: 'л', priceAtAdding: 983.3333, price: 983.3333, priceChanged: false, total: 5900,
  pour: [
    { containerId: 'b15', containerName: 'Бутылка 1,5 л', volume: 1.5, count: 2, unitPrice: 1000, total: 3000, label: '1,5 л × 2' },
    { volume: 3, count: 1, unitPrice: 966.6667, total: 2900, label: '3 л × 1, своя тара' },
  ],
};
const bottle = {
  itemId: 'b15', name: 'Бутылка 1,5 л', quantity: 2, unit: 'шт', priceAtAdding: 100, price: 100, priceChanged: false, total: 200, pourFor: 'drink',
};
const empty = { lines: [], total: 0, skipped: [] };
const full = { lines: [line, bottle], total: 6100, skipped: [] };
const digits = (text: string | null) => text?.replace(/\D/g, '');

describe('правила розлива', () => {
  it('0,7 л — по литру и в бутылку 1 л; распроданную тару не предлагаем; шаг без ошибок округления', () => {
    expect(volumePrice(pour, 0.7, 1000)).toBe(700);
    expect(volumePrice(pour, 3, 1000)).toBe(2900);
    expect(containerFor(pour, 0.7)?.containerId).toBe('b1');
    expect(containerFor(pour, 2)).toBeUndefined();
    expect(fitsOther(pour, 0.7)).toBe(true);
    expect(fitsOther(pour, 0.75)).toBe(false);
    expect(fitsOther(pour, 0)).toBe(false);
  });

  it('такой же налив прибавляет счёт, другой — встаёт рядом', () => {
    const one = addPart([], { volume: 1.5, count: 1, containerId: 'b15' });
    expect(addPart(one, { volume: 1.5, count: 2, containerId: 'b15' })).toEqual([{ volume: 1.5, count: 3, containerId: 'b15' }]);
    expect(addPart(one, { volume: 1.5, count: 1 })).toHaveLength(2);
  });
});

describe('розлив в карточке', () => {
  afterEach(() => vi.unstubAllGlobals());

  async function sent(calls: { init?: RequestInit }[]) {
    await waitFor(() => expect(calls.some((call) => call.init?.method === 'PUT')).toBe(true));
    return JSON.parse(String(calls.find((call) => call.init?.method === 'PUT')?.init?.body));
  }

  it('1,5 л × 2 в бутылку — 3 200, и в корзину уходит состав', async () => {
    const { calls } = stubFetch([method('PUT', '/api/portal/cart/lines/drink', full), get('/api/portal/cart', empty)]);
    renderScreen(<PourPurchase item={item} pour={pour} bar="" />);
    await userEvent.click(await screen.findByRole('button', { name: /^1,5 л/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Больше' }));
    expect(digits(screen.getByTestId('item-sum').textContent)).toBe('3200');
    await userEvent.click(screen.getByRole('button', { name: /корзину/ }));
    expect(await sent(calls)).toEqual({ quantity: 3, mode: 'RETAIL', pour: [{ volume: 1.5, count: 2, containerId: 'b15' }] });
  });

  it('бутылка 3 л закончилась — остаётся своя тара; свой объём 0,75 л не пускаем, 0,7 л — в бутылку 1 л', async () => {
    stubFetch([get('/api/portal/cart', empty)]);
    renderScreen(<PourPurchase item={item} pour={pour} bar="" />);
    await userEvent.click(await screen.findByRole('button', { name: /^3 л/ }));
    expect(screen.getByRole('button', { name: /Бутылка 3 л/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Своя тара/ })).toHaveAttribute('aria-pressed', 'true');
    expect(digits(screen.getByTestId('item-sum').textContent)).toBe('2900');

    await userEvent.click(screen.getByRole('button', { name: /Другой/ }));
    const add = screen.getByRole('button', { name: /корзину/ });
    expect(add).toBeDisabled();
    await userEvent.type(screen.getByRole('textbox'), '0,75');
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(add).toBeDisabled();
    await userEvent.clear(screen.getByRole('textbox'));
    await userEvent.type(screen.getByRole('textbox'), '0,7');
    expect(digits(screen.getByTestId('item-sum').textContent)).toBe('780');
    expect(add).toBeEnabled();
  });

  it('продавец не разрешил — ни «Другой», ни своей тары', async () => {
    stubFetch([get('/api/portal/cart', empty)]);
    renderScreen(<PourPurchase item={item} pour={{ ...pour, ownTare: false, otherVolume: false }} bar="" />);
    await screen.findByRole('button', { name: /^1 л/ });
    expect(screen.queryByRole('button', { name: /Другой/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Своя тара/ })).toBeNull();
  });
});

describe('розлив в корзине', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('одна строка: наливы, бутылки и общая сумма; «−» меняет только свой налив', async () => {
    const { calls } = stubFetch([method('PUT', '/api/portal/cart/lines/drink', full), get('/api/portal/cart', full)]);
    renderScreen(<CartLines />);
    const row = await screen.findByTestId('cart-line');
    expect(screen.getAllByTestId('cart-line')).toHaveLength(1);
    expect(digits(within(row).getByTestId('line-total').textContent)).toBe('6100');
    expect(within(row).getByTestId('pour-tare')).toHaveTextContent('Бутылка 1,5 л × 2');
    await userEvent.click(within(row).getByRole('button', { name: 'Меньше: 3 л, Своя тара' }));
    await waitFor(() => expect(calls.some((call) => call.init?.method === 'PUT')).toBe(true));
    expect(JSON.parse(String(calls.find((call) => call.init?.method === 'PUT')?.init?.body)))
      .toEqual({ quantity: 3, pour: [{ containerId: 'b15', volume: 1.5, count: 2 }] });
  });
});
