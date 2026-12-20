import { ScanQrButton } from '../scanQr/ScanQrButton';
import { CHIP_ROW } from '../../ui/chipRow';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { useShopSplit, type ShopSplit } from '../allShops/useAllShops';
import * as Dialog from '@radix-ui/react-dialog';
import { ChevronRight, Clock, Search, Star, X, Plus } from '../../ui/icons';
import { useWideScreen } from '../../ui/useWideScreen';
import {
  useGetPortalSuppliers,
  useGetPortalUnreadSummary,
  type PortalSupplierDto,
} from '../../api/generated';
import { useSupplier } from '../../supplier/useSupplier';
import { useShopMemory } from '../../supplier/shopMemory';
import { ShopActions } from './ShopActions';
import { cn } from '../../ui/cn';
import { BottomSheet } from '../../ui/BottomSheet';
import { ShopTile } from './ShopTile';
import { InvitesSection } from './Invitations';

export { ShopTile } from './ShopTile';


/**
 * Магазины клиента и то, что о каждом известно кабинету.
 *
 * Список тот же, что у темы и шапки, и кеш у них общий: спрашивать его
 * ради колонки второй раз незачем.
 */
export function useShops() {
  const { supplierId } = useSupplier();
  const suppliers = useGetPortalSuppliers();
  const summary = useGetPortalUnreadSummary();
  const list = suppliers.data?.status === 200 ? suppliers.data.data : [];
  const rows = summary.data?.status === 200 ? summary.data.data : [];
  const current = list.find((supplier) => supplier.supplierId === supplierId);
  const unreadOf = (id: string) => rows.find((row) => row.supplierId === id)?.unread ?? 0;
  return { list, current, supplierId, unreadOf };
}

/**
 * Что нового у магазина одной строкой: «4 дела и 5 сообщений»; нечего — null.
 * Пока разбивки нет (сводка не пришла) — общим числом непрочитанного.
 */
export function shopNews(t: TFunction, unread: number, split: ShopSplit | undefined): string | null {
  if (!split) return unread > 0 ? t('shops.news', { count: unread }) : null;
  const parts = [
    split.tasks > 0 ? t('shops.tasks', { count: split.tasks }) : null,
    split.messages > 0 ? t('shops.messages', { count: split.messages }) : null,
  ].filter((part): part is string => part !== null);
  if (parts.length === 2) return t('shops.newsAnd', { a: parts[0], b: parts[1] });
  // Сводка о магазине молчит, а непрочитанное есть — общим числом, чтобы новое не пропало.
  return parts[0] ?? (unread > 0 ? t('shops.news', { count: unread }) : null);
}

/** Есть ли у магазина что-то новое — для отбора «С новым». */
export function hasNews(unread: number, split: ShopSplit | undefined): boolean {
  return unread > 0 || (!!split && split.tasks + split.messages > 0);
}

/**
 * Текущий магазин — для экранов внутри кабинета, а не для оболочки.
 *
 * Список поставщиков уже спрашивает оболочка, и экран берёт его из кеша,
 * не перезапрашивая при появлении. Иначе при сбое списка экран за
 * `RequireSupplier` уходил бы в круг: его появление перезапрашивает список,
 * `RequireSupplier` на время запроса прячет экран, запрос падает, экран
 * появляется снова — и так без конца.
 */
export function useCurrentShop(): PortalSupplierDto | undefined {
  const { supplierId } = useSupplier();
  const suppliers = useGetPortalSuppliers({ query: { refetchOnMount: false, retryOnMount: false } });
  const list = suppliers.data?.status === 200 ? suppliers.data.data : [];
  return list.find((supplier) => supplier.supplierId === supplierId);
}

