import { forwardRef } from 'react';
import { positionCount } from '../../cart/cartPart';
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink } from 'react-router-dom';
import { useGetPortalNotifications, useGetPortalProfile } from '../../../api/generated';
import { Bump } from '../../../ui/Bump';
import { cn } from '../../../ui/cn';
import { CART_TARGET } from '../../../ui/flyToCart';
import { PlusOne } from '../../../ui/PlusOne';
import { User, type IconComponent } from '../../../ui/icons';
import { useMyPhoto } from '../../profile/PhotoBlock';
import { toggleCart, useCartDrawer } from '../../cart/cartDrawer';
import { cartOf, useCart } from '../../cart/useCart';
import { HomeCart, HomeDelivery, HomeHouse, HomeMessages, HomeMore, HomeShowcase } from '../../home/homeIcons';
import { NotificationsBell } from '../../notifications/NotificationsBell';
import { messageCounts } from '../messageCounts';
import { ShopTile, useShops } from '../Shops';
import { InvitesPill } from '../Invitations';
import { HeaderOrderMode } from '../../catalog/OrderModeSwitch';
import { toTop } from '../toTop';
import { openSections, useSectionsOpen } from '../sectionsDrawer';
import { LanguagePicker } from '../LanguagePicker';
import { HeaderCity } from '../../city/HeaderCity';

/**
 * Шапка монитора — по «Варианту Б» канвы (SimplePicWeb*): белая панель 76 точек.
 * Слева знак и имя магазина («сменить магазин» открывает «Мои магазины»), по центру
 * те же разделы, что в нижнем меню телефона, и «Все разделы», справа — имя вошедшего.
 * Корзина на мониторе — боковая панель, поэтому её пункт — кнопка, а не ссылка.
 */
