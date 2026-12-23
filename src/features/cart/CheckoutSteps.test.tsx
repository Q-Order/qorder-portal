import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CheckoutPage } from './CheckoutPage';
import { renderScreen } from '../../test/render';
import { get, method, stubFetch } from '../../test/http';

const pickupOnly = { mode: 'PICKUP_ONLY', methods: [], pickupPoints: [] };
const cart = {
  lines: [{ itemId: 'item-1', name: 'Цемент М400', quantity: 5, unit: 'мешок', priceAtAdding: 2500, price: 2500,
    priceChanged: false, total: 12500 }],
  total: 12500, skipped: [], vatPayer: true,
};

const current = () => within(screen.getByRole('list', { name: 'Шаги оформления' }))
  .getAllByRole('listitem').find((step) => step.getAttribute('aria-current') === 'step');

/** Телефон («Вариант Б»): «Товары» → «Как получить» → «Отправить», кнопкой «Дальше». */
describe('оформление по шагам на телефоне', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('ведёт по трём шагам, «Назад» — на шаг раньше, «Изменить» — к способу получения', async () => {
    const { calls } = stubFetch([
      get('/api/portal/cart', cart),
      get('/api/portal/delivery', pickupOnly),
      method('POST', '/api/portal/orders', { draftId: 'draft-1', revision: 1, total: 12500 }),
    ]);
    renderScreen(<CheckoutPage />);

    // Шаг 1 — товары; отправки ещё нет.
    expect(await screen.findByRole('heading', { name: 'Корзина' })).toBeInTheDocument();
    expect(await screen.findByRole('region', { name: 'Состав заявки' })).toBeInTheDocument();
    expect(current()).toHaveTextContent('Товары');
    expect(screen.queryByRole('button', { name: /отправить заявку/i })).not.toBeInTheDocument();

    await userEvent.click(await screen.findByRole('button', { name: /дальше/i }));
    expect(screen.getByRole('heading', { name: 'Как получить?' })).toBeInTheDocument();
    expect(current()).toHaveTextContent('Как получить');
    expect(screen.queryByRole('region', { name: 'Состав заявки' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Назад' }));
    expect(screen.getByRole('heading', { name: 'Корзина' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /дальше/i }));
    await userEvent.click(screen.getByRole('button', { name: /дальше/i }));
    expect(screen.getByRole('heading', { name: 'Проверьте заявку' })).toBeInTheDocument();
    expect(current()).toHaveTextContent('Отправить');
    // «Только самовывоз» — способ выбран магазином, а не «не выбрано»; показано, что именно.
    expect(screen.getByText('Как получите').nextElementSibling).toHaveTextContent(/^Самовывоз$/);
    expect(screen.getByTestId('total')).toHaveTextContent('12 500');

    await userEvent.click(screen.getByRole('button', { name: 'Изменить' }));
    expect(screen.getByRole('heading', { name: 'Как получить?' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /дальше/i }));

    await userEvent.type(screen.getByLabelText(/пожелания продавцу/i), 'позвоните за час');
    await userEvent.click(screen.getByRole('button', { name: /отправить заявку/i }));
    await waitFor(() => {
      const submit = calls.find((call) => call.init?.method === 'POST');
      expect(JSON.parse(String(submit?.init?.body))).toEqual({ note: 'позвоните за час', credit: false });
    });
    expect(await screen.findByText(/заявка отправлена/i)).toBeInTheDocument();
  });

  it('напоминание «товары 18+» — над кнопкой отправки', async () => {
    const adult = { ...cart.lines[0], terms: { hit: false, novelty: false, ageRestricted: true, minAge: 18 } };
    stubFetch([get('/api/portal/cart', { ...cart, lines: [adult] }), get('/api/portal/delivery', pickupOnly)]);
    renderScreen(<CheckoutPage />);

    await userEvent.click(await screen.findByRole('button', { name: /дальше/i }));
    await userEvent.click(screen.getByRole('button', { name: /дальше/i }));
    const notice = screen.getByText(/В заявке есть товары 18\+/);
    const send = screen.getByRole('button', { name: /отправить заявку/i });
    expect(notice.compareDocumentPosition(send) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('из двух точек ни одна не выбрана — «Дальше» ждёт точку', async () => {
    stubFetch([
      get('/api/portal/cart', cart),
      get('/api/portal/delivery', { ...pickupOnly, pickupPoints: [
        { id: 'point-1', name: 'Склад на Сейфуллина', address: 'ул. Сейфуллина, 100' },
        { id: 'point-2', name: 'Магазин на Абая', address: 'пр. Абая, 1' },
      ] }),
    ]);
    renderScreen(<CheckoutPage />);

    await userEvent.click(await screen.findByRole('button', { name: /дальше/i }));
    expect(screen.getByText('Выберите, откуда заберёте заявку')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /дальше/i })).toBeDisabled();

    await userEvent.click(screen.getByRole('radio', { name: /Магазин на Абая/ }));
    await userEvent.click(screen.getByRole('button', { name: /дальше/i }));
    expect(screen.getByRole('heading', { name: 'Проверьте заявку' })).toBeInTheDocument();
    expect(screen.queryByText('Выберите, откуда заберёте заявку')).not.toBeInTheDocument();
  });

  it('ушла розничная заявка — ниже кнопка к оптовой, что осталась в корзине', async () => {
    const retail = { ...cart.lines[0], mode: 'RETAIL' };
    const wholesale = { ...cart.lines[0], itemId: 'item-2', name: 'Носки', mode: 'WHOLESALE', total: 30000 };
    const both = { ...cart, lines: [retail, wholesale], total: 42500 };
    const left = { ...cart, lines: [wholesale], total: 30000 };
    const cartRule = get('/api/portal/cart', both);
    localStorage.setItem('qo.orderMode.supplier-1', 'RETAIL');
    stubFetch([
      get('/api/portal/cart/part', { ...cart, lines: [retail] }),
      cartRule,
      get('/api/portal/delivery', pickupOnly),
      { match: (url, init) => {
        const hit = url.includes('/api/portal/orders') && init?.method === 'POST';
        if (hit) cartRule.body = left;
        return hit;
      }, body: { draftId: 'draft-1', revision: 1, total: 12500 } },
    ]);
    renderScreen(<CheckoutPage />);

    await userEvent.click(await screen.findByRole('button', { name: /дальше/i }));
    await userEvent.click(screen.getByRole('button', { name: /дальше/i }));
    await userEvent.click(screen.getByRole('button', { name: /отправить заявку/i }));

    expect(await screen.findByText(/заявка отправлена/i)).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Оформить оптовую заявку · позиций: 1' })).toBeInTheDocument();
    localStorage.removeItem('qo.orderMode.supplier-1');
  });

  it('«Как получить» — два экрана: где и когда, затем грузчики; без них — сразу к отправке', async () => {
    const delivery = {
      mode: 'ENABLED', pickupPoints: [],
      methods: [{ id: 'method-1', name: 'Доставка по городу', pickup: false, requiresAddress: false, requiresFloor: false,
        requiresTimeSlot: false, price: 1500, freeFromAmount: 20000, negotiable: false, zones: [], slots: [],
        loaders: { mode: 'ON_REQUEST', tariff: 'FIXED', amount: 3000, provider: 'OWN', payee: 'SELLER' } }],
    };
    stubFetch([get('/api/portal/cart', cart), get('/api/portal/delivery', delivery)]);
    renderScreen(<CheckoutPage />);

    // Низ корзины по макету: итог заявки и «Дальше: как получить».
    await waitFor(() => expect(screen.getByTestId('goods-total')).toHaveTextContent(/12\s500/));
    await userEvent.click(screen.getByRole('button', { name: 'Дальше: как получить' }));
    expect(screen.getByRole('heading', { name: 'Как получить?' })).toBeInTheDocument();
    // Над «Дальше» — стоимость и сколько не хватает до бесплатной.
    expect(await screen.findByTestId('delivery-foot')).toHaveTextContent(/Доставка 1\s500.*бесплатно от 20\s000.*не хватает 7\s500/);
    // Единственный способ выбирается сам; грузчики — не здесь, а на следующем экране.
    await waitFor(() => expect(screen.queryByLabelText('Нужны грузчики')).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole('button', { name: /дальше/i }));

    expect(screen.getByRole('heading', { name: 'Грузчики и перевозчик' })).toBeInTheDocument();
    expect(current()).toHaveTextContent('Как получить');
    await userEvent.click(screen.getByLabelText('Нужны грузчики'));

    await userEvent.click(screen.getByRole('button', { name: /дальше/i }));
    expect(screen.getByRole('heading', { name: 'Проверьте заявку' })).toBeInTheDocument();
    expect(screen.getByTestId('loaders-total')).toHaveTextContent(/3\s000/);

    // «Назад» с проверки — на экран грузчиков, а с него — к «где и когда».
    await userEvent.click(screen.getByRole('button', { name: 'Назад' }));
    expect(screen.getByRole('heading', { name: 'Грузчики и перевозчик' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Назад' }));
    expect(screen.getByRole('heading', { name: 'Как получить?' })).toBeInTheDocument();
  });
});
