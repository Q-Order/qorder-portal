import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  useGetMyPortalOrders,
  useGetPortalDebt,
  useGetPortalProfile,
  type PortalOrderDto,
} from '../../api/generated';
import { dayMonth, money } from '../../shared/format';
import { cn } from '../../ui/cn';
import { ChevronDown, ChevronRight, Clock, LayoutGrid, LogOut, Package, PenLine, Store, Truck, User, Wallet, type IconComponent } from '../../ui/icons';
import { answerText, kindOf } from '../orders/myOrdersModel';
import { useLogoutConfirm } from '../shell/LogoutConfirm';
import { openSections } from '../shell/sectionsDrawer';
import { useMyPhoto } from '../profile/PhotoBlock';
import { HomeShowcase, TileAsk, TileOrders, TileRepeat } from './homeIcons';
import { useAllShops } from '../allShops/useAllShops';
import { useSupplierCurrency } from '../../supplier/SupplierCurrency';

/**
 * «Главная» — «Вариант Б» канвы (SimplePicHome, SimplePicWebHome): магазин и его часы,
 * четыре большие плитки (Заказать, Мои заявки, Как в прошлый раз, Вопрос продавцу),
 * карточка заявки, где сейчас главное, долг, если есть, и «Все разделы».
 * Одно главное действие — «Заказать»; всё редкое — во «Всех разделах».
 */
