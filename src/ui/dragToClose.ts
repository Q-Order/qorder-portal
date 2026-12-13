import { useEffect, useMemo, useRef } from 'react';

/**
 * Боковые панели смахиваются к своему краю (ось `x`); нижние листы на телефоне — шторка
 * `BottomSheet` с тремя высотами, как во front. Ось `y` осталась для листа без шторки.
 *
 * Лист идёт за пальцем 1:1; вверх — с упругим сопротивлением. На отпускании
 * скорость пальца продлевается вперёд (как прокрутка с разгона): если лист «долетел бы»
 * ниже середины — уезжает, иначе возвращается. Уезжает и возвращается переходом
 * с той же начальной скоростью, что у пальца, без шва между жестом и движением.
 * Лист можно перехватить на лету — и пока он въезжает, и пока возвращается:
 * отсчёт идёт от того места, где он сейчас на экране.
 *
 * Касаниями, а не pointer-событиями: браузер отдаёт палец прокрутке и шлёт pointercancel,
 * а `touchmove` можно отменить, когда тянем лист, а не листаем содержимое.
 */

/** Куда долетел бы лист после отпускания (функция прокрутки Apple, d — торможение). */
export function project(velocity: number, d = 0.998): number {
  return ((velocity / 1000) * d) / (1 - d);
}

/** Сопротивление за краем: чем дальше тянут, тем меньше лист поддаётся (не больше `dim`). */
export function rubberband(over: number, dim: number, c = 0.55): number {
  return (over * dim * c) / (dim + c * Math.abs(over));
}

/** Закрыть или вернуть: решает точка, куда лист долетел бы с этой скоростью. */
export function shouldClose(offset: number, velocity: number, height: number): boolean {
  return offset > 0 && offset + project(velocity) > height / 2;
}

const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
/** Наклон кривой в начале (y1/x1): скорость старта перехода = наклон × путь / время. */
const EASE_SLOPE = 4;
const SLOP = 10;

/** Ближайший прокручиваемый предок внутри листа уже пролистан по оси жеста — тянуть не лист, а его. */
function scrolled(target: EventTarget | null, sheet: HTMLElement, axis: Axis): boolean {
  for (let el = target as HTMLElement | null; el && el !== sheet.parentElement; el = el.parentElement) {
    if ((axis === 'y' ? el.scrollTop : el.scrollLeft) > 0) return true;
  }
  return false;
}

/**
 * Под пальцем есть горизонтальный список, который ещё может прокрутиться туда, куда тянут:
 * жест его, а не панели (у левой панели «закрыть» и «листать вперёд» — оба влево).
 */
function scrollsAcross(target: EventTarget | null, sheet: HTMLElement, dx: number): boolean {
  for (let el = target as HTMLElement | null; el && el !== sheet.parentElement; el = el.parentElement) {
    if (el.scrollWidth <= el.clientWidth || !/auto|scroll/.test(getComputedStyle(el).overflowX)) continue;
    if (dx < 0 ? el.scrollLeft + el.clientWidth < el.scrollWidth - 1 : el.scrollLeft > 0) return true;
  }
  return false;
}

/** Ось жеста: `y` — нижний лист тянут вниз, `x` — правую панель смахивают вправо. */
type Axis = 'x' | 'y';

/** Устойчивый callback-ref: перерисовка листа не снимает жест на середине. */
export function useDragToClose(close: () => void, phoneBelow: number, axis: Axis = 'y', sign: 1 | -1 = 1) {
  const latest = useRef(close);
  useEffect(() => { latest.current = close; });
  return useMemo(() => dragToClose(() => latest.current(), phoneBelow, axis, sign), [phoneBelow, axis, sign]);
}

/**
 * Callback-ref для `Dialog.Content`. `phoneBelow` — ширина, с которой лист перестаёт быть
 * нижним (на мониторе он окно по центру и не тянется).
 */