/** Сравнение имён без «ИП» и «ТОО»: иначе все ИП собрались бы под буквой «И». */
function sortKey(name: string): string {
  return name.replace(/^(ИП|ТОО|АО|ЖШС|IP|LLP)\s*/iu, '').replace(/^[«"„]/u, '');
}

/**
 * Окно «Мои магазины»: поиск, закреплённые, недавние и все по алфавиту.
 *
 * Окно, а не отдельный экран: переход в другой магазин — действие на полсекунды,
 * и уходить ради него со страницы, на которой человек стоял, незачем.
 */
export function ShopsDialog({
  open,
  onOpenChange,
  onSwitch,
  onInvite,
  onShowAll,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSwitch: (supplierId: string) => void;
  /** «Пригласить своего поставщика» — последним пунктом; нет — пункта нет. */
  onInvite?: () => void;
  /** «Все поставщики страницей» — под заголовком; нет — ссылки нет. */
  onShowAll?: () => void;
}) {
  const { t } = useTranslation();
  const { list, supplierId, unreadOf } = useShops();
  const splitOf = useShopSplit(open);
  const { pinned } = useShopMemory();
  const [query, setQuery] = useState('');
  // «Все» — по умолчанию: фильтр по виду товаров не выбран, пока клиент
  // не нажал чип сам.
  const [kind, setKind] = useState<string>('all');
  // Телефон — шторкой снизу; монитор — окном по центру.
  const wide = useWideScreen();

  const needle = query.trim().toLowerCase();
  const searching = needle !== '';

  /**
   * Чипы вида товаров — по подписям продавцов.
   *
   * Чипов нет при одной подписи или без нёе вовсе: выбор из одного варианта
   * ничего не фильтрует, а лишняя строка над списком только мешает искать.
   */
  const kinds = useMemo(() => {
    const counts = new Map<string, number>();
    list.forEach((supplier) => {
      if (supplier.tagline) counts.set(supplier.tagline, (counts.get(supplier.tagline) ?? 0) + 1);
    });
    return [...counts.entries()];
  }, [list]);
  const showKinds = kinds.length >= 2;
  // Выбранный чип мог исчезнуть из списка — магазины того вида отфильтровались
  // поиском поставщиков или их подписи сменились у самих продавцов. Молчаливая
  // пустота хуже, чем откат к «Все»: под выбором должны остаться хоть какие-то
  // магазины.
  const active = kinds.some(([k]) => k === kind) ? kind : 'all';
  const filtered = showKinds && active !== 'all' ? list.filter((supplier) => supplier.tagline === active) : list;

  const byId = (id: string) => filtered.find((supplier) => supplier.supplierId === id);

  // Группы (решение владельца 2026-10-30): закреплённые → с новостями и корзиной → все А–Я,
  // скрытые — свёрнутыми внизу. Поиск находит и скрытые: иначе вернуть магазин было бы негде найти.
  const pinnedRows = pinned.map(byId)
    .filter((supplier): supplier is PortalSupplierDto => !!supplier && !supplier.hidden);
  const busyRows = filtered
    .filter((supplier) => !supplier.hidden && !pinned.includes(supplier.supplierId)
      && (hasNews(unreadOf(supplier.supplierId), splitOf(supplier.supplierId)) || (supplier.cartLines ?? 0) > 0))
    .sort((a, b) => sortKey(a.name).localeCompare(sortKey(b.name), 'ru'));
  const hiddenRows = filtered.filter((supplier) => supplier.hidden)
    .sort((a, b) => sortKey(a.name).localeCompare(sortKey(b.name), 'ru'));
  const [hiddenOpen, setHiddenOpen] = useState(false);
  const others = (supplier: PortalSupplierDto) =>
    list.filter((one) => one.supplierId !== supplier.supplierId && !one.hidden);

  // Кто уже стоит выше — закреплённые и с новостями, — в общем списке не повторяется.
  const above = searching ? '' : [...pinnedRows, ...busyRows].map((supplier) => supplier.supplierId).join(',');
  const groups = useMemo(() => {
    const matched = filtered
      .filter((supplier) => (needle ? supplier.name.toLowerCase().includes(needle)
        : !supplier.hidden && !above.split(',').includes(supplier.supplierId)))
      .sort((a, b) => sortKey(a.name).localeCompare(sortKey(b.name), 'ru'));
    const result: { letter: string; items: PortalSupplierDto[] }[] = [];
    matched.forEach((supplier) => {
      const letter = sortKey(supplier.name).charAt(0).toUpperCase();
      const last = result[result.length - 1];
      if (last && last.letter === letter) last.items.push(supplier);
      else result.push({ letter, items: [supplier] });
    });
    return result;
  }, [filtered, needle, above]);

  const row = (supplier: PortalSupplierDto) => {
    const current = supplier.supplierId === supplierId;
    const pin = pinned.includes(supplier.supplierId);
    const news = shopNews(t, unreadOf(supplier.supplierId), splitOf(supplier.supplierId));
    return (
      <div
        key={supplier.supplierId}
        data-testid="shop-row"
        className={cn(
          'flex items-center gap-1.5 rounded-[calc(var(--radius-tile)*1.125)] border-[1.5px] bg-surface p-1',
          current ? 'border-accent bg-bar' : 'border-hairline hover:border-ink',
        )}
      >
        <button
          type="button"
          aria-current={current ? 'true' : undefined}
          onClick={() => onSwitch(supplier.supplierId)}
          className={cn(
            'flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-[var(--radius-control)] px-2 py-1 text-left',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
          )}
        >
          <ShopTile supplier={supplier} className="size-11 text-lg" />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="truncate text-base font-bold text-ink">{supplier.name}</span>
            {/* Подпись продавца — та же, что в колонке: чем магазин торгует. */}
            {(news || supplier.tagline) && (
              <span className="truncate text-caption text-ink-muted">
                {news ?? supplier.tagline}
              </span>
            )}
          </span>
          {current ? (
            <span className="flex h-7 shrink-0 items-center rounded-[var(--radius-pill)] bg-accent-soft px-2.5 text-caption font-bold text-accent-ink">
              {t('shops.here')}
            </span>
          ) : (
            <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-ink-subtle" />
          )}
        </button>
        {pin && <Star role="img" aria-hidden={false} aria-label={t('shops.pinnedMark')} className="size-4 shrink-0 fill-star text-star" />}
        <ShopActions supplier={supplier} pinned={pin} others={others(supplier)} />
      </div>
    );
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setQuery('');
      setKind('all');
    }
    onOpenChange(next);
  };

  const body = (
        <>
          <div
            className={cn(
              'flex shrink-0 flex-col gap-3.5',
              wide ? 'border-b border-hairline px-5 pb-4 pt-6' : 'px-4 pb-3 pt-1',
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <Dialog.Title className={'text-title font-semibold text-ink'}>
                  {t('shops.title')}
                </Dialog.Title>
                <p id="shops-dialog-note" className={wide ? 'text-body text-ink-muted' : 'text-caption text-ink-muted'}>
                  {t('shops.note', { count: list.length })}
                </p>
                {onShowAll && (
                  <button
                    type="button"
                    onClick={onShowAll}
                    className="self-start text-sm font-bold text-accent-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    {t('shops.page.showAll')}
                  </button>
                )}
              </div>
              {/* × и в шторке телефона: жест не всякий найдёт, а экранному диктору закрыть её больше нечем. */}
              <Dialog.Close
                aria-label={t('shops.close')}
                className={cn(
                  'flex shrink-0 items-center justify-center rounded-full',
                  wide ? 'size-12 bg-canvas text-ink' : '-mr-2 size-11 bg-sunk text-ink-muted hover:text-ink',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                )}
              >
                <X aria-hidden="true" className="size-5" />
              </Dialog.Close>
            </div>

            <label
              className={cn(
                'flex h-12 cursor-text items-center gap-3 rounded-[calc(var(--radius-tile)*1.125)] border-2 border-line bg-sunk pl-4 pr-2',
                'focus-within:border-accent focus-within:shadow-[0_0_0_4px_var(--color-accent-soft)]',
              )}
            >
              <Search aria-hidden="true" className="size-5 shrink-0 text-ink-muted" />
              <span className="sr-only">{t('shops.search')}</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.currentTarget.value)}
                placeholder={t('shops.searchPlaceholder')}
                className="h-full min-w-0 flex-1 bg-transparent text-lead text-ink outline-none placeholder:text-ink-subtle"
              />
              {searching && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="h-10 shrink-0 rounded-[calc(var(--radius-control)*6/7)] bg-canvas px-3.5 text-sm font-semibold text-ink"
                >
                  {t('shops.clear')}
                </button>
              )}
            </label>

            {showKinds && (
              <div role="group" aria-label={t('shops.kinds')} className={cn(CHIP_ROW, 'gap-2')}>
                <button
                  type="button"
                  aria-pressed={active === 'all'}
                  onClick={() => setKind('all')}
                  className={cn(
                    'flex h-11 items-center gap-2 rounded-[var(--radius-pill)] border-[1.5px] px-4.5 text-body font-semibold',
                    'transition-colors duration-200',
                    active === 'all'
                      ? 'border-accent bg-accent text-on-accent'
                      : 'border-line bg-surface text-ink hover:border-ink',
                  )}
                >
                  {t('shops.allKind')}
                  <span className="font-medium opacity-60">{list.length}</span>
                </button>
                {kinds.map(([tagline, count]) => (
                  <button
                    key={tagline}
                    type="button"
                    aria-pressed={active === tagline}
                    onClick={() => setKind(tagline)}
                    className={cn(
                      'flex h-11 items-center gap-2 rounded-[var(--radius-pill)] border-[1.5px] px-4.5 text-body font-semibold',
                      'transition-colors duration-200',
                      active === tagline
                        ? 'border-accent bg-accent text-on-accent'
                        : 'border-line bg-surface text-ink hover:border-ink',
                    )}
                  >
                    {tagline}
                    <span className="font-medium opacity-60">{count}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className={cn('flex min-h-0 flex-1 flex-col gap-4.5 overflow-y-auto', wide ? 'px-6 pb-6 pt-4' : 'px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-1')}>
            {/*
              Приглашения — первыми: это единственное в окне, что ждёт ответа.
              Принятый магазин сразу открывается — ради него окно и открывали.
            */}
            {!searching && <InvitesSection onAccepted={onSwitch} />}

            {!searching && pinnedRows.length > 0 && (
              <section className="flex flex-col gap-1.5">
                <h3 className="flex items-center gap-2 px-1 text-sm font-extrabold text-ink">
                  <Star aria-hidden="true" className="size-4 fill-star text-star" />
                  {t('shops.pinned')}
                </h3>
                {pinnedRows.map(row)}
              </section>
            )}

            {!searching && busyRows.length > 0 && (
              <section className="flex flex-col gap-1.5">
                <h3 className="flex items-center gap-2 px-1 text-sm font-extrabold text-ink">
                  <Clock aria-hidden="true" className="size-4 text-ink-muted" />
                  {t('shops.busy')}
                </h3>
                {busyRows.map(row)}
              </section>
            )}

            {/* Все магазины уже показаны выше и клиент не искал — пустой «Остальные» ни к чему. */}
            {searching || groups.length > 0 || !above ? (
            <section className="flex flex-col gap-1.5">
              <h3 className="px-1 text-sm font-extrabold text-ink">
                {searching ? t('shops.found') : above ? t('shops.rest') : t('shops.everything')}
              </h3>
              {groups.length === 0 && (
                <p className="rounded-[calc(var(--radius-tile)*1.125)] bg-sunk px-4 py-7 text-center text-body leading-normal text-ink-muted">
                  {/* «Проверьте название» — только после поиска; без него магазинов просто ещё нет. */}
                  {searching ? t('shops.nothing') : t('shops.none')}
                </p>
              )}
              {groups.map((group) => (
                <div key={group.letter} className="flex flex-col gap-1.5">
                  <div aria-hidden="true" className="px-3 pt-1.5 text-caption font-extrabold tracking-[0.04em] text-ink-faint">
                    {group.letter}
                  </div>
                  {group.items.map(row)}
                </div>
              ))}
            </section>
            ) : null}

            {!searching && hiddenRows.length > 0 && (
              <section className="flex flex-col gap-1.5">
                <button
                  type="button"
                  aria-expanded={hiddenOpen}
                  onClick={() => setHiddenOpen((was) => !was)}
                  className="flex items-center gap-2 self-start px-1 text-sm font-extrabold text-ink-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <ChevronRight aria-hidden="true" className={cn('size-4 transition-transform duration-200', hiddenOpen && 'rotate-90')} />
                  {t('shops.hidden', { count: hiddenRows.length })}
                </button>
                {hiddenOpen && hiddenRows.map(row)}
              </section>
            )}

            {!searching && <p className="px-1 text-caption text-ink-subtle">{t('shops.pinHint')}</p>}

            {onInvite && (wide ? (
              <button
                type="button"
                onClick={onInvite}
                className={cn(
                  'flex min-h-11 items-center gap-2 rounded-[calc(var(--radius-tile)*1.125)] border-[1.5px] border-dashed border-line px-4',
                  'text-body font-semibold text-ink hover:border-ink',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                )}
              >
                <Plus aria-hidden="true" className="size-5" />
                {t('referral.shopsItem')}
              </button>
            ) : (
              // Как в макете: приглашение — мягкой зелёной карточкой с объяснением, зачем.
              <button
                type="button"
                onClick={onInvite}
                className="flex items-center gap-3 rounded-[1.375rem] bg-accent-soft p-3.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-[0.875rem] bg-accent text-on-accent">
                  <Plus className="size-6" />
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-body font-bold text-accent-ink">{t('referral.shopsItem')}</span>
                  <span className="text-caption text-ink-muted">{t('referral.shopsItemNote')}</span>
                </span>
              </button>
            ))}
            {/* QR магазина или продавца — камерой приложения; в браузере кнопки нет. */}
            <ScanQrButton onScanned={() => onOpenChange(false)} />
          </div>
        </>
  );

  // Телефон — шторкой на половину экрана, как все окна снизу: выше или ниже клиент тянет сам.
  if (!wide) {
    return <BottomSheet open={open} onOpenChange={handleOpenChange}>{body}</BottomSheet>;
  }

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="qo-scrim fixed inset-0 z-40 bg-ink/45 dark:bg-black/60" />
        <Dialog.Content
          aria-describedby="shops-dialog-note"
          className={cn(
            'qo-dialog fixed left-1/2 top-1/2 z-50 flex max-h-[min(49rem,calc(100dvh-2rem))] w-[min(45rem,calc(100vw-2rem))] flex-col overflow-hidden',
            '-translate-x-1/2 -translate-y-1/2 rounded-[calc(var(--radius-gallery)*7/6)] bg-surface shadow-float',
          )}
        >
          {body}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