export function HomePage() {
  const { t } = useTranslation();
  const tasks = useAllShops()?.open.length ?? 0;
  const logoutAsk = useLogoutConfirm();
  const profile = useGetPortalProfile();
  const name = profile.data?.status === 200 ? profile.data.data.customerName : undefined;
  const photo = useMyPhoto();

  const orders = useGetMyPortalOrders();
  const list = orders.data?.status === 200 ? orders.data.data : [];
  const going = list.filter((order) => !['done', 'cancelled'].includes(kindOf(order)));
  const current = pickCurrent(going);
  // Готовая к выдаче — своей карточкой, даже если первой стоит заявка «ответить» (просьба владельца
  // 2026-12-13): иначе код получения прятался за ней, и едущий забирать не видел его на главной.
  const ready = going.filter((order) => kindOf(order) === 'ready')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const cards = [current, ready && ready !== current ? ready : undefined]
    .filter((order): order is PortalOrderDto => !!order);
  // «Как в прошлый раз» — последняя полученная заявка: там «Заказать то же ещё раз».
  const last = list.filter((order) => kindOf(order) === 'done')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];

  const currency = useSupplierCurrency();
  const debt = useGetPortalDebt();
  const owed = debt.data?.status === 200 && debt.data.data.debt > 0 ? debt.data.data : undefined;
  const due = owed?.plan?.filter((step) => step.left > 0).sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];

  return (
    <div className="flex flex-col gap-2.5 lg:gap-4">
      {logoutAsk.sheet}
      {/*
        Только на телефоне (просьба владельца 2026-11-07): над баннером — кто вошёл (организация или ФИО);
        нажатие раскрывает «Профиль» и под ним «Выйти». На мониторе то же в шапке.
      */}
      {/* Телефон: шапки нет — город стоит в строке «кто вошёл», справа (просьба владельца 2026-11-11). */}
      <div className="flex items-center gap-2 lg:hidden">
      <details className="group relative min-w-0 flex-1">
        <summary className={`qo-hit flex h-11 w-full cursor-pointer list-none items-center gap-2 rounded-full border-2 border-transparent px-3.5 text-body font-extrabold ${PILL} text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent [&::-webkit-details-marker]:hidden`}>
          {/* Фото из профиля, если есть (просьба владельца 2026-12-12), как в шапке монитора; нет — значок. */}
          {photo ? <img src={photo} alt="" className="-ml-2 size-8 shrink-0 rounded-full object-cover" />
            : <User aria-hidden="true" className="size-5 shrink-0" />}
          <span className="min-w-0 flex-1 truncate">{name ?? t('shell.profile')}</span>
          <ChevronDown aria-hidden="true" className="size-5 shrink-0 transition-transform group-open:rotate-180" />
        </summary>
        <div className="absolute inset-x-0 top-full z-20 mt-2 flex flex-col gap-1 rounded-[var(--radius-tile)] border border-line bg-surface p-2 shadow-[0_12px_32px_-12px_rgba(0,0,0,.35)]">
          <Link to="/profile" className="flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] px-3 font-bold text-ink hover:bg-sunk focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
            <User aria-hidden="true" className="size-5" />
            {t('shell.profile')}
          </Link>
          <button type="button" onClick={logoutAsk.ask}
            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-[var(--radius-control)] border-0 bg-transparent px-3 text-left font-extrabold text-sale-ink hover:bg-sunk focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
            <LogOut aria-hidden="true" className="size-5" />
            {t('profile.logout')}
          </button>
        </div>
      </details>
      </div>
      {/*
        Баннера магазина нет (решение владельца 2026-12-10): название уже в шапке, номер — в «Все разделы»,
        в заявке и доставке. Вместо него — «Все магазины» и «Все разделы» рядом, двумя равными карточками.
        Мелкие значки «Главной» — все 20 px: у Phosphor линия — доля рисунка (просьба владельца 2026-11-15).
      */}
      <div className="grid grid-cols-2 gap-2.5 lg:gap-4">
        {/* «Все магазины» — значком магазина, а не сеткой: сетка — у «Все разделы» рядом.
            Число дел на телефоне — в углу, как у «Мои заявки»: в строке оно переносило подпись на две строки. */}
        <Link to="/all-shops" className={cn('relative', NAV_CARD)}>
          <Store aria-hidden="true" className="size-5 shrink-0 text-shop-ink" />
          <b className="min-w-0 flex-1 text-body font-extrabold leading-tight lg:text-lead">{t('home.allShops')}</b>
          {tasks > 0
            ? <span role="img" aria-label={t('home.allShopsTasks', { count: tasks })} className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-sale px-1.5 text-caption font-extrabold text-on-sale max-lg:absolute max-lg:-right-1 max-lg:-top-1.5 lg:h-7 lg:min-w-7">{tasks}</span>
            : null}
          <ChevronRight aria-hidden="true" className="size-5 shrink-0 max-lg:hidden" />
        </Link>
        {/* Не страница, а панель справа (просьба владельца 2026-12-13). */}
        <button type="button" onClick={openSections} aria-haspopup="dialog" className={cn(NAV_CARD, 'text-left')}>
          <LayoutGrid aria-hidden="true" className="size-5 shrink-0 text-shop-ink" />
          <b className="min-w-0 flex-1 text-body font-extrabold leading-tight lg:text-lead">{t('home.allSections')}</b>
          <ChevronRight aria-hidden="true" className="size-5 shrink-0 max-lg:hidden" />
        </button>
      </div>

      <h1 className="sr-only">
        {name ? t('home.hello', { name: name.split(' ')[0] }) : t('home.helloAnon')}
      </h1>

      <ul aria-label={t('home.sections')} className={TILES_PANEL}>
        <Tile to="/catalog" icon={HomeShowcase} label={t('home.order')} tone={TILE.order} iconTone={ICON.order} />
        <Tile to="/orders" icon={TileOrders} label={t('home.myOrders')} tone={TILE.orders} iconTone={ICON.orders}
          badge={going.length || undefined} badgeLabel={t('home.inProgress', { count: going.length })} />
        <Tile to={last ? `/orders/${last.id}` : '/orders'} icon={TileRepeat} label={t('home.likeLastTime')} tone={TILE.repeat} iconTone={ICON.repeat} />
        <Tile to="/questions" icon={TileAsk} label={t('home.askSeller')} tone={TILE.ask} iconTone={ICON.ask} />
      </ul>

      {/*
        Своё, а не общее (просьба владельца 2026-11-05): под заголовком «Требует внимания», и у каждой карточки
        подпись, к чему она — «Заявка №…» или «Ваш долг магазину».
      */}
      {cards.length || owed ? (
        <section aria-labelledby="home-attention" className="flex flex-col gap-2 lg:gap-3">
          <h2 id="home-attention" className="m-0 mt-1 text-caption font-extrabold uppercase tracking-[0.04em] text-ink-muted lg:text-body">
            {t('home.attention')}
          </h2>
          <div className={cn('grid gap-2.5 lg:gap-4', cards.length + (owed ? 1 : 0) > 1 && 'lg:grid-cols-2')}>
            {cards.map((order) => <CurrentOrder key={order.id} order={order} />)}
            {owed && (
              <Link to="/debt" className={`flex items-center gap-3 rounded-[var(--radius-tile)] border-2 bg-surface ${PANEL_TRIAL ? ROW : 'border-sale'} px-3.5 py-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:gap-4 lg:px-5 lg:py-3`}>
                <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-sale-soft text-sale-ink lg:size-12">
                  <Wallet className="size-5" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-caption font-bold text-ink-muted lg:text-caption">{t('home.card.debt')}</span>
                  <b className="text-body font-extrabold text-sale-ink lg:text-lead">{money(owed.debt, currency)}</b>
                  <span className="text-caption text-ink-muted lg:text-body">
                    {due ? t('home.debtDue', { date: dayMonth(due.dueDate) }) : t('home.debtOpen')}
                  </span>
                </span>
                <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-ink-muted" />
              </Link>
            )}
          </div>
        </section>
      ) : null}
    </div>
  );
}

