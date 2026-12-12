import { act, render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useChanged } from './useChanged';

describe('значение только что сменилось', () => {
  it('при первом показе — нет, после смены — на время, потом снова нет', () => {
    vi.useFakeTimers();
    try {
      const { result, rerender } = renderHook(({ value }) => useChanged(value, 1000), { initialProps: { value: 'review' } });
      expect(result.current).toBe(false);
      rerender({ value: 'review' });
      expect(result.current).toBe(false);
      rerender({ value: 'accepted' });
      expect(result.current).toBe(true);
      act(() => { vi.advanceTimersByTime(1100); });
      expect(result.current).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});

it('с памятью смена видна и у пересозданной строки, а первый показ — без вспышки', () => {
  const Probe = ({ value }: { value: string }) => <i data-testid="probe">{String(useChanged(value, 1600, 'row:test-memo'))}</i>;
  const first = render(<Probe value="check" />);
  expect(screen.getByTestId('probe')).toHaveTextContent('false');
  first.unmount();
  render(<Probe value="answer" />);
  expect(screen.getByTestId('probe')).toHaveTextContent('true');
});
