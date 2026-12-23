import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { OrderTotals } from './OrderTotals';
import { LinePrice } from './OrderRow';

/** Итог заявки с грузчиками: продавцу — строкой в сумме, «напрямую» — под итогом. */
describe('итог заявки с грузчиками', () => {
  it('грузчики продавцу — строкой под доставкой', () => {
    render(<OrderTotals currency="KZT" total={15000} breakdown={{ goodsTotal: 12500, deliveryPrice: 1500, loadersPrice: 1000, loadersPayee: 'SELLER' }} />);

    expect(screen.getByTestId('order-loaders')).toHaveTextContent(/Грузчики\s*1\s000\s₸/);
    expect(screen.queryByTestId('order-loaders-direct')).not.toBeInTheDocument();
  });

  it('грузчики напрямую — под итогом, не в нём', () => {
    render(<OrderTotals currency="KZT" total={14000} breakdown={{ goodsTotal: 12500, deliveryPrice: 1500, loadersPrice: 3000, loadersPayee: 'DIRECT' }} />);

    expect(screen.getByTestId('order-loaders-direct')).toHaveTextContent(/Грузчикам\s*3\s000\s₸/);
    expect(screen.queryByTestId('order-loaders')).not.toBeInTheDocument();
    expect(screen.getByTestId('order-total')).toHaveTextContent(/Продавцу\s*14\s000/);
    expect(screen.getByTestId('order-grand-total')).toHaveTextContent(/^17\s000\s₸$/);
  });

  it('свой перевозчик клиента — отдельно, по его тарифу; всего — «от»', () => {
    render(<OrderTotals currency="KZT" total={14000}
      breakdown={{ goodsTotal: 14000, delivery: { carrierName: 'inDriver', transportPayee: 'DIRECT' } }} />);

    expect(screen.queryByTestId('order-delivery')).not.toBeInTheDocument();
    expect(screen.getByTestId('order-delivery-direct')).toHaveTextContent('Перевозчику «inDriver»по его тарифу');
    expect(screen.getByTestId('order-grand-total')).toHaveTextContent(/от 14\s000/);
  });

  it('доставка перевозчику напрямую с суммой — не в «Продавцу», но во «всего»', () => {
    render(<OrderTotals currency="KZT" total={12500}
      breakdown={{ goodsTotal: 12500, deliveryPrice: 1500, delivery: { carrierName: 'СДЭК', transportPayee: 'DIRECT' } }} />);

    expect(screen.queryByTestId('order-delivery')).not.toBeInTheDocument();
    expect(screen.getByTestId('order-grand-total')).toHaveTextContent(/^14\s000\s₸$/);
  });

  it('самовывоз — «Самовывоз — бесплатно», а не «Доставка 0 ₸»', () => {
    render(<OrderTotals currency="KZT" total={22800} breakdown={{ goodsTotal: 24000, deliveryPrice: 0, pickup: true }} />);

    expect(screen.getByTestId('order-delivery')).toHaveTextContent(/^Самовывоз\s*бесплатно$/);
  });

  it('без грузчиков строки нет', () => {
    render(<OrderTotals currency="KZT" total={14000} breakdown={{ goodsTotal: 12500, deliveryPrice: 1500 }} />);

    expect(screen.queryByTestId('order-loaders')).not.toBeInTheDocument();
    expect(screen.queryByTestId('order-loaders-direct')).not.toBeInTheDocument();
  });

  it('НДС в цене товаров — «в т.ч. НДС», иначе — «НДС»', () => {
    const { unmount } = render(<OrderTotals currency="KZT" total={135000} breakdown={{ goodsTotal: 135000, vatAmount: 18620.69, goodsVatMode: 'INCLUDED' }} />);
    expect(screen.getByTestId('order-vat')).toHaveTextContent(/в т\.ч\. НДС/);
    unmount();

    render(<OrderTotals currency="KZT" total={156600} breakdown={{ goodsTotal: 135000, vatAmount: 21600, goodsVatMode: 'ON_TOP' }} />);
    expect(screen.getByTestId('order-vat')).not.toHaveTextContent('в т.ч.');
  });
});

describe('залог за тару', () => {
  const keg = { name: 'Кег 30 л', deposit: 15000, returnDays: 14 };
  it('после товара: залог, возврат за пустые и всего к оплате', () => {
    render(<OrderTotals currency="KZT" total={48000}
      breakdown={{ goodsTotal: 48000, tare: [{ ...keg, qty: 2, amount: 30000, back: 1, refund: 15000 }] }} />);
    expect(screen.getByTestId('order-total')).toHaveTextContent(/48\s000/);
    expect(screen.getByTestId('order-tare-back')).toHaveTextContent(/Кег 30 л × 1\s*−15\s000/);
    expect(screen.getByTestId('order-with-deposit')).toHaveTextContent(/^63\s000/);
  });

  it('пустых сдали на большее — вернём, а не минус к оплате', () => {
    render(<OrderTotals currency="KZT" total={5000}
      breakdown={{ goodsTotal: 5000, tare: [{ ...keg, qty: 0, amount: 0, back: 1, refund: 15000 }] }} />);
    expect(screen.getByTestId('order-tare')).toHaveTextContent(/Вернём вам\s*10\s000/);
    expect(screen.getByTestId('order-tare')).not.toHaveTextContent('Залог за тару:');
  });
});

describe('договорённость с продавцом', () => {
  it('скидка по договорённости и «Ваша выгода» — вместе со скидками строк и подарком', () => {
    render(<OrderTotals currency="KZT" total={8000}
      lines={[{ name: 'Цемент', quantity: 10, price: 850, listPrice: 1000 }, { name: 'Песок', quantity: 1, price: 0, listPrice: 500 }]}
      breakdown={{ goodsTotal: 8500, discount: { kind: 'AGREED', percent: 0, amount: 500 } }} />);

    expect(screen.getByTestId('order-discount')).toHaveTextContent(/Скидка по договорённости\s*−500/);
    expect(screen.getByTestId('order-saved')).toHaveTextContent(/Ваша выгода\s*2\s500/);
  });

  it('чья цена — словами, подарок — без нуля', () => {
    const { rerender, container } = render(<LinePrice currency="KZT" line={{ name: 'Цемент', quantity: 1, price: 850, listPrice: 1000, priceSource: 'MANUAL' }} />);
    expect(container).toHaveTextContent('цена для этой заявки');
    rerender(<LinePrice currency="KZT" line={{ name: 'Цемент', quantity: 1, price: 0, listPrice: 1000, priceSource: 'MANUAL' }} />);
    expect(container).toHaveTextContent(/^· подарок$/);
  });
});
