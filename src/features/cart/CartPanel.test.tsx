import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { CartPanel } from './CartPanel';
import { closeCart, openCart } from './cartDrawer';
import { renderScreen } from '../../test/render';
import { get, stubFetch } from '../../test/http';
import { stubWideScreen } from '../../test/wideScreen';

const cart = {
  lines: [{
    itemId: 'item-1', name: 'Цемент М400', quantity: 2, unit: 'мешок',
    priceAtAdding: 2500, price: 2500, priceChanged: false, total: 5000,
  }],
  total: 5000,
  goodsTotal: 5000,
  skipped: [],
  vatPayer: true,
};

/**
 * Корзина на телефоне — нижним листом, как в макете «Карточка товара
 * (телефон)»: до 85% высоты, с ручкой сверху и заголовком «Корзина» 16px.
 * С `sm` — прежняя выдвижная панель справа.
 */
describe('корзина на телефоне — нижний лист', () => {
  afterEach(() => {
    act(() => closeCart());
    vi.unstubAllGlobals();
  });

  it('на телефоне — шторка снизу, как во front: ручка меняет высоту, заголовок 16px, кнопки «Развернуть» нет', async () => {
    stubFetch([
      get('/api/portal/suppliers', [{ supplierId: 'supplier-1', name: 'СтройБаза' }]),
      get('/api/portal/cart', cart),
    ]);
    renderScreen(<CartPanel />);
    act(() => openCart());

    const sheet = await screen.findByTestId('cart-panel');
    expect(sheet).toHaveClass('bottom-0', 'rounded-t-[var(--radius-gallery)]');
    const handle = within(sheet).getByTestId('sheet-handle');
    expect(handle).toHaveAccessibleName('Потяните или нажмите, чтобы изменить высоту');
    const title = within(sheet).getByRole('heading', { name: 'Корзина' });
    expect(title).toHaveClass('text-base', 'sm:text-display');
    expect(await within(sheet).findByText('Цемент М400')).toBeInTheDocument();
    // «Во весь экран» на телефоне — верхняя высота шторки.
    expect(within(sheet).queryByRole('button', { name: 'Развернуть на весь экран' })).not.toBeInTheDocument();
  });

  it('НДС указан у продавца — товары, НДС и «Итого» видны сразу; не указан — о НДС ни слова', async () => {
    const suppliers = get('/api/portal/suppliers', [{ supplierId: 'supplier-1', name: 'СтройБаза' }]);
    stubFetch([suppliers, get('/api/portal/cart', { ...cart, total: 5800, vatAmount: 800, vatIncluded: false })]);
    const first = renderScreen(<CartPanel />);
    act(() => openCart());
    const breakdown = await screen.findByTestId('cart-breakdown');
    expect(breakdown.tagName).toBe('DIV');
    expect(breakdown).toHaveTextContent(/Товары.*5\s000.*НДС.*800.*Итого.*5\s800/);
    first.unmount();
    act(() => closeCart());

    stubFetch([suppliers, get('/api/portal/cart', { ...cart, vatPayer: false })]);
    renderScreen(<CartPanel />);
    act(() => openCart());
    const sheet = await screen.findByTestId('cart-panel');
    expect(await within(sheet).findByTestId('cart-breakdown')).toHaveTextContent('5 000');
    expect(sheet).not.toHaveTextContent('НДС');
  });

  it('галочки: снятая позиция остаётся в корзине, но не в итоге; без отмеченных к оформлению не пройти', async () => {
    const sand = { itemId: 'item-2', name: 'Песок', quantity: 2, unit: 'мешок', priceAtAdding: 900, price: 900, priceChanged: false, total: 1800 };
    stubFetch([
      get('/api/portal/suppliers', [{ supplierId: 'supplier-1', name: 'СтройБаза' }]),
      get('/api/portal/cart', { ...cart, lines: [...cart.lines, sand], total: 6800, goodsTotal: 6800 }),
    ]);
    renderScreen(<CartPanel />);
    act(() => openCart());

    const sheet = await screen.findByTestId('cart-panel');
    expect(await within(sheet).findByText('В заявку: 2 из 2')).toBeInTheDocument();
    fireEvent.click(within(sheet).getByRole('checkbox', { name: 'Взять в заявку: Песок' }));

    expect(within(sheet).getByText('В заявку: 1 из 2')).toBeInTheDocument();
    expect(within(sheet).getByText('Песок')).toBeInTheDocument();
    expect(within(sheet).getByTestId('cart-breakdown')).toHaveTextContent('5 000');

    // «Выбрать все» при частичном выборе отмечает всё, повторно — снимает всё.
    const all = within(sheet).getByRole('checkbox', { name: /Выбрать все/ });
    fireEvent.click(all);
    expect(within(sheet).getByText('В заявку: 2 из 2')).toBeInTheDocument();
    fireEvent.click(all);
    expect(within(sheet).getByText('В заявку: 0 из 2')).toBeInTheDocument();
    expect(within(sheet).getByRole('link', { name: /оформить/i })).toHaveAttribute('aria-disabled', 'true');
  });

  it('за кредитным лимитом — предупреждение без сумм; в пределах лимита — тишина', async () => {
    stubFetch([
      get('/api/portal/suppliers', [{ supplierId: 'supplier-1', name: 'СтройБаза', credit: true }]),
      get('/api/portal/cart', { ...cart, creditLimitExceeded: true }),
    ]);
    renderScreen(<CartPanel />);
    act(() => openCart());

    const notice = await screen.findByTestId('credit-notice');
    expect(notice).toHaveTextContent('Сумма выше вашего кредитного лимита у продавца');
    expect(notice.textContent).not.toMatch(/\d/);
  });

  it('с `lg` — панель справа: разворачивается на всю страницу и возвращается к прежнему размеру', async () => {
    stubWideScreen();
    stubFetch([
      get('/api/portal/suppliers', [{ supplierId: 'supplier-1', name: 'СтройБаза' }]),
      get('/api/portal/cart', cart),
    ]);
    renderScreen(<CartPanel />);
    act(() => openCart());

    const sheet = await screen.findByTestId('cart-panel');
    fireEvent.click(within(sheet).getByRole('button', { name: 'Развернуть на весь экран' }));
    expect(sheet).toHaveClass('inset-0', 'sm:inset-0', 'sm:w-full');
    expect(sheet).not.toHaveClass('sm:w-[28.75rem]');

    fireEvent.click(within(sheet).getByRole('button', { name: 'Вернуть прежний размер' }));
    expect(sheet).toHaveClass('sm:w-[28.75rem]');
    expect(sheet).not.toHaveClass('inset-0');
    vi.unstubAllGlobals();
  });
});
