import type { QueryClient } from '@tanstack/react-query';
import { getGetMyPortalOrderQueryOptions, getGetPortalCatalogItemQueryOptions } from '../../api/generated';

const ITEM = /^\/catalog\/([^/]+)$/;
const ORDER = /^\/orders\/([^/]+)$/;
const PHOTO = 'qo-item-photo';
/** Курсор задержался на ссылке — намерение, а не пролёт мимо по сетке. */
const HOVER_MS = 80;

function linkPath(target: EventTarget | null): { link: HTMLAnchorElement; path: string } | undefined {
  const link = target instanceof Element ? target.closest<HTMLAnchorElement>('a[href]') : null;
  if (!link) return undefined;
  const url = new URL(link.href, location.href);
  return url.origin === location.origin ? { link, path: url.pathname } : undefined;
}

/** Загрузить заранее данные экрана по ссылке: карточку товара или заявку. */
export function prefetchPath(client: QueryClient, path: string) {
  const item = ITEM.exec(path);
  if (item) return void client.prefetchQuery({ ...getGetPortalCatalogItemQueryOptions(decodeURIComponent(item[1])), staleTime: 30_000 });
  const order = ORDER.exec(path);
  if (order) return void client.prefetchQuery({ ...getGetMyPortalOrderQueryOptions(decodeURIComponent(order[1])), staleTime: 30_000 });
}

/**
 * Намерение перейти по ссылке — на весь кабинет одним слушателем.
 *
 * Загрузка заранее: курсор задержался, палец коснулся, фокус встал — данные карточки товара
 * или заявки уже идут, и к отпусканию экран рисуется сразу. Экономия трафика — только по касанию.
 *
 * Перелёт фото: снимок внутри нажатой ссылки на товар получает имя `qo-item-photo`, и переход
 * переносит его в первое фото карточки (`MediaGallery`). Имя — только нажатому и только когда
 * на экране его ещё нет (из карточки в карточку): два одинаковых имени браузер не примет,
 * и переход не состоялся бы вовсе. Обратный путь — у плиток витрины (`ItemThumb flight`).
 */
export function watchLinkIntent(client: QueryClient): () => void {
  const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const now = (event: Event) => {
    const hit = linkPath(event.target);
    if (hit) prefetchPath(client, hit.path);
  };
  const hover = (event: PointerEvent) => {
    clearTimeout(timer);
    if (saveData || event.pointerType === 'touch') return;
    const hit = linkPath(event.target);
    if (hit) timer = setTimeout(() => prefetchPath(client, hit.path), HOVER_MS);
  };
  const click = (event: MouseEvent) => {
    const hit = linkPath(event.target);
    if (!hit || !ITEM.test(hit.path)) return;
    // Не размытое превью 32px (`data-preview` в ItemThumb) — летит само фото.
    const photo = hit.link.querySelector<HTMLImageElement>('img[data-photo], img:not([data-preview])');
    if (!photo || photo.style.viewTransitionName || document.querySelector(`[style*="${PHOTO}"]`)) return;
    photo.style.viewTransitionName = PHOTO;
    setTimeout(() => { photo.style.viewTransitionName = ''; }, 1000);
  };
  document.addEventListener('pointerover', hover);
  document.addEventListener('pointerdown', now);
  document.addEventListener('focusin', now);
  document.addEventListener('click', click, true);
  return () => {
    clearTimeout(timer);
    document.removeEventListener('pointerover', hover);
    document.removeEventListener('pointerdown', now);
    document.removeEventListener('focusin', now);
    document.removeEventListener('click', click, true);
  };
}
