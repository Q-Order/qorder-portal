import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { Check } from './icons';
import { cn } from './cn';

/**
 * Кнопка кабинета.
 *
 * Высота 44 точки во всех размерах, кроме мелкого: кабинет открывают пальцем,
 * и цель меньше сорока четырёх точек промахивается. Задана она в `rem`
 * (`h-11`), а не числом, — при крупном шрифте кнопка растёт вместе с буквами,
 * иначе крупный текст оказался бы набит в прежнюю тесную рамку.
 *
 * Кнопка отвечает пальцу тремя способами, и все три — обратная связь,
 * а не украшение:
 *
 * — `active:scale-95`: нажатие видно раньше, чем придёт ответ сервера.
 *   На мобильной сети это единственное, что происходит в первые полсекунды;
 * — подъём с тенью при наведении: там, где есть мышь, кнопка приподнимается
 *   навстречу курсору — так видно, что цель захвачена, ещё до нажатия;
 * — блик (`qo-shine`): свет проходит по заливке один раз при наведении.
 *   Только у сплошных вариантов — по прозрачному блик проходить нечему,
 *   и на «призрачной» кнопке он выглядел бы засветкой.
 *
 * Всё движение гасится системной настройкой «меньше движения» — правилом
 * в `index.css`, одним на весь кабинет.
 *
 * У живой темы кнопка в её характере: `qo-btn` и `data-variant` читает
 * `liveTheme.css` по `data-cta` оболочки (пилюля, объём, свечение, желе,
 * контур). Два состояния действия: `busy` — кружок вместо подписи, ширина та
 * же, второе нажатие не проходит; `done` — галочка поверх подписи. Подпись при
 * этом остаётся в разметке — диктор читает её, а не «кружок».
 *
 * `flash` — итог показывает сама кнопка: когда `busy` снимается, на секунду
 * встаёт галочка, а при `failed` кнопка коротко встряхивается — так видно,
 * что нажатие дошло, даже если экран больше ничем не изменился.
 */
const button = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium ' +
    // Нажатие (scale, filter) — 120 мс, как у остальных кнопок в index.css; цвет и тень — 300.
    // Прежний `transition-all duration-300` растягивал и вдавливание на 300 мс.
    '[transition:color_300ms_ease-out,background-color_300ms_ease-out,border-color_300ms_ease-out,box-shadow_300ms_ease-out,translate_300ms_ease-out,opacity_300ms_ease-out,scale_120ms_ease-out,filter_120ms_ease-out] active:scale-95 ' +
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 ' +
    'focus-visible:ring-offset-canvas disabled:pointer-events-none disabled:opacity-50 ' +
    // Отключённая кнопка не поднимается и не светится: движение обещало бы,
    // что нажатие сработает.
    'disabled:shadow-none disabled:hover:translate-y-0',
  {
    variants: {
      variant: {
        /* Главное действие экрана без денежного веса — «Оформить», «Сохранить», «Отправить».
           Общим цветом платформы, как и остальные кнопки (решение владельца 2026-10-30). */
        primary:
          'qo-shine bg-accent text-on-accent shadow-soft hover:bg-accent-hover hover:shadow-lift hover:-translate-y-0.5',
        /*
         * Цвет магазина: действие, ради которого человек пришёл, —
         * «В корзину», «Оформить заявку», «Отправить продавцу».
         *
         * Сплошной заливкой, как в макете кабинета клиента: цвет выбирает
         * поставщик, и градиент поверх чужого цвета то темнил бы светлые
         * тона, то размазывал тёмные. Под курсором заливка темнеет
         * (`accent-hover`), тень — своего цвета, а не серая.
         */
        accent:
          'qo-shine bg-accent font-bold text-on-accent hover:bg-accent-hover hover:shadow-accent',
        outline: 'border-2 border-line bg-surface font-bold text-ink hover:border-ink',
        soft: 'bg-accent-soft font-semibold text-accent-ink hover:brightness-[0.97] hover:shadow-soft',
        ghost: 'text-ink-muted hover:bg-ink/5',
      },
      size: {
        md: 'h-11 rounded-[var(--radius-control)] px-5 text-body font-bold',
        lg: 'h-12 rounded-[var(--radius-tile)] px-5 text-lead font-extrabold',
        /*
         * Размер для действия, которое ищут глазами, а не читают: «В корзину»
         * на карточке товара, «Оформить заявку» в панели итога. Пятьдесят
         * шесть точек — это не «крупнее ради красоты», а цель, в которую
         * попадают не глядя, на ходу и одной рукой.
         */
        xl: 'h-12 rounded-[var(--radius-tile)] px-5 text-lead',
        icon: 'size-11 rounded-[var(--radius-control)]',
        chip: 'qo-hit h-9 rounded-[var(--radius-pill)] px-4 text-caption',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export function Button({
  className,
  variant,
  size,
  asChild = false,
  busy = false,
  done = false,
  flash = false,
  failed = false,
  disabled,
  children,
  ...props
}: ComponentProps<'button'> & VariantProps<typeof button> & {
  asChild?: boolean;
  /** Действие идёт: кружок вместо подписи, нажать ещё раз нельзя. */
  busy?: boolean;
  /** Действие удалось: галочка поверх подписи (снимает вызывающий). */
  done?: boolean;
  /** После `busy` показать итог самой: галочку или встряску при `failed`. */
  flash?: boolean;
  /** Действие не удалось — для `flash` (обычно `mutation.isError`). */
  failed?: boolean;
}) {
  const Component = asChild ? Slot : 'button';
  const after = useOutcome(flash && !asChild, busy, failed);
  done = done || after === 'done';
  const covered = !asChild && (busy || done);
  return (
    <Component className={cn('qo-btn', button({ variant, size }), covered && 'relative', after === 'shake' && 'animate-shake', className)}
      data-variant={variant ?? 'primary'} data-done={(!asChild && done) || undefined}
      aria-busy={busy || undefined} disabled={disabled || busy} {...props}>
      {covered ? (
        <>
          <span className="inline-flex items-center gap-2 opacity-0">{children}</span>
          <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center">
            {busy
              ? <span data-spinner className="size-5 animate-spin rounded-full border-2 border-current border-t-transparent" />
              : <Check data-check className="size-5 animate-pop" strokeWidth={2.6} />}
          </span>
        </>
      ) : children}
    </Component>
  );
}

/** Итог действия на миг после `busy`: «done» — 1,2 с, «shake» — пока идёт встряска. */
function useOutcome(on: boolean, busy: boolean, failed: boolean) {
  const [after, setAfter] = useState<'done' | 'shake'>();
  const wasBusy = useRef(busy);
  const failedNow = useRef(failed);
  failedNow.current = failed;
  useEffect(() => {
    const ended = on && wasBusy.current && !busy;
    wasBusy.current = busy;
    if (!ended) return;
    const outcome = failedNow.current ? 'shake' : 'done';
    setAfter(outcome);
    const timer = setTimeout(() => setAfter(undefined), outcome === 'done' ? 1200 : 450);
    return () => clearTimeout(timer);
  }, [on, busy]);
  return busy ? undefined : after;
}
