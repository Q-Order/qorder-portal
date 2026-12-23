import { useSetCartLine } from './useCart';
import { PackContents, packMembers } from '../catalog/PackContents';
import { StockNote } from '../catalog/StockNote';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Info, X } from '../../ui/icons';
import type { TFunction } from 'i18next';
import { Link } from 'react-router-dom';
import { LineThumb } from './LineThumb';
import { closeCart } from './cartDrawer';
import { QuantityField } from './QuantityField';
import { cartRows, lineKey, lineMode, useCartPart } from './cartPart';
import { KegRows } from './KegRows';
import { kegLine, kegRequest } from './kegs';
import { PourRows } from './PourRows';
import { partsOf, taresOf, withTares } from './pour';
import { LineGroupRow, LineGroupSummary } from './CartLineGroup';
import { useWholesaleLines } from './useCart';
import { money } from '../../shared/format';
import { useSupplierCurrency } from '../../supplier/SupplierCurrency';
import type { Currency } from '../../shared/currency';
import { quantityWithUnit, unitFor, unitPer } from '../../shared/units';
import { cn } from '../../ui/cn';
import type { CartLineDto, CartSplitDto, PackPart, PourPart, SkippedLineDto } from '../../api/generated';

interface CartLinesProps {
  /**
   * Можно ли править количество прямо в строке.
   *
   * Там, где заявка уже собрана и её сверяют, количество — часть подписи
   * «20 мешков × 2 500 тенге»: так строка читается целиком. Там, где корзину
   * набирают, оно живёт в поле со ступеньками — иначе менять его пришлось
   * бы уходом на другой экран.
   */
  editable?: boolean;
  /** Показывать ли «Не добавлено» над списком: оформление ставит его отдельно, над формой. */
  withSkipped?: boolean;
  className?: string;
}

/**
 * Состав корзины: то, что набрано, и то, что положить не удалось.
 *
 * Один список в одной карточке с волосяными разделителями, а не карточка
 * на строку: заявка — это одна вещь, а десять отдельных карточек читаются
 * как десять несвязанных.
 *
 * Расхождение цены показывается парой «было — стало», а не одной суммой:
 * клиент собирал заявку на другую сумму, и подменить её молча значит продать
 * по цене, которой он не видел.
 */
