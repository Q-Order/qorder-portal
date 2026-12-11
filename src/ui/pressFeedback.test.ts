import { afterEach, expect, it, vi } from 'vitest';
import { installPressFeedback } from './pressFeedback';

installPressFeedback();
afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ''; });

it('кнопка держит «нажата» не меньше 150 мс, даже при мгновенном тапе', () => {
  vi.useFakeTimers();
  document.body.innerHTML = '<button><span>Ок</span></button><button disabled>Нет</button>';
  const [ok, off] = document.querySelectorAll('button');
  ok.querySelector('span')!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  off.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  document.dispatchEvent(new Event('pointerup'));
  expect(ok.hasAttribute('data-pressed')).toBe(true);
  expect(off.hasAttribute('data-pressed')).toBe(false);
  vi.advanceTimersByTime(160);
  expect(ok.hasAttribute('data-pressed')).toBe(false);
});
