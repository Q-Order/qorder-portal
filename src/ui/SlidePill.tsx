import { useLayoutEffect, useRef } from 'react';
import { cn } from './cn';

const SELECTED = '[aria-checked="true"],[aria-selected="true"],[aria-pressed="true"]';

/**
 * Подложка выбранного варианта, которая переезжает к новому выбору, а не перекрашивает его на месте.
 *
 * Ставится первым ребёнком группы с `relative`; варианты — тоже `relative`, иначе подложка ляжет поверх
 * них, и без своей заливки у выбранного. Выбор читает из `aria-checked/selected/pressed`, поэтому
 * группе ничего не передаёт: следит за атрибутами и размерами сама. Первое место — без перелёта.
 */
export function SlidePill({ className }: { className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const pill = ref.current;
    const group = pill?.parentElement;
    if (!pill || !group) return;
    let first = true;
    const place = () => {
      const on = group.querySelector<HTMLElement>(SELECTED);
      if (!on) { pill.style.opacity = '0'; return; }
      pill.style.transition = first ? 'none' : '';
      pill.style.opacity = '1';
      // Дробно: `offset*` округляют, и при рамке в 1,5 точки подложка съезжала на точку.
      // Размер — из стиля, место — по центру: вдавленная кнопка сжата вокруг центра.
      const box = getComputedStyle(group);
      const size = getComputedStyle(on);
      const width = parseFloat(size.width);
      const height = parseFloat(size.height);
      const g = group.getBoundingClientRect();
      const r = on.getBoundingClientRect();
      const x = r.left + r.width / 2 - g.left - parseFloat(box.borderLeftWidth) - width / 2;
      const y = r.top + r.height / 2 - g.top - parseFloat(box.borderTopWidth) - height / 2;
      pill.style.width = `${width}px`;
      pill.style.height = `${height}px`;
      pill.style.transform = `translate(${x}px, ${y}px)`;
      // Первое место — применить сразу, пока переход выключен: иначе следующий `place()` вернёт
      // переход раньше, чем браузер применит стиль, и подложка вылетит из угла, растя от нуля.
      if (first) void pill.offsetWidth;
      first = false;
    };
    place();
    const attrs = new MutationObserver(place);
    attrs.observe(group, { subtree: true, attributes: true, attributeFilter: ['aria-checked', 'aria-selected', 'aria-pressed'] });
    // Ширина вариантов меняется от крупного шрифта, смены языка и пришедших чисел.
    const sizes = new ResizeObserver(place);
    sizes.observe(group);
    group.querySelectorAll('button').forEach((button) => sizes.observe(button));
    return () => { attrs.disconnect(); sizes.disconnect(); };
  }, []);
  return (
    <span ref={ref} aria-hidden="true"
      className={cn('pointer-events-none absolute left-0 top-0 opacity-0 transition-[transform,width,height] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]', className)} />
  );
}
