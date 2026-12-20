import { useState } from 'react';
import type { PortalSupplierDto } from '../../api/generated';
import { cn } from '../../ui/cn';
import { readableOn } from '../../supplier/supplierTheme';

const HEX = /^#[0-9A-Fa-f]{6}$/;

/** Буква на плитке: первая буква имени в кавычках, а не «И» от «ИП». */
function shopLetter(name: string): string {
  const quoted = name.match(/[«"„]\s*(\p{L})/u);
  const first = name.match(/\p{L}/u);
  return (quoted?.[1] ?? first?.[0] ?? '?').toUpperCase();
}

/**
 * Две буквы знака в шапке шаблона — первые буквы двух первых слов без
 * кавычек, как в макете: «ИП «Мухамедиева»» → «ИМ». В списках магазинов
 * остаётся одна буква (`shopLetter`): там рядом стоит имя, и «И» от «ИП»
 * у десятка магазинов одинаково.
 */
function shopInitials(name: string): string {
  const words = name.replace(/[«»"„“”']/g, ' ').split(/\s+/).filter(Boolean);
  const letters = words.slice(0, 2).map((word) => word.match(/\p{L}|\p{N}/u)?.[0] ?? '').join('');
  return (letters || shopLetter(name)).toUpperCase();
}

/**
 * Знак магазина: его картинка, а без неё — буква на его фирменном цвете.
 *
 * Буква, а не пустое место: у клиента с десятком магазинов список без
 * знаков читается как столбец одинаковых строк. Цвет — тот, что выбрал
 * продавец; не выбрал — цвет платформы. Картинка не загрузилась (ссылки
 * Google Диска изредка не отвечают) — тоже буква, а не значок битой картинки.
 */
export function ShopTile({
  supplier,
  alt = '',
  className,
  initials = false,
}: {
  supplier: Pick<PortalSupplierDto, 'name' | 'logoUrl' | 'brandColor'>;
  /** Две буквы вместо одной — знак в шапке шаблона. */
  initials?: boolean;
  /** Подпись картинки: в шапке знак называет магазин, в списках рядом и так стоит имя. */
  alt?: string;
  className?: string;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const color = supplier.brandColor && HEX.test(supplier.brandColor) ? supplier.brandColor : undefined;
  const letter = initials ? shopInitials(supplier.name) : shopLetter(supplier.name);
  // Надпись — по цвету этого магазина: `on-brand` посчитан для открытого магазина,
  // и на чужом цвете буква сливалась (белая на жёлтом — 1,6:1).
  const brand = color ? { backgroundColor: color, color: readableOn(color) } : undefined;
  const tile = 'flex shrink-0 items-center justify-center rounded-[10px] bg-banner font-extrabold text-on-brand';

  if (supplier.logoUrl && supplier.logoUrl !== failedUrl) {
    const loaded = loadedUrl === supplier.logoUrl;
    // Пока логотип грузится — буква магазина, а не пустой белый квадрат (2026-12-19).
    // Подложка логотипа белая и ночью: логотипы рисуют под светлый фон, и прозрачный
    // логотип с тёмными буквами на тёмной карточке пропадал.
    return (
      <span style={loaded ? undefined : brand} className={cn('relative overflow-hidden', tile, className)}>
        {loaded ? null : <span aria-hidden="true">{letter}</span>}
        <img loading="lazy" decoding="async"
          src={supplier.logoUrl}
          alt={alt}
          onLoad={() => setLoadedUrl(supplier.logoUrl ?? null)}
          onError={() => setFailedUrl(supplier.logoUrl ?? null)}
          className={cn('absolute inset-0 size-full rounded-[inherit] border border-hairline bg-white object-contain',
            loaded ? 'opacity-100' : 'opacity-0')}
        />
      </span>
    );
  }

  return (
    <span aria-hidden="true" style={brand} className={cn(tile, className)}>
      {letter}
    </span>
  );
}
