/**
 * Раскрытый `<select>` там, где его список рисует страница (`appearance: base-select`, стили — «Выпадающие меню»).
 *
 * Escape из списка доходил бы до карточки под ним — закрывались бы оба. Нажатие мимо списка попадало бы
 * в кнопку под ним (на телефоне — под затемнением); у системного списка оно только закрывает, так и здесь.
 * Сам список закрывает браузер.
 * Файл одинаков во front, portal и admin.
 */
export function installSelectPicker(): void {
  if (typeof CSS === 'undefined' || !CSS.supports?.('appearance', 'base-select')) return;

  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && event.target instanceof HTMLOptionElement) event.stopImmediatePropagation();
  }, true);

  let outside = false;
  window.addEventListener('pointerdown', (event) => {
    const open = document.querySelector('select:open');
    outside = !!open && !open.contains(event.target as Node);
    if (outside) event.stopImmediatePropagation();
  }, true);
  for (const type of ['mousedown', 'mouseup', 'click'] as const) {
    window.addEventListener(type, (event) => {
      if (!outside) return;
      // Правая кнопка или прокрутка `click` не дают, и отметка осталась бы до следующего нажатия с клавиатуры (у него `detail` 0).
      if (type === 'click' && event.detail === 0) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (type === 'click') outside = false;
    }, true);
  }
}