export function CartLines({ editable = true, withSkipped = true, className }: CartLinesProps) {
  const { t } = useTranslation();
  const currency = useSupplierCurrency();
  // Строки открытой заявки — оптовой или розничной («Вариант Б»).
  // В корзине — все строки с галочками; на сверке перед отправкой — только отмеченные.
  const { cart, shown, pick } = useCartPart();
  const setLine = useSetCartLine();
  const lines = (editable ? shown : cart)?.lines ?? [];
  // Размеры линейки одежды — одной строкой: и в списке, и в счёте «выбрано N из M».
  const rows = cartRows(lines);
  const keysOf = (row: (typeof rows)[number]) => (row.kind === 'one' ? [lineKey(row.line)] : row.rows.map(lineKey));
  const isPicked = (row: (typeof rows)[number]) => keysOf(row).every((key) => !pick.off.has(key));
  const pickedCount = rows.filter(isPicked).length;
  const setLines = useWholesaleLines();
  // Галочка линейки снимает и ставит все её размеры разом: в заявку уходит линейка, а не часть размеров.
  function pickRow(row: (typeof rows)[number]) {
    const keys = keysOf(row);
    const off = new Set(pick.off);
    if (isPicked(row)) keys.forEach((key) => off.add(key)); else keys.forEach((key) => off.delete(key));
    pick.set([...off]);
  }
  const skipped = cart?.skipped ?? [];
  // Строки, которые уже схлопываются: запрос уходит, когда строка ушла
  // с глаз, — иначе всё, что ниже, прыгало бы вверх одним рывком.
  const [leaving, setLeaving] = useState<string[]>([]);
  // Убранное крестиком можно вернуть: крестик стоит рядом с количеством,
  // и промах пальцем не должен стоить позиции, набранной заново.
  const [removed, setRemoved] = useState<{ itemId: string; name: string; quantity: number; mode?: CartLineDto['mode']; pour?: PourPart[]; packs?: PackPart[] } | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(undoTimer.current), []);

  function remove(line: CartLineDto) {
    const key = line.itemId;
    setLeaving((keys) => [...keys, key]);
    setTimeout(() => setLine.mutate({ itemId: line.itemId, data: { quantity: 0, mode: line.mode } }, {
      onSuccess: (response) => {
        if (response.status !== 200) return;
        setRemoved({ itemId: line.itemId, name: named(line), quantity: line.quantity, mode: line.mode, pour: line.pour ? partsOf(line.pour) : undefined,
          packs: kegLine(line) ? kegRequest(kegLine(line)!).packs : undefined });
        clearTimeout(undoTimer.current);
        undoTimer.current = setTimeout(() => setRemoved(null), 6000);
      },
      onSettled: () => setLeaving((keys) => keys.filter((left) => left !== key)),
    }), 200);
  }

  function undo() {
    if (!removed) return;
    setLine.mutate({ itemId: removed.itemId, data: { quantity: removed.quantity, mode: removed.mode, pour: removed.pour, packs: removed.packs } });
    clearTimeout(undoTimer.current);
    setRemoved(null);
  }

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      {withSkipped && <SkippedNotice skipped={skipped} />}

      {lines.length === 0 && (
        // В сводке оформления пустота — тихая подпись, а не текст наравне с суммами.
        <p className={editable ? 'text-ink-muted' : 'text-sm text-ink-subtle'}>{t('cart.empty')}</p>
      )}

      {removed && editable && (
        <div
          role="status"
          className={cn(
            'flex items-center justify-between gap-3 rounded-[var(--radius-control)] bg-sunk py-1 pl-3.5 pr-1 text-sm text-ink',
            'transition-opacity duration-200 starting:opacity-0',
          )}
        >
          <span className="min-w-0 truncate">{t('cart.removed', { name: removed.name })}</span>
          <button
            type="button"
            onClick={undo}
            className={cn(
              'h-11 shrink-0 rounded-[var(--radius-small)] px-3 font-semibold text-accent-ink',
              'transition-colors duration-200 hover:bg-ink/5',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
            )}
          >
            {t('cart.undo')}
          </button>
        </div>
      )}

      {lines.length > 0 && editable && (
        /*
          В корзине строки идут списком с разделителями прямо по колонке, без
          своей карточки: колонка и есть лист корзины, и рамка вокруг рамки
          читалась бы вложенным окном.
        */
        <div className="flex flex-col">
          {/* Не всё положенное заказывают сейчас: в заявку уходят отмеченные, остальное ждёт в корзине. */}
          {rows.length > 1 && (
            <label className="flex min-h-11 cursor-pointer items-center gap-3 border-b border-hairline text-sm font-semibold text-ink">
              <input
                type="checkbox"
                className="size-5 shrink-0 cursor-pointer accent-[var(--color-accent)]"
                checked={pickedCount === rows.length}
                ref={(box) => { if (box) box.indeterminate = pickedCount > 0 && pickedCount < rows.length; }}
                onChange={() => pick.set(pickedCount === rows.length ? lines.map(lineKey) : [])}
              />
              <span className="flex-1">{t('cart.pickAll')}</span>
              <span className="text-caption font-medium text-ink-muted">{t('cart.picked', { picked: pickedCount, total: rows.length })}</span>
            </label>
          )}
          {rows.map((row) => {
            if (row.kind === 'line') {
              return (
                <LineGroupRow key={row.key} rows={row.rows} currency={currency} picked={isPicked(row)}
                  onPick={() => pickRow(row)} removing={setLines.isPending}
                  onRemove={() => setLines.mutate({ itemId: row.rows[0].itemId, data: { lines: 0 } })} />
              );
            }
            const line = row.line;
            const going = leaving.includes(line.itemId);
            return (
            <div
              key={`${line.itemId}:${line.mode ?? ''}`}
              data-testid="cart-line"
              className={cn(
                'grid border-b border-hairline transition-[grid-template-rows,opacity] duration-200 ease-out last:border-b-0',
                going ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr]',
              )}
            >
            <div className={cn('min-h-0', going && 'overflow-hidden')}>
            <div className={cn('flex gap-3.5 py-4 transition-opacity duration-150', pick.off.has(lineKey(line)) && 'opacity-55')}>
              {/* Обёртка — ради зоны нажатия 44 (`qo-hit`): у самого поля псевдоэлементов нет. */}
              <label className="qo-hit mt-7 flex size-5 shrink-0 cursor-pointer">
                <input
                  type="checkbox"
                  aria-label={t('cart.pickLine', { name: named(line) })}
                  className="size-5 cursor-pointer accent-[var(--color-accent)]"
                  checked={!pick.off.has(lineKey(line))}
                  onChange={() => pick.toggle(lineKey(line))}
                />
              </label>
              {/* Картинка — та же ссылка, что и название: для диктора одна, второй он не услышит. */}
              <Link to={itemHref(line)} onClick={closeCart} tabIndex={-1} aria-hidden="true" className="shrink-0">
                <LineThumb seed={line.itemId} src={line.imageUrl} className="h-[4.75rem] w-16 rounded-[var(--radius-control)]" />
              </Link>

              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex items-start gap-2">
                  <p className="min-w-0 flex-1 text-body font-semibold leading-[1.3] text-ink">
                    <ItemLink line={line} />
                  </p>
                  {/*
                    Убрать одну строку — крестиком у названия, как в макете.
                    Отдельной операции удаления нет: ноль и есть «убрать»
                    (см. `useSetCartLine`), и итог пересчитывает тот же ответ.
                    «Очистить» в шапке панели остаётся — для всей корзины.
                  */}
                  <button
                    type="button"
                    aria-label={t('cart.removeLine', { name: named(line) })}
                    disabled={setLine.isPending || going}
                    onClick={() => remove(line)}
                    className={cn(
                      '-mr-3 -mt-3 flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-small)] text-ink-faint',
                      'transition-colors duration-200 hover:bg-ink/5 hover:text-ink',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50',
                    )}
                  >
                    <X aria-hidden="true" className="size-4" />
                  </button>
                </div>
                {/* Как строка продаётся — словом у каждой строки: оптом и в розницу — разные заявки (просьба владельца 2026-11-06). */}
                {/* Экономия — справа от метки вида, без «было бы»: одно число, а не расчёт (просьба владельца 2026-11-07). */}
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <span data-testid="cart-line-mode" className={cn(
                    'rounded-full px-2.5 py-0.5 text-caption font-bold',
                    lineMode(line) === 'WHOLESALE' ? 'bg-wholesale-soft text-wholesale-ink' : 'border border-line bg-sunk text-ink-muted',
                  )}>
                    {t(`cart.mode.${lineMode(line)}`)}
                  </span>
                  <LineSaving line={line} currency={currency} />
                  {/* Наличие — по тому же правилу, что на плитке каталога: «уточняется» у каждой строки — шум. */}
                  {showsStock(line) ? (
                    <StockNote stock={line.stock} available={line.available} needed={line.quantity} short className="mt-0 text-caption" />
                  ) : null}
                </div>
                {line.pour ? <PourRows line={line} tares={taresOf(lines, line)} currency={currency} editable />
                  : kegLine(line) ? <KegRows line={line} currency={currency} />
                  : <PriceLine line={line} editable currency={currency} />}
                {line.pack ? <PackContents label={t('pack.inPress')} members={packMembers(line.pack)} /> : null}
                {/* Переключателя «В розницу / Оптом» у строки нет («Вариант Б»): оптовая и розничная — разные
                    заявки, и строка, сменившая режим, молча уезжала бы в другую. Способ выбирают в каталоге. */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {line.pour || kegLine(line)
                    ? <span className="text-caption text-ink-muted">{t('cart.pour.total', { amount: quantityWithUnit(line.quantity, line.unit) })}</span>
                    : <QuantityField itemId={line.itemId} unit={line.unit} terms={line.terms} mode={line.mode} variant="line" />}
                  <p
                    data-testid="line-total"
                    className="shrink-0 text-base font-extrabold tabular-nums text-ink"
                  >
                    {money(withTares(lines, line), currency)}
                  </p>
                </div>
              </div>
            </div>
            </div>
            </div>
            );
          })}
        </div>
      )}

      {lines.length > 0 && !editable && (
        // Сверочный список стоит внутри сводки заявки — без своей карточки:
        // рамка в рамке читалась бы вложенным окном.
        <div className="flex flex-col">
          {rows.map((row) => row.kind === 'line' ? (
            <LineGroupSummary key={row.key} rows={row.rows} currency={currency} />
          ) : (
            <SummaryLine key={lineKey(row.line)} line={row.line} lines={lines} currency={currency} />
          ))}
        </div>
      )}
    </div>
  );
}