/**
 * Белые блоки «Главной» — без рамок, с лёгкой тенью: семь бежевых обводок подряд резали глаз
 * (владелец 2026-11-14). Цветная рамка — только у того, что требует внимания: заявка и долг.
 * Цвета плиток «Главной». Временно все белые, как «Мои заявки» (просьба владельца 2026-11-06, на пробу).
 * Откат — вернуть прежние: order 'bg-shop text-on-shop', repeat 'border-hit-ink/25 bg-hit-soft text-hit-ink',
 * ask 'border-ok-ink/25 bg-ok-soft text-ok-ink'.
 */
/**
 * Проба 2026-11-14: плитки — не кнопки, а части одной белой панели (фон панели и плиток один,
 * без рамок и теней). Откат — PANEL_TRIAL = false: снова отдельные белые плитки с тенью.
 */
const PANEL_TRIAL = true;
/** Заявка и долг в «Требует внимания» — отдельные белые карточки с тенью, как плитки (владелец 2026-12-10). */
const ROW = 'border-transparent shadow-soft hover:bg-sunk';
/** Профиль и город над баннером (телефон): при пробе — без белой подложки, просто строка. */
const PILL = PANEL_TRIAL ? 'bg-transparent hover:bg-surface' : 'bg-surface shadow-soft';
/** «Все магазины» и «Все разделы» — белые карточки рядом, как плитки: с тенью, без рамки. */
const NAV_CARD = 'qo-hit flex min-h-12 min-w-0 items-center gap-2.5 rounded-[var(--radius-tile)] bg-surface px-3.5 py-2 text-ink no-underline shadow-soft hover:bg-sunk focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:min-h-14 lg:gap-3 lg:px-5';
const TILES_PANEL = 'grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-4';
const WHITE_TILE = 'bg-surface text-ink shadow-soft hover:bg-sunk';
const TILE = { order: WHITE_TILE, orders: WHITE_TILE, repeat: WHITE_TILE, ask: WHITE_TILE };
/**
 * Значки плиток — одним цветом, как значки нижнего меню (третья проба владельца 2026-11-06:
 * «Как в прошлый раз» был янтарным и выпадал). Откат — пустые строки: значок снова цвета текста.
 */
const ICON_TONE = 'text-home-icon';
/**
 * Линии значков заданы в пикселях экрана: на значке 28 витрина «Каталог товаров» с линией 2,5 сливалась
 * и выглядела иначе, чем на мониторе (2026-12-11). На телефоне линии тоньше в той же доле от размера,
 * товары на полках — тоньше рамки. На прочих значках (без `<g>`) правило про `g` ничего не меняет.
 */
const SHOWCASE_LINE = 'max-lg:[stroke-width:2.2] max-lg:[&_g]:[stroke-width:1.3]';
const ICON = { order: ICON_TONE, orders: ICON_TONE, repeat: ICON_TONE, ask: ICON_TONE };

/** Заявка для карточки: где ход за клиентом — первой, затем готовая, затем самая свежая. */
function pickCurrent(going: PortalOrderDto[]): PortalOrderDto | undefined {
  const rank = (order: PortalOrderDto) => ({ answer: 0, ready: 1, accepted: 2, review: 3 } as Record<string, number>)[kindOf(order)] ?? 4;
  return [...going].sort((a, b) => rank(a) - rank(b) || b.createdAt.localeCompare(a.createdAt))[0];
}

