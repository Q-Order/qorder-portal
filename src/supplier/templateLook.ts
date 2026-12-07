import { cn } from '../ui/cn';
import type { TemplateStyle } from './cabinetDesign';

/**
 * Классы вариантов вёрстки по характеру шаблона — пункт меню, чип рубрики,
 * ценник. Формулы те же, что у предпросмотра продавца
 * (`front/src/features/cabinetDesign/CabinetPreview.tsx`: `navItem`, `Chips`,
 * `Price`), только цвета — токенами кабинета, а не числами: в тёмной теме
 * их перекрашивает таблица стилей поставщика.
 *
 * Классы литералами: Tailwind находит их по тексту исходника.
 */

export type PriceLook = TemplateStyle['price'];

/**
 * Цифра цены: крупно (`plain`), ценником второго цвета (`tag`),
 * моноширинно (`mono`) или от руки (`hand`). `sale` — цена со скидкой, `onImage` — поверх снимка.
 */
export function priceClass(price: PriceLook, sale: boolean, onImage = false): string {
  if (price === 'tag') {
    return cn(
      'rounded-[var(--radius-chip)] px-[0.45em] py-[0.15em] leading-[1.2]',
      sale ? 'bg-accent2 text-accent2-ink' : 'bg-accent-soft text-accent-ink',
    );
  }
  if (price === 'hand') {
    // Цена маркером — как на рыночной картонке: рукописная, крупнее цифры набором.
    return cn('text-[1.4em] font-bold leading-none [font-family:var(--font-hand)]', onImage ? 'text-white' : sale ? 'text-sale' : 'text-ink');
  }
  return cn(
    'tracking-[-0.02em]',
    price === 'mono' && 'font-mono',
    onImage ? 'text-white' : sale ? 'text-sale' : 'text-ink',
  );
}
