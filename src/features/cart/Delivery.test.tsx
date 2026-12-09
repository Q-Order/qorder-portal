import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stubWideScreen } from '../../test/wideScreen';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CheckoutPage } from './CheckoutPage';
import { renderScreen } from '../../test/render';
import { get, method, stubFetch } from '../../test/http';

const cart = {
  lines: [{
    itemId: 'item-1',
    name: 'Цемент М400',
    quantity: 5,
    unit: 'мешок',
    priceAtAdding: 2500,
    price: 2500,
    priceChanged: false,
    total: 12500,
  }],
  total: 12500,
  skipped: [],
};

const fixedMethod = {
  id: 'method-1',
  name: 'Доставка по городу',
  pickup: false,
  requiresAddress: true,
  requiresFloor: false,
  requiresTimeSlot: false,
  price: 1500,
  negotiable: false,
  zones: [],
  slots: [],
};

const pickupMethod = {
  id: 'method-2',
  name: 'Самовывоз со склада',
  pickup: true,
  requiresAddress: false,
  requiresFloor: false,
  requiresTimeSlot: false,
  price: 0,
  negotiable: false,
  zones: [],
  slots: [],
};

/**
 * Доставка на оформлении.
 *
 * Проверяется то, что клиент считает обещанием: названная стоимость, итог
 * с нею и вопросы, которых поставщик не задавал. Придуманная цена и лишнее
 * поле стоят одинаково дорого — на них человек принимает решение.
 */