// Все значки плиток — одного размера, как у «Каталога товаров» и «Повторить заказ» (просьба владельца
// 2026-11-13); -my-1.5 держит подписи плиток на одной линии.
function Tile({ to, icon: Icon, label, tone, iconTone, badge, badgeLabel }: {
  to: string;
  icon: IconComponent;
  label: string;
  tone: string;
  /** Цвет одного значка; пусто — цвета текста плитки. */
  iconTone?: string;
  badge?: number;
  badgeLabel?: string;
}) {
  return (
    <li>
      <Link
        to={to}
        className={cn(
          // Невысокие плитки (просьба владельца 2026-11-04): вся «Главная» — магазин, плитки, заявка,
          // долг и «Все разделы» — помещается в один экран без прокрутки.
          // Значок — на одном отступе от верха, а не по центру: иначе подпись в две строки («Каталог
          // товаров») поднимала значок выше соседа «Мои заявки» в том же ряду (2026-11-17).
          // На мониторе подписи в одну строку — там значок с подписью по центру плитки (2026-12-10).
          'relative flex h-full min-h-[5.5rem] flex-col items-center justify-start gap-1.5 rounded-[1.25rem] border-[3px] border-transparent p-2 pt-4 text-center',
          'text-lead font-extrabold leading-tight transition-[transform,background-color]',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2',
          'lg:min-h-[6.5rem] lg:justify-center lg:gap-3 lg:rounded-[1.5rem] lg:pt-2 lg:text-title',
          tone,
        )}
      >
        {badge ? (
          <span role="img" aria-label={badgeLabel}
            className="absolute right-2 top-2 flex h-7 min-w-7 items-center justify-center rounded-full bg-sale px-2 text-body font-extrabold text-on-sale lg:right-4 lg:top-4 lg:h-9 lg:min-w-9">
            {badge}
          </span>
        ) : null}
        {/* Значок не сжимается: на узком телефоне подпись в две строки ужимала его до 30 px при 44 px
            у «Мои заявки» в одну строку (2026-11-15). Плитка с такой подписью — чуть выше, `min-h`. */}
        {/* 28 на телефоне, 32 на мониторе — как плитки «Главной» во front (просьба владельца 2026-12-11). */}
        <Icon aria-hidden="true" className={cn('size-7 shrink-0 -my-1 lg:my-0 lg:size-8', SHOWCASE_LINE, iconTone)} />
        {label}
      </Link>
    </li>
  );
}

/** Карточка заявки, где сейчас главное: статус словами и что дальше. */
function CurrentOrder({ order }: { order: PortalOrderDto }) {
  const { t } = useTranslation();
  const kind = kindOf(order);
  const onWay = kind === 'ready' && !order.pickup && !!order.delivery;
  const look: { icon: IconComponent; tone: string; title: string; hint: string } =
    kind === 'answer'
      ? { icon: PenLine, tone: 'bg-sale-soft text-sale-ink', title: answerText(order, t), hint: t('home.card.answerHint') }
      : kind === 'ready'
        ? {
          icon: onWay ? Truck : Package,
          tone: 'bg-ok-soft text-ok-ink',
          title: onWay ? t('home.status.onWay') : t('home.status.ready'),
          hint: order.pickupCode ? t('home.card.code', { code: order.pickupCode }) : '',
        }
        : {
          icon: Clock,
          tone: 'bg-hit-soft text-hit-ink',
          title: kind === 'accepted' ? t('home.status.accepted') : t('home.status.review'),
          hint: '',
        };
  const Icon = look.icon;
  return (
    <Link
      to={`/orders/${order.id}`}
      data-testid="home-current"
      aria-label={`${t('home.yourOrder')}: ${look.title}`}
      className={`flex items-center gap-3 rounded-[var(--radius-tile)] border-2 bg-surface ${PANEL_TRIAL ? ROW : 'border-shop'} px-3.5 py-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:gap-4 lg:px-5 lg:py-3`}
    >
      <span aria-hidden="true" className={cn('flex size-10 shrink-0 items-center justify-center rounded-full lg:size-12', look.tone)}>
        <Icon className="size-5" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        {/* К чему карточка — номер и сумма заявки; ниже — что случилось и что сделать. */}
        <span className="text-caption font-bold text-ink-muted lg:text-caption">
          {t('home.card.order', { number: order.orderNumber, sum: money(order.total, order.currency) })}
        </span>
        <b className="text-body font-extrabold text-ink lg:text-lead">{look.title}</b>
        {look.hint ? <span className="text-caption text-ink-muted lg:text-body">{look.hint}</span> : null}
      </span>
      <span className="flex h-11 shrink-0 items-center gap-1 rounded-[var(--radius-control)] px-4 text-body font-extrabold text-shop-ink max-lg:hidden">
        {t('home.look')}<ChevronRight aria-hidden="true" className="size-5" />
      </span>
      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-ink-muted lg:hidden" />
    </Link>
  );
}
