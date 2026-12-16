import type { ReactNode } from 'react';
import { BackButton } from '../features/shell/SectionHead';
import { HOME } from './sectionBack';
import { PageHelp } from '../features/shell/HelpGuide';

/**
 * Заголовок экрана «Варианта Б»: крупная квадратная «Назад», имя экрана и строка под ним.
 * «Назад» — к предыдущему шагу (просьба владельца 2026-12-16).
 */
export function BackTitle({ title, subtitle, back = true, to = HOME, action }: {
  title: string;
  /** Куда ведёт «Назад», если раздел открыли по ссылке; по умолчанию — «Главная» магазина. */
  to?: string;
  subtitle?: ReactNode;
  /** Без «Назад» — у экранов из нижнего меню, куда приходят не «вглубь». */
  back?: boolean;
  /** Справа от заголовка — например, «Отбор» в каталоге. */
  action?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3.5 pt-1">
      {back && <BackButton fallback={to} />}
      <span className="flex min-w-0 flex-1 flex-col">
        <h1 className="m-0 text-title font-extrabold leading-tight text-ink lg:text-display">{title}</h1>
        {subtitle ? <span className="text-caption text-ink-muted">{subtitle}</span> : null}
      </span>
      {action}
      <PageHelp />
    </div>
  );
}
