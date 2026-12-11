/**
 * Нажатие видно на любой кнопке (просьба владельца 2026-12-11).
 *
 * Одного `:active` мало: при быстром тапе он держится миллисекунды, а Safari на iPhone
 * его вовсе не включает. Поэтому на нажатие кнопка получает `data-pressed` и держит его
 * не меньше MIN_MS — вдавливание успевают увидеть. Стиль — в index.css рядом с `:active`.
 */
const TARGET = 'button, a[href], [role="button"], summary';
const MIN_MS = 150;

export function installPressFeedback(root: Document = document): void {
  root.addEventListener('pointerdown', (event) => {
    const el = (event.target as Element | null)?.closest?.(TARGET);
    if (!el || el.matches(':disabled, [aria-disabled="true"]')) return;
    const start = performance.now();
    el.setAttribute('data-pressed', '');
    const release = () => {
      root.removeEventListener('pointerup', release);
      root.removeEventListener('pointercancel', release);
      setTimeout(() => el.removeAttribute('data-pressed'), Math.max(0, MIN_MS - (performance.now() - start)));
    };
    root.addEventListener('pointerup', release);
    root.addEventListener('pointercancel', release);
  }, { passive: true });
}
