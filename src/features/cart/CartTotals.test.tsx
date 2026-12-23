import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { CartDto, CartLineDto } from '../../api/generated';
import { DepositLine, GoodsLine, VatLine, depositOf } from './CartTotals';

function line(unit: string, quantity: number, price: number, vatRate?: number): CartLineDto {
  return {
    itemId: `${unit}-${quantity}-${price}`, name: 'Позиция', quantity, unit,
    priceAtAdding: price, price, priceChanged: false, total: quantity * price,
    terms: { hit: false, novelty: false, ageRestricted: false, minQuantity: 1, quantityStep: 1 },
    vatRate,
  } as CartLineDto;
}

function cart(lines: CartLineDto[], vatAmount?: number, vatPayer = true): CartDto {
  const total = lines.reduce((sum, l) => sum + l.total, 0);
  return {
    lines, total, goodsTotal: total, volumeGoods: total, saleSavings: 0, skipped: [], ageConfirmed: false, vatAmount, vatPayer, vatIncluded: false, creditLimitExceeded: false,
  } as CartDto;
}

/** Итоги корзины по макету «Каталог v2»: «Товары, N …» и «НДС» сверху цены. */
describe('итоги корзины', () => {
  it('штучные строки складываются в штуки', () => {
    render(<GoodsLine cart={cart([line('шт', 3, 100), line('шт.', 2, 50)])} />);
    expect(screen.getByTestId('cart-goods')).toHaveTextContent('Товары, 5 шт.');
  });

  it('с выгодой видно, сколько вышло бы по обычным ценам; без выгоды строки нет', () => {
    const own = cart([line('шт', 5, 100)]);
    const { unmount } = render(<GoodsLine cart={{ ...own, saleSavings: 120 }} />);
    expect(screen.getByTestId('cart-regular')).toHaveTextContent(/По обычным ценам\s*620/);
    unmount();
    render(<GoodsLine cart={own} />);
    expect(screen.queryByTestId('cart-regular')).not.toBeInTheDocument();
  });

  it('оптовая строка целыми упаковками считается упаковками, а не штуками', () => {
    const socks = { ...line('шт', 40, 3000), mode: 'WHOLESALE', split: { packs: 4, packUnit: 'упаковка', packQty: 10, packPrice: 30000, rest: 0 } } as CartLineDto;
    render(<GoodsLine cart={cart([socks])} />);
    expect(screen.getByTestId('cart-goods')).toHaveTextContent('Товары, 4 упаковки');
  });

  it('упаковки и штуки вместе — позициями', () => {
    const socks = { ...line('шт', 40, 3000), mode: 'WHOLESALE', split: { packs: 4, packUnit: 'упаковка', packQty: 10, packPrice: 30000, rest: 0 } } as CartLineDto;
    render(<GoodsLine cart={cart([socks, line('шт', 2, 100)])} />);
    expect(screen.getByTestId('cart-goods')).toHaveTextContent('Товары, 2 позиции');
  });

  it('смешанные единицы считаются позициями', () => {
    render(<GoodsLine cart={cart([line('шт', 3, 100), line('мешок', 2, 2500)])} />);
    expect(screen.getByTestId('cart-goods')).toHaveTextContent('Товары, 2 позиции');
  });

  it('одна ставка у всех строк — с процентом', () => {
    render(<VatLine cart={cart([line('шт', 5, 2500, 16), line('шт', 1, 100, 16)], 2016)} />);
    const vat = screen.getByTestId('cart-vat');
    expect(vat).toHaveTextContent(/НДС 16%/);
    // Налог сверху, а не «в т.ч.»: он прибавлен к итогу.
    expect(vat).not.toHaveTextContent('в т.ч.');
  });

  it('разные ставки — без процента', () => {
    render(<VatLine cart={cart([line('шт', 5, 2500, 16), line('шт', 3, 1200, 12)], 2432)} />);
    const vat = screen.getByTestId('cart-vat');
    expect(vat).toHaveTextContent(/НДС/);
    expect(vat).not.toHaveTextContent('%');
  });

  it('нет налога — нет строки', () => {
    const { container } = render(<VatLine cart={cart([line('шт', 5, 2500)])} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('у продавца без НДС о налоге ни слова', () => {
    const { container } = render(<VatLine cart={cart([line('шт', 5, 2500, 16)], undefined, false)} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('у плательщика — сумма налога, как раньше', () => {
    render(<VatLine cart={cart([line('шт', 5, 2500, 16), line('шт', 1, 100, 16)], 2016, true)} />);
    expect(screen.getByTestId('cart-vat')).toHaveTextContent(/НДС 16%.*2\s016/);
  });

  it('НДС в цене — «в т.ч.», сумма выделена из цены', () => {
    render(<VatLine cart={{ ...cart([line('шт', 1, 135000, 16)], 18620.69), vatIncluded: true }} />);
    expect(screen.getByTestId('cart-vat')).toHaveTextContent(/в т\.ч\. НДС 16%.*18\s620/);
  });

  it('залог за кеги — отдельной строкой, сроком возврата и вне суммы товаров', () => {
    const keg = (qty: number) => ({ ...line('л', qty * 30, 800), tares: [{ name: 'Кег 30 л', qty, deposit: 15000, amount: qty * 15000, returnDays: 14 }] }) as CartLineDto;
    const kegs = cart([keg(2), keg(1)]);
    render(<DepositLine cart={kegs} />);
    const deposit = screen.getByTestId('cart-deposit');
    expect(deposit).toHaveTextContent('Залог за тару: Кег 30 л × 3');
    expect(deposit).toHaveTextContent(/45\s000/);
    expect(deposit).toHaveTextContent('Вернуть — за 14 дней');
    expect(depositOf(kegs)).toBe(45000);
    expect(kegs.total).toBe(72000);
  });

  it('постоянному клиенту — без залога, но тару вернуть', () => {
    const balloon = { ...line('шт', 2, 5000), tares: [{ name: 'Баллон', qty: 2, deposit: 0, amount: 0 }] } as CartLineDto;
    render(<DepositLine cart={cart([balloon])} />);
    expect(screen.getByTestId('cart-deposit')).toHaveTextContent('Возвратная тара: Баллон × 2без залогаТару нужно вернуть');
  });

  it('без тары строки нет', () => {
    const { container } = render(<DepositLine cart={cart([line('шт', 1, 100)])} />);
    expect(container).toBeEmptyDOMElement();
  });
});
