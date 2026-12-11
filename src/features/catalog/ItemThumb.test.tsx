import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ItemThumb } from './ItemThumb';

/** Листание снимков прямо в плитке (решение владельца 2026-10-30). */
describe('снимки в плитке', () => {
  const photos = ['https://cdn.example/a.jpg', 'https://cdn.example/b.jpg', 'https://cdn.example/c.jpg'];

  it('точка на каждый снимок — только показатель: не кнопки, нажатие открывает карточку (2026-12-12)', async () => {
    const open = vi.fn();
    render(<div onClick={open}><ItemThumb itemId="i1" src={photos[0]} photos={photos} /></div>);

    const dots = screen.getByTestId('photo-dots');
    expect(dots).toHaveAttribute('aria-hidden', 'true');
    expect(dots).toHaveClass('pointer-events-none');
    expect(dots.children).toHaveLength(3);
    expect(dots.children[0]).toHaveAttribute('data-current');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();

    await userEvent.click(dots.children[2]);
    expect(open).toHaveBeenCalled();
  });

  it('один снимок — ни ленты, ни точек', () => {
    render(<ItemThumb itemId="i1" src={photos[0]} photos={photos.slice(0, 1)} />);
    expect(screen.queryByTestId('photo-strip')).not.toBeInTheDocument();
    expect(screen.queryByTestId('photo-dots')).not.toBeInTheDocument();
  });
});
