import { expect, it } from 'vitest';
import { cn } from './cn';

it('ступень текста и цвет не вытесняют друг друга', () => {
  for (const size of ['2xs', 'caption', 'body', 'lead', 'title', 'display', 'hero', 'jumbo']) {
    expect(cn('text-[#1A1917]', `text-${size}`)).toBe(`text-[#1A1917] text-${size}`);
  }
});