export function dragToClose(close: () => void, phoneBelow: number, axis: Axis = 'y', sign: 1 | -1 = 1) {
  // `sign` — в какую сторону закрывается: −1 у левой панели (смахивают влево). Дальше всё
  // считается в «своих» координатах, где закрытие — всегда в плюс.
  const along = (x: number, y: number) => sign * (axis === 'y' ? y : x);
  const across = (x: number, y: number) => (axis === 'y' ? x : y);
  const move = (px: number) => (axis === 'y' ? `translateY(${sign * px}px)` : `translateX(${sign * px}px)`);
  return (sheet: HTMLElement | null) => {
    if (!sheet) return;
    let start: { x: number; y: number; base: number; target: EventTarget | null } | null = null;
    let dragging = false;
    let offset = 0;
    let trail: { p: number; t: number }[] = [];
    // Номер текущего движения: перехваченный или заменённый переход не должен доделывать своё.
    let gen = 0;
    // Уже уезжает закрываться — новое касание его не останавливает.
    let closing = false;

    const settle = (to: number, velocity: number, done?: () => void) => {
      const my = ++gen;
      const path = Math.abs(to - offset);
      const ms = Math.min(350, Math.max(140, velocity > 0 ? (EASE_SLOPE * path * 1000) / velocity : 300));
      sheet.style.transition = `transform ${ms}ms ${EASE}`;
      sheet.style.transform = move(to);
      const end = () => {
        clearTimeout(timer);
        sheet.removeEventListener('transitionend', end);
        if (my !== gen) return;
        if (!start) { sheet.style.transition = ''; if (to === 0) sheet.style.transform = ''; }
        done?.();
      };
      // Запас на случай, когда перехода нет (тот же сдвиг) — transitionend тогда не придёт.
      const timer = setTimeout(end, ms + 50);
      sheet.addEventListener('transitionend', end);
    };

    const onStart = (e: TouchEvent) => {
      if (closing || window.innerWidth >= phoneBelow || e.touches.length > 1 || sheet.dataset.state !== 'open') return;
      if (scrolled(e.target, sheet, axis)) return;
      gen++;
      // Живое положение листа — он мог ещё въезжать или возвращаться.
      const now = getComputedStyle(sheet).transform;
      const base = now && now !== 'none' ? sign * (axis === 'y' ? new DOMMatrix(now).m42 : new DOMMatrix(now).m41) : 0;
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY, base, target: e.target };
      dragging = false;
      trail = [];
    };

    const onMove = (e: TouchEvent) => {
      if (!start) return;
      const { clientX: x, clientY: y } = e.touches[0];
      const dy = along(x, y) - along(start.x, start.y);
      const cross = across(x, y) - across(start.x, start.y);
      if (!dragging) {
        if (Math.abs(dy) < SLOP && Math.abs(cross) < SLOP) return;
        // Поперёк — ряд чипов, фото или прокрутка списка; назад от покоя — прокрутка содержимого.
        if (Math.abs(cross) > Math.abs(dy) || (dy < 0 && start.base <= 0)) { start = null; return; }
        if (axis === 'x' && scrollsAcross(start.target, sheet, x - start.x)) { start = null; return; }
        dragging = true;
        sheet.dataset.dragged = '';
        // Пока тянут — кнопка, с которой начали, не стоит вдавленной (стиль в index.css).
        sheet.dataset.dragging = '';
        sheet.style.transition = 'none';
      }
      e.preventDefault();
      const raw = start.base + dy;
      offset = raw >= 0 ? raw : rubberband(raw, 40);
      sheet.style.transform = move(offset);
      const t = e.timeStamp;
      trail.push({ p: along(x, y), t });
      while (trail.length > 2 && t - trail[0].t > 80) trail.shift();
    };

    const onEnd = () => {
      if (!start) return;
      start = null;
      if (!dragging) return;
      dragging = false;
      delete sheet.dataset.dragging;
      const first = trail[0];
      const last = trail[trail.length - 1];
      const velocity = first && last && last.t > first.t ? ((last.p - first.p) * 1000) / (last.t - first.t) : 0;
      const height = axis === 'y' ? sheet.offsetHeight : sheet.offsetWidth;
      if (shouldClose(offset, velocity, height)) {
        closing = true;
        settle(height, velocity, () => { sheet.dataset.flung = ''; close(); });
      } else {
        settle(0, -velocity);
      }
    };

    sheet.addEventListener('touchstart', onStart, { passive: true });
    sheet.addEventListener('touchmove', onMove, { passive: false });
    sheet.addEventListener('touchend', onEnd);
    sheet.addEventListener('touchcancel', onEnd);
    return () => {
      sheet.removeEventListener('touchstart', onStart);
      sheet.removeEventListener('touchmove', onMove);
      sheet.removeEventListener('touchend', onEnd);
      sheet.removeEventListener('touchcancel', onEnd);
    };
  };
}