/** Строка в сводке оформления: количество — частью подписи, без поля со ступеньками. */
function SummaryLine({ line, lines, currency }: { line: CartLineDto; lines: CartLineDto[]; currency: Currency | undefined }) {
  const { t } = useTranslation();
  return (
    <div data-testid="cart-line" className="flex items-center gap-3 border-b border-hairline py-3 last:border-b-0">
      <Link to={itemHref(line)} onClick={closeCart} tabIndex={-1} aria-hidden="true" className="shrink-0">
        <LineThumb seed={line.itemId} src={line.imageUrl} className="size-12" />
      </Link>
      <div className="min-w-0 flex-1 break-words">
        <p className="text-body font-semibold leading-[1.3] text-ink"><ItemLink line={line} /></p>
        {line.pour ? <PourRows line={line} tares={taresOf(lines, line)} currency={currency} />
          : <PriceLine line={line} editable={false} currency={currency} />}
        {line.pack ? <PackContents label={t('pack.inPress')} members={packMembers(line.pack)} /> : null}
      </div>
      <p data-testid="line-total" className="shrink-0 text-body font-bold tabular-nums text-ink">
        {money(withTares(lines, line), currency)}
      </p>
    </div>
  );
}

/**
 * Карточка товара строки. Из выдвижной корзины переход её закрывает: иначе
 * карточка открылась бы под шторкой, и клиент решил бы, что ссылка не работает.
 */
