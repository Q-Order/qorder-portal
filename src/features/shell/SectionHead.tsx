import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft } from '../../ui/icons';
import { HOME, useGoBack } from '../../ui/sectionBack';
import { cn } from '../../ui/cn';
import { PageHelp } from './HelpGuide';

/**
 * Заголовок раздела из «Всех разделов» — «Вариант Б» канвы: крупная «Назад» — к предыдущему шагу, без истории — на [back]
 * (на мониторе — с подписью, как в макетах SimplePicWeb*), крупное имя и подпись под ним.
 */
export function SectionHead({ title, subtitle, back = HOME }: { title: ReactNode; subtitle?: ReactNode; back?: string }) {
  return (
    <div className="flex items-center gap-3.5">
      <BackButton fallback={back} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <h1 className="m-0 text-title font-extrabold leading-tight text-ink lg:text-display">{title}</h1>
        {subtitle ? <p className="m-0 text-caption text-ink-muted">{subtitle}</p> : null}
      </span>
      <PageHelp />
    </div>
  );
}

/** «Назад» к предыдущему шагу: на телефоне квадрат, на мониторе с подписью. Открыли по ссылке — на [fallback]. */
export function BackButton({ fallback, className }: { fallback?: string; className?: string }) {
  const { t } = useTranslation();
  const goBack = useGoBack(fallback);
  return (
    <button type="button" onClick={goBack} aria-label={t('common.back')} className={cn(BACK, className)}>
      <ChevronLeft aria-hidden="true" className="size-6" />
      <span aria-hidden="true" className="hidden lg:inline">{t('common.back')}</span>
    </button>
  );
}

/** Крупная «Назад» «Варианта Б»: квадрат на телефоне, на мониторе — с подписью. */
export const BACK = 'flex size-11 shrink-0 cursor-pointer items-center justify-center gap-1 rounded-[var(--radius-control)] border-2 border-line bg-surface text-ink text-base font-extrabold no-underline lg:w-auto lg:pl-2 lg:pr-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent';
