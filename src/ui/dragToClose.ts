import { useEffect, useMemo, useRef } from 'react';

/**
 * Нижний лист тянется пальцем вниз (у него ручка — она это обещает).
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

/** Ближайший прокручиваемый предок внутри листа уже пролистан вниз — тянуть не лист, а его. */
function scrolled(target: EventTarget | null, sheet: HTMLElement): boolean {
  for (let el = target as HTMLElement | null; el && el !== sheet.parentElement; el = el.parentElement) {
    if (el.scrollTop > 0) return true;
  }
  return false;
}

/** Устойчивый callback-ref: перерисовка листа не снимает жест на середине. */
export function useDragToClose(close: () => void, phoneBelow: number) {
  const latest = useRef(close);
  useEffect(() => { latest.current = close; });
  return useMemo(() => dragToClose(() => latest.current(), phoneBelow), [phoneBelow]);
}

/**
 * Callback-ref для `Dialog.Content`. `phoneBelow` — ширина, с которой лист перестаёт быть
 * нижним (на мониторе он окно по центру и не тянется).
 */
export function dragToClose(close: () => void, phoneBelow: number) {
  return (sheet: HTMLElement | null) => {
    if (!sheet) return;
    let start: { x: number; y: number; base: number } | null = null;
    let dragging = false;
    let offset = 0;
    let trail: { y: number; t: number }[] = [];
    // Номер текущего движения: перехваченный или заменённый переход не должен доделывать своё.
    let gen = 0;
    // Уже уезжает закрываться — новое касание его не останавливает.
    let closing = false;

    const settle = (to: number, velocity: number, done?: () => void) => {
      const my = ++gen;
      const path = Math.abs(to - offset);
      const ms = Math.min(350, Math.max(140, velocity > 0 ? (EASE_SLOPE * path * 1000) / velocity : 300));
      sheet.style.transition = `transform ${ms}ms ${EASE}`;
      sheet.style.transform = `translateY(${to}px)`;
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
      if (scrolled(e.target, sheet)) return;
      gen++;
      // Живое положение листа — он мог ещё въезжать или возвращаться.
      const now = getComputedStyle(sheet).transform;
      const base = now && now !== 'none' ? new DOMMatrix(now).m42 : 0;
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY, base };
      dragging = false;
      trail = [];
    };

    const onMove = (e: TouchEvent) => {
      if (!start) return;
      const { clientX: x, clientY: y } = e.touches[0];
      const dy = y - start.y;
      if (!dragging) {
        if (Math.abs(dy) < SLOP && Math.abs(x - start.x) < SLOP) return;
        // Вбок — это ряд чипов или фото; вверх от покоя — прокрутка содержимого.
        if (Math.abs(x - start.x) > Math.abs(dy) || (dy < 0 && start.base <= 0)) { start = null; return; }
        dragging = true;
        sheet.dataset.dragged = '';
        // Пока тянут — кнопка, с которой начали, не стоит вдавленной (стиль в index.css).
        sheet.dataset.dragging = '';
        sheet.style.transition = 'none';
      }
      e.preventDefault();
      const raw = start.base + dy;
      offset = raw >= 0 ? raw : rubberband(raw, 40);
      sheet.style.transform = `translateY(${offset}px)`;
      const t = e.timeStamp;
      trail.push({ y, t });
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
      const velocity = first && last && last.t > first.t ? ((last.y - first.y) * 1000) / (last.t - first.t) : 0;
      const height = sheet.offsetHeight;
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
