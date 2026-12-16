import { act, render, screen, waitFor } from '@testing-library/react';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { expect, it } from 'vitest';
import { useGoBack } from './sectionBack';

function Screen() {
  const back = useGoBack();
  return <button type="button" onClick={back}>Назад</button>;
}

it('стрелка идёт к предыдущему экрану, пропуская отбор; без истории — на «Главную»', async () => {
  window.history.replaceState(null, '', '/debt');
  const router = createBrowserRouter([{ path: '*', element: <Screen /> }]);
  render(<RouterProvider router={router} />);
  const at = () => window.location.pathname + window.location.search;
  const press = () => act(async () => { screen.getByRole('button').click(); });

  for (const to of ['/catalog', '/catalog?sale=1', '/catalog/item-1', '/catalog/item-2', '/orders', '/orders?page=2']) {
    await act(() => router.navigate(to));
  }
  for (const expected of ['/catalog/item-2', '/catalog/item-1', '/catalog?sale=1', '/debt', '/home']) {
    await press();
    await waitFor(() => expect(at()).toBe(expected));
  }
  // Запасной адрес заменил запись: возвращаться с него некуда, круга нет.
  expect((window.history.state as { idx: number }).idx).toBe(0);
});