/** Есть ли что сказать о наличии строки: «уточняется» у каждой строки — шум, как на плитке каталога. */
export function showsStock(line: CartLineDto): boolean {
  return line.available != null || (line.stock != null && line.stock !== 'UNKNOWN');
}

function itemHref(line: CartLineDto): string {
  return `/catalog/${encodeURIComponent(line.itemId)}`;
}

/** Имя строки с вариантом — «Куртка AZA01 · Чёрный · 52»: размеры одной модели в рознице иначе звучали одинаково. */
const named = (line: CartLineDto) => (line.variantLabel ? `${line.name} · ${line.variantLabel}` : line.name);

function ItemLink({ line }: { line: CartLineDto }) {
  return (
    <Link
      to={itemHref(line)}
      onClick={closeCart}
      className="rounded-[4px] text-inherit no-underline hover:text-accent-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      {line.name}
    </Link>
  );
}

/**
 * Изменилась ли цена по-настоящему, а не началась скидка.
 *
 * Товар, положенный до акции, сервер помечает `priceChanged`: цена при
 * добавлении — обычная, сейчас — со скидкой. Но обычная цена та же
 * (`listPrice` = `priceAtAdding`), и «было 31 990, стало 28 791» читалось бы
 * как смена цены продавцом. Это скидка — и показывается она как скидка.
 */
export function priceReallyChanged(line: CartLineDto): boolean {
  if (!line.priceChanged) return false;
  const discountOnly = line.listPrice !== undefined && !!line.discountPercent
    && line.priceAtAdding === line.listPrice && line.split?.packPriceAtAdding === undefined;
  return !discountOnly;
}

