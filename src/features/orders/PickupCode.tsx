import { useTranslation } from 'react-i18next';
import { cn } from '../../ui/cn';
import { Ticket } from '../../ui/icons';

/**
 * Код для получения — блок у заявки «Можно забирать».
 *
 * Талон в цвете магазина (просьба владельца 2026-12-10: вместо чёрной плашки «сделай красивее»):
 * каждая цифра — в своей белой ячейке почти чёрным (не цветом магазина: светлый цвет шаблона или тёмная
 * тема сливали цифры с белой ячейкой), подсказка — за пунктирным «отрывом». Код ищут глазами
 * у прилавка, поэтому блок по-прежнему самый заметный на экране. Цифры читаются по одной — так
 * их диктуют продавцу, и так же их прочтёт экранный диктор (`aria-label` через пробел), а не как
 * «четыре тысячи восемьсот…».
 */
/** `big` — на экране заявки (макет SimplePicOrderReady): код крупно по центру. */
export function PickupCode({ code, big = false, className }: { code: string; big?: boolean; className?: string }) {
  const { t } = useTranslation();
  return (
    <div data-testid="pickup-code"
      className={cn('flex flex-col gap-3 bg-shop bg-linear-to-br from-white/12 to-transparent text-on-shop shadow-soft',
        big ? 'items-center rounded-[1.375rem] p-4 text-center' : 'rounded-[var(--radius-tile)] p-4', className)}>
      <span className={cn('flex items-center gap-2 font-semibold', big ? 'text-body' : 'text-caption')}>
        <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-white/18">
          <Ticket className="size-4" />
        </span>
        {t('orders.v2.pickupCode')}
      </span>
      <b className={cn('flex gap-2 font-semibold tabular-nums', big ? 'text-jumbo' : 'text-display')} aria-label={code.split('').join(' ')}>
        {code.split('').map((digit, index) => (
          <span key={index} aria-hidden="true"
            className={cn('flex items-center justify-center rounded-xl bg-white text-[#1A1917] shadow-[0_2px_6px_-2px_rgba(0,0,0,.25)]',
              big ? 'h-14 w-13' : 'h-11 w-10')}>
            {digit}
          </span>
        ))}
      </b>
      <span className={cn('border-0 border-t border-dashed border-white/35 pt-3 opacity-85', big ? 'w-full text-sm' : 'text-caption')}>
        {t('orders.v2.pickupCodeHint')}
      </span>
    </div>
  );
}
