import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { CartLineDto, ShowcaseCardDto } from '../../api/generated';
import { CartLines } from '../cart/CartLines';
import { kegFits, kegLine, kegRequest, kegsOf, soldByKegs, stepKeg } from '../cart/kegs';
import { KegPurchase } from './KegPurchase';
import { renderScreen } from '../../test/render';
import { get, method, stubFetch } from '../../test/http';

const item = {
  id: 'drink', name: 'Лимонад', unit: 'л', price: 1000, terms: { tare: { name: 'Кег 30 л', deposit: 15000, returnDays: 14 } },
  wholesale: { unit: 'кег', packQty: 30, pieceUnit: 'л', retail: true, tiers: [{ from: 1, price: 24000 }], more: [
    { unit: 'кег', packQty: 50, tiers: [{ from: 1, price: 37500 }], tareName: 'Кег 50 л', tareDeposit: 20000 },
    { unit: 'кег', packQty: 20, tiers: [{ from: 2, price: 17000 }], tareName: 'Кег 20 л', tareDeposit: 12000 },
  ] },
} as unknown as ShowcaseCardDto;
const line = {
  itemId: 'drink', name: 'Лимонад', quantity: 80, unit: 'л', mode: 'WHOLESALE', priceAtAdding: 1000, price: 1000, priceChanged: false, total: 61500,
  split: { packs: 1, packUnit: 'кег', packQty: 30, packPrice: 24000, packFrom: 1, rest: 0, more: [{ packs: 1, packUnit: 'кег', packQty: 50, packPrice: 37500, packFrom: 1 }] },
  tares: [{ name: 'Кег 30 л', qty: 1, deposit: 15000, amount: 15000 }],
} as unknown as CartLineDto;
const empty = { lines: [], total: 0, skipped: [] };
const full = { lines: [line], total: 61500, skipped: [] };
const digits = (text: string | null) => text?.replace(/\D/g, '');

describe('правила кег', () => {
  it('виды от маленькой к большой, у каждого свой залог; счётчик шагает через минимум', () => {
    expect(kegsOf(item).map((keg) => [keg.packQty, keg.deposit])).toEqual([[20, 12000], [30, 15000], [50, 20000]]);
    expect(stepKeg(2, 0, 1)).toBe(2);
    expect(stepKeg(2, 2, -1)).toBe(0);
    expect(stepKeg(2, 3, -1)).toBe(2);
  });

  it('в розницу — не кеги; строка с розничным остатком — не кеги; пустой состав убирает строку', () => {
    expect(soldByKegs(item, 'WHOLESALE')).toBe(true);
    expect(soldByKegs(item, 'RETAIL')).toBe(false);
    expect(kegLine({ ...line, split: { ...line.split!, rest: 5 } })).toBeUndefined();
    expect(kegRequest([{ packQty: 30, count: 0 }], 'WHOLESALE')).toEqual({ quantity: 0, mode: 'WHOLESALE' });
  });
});

describe('полные кеги', () => {
  it('не считали или без числа — не мешаем; сосчитали — не больше полных', () => {
    expect(kegFits(undefined, 99)).toBe(true);
    expect(kegFits({ available: true }, 99)).toBe(true);
    expect(kegFits({ available: true, count: 2 }, 2)).toBe(true);
    expect(kegFits({ available: true, count: 2 }, 3)).toBe(false);
    expect(kegFits({ available: false }, 1)).toBe(false);
  });
});

describe('кеги на экране', () => {
  afterEach(() => vi.unstubAllGlobals());

  async function sent(calls: { init?: RequestInit }[]) {
    await waitFor(() => expect(calls.some((call) => call.init?.method === 'PUT')).toBe(true));
    return JSON.parse(String(calls.find((call) => call.init?.method === 'PUT')?.init?.body));
  }

  it('полная 30 л одна: вторую не прибавить; 50 л нет — «Сообщить, когда будет» про этот объём', async () => {
    const wholesale = item.wholesale!;
    const counted = { ...item, wholesale: { ...wholesale, full: { available: true, count: 1 },
      more: [{ ...wholesale.more[0], full: { available: false, count: 0 } }, wholesale.more[1]] } } as ShowcaseCardDto;
    const { calls } = stubFetch([get('/api/portal/cart', empty), get('/api/portal/restock-subscriptions/drink/packs', []),
      method('PUT', '/api/portal/restock-subscriptions/drink', null)]);
    renderScreen(<KegPurchase item={counted} mode="WHOLESALE" bar="" />);
    expect((await screen.findAllByTestId('keg-full')).map((node) => node.textContent)).toEqual(['есть 1', 'полных сейчас нет']);
    const more = screen.getByRole('button', { name: /Прибавить: Кег · 30/ });
    await userEvent.click(more);
    expect(more).toBeDisabled();
    expect(screen.getByRole('button', { name: /Прибавить: Кег · 50/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Прибавить: Кег · 20/ })).toBeEnabled();
    const notify = screen.getByRole('button', { name: 'Сообщить, когда будет' });
    await waitFor(() => expect(notify).toBeEnabled());
    await userEvent.click(notify);
    await waitFor(() => expect(calls.some((call) => call.url.includes('/restock-subscriptions/drink?packQty=50') && call.init?.method === 'PUT')).toBe(true));
  });

  it('в корзине набрано больше, чем полных, — сказано сколько есть, прибавить нельзя', async () => {
    const over = { ...line, split: { ...line.split!, packs: 3, full: { available: true, count: 2 } } } as CartLineDto;
    stubFetch([get('/api/portal/cart', { ...full, lines: [over] })]);
    renderScreen(<CartLines editable />);
    expect(await screen.findByText('Полных только 2 — уберите лишние')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Прибавить: Кег · 30/ })).toBeDisabled();
  });

  it('2 кеги по 30 л — товар 48 000, залог 30 000, итого 78 000; уходят виды', async () => {
    const { calls } = stubFetch([method('PUT', '/api/portal/cart/lines/drink', full), get('/api/portal/cart', empty)]);
    renderScreen(<KegPurchase item={item} mode="WHOLESALE" bar="" />);
    const more = await screen.findByRole('button', { name: /Прибавить: Кег · 30/ });
    await userEvent.click(more);
    await userEvent.click(more);
    expect(digits(screen.getByTestId('keg-sum').textContent)).toBe('604800030000');
    expect(digits(screen.getByTestId('item-sum').textContent)).toBe('78000');
    await userEvent.click(screen.getByRole('button', { name: /корзину/ }));
    expect(await sent(calls)).toEqual({ quantity: 60, mode: 'WHOLESALE', packs: [{ packQty: 30, count: 2 }] });
  });

  it('в корзине «+» прибавляет именно эту кегу', async () => {
    const { calls } = stubFetch([method('PUT', '/api/portal/cart/lines/drink', full), get('/api/portal/cart', full)]);
    renderScreen(<CartLines editable />);
    const rows = await screen.findByTestId('keg-rows');
    await userEvent.click(within(rows).getByRole('button', { name: /Прибавить: Кег · 30/ }));
    expect(await sent(calls)).toEqual({ quantity: 110, mode: 'WHOLESALE', packs: [{ packQty: 30, count: 2 }, { packQty: 50, count: 1 }] });
  });
});
