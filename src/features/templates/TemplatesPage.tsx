import { useOrderMode } from '../cart/orderMode';
import { BackTitle } from '../../ui/BackTitle';
import { useTranslation } from 'react-i18next';
import { rules } from '../../api/rules.generated';
import { FieldFaultText } from '../../ui/Field';
import { useFormRules } from '../../ui/forms/useFormRules';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Reveal } from '../../ui/Reveal';
import { cn } from '../../ui/cn';
import { useQueryClient } from '@tanstack/react-query';
import {
  getGetPortalTemplatesQueryKey,
  useDeletePortalTemplate,
  useFillPortalCartFromTemplate,
  useGetPortalTemplates,
  useSavePortalTemplate,
  type OrderTemplateDto,
} from '../../api/generated';
import { RepeatOrderButton } from '../orders/RepeatOrderButton';
import { TemplateSchedule } from './TemplateSchedule';
import { PastOrders } from './PastOrders';
import { TemplateEditor } from './TemplateEditor';
import { NothingAdded, useStayIfEmpty } from '../orders/stayIfEmpty';
import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { MoreHorizontal, PenLine, Plus, ShoppingCart, X } from '../../ui/icons';

/**
 * Шаблоны закупки: сохранённая корзина под своим названием.
 *
 * Нужны там, где повтор последнего заказа не помогает: у прораба две стройки,
 * и «как в прошлый раз» означает разное на каждой. Название даёт клиент —
 * составом эти списки для него не различаются.
 *
 * Шаблон наполняет корзину, а не отправляет заявку: цены и наличие с тех пор
 * изменились, и отправить старый список молча значило бы заказать по цене,
 * которой уже нет.
 */
export function TemplatesPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  /*
   * Название — на правилах контракта: обязательно и не длиннее 255. Прежде
   * форма держала только «не пусто», а длинное имя узнавала отказом сервера
   * уже после нажатия.
   */
  const form = useFormRules({ schema: rules.SaveTemplateRequest, initial: { name: '' } });

  const [saving, setSaving] = useState(false);
  const response = useGetPortalTemplates();
  const templates: OrderTemplateDto[] = response.data?.status === 200 ? response.data.data : [];

  const reload = () =>
    queryClient.invalidateQueries({ queryKey: getGetPortalTemplatesQueryKey() });

  const save = useSavePortalTemplate({
    mutation: {
      onSuccess: () => {
        form.reset();
        setSaving(false);
        void reload();
      },
    },
  });
  const remove = useDeletePortalTemplate({ mutation: { onSuccess: () => void reload() } });
  // Товар «оптом и в розницу» ложится в заявку, в которой клиент сейчас (решение владельца 2026-11-06).
  const [orderMode] = useOrderMode();
  // Шаблон заменяет корзину; ничего не легло — остаёмся здесь и называем причину у этого шаблона.
  const { done, nothing, start } = useStayIfEmpty();
  const [filled, setFilled] = useState<string | null>(null);
  // Какой шаблон сейчас правят и какой спрашивают «удалить?» — по одному за раз.
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  /** «Удалить шаблон «…»?» — и в карточке, и под правкой: удаление без вопроса легко сделать случайно. */
  const confirmDelete = (template: OrderTemplateDto) => (
    <div role="alertdialog" aria-label={t('templates.deleteAria', { name: template.name })}
      className="flex flex-col gap-2 rounded-[var(--radius-control)] bg-sunk p-3">
      <p className="m-0 text-body text-ink">{t('templates.deleteQuestion', { name: template.name })}</p>
      <div className="flex gap-2">
        <Button className="flex-1 bg-gone text-white hover:bg-gone/90" disabled={remove.isPending}
          onClick={() => remove.mutate({ id: template.id }, { onSuccess: () => { setDeleting(null); setEditing(null); } })}>
          {t('templates.deleteYes')}
        </Button>
        <Button variant="outline" onClick={() => setDeleting(null)}>{t('templates.auto.cancel')}</Button>
      </div>
    </div>
  );
  const fill = useFillPortalCartFromTemplate({ mutation: { onSuccess: done } });

  // Макет К2.13: повтор прошлой заявки строкой, шаблоны карточками с «В корзину»,
  // сохранение текущей корзины — кнопкой внизу, поле названия раскрывается по нажатию.
  const saveForm = (
    <Card className="flex flex-col gap-3 p-4">
      {/*
        Причина отказа стоит вне подписи: подпись здесь оборачивает поле
        целиком, и вложенная в неё причина вошла бы в доступное имя —
        диктор читал бы «Название Не длиннее 255 символов».
      */}
      <FieldFaultText fault={form.faults.name} name="name" />
      <div className="flex items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1.5">
          <span className="text-sm font-medium text-ink">{t('templates.name')}</span>
          <input
            type="text"
            autoFocus
            placeholder={t('templates.namePlaceholder')}
            value={form.values.name}
            // Потолок приезжает из контракта, а не набирается здесь.
            maxLength={rules.SaveTemplateRequest.name.maxLength}
            aria-invalid={form.faults.name ? 'true' : 'false'}
            onChange={(event) => form.field('name').onChange(event.currentTarget.value)}
            onBlur={form.field('name').onBlur}
            className={cn(
              'h-11 w-full rounded-[var(--radius-control)] border-0 bg-sunk px-3',
              'text-body text-ink placeholder:text-ink-faint focus:outline-none focus:ring-2 focus:ring-accent',
            )}
          />
        </label>
        <Button
          disabled={!form.isValid || save.isPending}
          onClick={() => {
            if (!form.validate()) return;
            save.mutate({ data: { name: form.values.name.trim() } });
          }}
        >
          {save.isPending ? t('templates.saving') : t('templates.save')}
        </Button>
      </div>
    </Card>
  );

  return (
    <div className="flex flex-col gap-3">
      <BackTitle title={t('templates.title')} subtitle={t('templates.subtitle')} />

      <RepeatOrderButton row />

      {saving ? saveForm : (
        <Button variant="outline" size="lg" className="h-12 w-full gap-2 text-lead font-extrabold lg:w-auto lg:self-start lg:px-8" onClick={() => setSaving(true)}>
          <Plus aria-hidden="true" className="size-5" />
          {t('templates.saveCurrent')}
        </Button>
      )}

      {templates.length === 0 ? (
        <p className="px-1 text-sm text-ink-subtle">{t('templates.empty')}</p>
      ) : (
        templates.map((template, index) => (
          <Reveal key={template.id} delay={Math.min(index, 3) * 0.04}>
            <Card data-testid="template-row" className="flex flex-col gap-2.5 p-4">
              {editing === template.id ? (
                <>
                  <TemplateEditor template={template} onDone={() => setEditing(null)} />
                  {/* Вошёл в шаблон — удалить его можно и отсюда, не закрывая правку. */}
                  {deleting === template.id ? confirmDelete(template) : (
                    <Button variant="outline" className="h-11 gap-2 text-gone"
                      aria-label={t('templates.deleteAria', { name: template.name })}
                      onClick={() => setDeleting(template.id)}>
                      <X aria-hidden="true" className="size-5" />
                      {t('templates.deleteTemplate')}
                    </Button>
                  )}
                </>
              ) : (<>
              <div className="flex min-w-0 flex-col gap-0.5">
                <div className="flex items-start gap-2">
                  <span className="min-w-0 flex-1 text-lead font-extrabold text-ink">{template.name}</span>
                  <TemplateMenu name={template.name}
                    onEdit={() => { setDeleting(null); setEditing(template.id); }}
                    onDelete={() => { setEditing(null); setDeleting(template.id); }} />
                </div>
                <span className="text-body text-ink-muted">{t('templates.lineCount', { count: template.lineCount })}</span>
                {/* Состав — названиями (2026-12-13): по одному числу не понять, что внутри шаблона. */}
                {template.names?.length ? (
                  <span className="line-clamp-2 text-body text-ink">{template.names.join(', ')}</span>
                ) : null}
              </div>
              <TemplateSchedule template={template} />
              <div className="flex gap-2">
                <Button
                  className="h-12 flex-[2] gap-2 text-lead font-extrabold"
                  disabled={fill.isPending}
                  onClick={() => { start(); setFilled(template.id); fill.mutate({ templateId: template.id, params: { mode: orderMode } }); }}
                >
                  <ShoppingCart aria-hidden="true" className="size-5" />
                  {fill.isPending ? t('templates.adding') : t('templates.toCart')}
                </Button>
              </div>
              {filled === template.id ? <NothingAdded skipped={nothing} /> : null}
              {/* «Изменить» и «Удалить» — в «⋯» у названия (просьба владельца 2026-12-13): четыре кнопки
                  столбиком занимали полэкрана телефона; крупной осталась одна — «В корзину». */}
              {deleting === template.id ? confirmDelete(template) : null}
              </>)}
            </Card>
          </Reveal>
        ))
      )}

      <PastOrders />
    </div>
  );
}

