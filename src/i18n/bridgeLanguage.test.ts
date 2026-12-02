import { afterEach, expect, it, vi } from 'vitest';
import i18n from './index';

afterEach(async () => {
  delete window.QOrderBridge;
  await i18n.changeLanguage('ru');
});

it('смена языка уходит в мобильное приложение: его замок и PIN идут за кабинетом', async () => {
  const setLanguage = vi.fn();
  window.QOrderBridge = { setLanguage };

  await i18n.changeLanguage('kk');

  expect(setLanguage).toHaveBeenLastCalledWith('kk');
});

it('в браузере моста нет — смена языка ничего не роняет', async () => {
  await expect(i18n.changeLanguage('en')).resolves.toBeDefined();
});
