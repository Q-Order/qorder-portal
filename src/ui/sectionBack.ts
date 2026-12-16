import { useNavigate } from 'react-router-dom';

/** Запасной адрес стрелки у имени раздела: раздел открыли по ссылке, возвращаться некуда. */
export const HOME = '/home';

/** Экран — адрес и вкладка (`view`). Отбор, поиск и страница списка — тот же экран. */
function screen(): string {
  return `${window.location.pathname}|${new URLSearchParams(window.location.search).get('view') ?? ''}`;
}

/** Есть ли куда вернуться внутри кабинета: номер записи (`idx`) ведёт роутер. */
function canGoBack(): boolean {
  const idx = (window.history.state as { idx?: unknown } | null)?.idx;
  return typeof idx === 'number' && idx > 0;
}

/**
 * Стрелка «назад» — к предыдущему шагу: разделу или карточке, откуда пришли (просьба владельца
 * 2026-12-16, вместо «всегда на «Главную»» от 2026-11-05). Шагаем по истории, пока экран не сменится:
 * иначе каждое нажатие снимало бы по одному фильтру. Истории нет (открыли по ссылке) —
 * [fallback], заменой записи: иначе стрелка оттуда вела бы обратно в карточку, и так по кругу.
 */
export function useGoBack(fallback: string = HOME): () => void {
  const navigate = useNavigate();
  return () => {
    const from = screen();
    if (!canGoBack()) { navigate(fallback, { replace: true }); return; }
    const onPop = () => {
      const same = screen() === from;
      if (same && canGoBack()) { window.history.back(); return; }
      window.removeEventListener('popstate', onPop);
      if (same) navigate(fallback, { replace: true });
    };
    window.addEventListener('popstate', onPop);
    window.history.back();
  };
}