/**
 * Цена под названием — или расхождение «было — стало».
 *
 * Цена, изменившаяся с момента добавления, — не мелочь оформления: клиент
 * собирал заявку на другую сумму, и увидеть он должен обе.
 */
function PriceLine({ line, editable, currency }: { line: CartLineDto; editable: boolean; currency: Currency | undefined }) {
  const { t } = useTranslation();
  // У смешанной строки могла измениться розница, цена упаковки или обе.
  const packWas = line.split?.packPriceAtAdding;
  return priceReallyChanged(line) ? (
    <>
    {/* Вариант и при новой цене: без него размеры одной модели — «Куртка AZA01» трижды (2026-11-15). */}
    {line.variantLabel ? <p className="text-caption text-ink-muted">{line.variantLabel}</p> : null}
    <p className="text-caption font-medium text-unclear-ink">
      {line.priceAtAdding !== line.price || packWas === undefined
        ? t('cart.priceChanged', { was: money(line.priceAtAdding, currency), now: money(line.price, currency) })
        : null}
      {packWas !== undefined && line.split ? (
        <span className="block">
          {t('cart.packPriceChanged', { was: money(packWas, currency), now: money(line.split.packPrice, currency) })}
        </span>
      ) : null}
    </p>
    </>
  ) : (
    <>
      {/* В корзине — разбивкой по строчкам: опт синим, розница обычным, у каждой своя сумма. */}
      {editable && (line.split || line.mode) ? <ChannelRows line={line} currency={currency} /> : (
      <p className="flex flex-wrap items-center gap-x-2 text-caption text-ink-muted">
        {amountLine(line, editable, currency, t)}
        {/* В сводке оформления — в строку, как в макете: сводка обязана оставаться низкой. */}
        {!editable && line.listPrice !== undefined && line.discountPercent ? (
          <span className="flex items-center gap-1.5">
            <s className="tabular-nums text-ink-faint">{money(line.listPrice, currency)}</s>
            <span className="font-bold text-sale-ink">−{line.discountPercent}%</span>
          </span>
        ) : null}
      </p>
      )}
      {editable && line.listPrice !== undefined && line.discountPercent ? (
        // Скидка — своей строкой и с подписью: слитые в одну строку три суммы
        // не говорили, какая из них настоящая, а какая была до скидки.
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-caption">
          <span className="rounded-full bg-sale-soft px-2 py-px font-bold tabular-nums text-sale-ink">
            −{line.discountPercent}%
          </span>
          <span className="text-ink-faint">
            {t('cart.withoutDiscount')}{' '}
            <s className="tabular-nums">{money(line.listPrice, currency)}</s>
          </span>
        </p>
      ) : null}
    </>
  );
}

/**
 * Сколько клиент экономит против обычной цены: упаковки — от обычной цены упаковки, штуки — от обычной
 * цены штуки, как «Ваша выгода» в итоге (решение владельца 2026-12-23). Зелёным, рядом с меткой вида строки. Из чего число — по нажатию, строкой ниже: в корзине всегда
 * был бы лишний расчёт, а без него «выгода» — число на веру (просьба владельца 2026-11-07).
 */
function LineSaving({ line, currency }: { line: CartLineDto; currency: Currency | undefined }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const split = line.split;
  // Опт по модели считается штуками, а не упаковками.
  const parts = [
    ...(split ? [split, ...(split.more ?? [])] : []).map((part) => ({
      count: part.packs, unit: line.modelKey ? line.unit : part.packUnit, price: part.packListPrice ?? part.packPrice,
    })),
    { count: split ? split.rest : line.quantity, unit: line.unit, price: line.listPrice ?? line.price },
  ].filter((part) => part.count > 0);
  const full = parts.reduce((sum, part) => sum + part.count * part.price, 0);
  const saving = Math.round((full - line.total) * 100) / 100;
  if (saving <= 0) return null;
  return (
    <>
      <button
        type="button"
        data-testid="line-saving"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={cn(
          'qo-hit inline-flex cursor-pointer items-center gap-1 rounded-[4px] text-caption font-semibold text-ok-ink',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
        )}
      >
        {t('cart.lineSaving', { saving: money(saving, currency) })}
        <Info aria-hidden="true" className="size-4 opacity-70" />
      </button>
      {open ? (
        <span data-testid="line-saving-why" className="basis-full text-caption text-ink-muted">
          {t('cart.lineSavingWhy', {
            parts: parts.map((part) => `${quantityWithUnit(part.count, part.unit)} × ${money(part.price, currency)}`).join(' + '),
            full: money(full, currency),
            total: money(line.total, currency),
            saving: money(saving, currency),
          })}
        </span>
      ) : null}
    </>
  );
}

