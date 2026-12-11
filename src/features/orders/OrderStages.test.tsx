import { beforeEach, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import i18n from '../../i18n';
import type { PortalTransferDto } from '../../api/generated';
import { OrderTransfers } from './OrderStages';

const day = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('ru');
const at = (instant: string) => new Date(instant).toLocaleDateString('ru');
const BASE: PortalTransferDto = { fromCity: 'Алматы', toCity: 'Шымкент', state: 'REQUESTED', eta: '2026-12-20', lineNos: [1] };

beforeEach(async () => {
  await i18n.changeLanguage('ru');
});

/** Три состояния — словами клиента, с городами, а не складами. */
it('готовим к отправке из города', () => {
  render(<OrderTransfers transfers={[BASE]} names={['Цемент М-500']} />);
  expect(screen.getByText('Цемент М-500: готовим к отправке из Алматы, ожидается к ' + day('2026-12-20'))).toBeInTheDocument();
});

it('выехало — когда и к какому дню', () => {
  render(<OrderTransfers transfers={[{ ...BASE, state: 'SHIPPED', shippedAt: '2026-12-18T09:00:00Z' }]} names={['Цемент М-500']} />);
  expect(screen.getByText(`Цемент М-500: выехало из Алматы в Шымкент ${at('2026-12-18T09:00:00Z')}, ожидается к ${day('2026-12-20')}`)).toBeInTheDocument();
});

it('выехало без даты — срок уточнит менеджер', () => {
  render(<OrderTransfers transfers={[{ ...BASE, state: 'SHIPPED', eta: undefined, shippedAt: '2026-12-18T09:00:00Z' }]} names={['Цемент М-500']} />);
  expect(screen.getByText(`Цемент М-500: выехало из Алматы в Шымкент ${at('2026-12-18T09:00:00Z')}, срок уточнит менеджер`)).toBeInTheDocument();
});

it('прибыло в город', () => {
  render(<OrderTransfers transfers={[{ ...BASE, state: 'RECEIVED', receivedAt: '2026-12-19T09:00:00Z' }]} names={['Цемент М-500']} />);
  expect(screen.getByText(`Цемент М-500: прибыло в Шымкент ${at('2026-12-19T09:00:00Z')}`)).toBeInTheDocument();
});

it('без перемещений — ничего', () => {
  const { container } = render(<OrderTransfers transfers={undefined} names={[]} />);
  expect(container).toBeEmptyDOMElement();
});
