import * as Dialog from '@radix-ui/react-dialog';
import { animate, motion, MotionGlobalConfig, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from './cn';

/** Высоты шторки — доля высоты экрана; «весь экран» оставляет сверху полоску, чтобы была видна страница. */
const PEEK = 0.4;
const HALF = 0.64;
const TOP_GAP = 40;
/** Высота ручки — она над содержимым и входит в высоту шторки. */
const HANDLE = 24;

/**
 * Пружина по Apple: затухание (1 — без отскока) и отклик в секундах. Через жёсткость, а не
 * длительность: пружина с `duration` в motion начинает с нуля и забывает скорость броска.
 */
function spring(dampingRatio: number, response: number, velocity: number) {
  return {
    type: 'spring' as const,
    stiffness: (2 * Math.PI / response) ** 2,
    damping: (4 * Math.PI * dampingRatio) / response,
    mass: 1,
    velocity,
    restDelta: 0.5,
    restSpeed: 10,
  };
}

/** Куда долетит бросок, как прокрутка в iOS (торможение 0.99 — для шторки). */
export function projectFling(velocity: number, rate = 0.99): number {
  return ((velocity / 1000) * rate) / (1 - rate);
}

/** За краем шторка идёт всё туже, а не упирается. */
export function rubberband(overshoot: number, dimension: number, c = 0.55): number {
  return (overshoot * dimension * c) / (dimension + c * Math.abs(overshoot));
}

export function nearest(value: number, points: readonly number[]): number {
  return points.reduce((best, point) => (Math.abs(point - value) < Math.abs(best - value) ? point : best));
}

function useViewportHeight() {
  const [height, setHeight] = useState(() => window.innerHeight);
  useEffect(() => {
    const onResize = () => setHeight(window.innerHeight);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return height;
}

/**
 * Шторка снизу для телефона — та же, что во front (`design/primitives/BottomSheet`, 2026-12-13):
 * три высоты — «чуть-чуть», «половина», «весь экран». Тянется за ручку 1:1 с пальцем; отпущенная
 * с броском долетает до ближайшей высоты от точки, куда донёс бы бросок; выше верха тянется туго.
 * Подхватывается на лету — пружина стартует с текущей высоты и скорости. Меняется высота, а не
 * сдвиг: нижняя кнопка («Оформить») всегда на виду. Пока закрывается, показывает прежнее содержимое.
 *
 * Отличие от front: снаружи — Radix Dialog, как у остальных окон портала: ловушка фокуса, слои
 * вложенных окон и блокировка прокрутки под шторкой — его. И высота «по содержимому» выбирается
 * сама: короткое (вопрос «Выйти?», выбор порядка) — одной высотой, длинное — тремя.
 */
export function BottomSheet({ open, onOpenChange, children, testId, tall = false, onOpenAutoFocus, onCloseAutoFocus }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Содержимое само решает, что прокручивать; в нём же `Dialog.Title`. */
  children: ReactNode;
  testId?: string;
  /** Открывается сразу во весь экран, как `tall` во front: длинные списки (фильтры каталога). */
  tall?: boolean;
  onOpenAutoFocus?: (event: Event) => void;
  onCloseAutoFocus?: (event: Event) => void;
}) {
  const { t } = useTranslation();
  // Анимации выключены (тесты) — как «меньше движения»: шторка встаёт и уходит сразу.
  const reduce = useReducedMotion() || MotionGlobalConfig.skipAnimations;
  const screen = useViewportHeight();
  const full = screen - TOP_GAP;
  const stops = [0, Math.round(screen * PEEK), Math.round(screen * HALF), full];
  const height = useMotionValue(0);
  const scrim = useTransform(height, (value) => Math.min(1, Math.max(0, value / full)) * 0.4);
  const [shown, setShown] = useState(open);
  // `null` — ещё не меряли: содержимое стоит своей высотой, чтобы его измерить.
  const [fit, setFit] = useState<number | false | null>(null);
  const last = useRef(children);
  if (open) last.current = children;
  const onChange = useRef(onOpenChange);
  useEffect(() => { onChange.current = onOpenChange; });
  // Состоянием, а не ref: Radix вставляет содержимое на шаг позже, и замер ждёт, пока оно появится.
  const [box, setBox] = useState<HTMLDivElement | null>(null);

  const go = (to: number, velocity = 0) => {
    const fling = Math.abs(velocity) > 300;
    const done = () => { if (to === 0) setShown(false); };
    if (reduce) { height.set(to); done(); return; }
    // Бросок — с лёгким отскоком; спокойное движение — без.
    void animate(height, to, spring(fling && to !== 0 ? 0.8 : 1, fling ? 0.3 : 0.38, velocity)).then(done);
  };

  /** Закрыли саму шторку — броском, тапом по фону, Esc: сначала уезжает вниз, потом сообщаем. */
  const dismiss = (velocity = 0) => {
    const finish = () => { setShown(false); onChange.current(false); };
    if (reduce) { height.set(0); finish(); return; }
    void animate(height, 0, spring(1, Math.abs(velocity) > 300 ? 0.3 : 0.38, velocity)).then(finish);
  };

  useLayoutEffect(() => {
    if (open) { setFit(null); setShown(true); } else if (height.get() > 0) go(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Экран стал ниже (поворот телефона, клавиатура на Android) — шторка не должна уйти верхом за край:
  // там ручка и крестик, а фона, чтобы нажать мимо, не остаётся.
  // Короткая шторка, которой на новом экране больше «половины», переходит на три высоты: иначе низ
  // срезан (содержимое не прокручивается), а ручка вернула бы её на прежнюю высоту за край.
  useEffect(() => {
    if (!open) return;
    if (fit && fit > stops[2]) { setFit(false); go(Math.min(height.get(), stops[2])); return; }
    if (height.get() > full) go(full);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [full]);

  // Открылась — меряем содержимое: короткое встаёт по себе, длинное — на «половину».
  useLayoutEffect(() => {
    if (!open || !shown || fit !== null || !box) return;
    if (tall) { setFit(false); go(full); return; }
    const natural = box.scrollHeight;
    // Без раскладки (тесты) высота — 0: тогда обычная «половина».
    const own = natural > 0 && natural + HANDLE <= stops[2] ? Math.min(full, natural + HANDLE) : false;
    setFit(own);
    go(own || stops[2]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, shown, fit, box]);

  // Короткое содержимое подросло (догрузился список) — шторка растёт следом; выросло за «половину» — три высоты.
  useEffect(() => {
    if (!box || !fit || typeof ResizeObserver === 'undefined') return undefined;
    const watch = new ResizeObserver(() => {
      const now = box.scrollHeight + HANDLE;
      if (now > stops[2]) { setFit(false); go(stops[2]); } else if (Math.abs(now - fit) > 1) { setFit(now); go(now); }
    });
    watch.observe(box);
    return () => watch.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fit, box, screen]);

  /** Нажатие на ручку: «чуть-чуть» → «половина» → «весь экран» → снова «половина». */
  const cycle = () => {
    if (fit) { go(fit); return; }
    const now = height.get();
    go(now < stops[2] - 1 ? stops[2] : now < full - 1 ? full : stops[2]);
  };

  const drag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    const target = event.currentTarget;
    target.setPointerCapture?.(event.pointerId);
    height.stop();
    const startY = event.clientY;
    const startH = height.get();
    let moved = false;
    const move = (e: PointerEvent) => {
      const dy = e.clientY - startY;
      if (!moved && Math.abs(dy) < 6) return;
      moved = true;
      const next = startH - dy;
      const top = fit || full;
      height.set(next > top ? top + rubberband(next - top, screen) : Math.max(0, next));
    };
    const up = () => {
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', up);
      if (!moved) { cycle(); return; }
      // Скорость высоты: вверх — плюс. Бросок вниз ниже «чуть-чуть» закрывает.
      const velocity = height.getVelocity();
      const to = nearest(height.get() + projectFling(velocity), fit ? [0, fit] : stops);
      if (to === 0) dismiss(velocity); else go(to, velocity);
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
  };

  return (
    <Dialog.Root open={shown} onOpenChange={(next) => { if (!next) dismiss(); }}>
      <Dialog.Portal>
        <Dialog.Overlay asChild>
          <motion.div className="fixed inset-0 z-40 bg-ink dark:bg-black" style={{ opacity: scrim }} />
        </Dialog.Overlay>
        <Dialog.Content asChild aria-describedby={undefined} onOpenAutoFocus={onOpenAutoFocus} onCloseAutoFocus={onCloseAutoFocus}>
          <motion.section data-testid={testId}
            className="fixed inset-x-0 bottom-0 z-50 mx-auto flex w-full max-w-[40rem] flex-col overflow-hidden rounded-t-[var(--radius-gallery)] border-t border-hairline bg-surface shadow-float outline-none"
            // На планшете — не шире 640 и по центру, как окна iPad: содержимое рассчитано на узкую колонку.
            style={{ height }}>
            <button type="button" data-testid="sheet-handle" onPointerDown={drag}
              // У короткого одна высота — с клавиатуры ручке менять нечего.
              tabIndex={fit ? -1 : undefined}
              onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); cycle(); } }}
              aria-label={t('sheet.handle')} title={t('sheet.handle')}
              className="flex h-6 w-full shrink-0 cursor-grab touch-none items-center justify-center rounded-t-[var(--radius-gallery)] border-0 bg-transparent p-0 active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent">
              <span aria-hidden="true" className="block h-[5px] w-10 rounded-full bg-hairline" />
            </button>
            <div ref={setBox} className={cn('flex flex-col', fit === false ? 'min-h-0 flex-1' : 'shrink-0')}>
              {last.current}
            </div>
          </motion.section>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
