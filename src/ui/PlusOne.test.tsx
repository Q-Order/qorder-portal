import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { PlusOne } from './PlusOne';

it('«+1» — только когда позиций стало больше, не при открытии и не при удалении', () => {
  const { rerender } = render(<PlusOne value={2} />);
  expect(screen.queryByTestId('plus-one')).toBeNull();
  rerender(<PlusOne value={3} />);
  expect(screen.getByTestId('plus-one')).toHaveTextContent('+1');
  rerender(<PlusOne value={1} />);
  expect(screen.queryByTestId('plus-one')).toBeNull();
  rerender(<PlusOne value={3} />);
  expect(screen.getByTestId('plus-one')).toHaveTextContent('+2');
});

it('первое число после загрузки корзины — отсчёт, а не «+N»', () => {
  const { rerender } = render(<PlusOne value={undefined} />);
  rerender(<PlusOne value={5} />);
  expect(screen.queryByTestId('plus-one')).toBeNull();
  rerender(<PlusOne value={6} />);
  expect(screen.getByTestId('plus-one')).toHaveTextContent('+1');
});