/**
 * Почём одна единица — цена первой: «6 060 за мешок (25 кг)», «250 за кг» в валюте магазина —
 * без «Оптом:» и «В розницу:»: вид строки назван меткой над ценой (просьба владельца 2026-11-07).
 * Количество — в поле рядом, сумма строки — справа: расчёт «3 × 6 060 = 18 180» и подсказка
 * «добавьте ещё» в корзине лишние (просьба владельца 2026-11-07). Опт — серым, как розница: синий читался тяжело.
 */
function ChannelRows({ line, currency }: { line: CartLineDto; currency: Currency | undefined }) {
  const { t } = useTranslation();
  const split = line.split;
  const retailQty = split ? split.rest : line.quantity;
  // Опт по модели — оптовая цена за штуку; иначе — за упаковку с её вложением.
  const wholesaleUnit = split && (line.modelKey
    ? unitFor(1, line.unit)
    : `${unitFor(1, split.packUnit)} (${quantityWithUnit(split.packQty, line.unit)})`);
  const row = 'text-caption';
  return (
    <div data-testid="channel-rows" className="flex flex-col gap-0.5">
      {line.variantLabel ? <p className="text-caption text-ink-muted">{line.variantLabel}</p> : null}
      {split && line.quantity - split.rest > 0 ? (
        <p className={cn(row, 'text-ink-muted')}>
          {/* Без «Оптом:» — вид строки уже назван меткой над ценой (просьба владельца 2026-11-07). */}
          <span className="font-semibold tabular-nums text-ink">{money(split.packPrice, currency)}</span>{' '}
          / {wholesaleUnit}
          {split.yours ? ` · ${t('cart.yourPrice')}` : ''}
        </p>
      ) : null}
      {retailQty > 0 ? (
        <p className={cn(row, 'text-ink-muted')}>
          <span className="font-semibold tabular-nums text-ink">{money(line.price, currency)}</span>{' '}
          / {unitFor(1, line.unit)}
          {line.yourPrice ? ` · ${t('cart.yourPrice')}` : ''}
        </p>
      ) : null}
      {/* «Ещё 2 кеги — и все по 20 000»: только про цену, о которой с клиентом договорились (макет 2026-12-23). */}
      {line.hint && line.hint.saving > 0 && (line.hint.pieces || split?.yours) ? (
        <p data-testid="your-price-hint" className="text-pretty text-caption font-semibold text-ok-ink">
          {t('cart.yourPriceHint', {
            amount: line.hint.pieces || !split ? quantityWithUnit(line.hint.addPieces, line.unit)
              : quantityWithUnit(Math.ceil(line.hint.addPieces / split.packQty), split.packUnit),
            price: money(line.hint.packPrice, currency),
          })}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Подпись под названием.
 *
 * Вариант («чёрный · L») — первым: он и отличает строку от соседней с тем же
 * названием. Количество названо только там, где его не видно в поле ввода: продублируй
 * его рядом со ступеньками — и при расхождении (поле ещё не отправило новое
 * значение) строка сообщила бы два разных количества сразу.
 */
function amountLine(line: CartLineDto, editable: boolean, currency: Currency | undefined, t: TFunction): string {
  const split = line.split;
  // Строка с упаковками называет разбиение целиком: «2 упаковки (по 20 мешков) × 1 800
  // + 5 мешков × 100» — клиент видит, что пошло по опту, а что в розницу.
  const amount = split
    ? `${editable ? '' : `${quantityWithUnit(line.quantity, line.unit)} = `}${splitText(line, split, currency, t)}`
    : editable
      ? t('cart.pricePerUnit', { price: money(line.price, currency), unit: unitPer(line.unit) })
      : `${quantityWithUnit(line.quantity, line.unit)} × ${money(line.price, currency)}`;
  // Вариант — перед ценой: у близнецов одно название, и строки «Худи» чёрного
  // и белого без него читались бы одной позицией, положенной дважды.
  // Своя цена штуки у строки из одних упаковок ни при чём.
  const yours = split ? split.yours || (split.more ?? []).some((part) => part.yours) || (line.yourPrice && split.rest > 0) : line.yourPrice;
  const priced = yours ? `${amount} · ${t('cart.yourPrice')}` : amount;
  return line.variantLabel ? `${line.variantLabel} · ${priced}` : priced;
}

function splitText(line: CartLineDto, split: CartSplitDto, currency: Currency | undefined, t: TFunction): string {
  // Опт по модели: «упаковка» в одну штуку — не упаковка; говорим прямо, что цена оптовая за всю модель.
  if (line.modelKey) return t('cart.wholesale.modelPrice', { price: money(split.packPrice, currency), unit: unitPer(line.unit) });
  // Несколько видов (пресс, ящик) — каждый своим слагаемым: «1 пресс (60 шт) × 255 000 + 2 линейки …».
  const packs = [{ packs: split.packs, packUnit: split.packUnit, packQty: split.packQty, packPrice: split.packPrice }, ...(split.more ?? [])]
    .map((part) => `${quantityWithUnit(part.packs, part.packUnit)} (${t('cart.wholesale.pack', {
      amount: quantityWithUnit(part.packQty, line.unit),
    })}) × ${money(part.packPrice, currency)}`).join(' + ');
  return split.rest > 0
    ? `${packs} + ${quantityWithUnit(split.rest, line.unit)} × ${money(line.price, currency)}`
    : packs;
}

/**
 * «Не добавлено» — отдельным блоком и всегда наверху.
 *
 * Молча пропущенная позиция обнаруживается уже при отгрузке: клиент считает,
 * что заказал набор, а приедет неполный.
 */
export function SkippedNotice({ skipped, onTaken }: { skipped: SkippedLineDto[]; onTaken?: () => void }) {
  const { t } = useTranslation();
  const setLines = useWholesaleLines();

  if (skipped.length === 0) return null;

  return (
    <div
      role="alert"
      className="flex flex-col gap-1 rounded-[var(--radius-card)] border border-unclear/30 bg-unclear/8 p-4"
    >
      <p className="font-medium text-ink">{t('cart.notAdded')}</p>
      {skipped.map((line, index) => (
        <div key={line.itemId ?? `typed-${index}`} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
          <p className="m-0 text-sm text-ink">{line.name} — {line.reason}</p>
          {/* Линейка не вошла, но полные есть — взять их одним нажатием, а не искать товар в каталоге (2026-11-15). */}
          {line.itemId && line.takeLines ? (
            <button type="button" disabled={setLines.isPending}
              onClick={() => setLines.mutate({ itemId: line.itemId!, data: { lines: line.takeLines! } }, { onSuccess: (response) => { if (response.status === 200) onTaken?.(); } })}
              className={cn(
                'min-h-9 rounded-[var(--radius-control)] bg-surface px-3 text-sm font-bold text-accent-ink',
                'shadow-[0_0_0_1px_var(--color-hairline)] transition-colors duration-200 hover:bg-accent-soft',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50',
              )}>
              {t('cart.lines.take', { count: line.takeLines })}
            </button>
          ) : null}
        </div>
      ))}
      <p className="text-sm text-ink-subtle">{t('cart.chooseReplacement')}</p>
    </div>
  );
}
