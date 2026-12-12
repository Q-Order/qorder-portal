import { afterEach, describe, expect, it, vi } from 'vitest';
import type { QueryClient } from '@tanstack/react-query';
import { getGetMyPortalOrderQueryKey, getGetPortalCatalogItemQueryKey } from '../../api/generated';
import { watchLinkIntent } from './linkIntent';

afterEach(() => { document.body.innerHTML = ''; });

function setup(html: string) {
  document.body.innerHTML = html;
  const prefetchQuery = vi.fn(() => Promise.resolve());
  const stop = watchLinkIntent({ prefetchQuery } as unknown as QueryClient);
  return { prefetchQuery, stop };
}

describe('намерение перейти по ссылке', () => {
  it('касание ссылки на товар и на заявку грузит их данные; прочие ссылки — нет', () => {
    const { prefetchQuery, stop } = setup('<a href="/catalog/i1"><span id="a">x</span></a><a id="b" href="/orders/o1">y</a><a id="c" href="/cart">z</a>');
    document.getElementById('a')!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    document.getElementById('b')!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    document.getElementById('c')!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    const keys = prefetchQuery.mock.calls.map((call) => (call as unknown as [{ queryKey: unknown }])[0].queryKey);
    expect(keys).toEqual([getGetPortalCatalogItemQueryKey('i1'), getGetMyPortalOrderQueryKey('o1')]);
    stop();
  });

  it('нажатие даёт фото имя перелёта, если на экране его ещё нет', () => {
    const { stop } = setup('<a href="/catalog/i1"><img id="p"></a><a href="/catalog/i2"><img id="q"></a>');
    document.getElementById('p')!.click();
    expect(document.getElementById('p')!.style.viewTransitionName).toBe('qo-item-photo');
    document.getElementById('q')!.click();
    expect(document.getElementById('q')!.style.viewTransitionName).toBe('');
    stop();
  });

  it('летит само фото, а не размытое превью перед ним', () => {
    const { stop } = setup('<a href="/catalog/i1"><img id="pre" data-preview><img id="ph" data-photo></a>');
    document.getElementById('pre')!.click();
    expect(document.getElementById('ph')!.style.viewTransitionName).toBe('qo-item-photo');
    expect(document.getElementById('pre')!.style.viewTransitionName).toBe('');
    stop();
  });
});