export function ClientBar({ activated, ready, others, onOpenShops, current }: {
  activated: boolean;
  ready: boolean;
  others: number;
  onOpenShops: () => void;
  current: string;
}) {
  const { t } = useTranslation();
  const sectionsOpen = useSectionsOpen();
  const { list, current: shop } = useShops();
  const profile = useGetPortalProfile({ query: { enabled: ready } });
  const name = profile.data?.status === 200 ? profile.data.data.customerName : undefined;
  // Фото из профиля вместо значка: та же кнопка того же размера — шапка не сдвигается.
  const photo = useMyPhoto(ready);
  const notifications = useGetPortalNotifications({ query: { enabled: ready } });
  const unread = messageCounts(notifications.data?.status === 200 ? notifications.data.data : []).total;
  // Линейка одежды — одна позиция, а не столько, сколько в ней размеров (2026-11-14).
  const cartData = useCart(ready).data;
  const lines = positionCount(cartOf(cartData)?.lines);
  const drawer = useCartDrawer();
  const on = (...paths: string[]) => paths.some((path) => current === path || current.startsWith(`${path}/`));
  const wrap = useRef<HTMLDivElement>(null);
  const compact = useCompact(wrap);

  return (
    <header data-testid="client-bar" data-shell-header className="z-20 border-b-2 border-hairline bg-surface lg:sticky lg:top-0">
      {/* Края шапки — по краям содержимого страницы (76rem + поля 2rem, как у main): шире они
          разъезжались к краям окна, а карточки под ними стояли уже (просьба владельца 2026-11-06). */}
      <div className="mx-auto flex h-16 w-full max-w-[80rem] items-center gap-3 px-8 xl:gap-4">
        <Link to="/home" aria-label={t('shell.supplier')} className="shrink-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          {shop && <ShopTile supplier={{ name: shop.name, logoUrl: shop.logoUrl }} alt="" initials className="size-11 rounded-xl text-base" />}
        </Link>
        {/* Окно «Мои магазины» открывает только «Другие магазины», не само название (просьба владельца 2026-11-05). */}
        <div className="flex max-w-[10rem] shrink-0 flex-col leading-tight">
          <span className="truncate text-body font-extrabold text-ink">{shop?.name ?? t('shell.supplier')}</span>
          <button type="button" aria-haspopup="dialog" onClick={onOpenShops}
            className="cursor-pointer self-start truncate rounded border-0 bg-transparent p-0 text-left text-xs font-semibold text-accent-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
            {list.length > 1 ? `${t('home.otherShops')} ▾` : t('shell.supplierChoose')}
          </button>
          {/* Город — строкой под «Другие магазины», без значка (просьба владельца 2026-12-11): справа в шапке
              он теснил меню. По нему считаются доставка и наличие; щелчок — в профиль, где он меняется. */}
          {ready ? (
            <HeaderCity icon={false}
              className="h-auto self-start rounded px-0 text-xs font-semibold text-ink-muted hover:bg-transparent hover:text-ink hover:underline" />
          ) : null}
          {/* Приглашение другого магазина — видно сразу; принять его можно в «Мои магазины». */}
          <InvitesPill onClick={onOpenShops} />
        </div>

        {/* Поиска в шапке нет: он стоит в самом каталоге, как в макете, — иначе меню сдвигалось под имя.
            Кнопки с подписями и постоянной ширины (раскрытие под курсором владелец отверг 2026-11-05: перескоки).
            Только если подписи не влезают в место между магазином и профилем — остаются значки. */}
        <div ref={wrap} className="flex min-w-0 flex-1 justify-center">
        <nav aria-label={t('shell.sectionsRail')} className={cn('flex items-center py-2.5', compact ? 'gap-1 px-0' : 'gap-0.5 px-1.5')}>
          <Item compact={compact} to="/home" icon={HomeHouse} label={t('shell.tabs.home')} tip={t('shell.tips.home')} active={on('/home')} />
          <Item compact={compact} to="/catalog" icon={ShowcaseThin} label={t('shell.tabs.catalog')} tip={t('shell.tips.catalog')} active={on('/catalog')} />
          <Item compact={compact} to="/messages" icon={HomeMessages} label={t('shell.tabs.messages')} tip={t('shell.tips.messages')} count={unread}
            countLabel={t('shell.unread', { count: unread })} active={on('/messages', '/questions', '/reviews')} />
          <Item compact={compact} to="/delivery" icon={HomeDelivery} label={t('shell.tabs.delivery')} tip={t('shell.tips.delivery')} active={on('/delivery')} />
          {/* «Все разделы» — не страница, а панель справа (просьба владельца 2026-12-13). */}
          <button type="button" onClick={openSections} aria-haspopup="dialog" aria-expanded={sectionsOpen}
            className={itemClass(sectionsOpen || on('/more'), compact)}>
            <HomeMore aria-hidden="true" className="size-6 shrink-0 text-home-icon transition-transform duration-150 group-hover:scale-110 group-hover:-rotate-6 motion-reduce:transition-none" />
            <span className={cn(compact && 'sr-only')}>{t('shell.tabs.more')}</span>
            {compact && <Tip text={t('shell.tips.more')} />}
          </button>
        </nav>
        </div>

        {/* Режим заказа — только там, где он что-то меняет: каталог и корзина (просьба владельца 2026-12-11).
            В карточке товара на мониторе — свой переключатель, второй в шапке повторял бы его (2026-12-15);
            на телефоне в карточке его нет, там он остаётся в верхней полосе (Shell). */}
        {activated && ready && (current === '/catalog' || on('/checkout')) ? <HeaderOrderMode /> : null}
        {/* Язык — на виду, в шапке (просьба владельца 2026-11-11): прежде он был только в «Все разделы»,
            и клиент на мониторе его не находил. Тот же переключатель сохраняет язык в учётную запись. */}
        {/* Колокольчик, язык, корзина и профиль — одной плотной группой (просьба владельца 2026-12-11):
            общий шаг шапки (12–16 точек) разносил значки. */}
        <div className="flex shrink-0 items-center gap-1">
        {/* ponytail: колокольчик остаётся, пока уведомления не встанут в «Все разделы» (этап 1), как в макете. */}
        {activated && <NotificationsBell active={ready} dot className="size-11 rounded-full text-ink-muted hover:text-ink" />}
        <LanguagePicker />
        {/* «Как пользоваться» — не здесь, а в строке заголовка страницы (PageHelp): в шапке ему не хватало места. */}
        {/* Корзина — после языка, перед профилем (просьба владельца 2026-12-13: поменять местами с колокольчиком): на виду в любой момент,
            чтобы начать оформление. Одним значком: в углу места под подпись нет, название — в подсказке. */}
        <button
          type="button"
          aria-expanded={drawer.open}
          aria-haspopup="dialog"
          aria-label={t('shell.tabs.checkout')}
          onClick={toggleCart}
          {...{ [CART_TARGET]: '' }}
          className={itemClass(drawer.open || on('/checkout'), true)}
        >
          <HomeCart aria-hidden="true" className="size-6 shrink-0 text-home-icon transition-transform duration-150 group-hover:scale-110 group-hover:-rotate-6 motion-reduce:transition-none" />
          {lines > 0 && (
            <span className="absolute -right-1 -top-1">
              <Count value={lines} label={t('shell.inCart', { count: lines })} />
            </span>
          )}
          <PlusOne key={shop?.supplierId} value={cartOf(cartData) ? lines : undefined} />
          <Tip text={t('shell.tips.checkout')} end />
        </button>
        {/* Имя ведёт в профиль, а не в «Все разделы»: два входа в одно место путали. */}
        <Link
          to="/profile"
          aria-label={name ?? t('shell.profile')}
          onClick={toTop}
          className="group relative flex h-12 shrink-0 items-center gap-2 rounded-full border-2 border-hairline pl-1.5 pr-1.5 text-body font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {photo ? (
            <img src={photo} alt="" className="size-9 rounded-full object-cover" />
          ) : (
            <span className="flex size-9 items-center justify-center rounded-full bg-accent-soft text-accent-ink">
              <User aria-hidden="true" className="size-5" />
            </span>
          )}
          {/* Имени на кнопке нет: шапка не шире 80rem, а имя включалось по ширине экрана (2xl) —
              на большом мониторе оно отнимало ~150 точек, и меню наезжало на «Оптом». Имя — в подсказке. */}
          <Tip text={name ? `${name} · ${t('shell.tips.profile')}` : t('shell.tips.profile')} end />
          {others > 0 && (
            <span role="img" aria-label={t('shell.othersHaveNews')} className="absolute right-0 top-0 size-3 rounded-full bg-sale ring-2 ring-surface" />
          )}
        </Link>
        </div>
      </div>
    </header>
  );
}