const MENU_ACTION = cn(
  'flex min-h-13 w-full cursor-pointer items-center gap-3 rounded-[var(--radius-control)] border-0 bg-transparent px-4 text-left text-base font-semibold text-ink',
  'hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
);

/** «⋯» у шаблона — шторкой, как у строки магазина (ShopActions): пальцем легче, чем выпадающее меню. */
function TemplateMenu({ name, onEdit, onDelete }: { name: string; onEdit: () => void; onDelete: () => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const pick = (action: () => void) => () => { setOpen(false); action(); };
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        aria-label={t('templates.menuAria', { name })}
        className={cn(
          '-my-2 -mr-2 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-control)] border-0 bg-transparent text-ink-muted hover:bg-canvas hover:text-ink',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
        )}
      >
        <MoreHorizontal aria-hidden="true" className="size-5" />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="qo-scrim fixed inset-0 z-[60] bg-ink/45 dark:bg-black/60" />
        <Dialog.Content
          aria-describedby={undefined}
          className={cn(
            'qo-dialog fixed inset-x-0 bottom-0 z-[60] flex flex-col gap-1 rounded-t-[1.5rem] bg-surface p-3',
            'pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-float',
            'lg:inset-x-auto lg:bottom-auto lg:left-1/2 lg:top-1/2 lg:w-[26rem] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-[1.5rem]',
          )}
        >
          <Dialog.Title className="truncate px-4 pb-1 pt-2 text-lg font-extrabold text-ink">{name}</Dialog.Title>
          <button type="button" className={MENU_ACTION} onClick={pick(onEdit)}>
            <PenLine aria-hidden="true" className="size-5" />
            {t('templates.edit.button')}
          </button>
          <button type="button" className={cn(MENU_ACTION, 'text-gone')} onClick={pick(onDelete)}>
            <X aria-hidden="true" className="size-5" />
            {t('templates.deleteTemplate')}
          </button>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