describe('доставка при оформлении', () => {
  afterEach(() => vi.unstubAllGlobals());
  // Монитор: оформление одним экраном. Шаги телефона — в CheckoutSteps.test.tsx.
  beforeEach(() => stubWideScreen());

  it('у поставщика без доставки выбирать нечего, кроме точки', async () => {
    stubFetch([
      get('/api/portal/cart', cart),
      get('/api/portal/delivery', {
        mode: 'PICKUP_ONLY',
        methods: [],
        pickupPoints: [{
          id: 'point-1',
          name: 'Склад на Сейфуллина',
          address: 'ул. Сейфуллина, 100',
          workingHours: 'пн-пт 9:00-18:00',
        }],
      }),
    ]);

    renderScreen(<CheckoutPage />);

    expect(await screen.findByText(/отдаёт заказ самовывозом/i)).toBeInTheDocument();
    // Точка одна — отмечена сама: без неё продавец не примет заявку.
    expect(await screen.findByRole('radio', { name: /Склад на Сейфуллина/ })).toBeChecked();
    expect(screen.queryByLabelText(/адрес доставки/i)).not.toBeInTheDocument();
    // Переключаться некуда: доставки у поставщика нет, и кнопка это признаёт.
    expect(screen.getByRole('button', { name: 'Доставка' })).toBeDisabled();
  });

  it('из нескольких точек ни одна не отмечена — отправка ждёт выбора', async () => {
    stubFetch([
      get('/api/portal/cart', cart),
      get('/api/portal/delivery', {
        mode: 'PICKUP_ONLY',
        methods: [],
        pickupPoints: [
          { id: 'point-1', name: 'Склад на Сейфуллина', address: 'ул. Сейфуллина, 100' },
          { id: 'point-2', name: 'Магазин на Абая', address: 'пр. Абая, 1' },
        ],
      }),
    ]);

    renderScreen(<CheckoutPage />);

    expect(await screen.findByText('Выберите, откуда заберёте заявку')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Отправить заявку/ })).toBeDisabled();
    await userEvent.click(screen.getByRole('radio', { name: /Магазин на Абая/ }));
    expect(screen.queryByText('Выберите, откуда заберёте заявку')).not.toBeInTheDocument();
  });

  /**
   * Доставка и самовывоз — две кнопки, а не список способов: клиент решает
   * «привезут или заберу» раньше, чем «каким тарифом», и общий список
   * заставляет прочитать все строки, чтобы принять первое решение.
   */
  it('переключатель разводит доставку и самовывоз', async () => {
    stubFetch([
      get('/api/portal/cart', cart),
      get('/api/portal/delivery', {
        mode: 'ENABLED',
        methods: [fixedMethod, pickupMethod],
        pickupPoints: [{ id: 'point-1', name: 'Склад на Сейфуллина', address: 'ул. Сейфуллина, 100' }],
      }),
    ]);

    renderScreen(<CheckoutPage />);

    await userEvent.click(await screen.findByRole('button', { name: 'Доставка' }));
    expect(await screen.findByLabelText(/адрес доставки/i)).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /Склад на Сейфуллина/ })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Самовывоз' }));

    expect(await screen.findByRole('radio', { name: /Склад на Сейфуллина/ })).toBeChecked();
    // Адрес принадлежал прежнему способу: у самовывоза его не спрашивают,
    // и оставленный он уехал бы поставщику ответом на незаданный вопрос.
    expect(screen.queryByLabelText(/адрес доставки/i)).not.toBeInTheDocument();
  });

  it('адрес сначала ищут на карте, «Ввести вручную» в окне карты открывает поле для набора', async () => {
    stubFetch([
      get('/api/portal/cart', cart),
      get('/api/portal/delivery', { mode: 'ENABLED', methods: [fixedMethod], pickupPoints: [] }),
    ]);

    renderScreen(<CheckoutPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Доставка' }));
    const field = await screen.findByLabelText(/адрес доставки/i);
    expect(field).toHaveAttribute('readonly');

    await userEvent.click(field);
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Ввести вручную' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(field).not.toHaveAttribute('readonly');
    await userEvent.type(field, 'ул. Абая, 1');
    expect(field).toHaveValue('ул. Абая, 1');
  });

  it('«только самовывоз» — в расчёте строка «Самовывоз», а не «Доставка — по договорённости»', async () => {
    stubFetch([
      get('/api/portal/cart', cart),
      get('/api/portal/delivery', { mode: 'PICKUP_ONLY', methods: [], pickupPoints: [] }),
    ]);

    renderScreen(<CheckoutPage />);

    const row = await screen.findByTestId('delivery-total');
    await waitFor(() => expect(row).toHaveTextContent('бесплатно'));
    expect(row.parentElement).toHaveTextContent(/^Самовывоз/);
    expect(row).not.toHaveTextContent(/по договорённости/i);
    // «Что будет дальше» — о самовывозе, без «или привезут».
    expect(screen.getByText('Когда заявка готова — заберёте её сами.')).toBeInTheDocument();
    expect(screen.queryByText(/Стоимость доставки поставщик добавит/)).not.toBeInTheDocument();
  });

  it('стоимость способа входит в итог и уходит в заявку', async () => {
    const { calls } = stubFetch([
      get('/api/portal/cart', cart),
      get('/api/portal/delivery', { mode: 'ENABLED', methods: [fixedMethod], pickupPoints: [] }),
      method('POST', '/api/portal/orders', { draftId: 'draft-1', revision: 1, total: 14000 }),
    ]);

    renderScreen(<CheckoutPage />);

    // Единственный способ доставки выбирается вместе с самой доставкой:
    // спрашивать «какой из одного» незачем.
    await userEvent.click(await screen.findByRole('button', { name: 'Доставка' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Ввести вручную' }));
    await userEvent.type(screen.getByLabelText(/адрес доставки/i), 'ул. Абая, 1');

    await waitFor(() => expect(screen.getByTestId('delivery-total')).toHaveTextContent('1 500'));
    expect(screen.getByTestId('total')).toHaveTextContent('14 000');


    await userEvent.click(screen.getByRole('button', { name: /отправить заявку/i }));

    await waitFor(() => {
      const submit = calls.find((call) => call.init?.method === 'POST');
      expect(JSON.parse(String(submit?.init?.body)).delivery).toEqual({
        methodId: 'method-1',
        address: 'ул. Абая, 1',
      });
    });
  });

  /**
   * НДС доставки у плательщика — по режиму способа, той же формулой, что сервер:
   * товары 10 000 + НДС 1 600 уже в итоге корзины; доставка 5 000 при 16 %.
   */
  it('НДС доставки «сверху» прибавляется к итогу, «внутри» — только подписан', async () => {
    const payerCart = { ...cart, total: 11600, goodsTotal: 10000, vatAmount: 1600, vatPayer: true, shopVatRate: 16 };
    stubFetch([
      get('/api/portal/cart', payerCart),
      get('/api/portal/delivery', { mode: 'ENABLED', pickupPoints: [],
        methods: [{ ...fixedMethod, requiresAddress: false, price: 5000, deliveryVatMode: 'ON_TOP' }] }),
    ]);
    const first = renderScreen(<CheckoutPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Доставка' }));

    await waitFor(() => expect(screen.getByTestId('delivery-vat')).toHaveTextContent(/НДС на доставку 16%.*800/));
    expect(screen.getByTestId('total')).toHaveTextContent('17 400');
    first.unmount();
    vi.unstubAllGlobals();
    stubWideScreen();

    stubFetch([
      get('/api/portal/cart', payerCart),
      get('/api/portal/delivery', { mode: 'ENABLED', pickupPoints: [],
        methods: [{ ...fixedMethod, requiresAddress: false, price: 5000, deliveryVatMode: 'INCLUDED' }] }),
    ]);
    renderScreen(<CheckoutPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Доставка' }));

    await waitFor(() => expect(screen.getByTestId('delivery-vat')).toHaveTextContent(/в т\.ч\. НДС 689,66/));
    expect(screen.getByTestId('total')).toHaveTextContent('16 600');
  });

  /** Несколько способов доставки — обычный список внутри ветки «Доставка». */
  it('способ выбирается списком, когда их несколько', async () => {
    stubFetch([
      get('/api/portal/cart', cart),
      get('/api/portal/delivery', {
        mode: 'ENABLED',
        methods: [
          { ...fixedMethod, requiresAddress: false },
          { ...fixedMethod, id: 'method-3', name: 'Доставка за город', requiresAddress: false, price: 5000 },
        ],
        pickupPoints: [],
      }),
    ]);

    renderScreen(<CheckoutPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Доставка' }));

    await userEvent.click(await screen.findByRole('radio', { name: /Доставка за город/ }));

    await waitFor(() => expect(screen.getByTestId('delivery-total')).toHaveTextContent('5 000'));
  });

  /**
   * Зона — часть цены, а не справочная подробность: пока она не выбрана,
   * стоимость зонального тарифа неизвестна, и назвать её нечем.
   */
  it('цену зонального тарифа называет выбранная зона', async () => {
    const { calls } = stubFetch([
      get('/api/portal/cart', cart),
      get('/api/portal/delivery', {
        mode: 'ENABLED',
        methods: [{
          ...fixedMethod,
          requiresAddress: false,
          price: undefined,
          zones: [
            { id: 'zone-1', name: 'По городу', price: 3000 },
            { id: 'zone-2', name: 'За городом', price: 7000 },
          ],
        }],
        pickupPoints: [],
      }),
      method('POST', '/api/portal/orders', { draftId: 'draft-1', revision: 1, total: 19500 }),
    ]);

    renderScreen(<CheckoutPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Доставка' }));

    // Зона не выбрана — цены нет, и ноль вместо неё был бы обещанием.
    await waitFor(() =>
      expect(screen.getByTestId('delivery-total')).toHaveTextContent(/по договорённости/i));

    // Зона — кнопкой «название · цена», как в макете.
    await userEvent.click(await screen.findByRole('radio', { name: /За городом · 7\s000/ }));

    await waitFor(() => expect(screen.getByTestId('delivery-total')).toHaveTextContent('7 000'));
    expect(screen.getByTestId('total')).toHaveTextContent('19 500');


    await userEvent.click(screen.getByRole('button', { name: /отправить заявку/i }));
    await waitFor(() => {
      const submit = calls.find((call) => call.init?.method === 'POST');
      expect(JSON.parse(String(submit?.init?.body)).delivery).toEqual({
        methodId: 'method-1',
        zoneId: 'zone-2',
      });
    });
  });

  /** Порог виден до того, как клиент дошёл до корзины поставщика соседа. */
  it('показывает, сколько не хватает до бесплатной доставки', async () => {
    stubFetch([
      get('/api/portal/cart', cart),
      get('/api/portal/delivery', {
        mode: 'ENABLED',
        methods: [{ ...fixedMethod, requiresAddress: false, freeFromAmount: 20000 }],
        pickupPoints: [],
      }),
    ]);

    renderScreen(<CheckoutPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Доставка' }));

    const plate = await screen.findByTestId('missing-to-free');
    expect(plate).toHaveTextContent('7 500');
    // Плашка — подсказка, а не тревога: тёплая заливка, а не красная.
    expect(plate.className).toContain('bg-accent-soft');
  });

  it('в другой валюте магазина цена способа и «не хватает» — с её знаком', async () => {
    stubFetch([
      get('/api/portal/cart', cart),
      get('/api/portal/delivery', {
        mode: 'ENABLED',
        methods: [{ ...fixedMethod, requiresAddress: false, freeFromAmount: 20000 }],
        pickupPoints: [],
      }),
    ]);

    renderScreen(<CheckoutPage />, { currency: 'RUB' });
    await userEvent.click(await screen.findByRole('button', { name: 'Доставка' }));

    expect(await screen.findByTestId('shipping-row')).toHaveTextContent('1 500 ₽');
    expect(screen.getByTestId('missing-to-free')).toHaveTextContent('7 500 ₽');
  });

  /** Порог пройден — доставка бесплатна, и в итоге это видно. */
  it('за порогом доставка бесплатна', async () => {
    stubFetch([
      get('/api/portal/cart', { ...cart, total: 25000 }),
      get('/api/portal/delivery', {
        mode: 'ENABLED',
        methods: [{ ...fixedMethod, requiresAddress: false, freeFromAmount: 20000 }],
        pickupPoints: [],
      }),
    ]);

    renderScreen(<CheckoutPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Доставка' }));

    await waitFor(() => expect(screen.getByTestId('delivery-total')).toHaveTextContent('0 ₸'));
    expect(screen.getByTestId('total')).toHaveTextContent('25 000');
    expect(screen.queryByTestId('missing-to-free')).not.toBeInTheDocument();
  });

  /**
   * Договорную стоимость кабинет не называет и в итог не кладёт: её называет
   * человек, и подставленный ноль был бы обещанием от имени поставщика.
   */
  it('договорная стоимость в итог не подставляется', async () => {
    stubFetch([
      get('/api/portal/cart', cart),
      get('/api/portal/delivery', {
        mode: 'ENABLED',
        methods: [{
          ...fixedMethod,
          requiresAddress: false,
          price: undefined,
          negotiable: true,
        }],
        pickupPoints: [],
      }),
    ]);

    renderScreen(<CheckoutPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Доставка' }));

    await waitFor(() =>
      expect(screen.getByTestId('delivery-total')).toHaveTextContent(/по договорённости/i));
    expect(screen.getByTestId('total')).toHaveTextContent('12 500');
  });

  /** Спрашивается ровно то, что требует способ: этаж и окно — не всегда. */
  it('спрашивает только обязательные поля способа', async () => {
    stubFetch([
      get('/api/portal/cart', cart),
      get('/api/portal/delivery', {
        mode: 'ENABLED',
        methods: [{
          ...fixedMethod,
          requiresFloor: true,
          requiresTimeSlot: true,
          slots: [{ id: 'slot-1', fromTime: '14:00:00', toTime: '18:00:00' }],
        }],
        pickupPoints: [],
      }),
    ]);

    renderScreen(<CheckoutPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Доставка' }));

    expect(await screen.findByLabelText(/адрес доставки/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/этаж/i)).toBeInTheDocument();
    // Дата и окно стоят парой: одно без другого поставщику ничего не говорит,
    // и разнесённые по разным строкам они читаются как два вопроса подряд.
    const when = screen.getByTestId('delivery-when');
    expect(within(when).getByRole('group', { name: 'Когда' })).toBeInTheDocument();
    expect(within(when).getByRole('radio', { name: 'Сегодня' })).toBeInTheDocument();
    expect(within(within(when).getByRole('group', { name: 'Во сколько' })).getByRole('radio', { name: '14:00–18:00' })).toBeInTheDocument();
  });

  /** Стоимость доставки названа строкой «подпись — сумма», а не в тексте. */
  it('стоимость доставки стоит отдельной строкой', async () => {
    stubFetch([
      get('/api/portal/cart', cart),
      get('/api/portal/delivery', {
        mode: 'ENABLED',
        methods: [{ ...fixedMethod, requiresAddress: false }],
        pickupPoints: [],
      }),
    ]);

    renderScreen(<CheckoutPage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Доставка' }));

    const row = await screen.findByTestId('shipping-row');
    expect(row).toHaveTextContent('Стоимость доставки');
    expect(row).toHaveTextContent('1 500 ₸');
  });
});