/**
 * Влезают ли подписи меню: меряем в браузере, а не угадываем ширину экрана — на ней сказываются
 * название магазина, язык и счётчики. Полную ширину запоминаем, пока подписи видны.
 */
function useCompact(wrap: RefObject<HTMLDivElement | null>): boolean {
  const [compact, setCompact] = useState(false);
  const full = useRef(0);
  useLayoutEffect(() => {
    const box = wrap.current;
    const nav = box?.firstElementChild as HTMLElement | null;
    if (!box || !nav || typeof ResizeObserver === 'undefined') return;
    const check = () => {
      // Ширина самого меню (оно не сжимается), а не scrollWidth: туда попали бы и подсказки под пунктами.
      if (!compact) full.current = nav.offsetWidth;
      setCompact(box.clientWidth < full.current);
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(box);
    return () => observer.disconnect();
  }, [wrap, compact]);
  return compact;
}

/** Витрина «Каталог товаров» с «Главной», но тоньше (просьба владельца 2026-12-11): у значка 24 точки линия 2,5 грубая. */
const ShowcaseThin: IconComponent = forwardRef((props, ref) => <HomeShowcase {...props} ref={ref} strokeWidth={1.6} />);

function itemClass(active: boolean, compact = false): string {
  return cn(
    // Толщина шрифта у выбранного та же: иначе пункт шире, и меню по центру «ездит» при переходах.
    // Отклик под курсором — только transform (подъём, увеличение, вдавливание): соседей он не сдвигает.
    // Подписи у каждого значка (просьба владельца 2026-12-11) — 12 точек и плотнее, чтобы влезали и на 1280.
    'group relative flex h-11 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl text-caption font-extrabold',
    // Одни значки (подписи не влезли) — поуже: шесть пунктов отдают ~25 точек «Оптом / В розницу» на узком мониторе.
    // С подписями поля 6 px, а не 10: на 1440 точках подписям не хватало 18 из 774 (просьба владельца 2026-11-17).
    compact ? 'px-2' : 'px-1.5',
    'transition-[transform,background-color,color,box-shadow] duration-150 ease-out motion-reduce:transition-none',
    'hover:-translate-y-0.5 hover:scale-[1.06] hover:shadow-[0_6px_16px_-6px_rgba(1,86,64,.35)] active:translate-y-0 active:scale-95',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
    active ? 'bg-accent-soft text-accent-ink' : 'text-ink-muted hover:bg-accent-soft/60 hover:text-ink',
  );
}

function Item({ to, icon: Icon, label, tip, active, count = 0, countLabel, compact }: {
  compact: boolean;
  tip: string;
  to: string;
  icon: IconComponent;
  label: string;
  active: boolean;
  count?: number;
  countLabel?: string;
}) {
  return (
    <NavLink to={to} onClick={toTop} aria-current={active ? 'page' : undefined} className={itemClass(active, compact)}>
      <Icon aria-hidden="true" className="size-6 shrink-0 text-home-icon transition-transform duration-150 group-hover:scale-110 group-hover:-rotate-6 motion-reduce:transition-none" />
      <span className={cn(compact && 'sr-only')}>{label}</span>
      {count > 0 && <Count value={count} label={countLabel ?? ''} />}
      {/* Подпись видна — подсказка её только дублировала (просьба владельца 2026-12-12); нужна лишь одним значкам. */}
      {compact && <Tip text={tip} />}
    </NavLink>
  );
}

/**
 * Подсказка под пунктом — крупная, на тёмной плашке со стрелкой, появляется сразу (просьба владельца 2026-11-05).
 * Своя, а не title: системная мелкая и не красится. Для чтения с экрана не нужна — пункт и так назван.
 */
function Tip({ text, end = false }: { text: string; end?: boolean }) {
  return (
    <span aria-hidden="true" className={cn(
      'pointer-events-none absolute top-full z-40 mt-2 translate-y-1 whitespace-nowrap',
      end ? 'right-0' : 'left-1/2 -translate-x-1/2',
      'rounded-2xl bg-ink px-4 py-2.5 text-lead font-bold leading-tight text-surface shadow-[0_12px_28px_-10px_rgba(0,0,0,.45)]',
      'opacity-0 transition-[opacity,transform] duration-100 ease-out motion-reduce:transition-none',
      'group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100',
      'before:absolute before:-top-1.5 before:size-3 before:rotate-45 before:rounded-[2px] before:bg-ink',
      end ? 'before:right-5' : 'before:left-1/2 before:-translate-x-1/2',
    )}>
      {text}
    </span>
  );
}

function Count({ value, label }: { value: number; label: string }) {
  return (
    <span role="img" aria-label={label} className="flex h-5 min-w-5 items-center justify-center rounded-full bg-sale px-1.5 text-xs font-extrabold text-on-sale">
      <Bump value={value}>{value}</Bump>
    </span>
  );
}
