import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import {
  getGetPortalTareQueryKey,
  useAskPortalTareReturn,
  useCancelPortalTareReturn,
  useGetPortalTare,
  type PortalCustomerTare,
  type TareReturnAskRequestWay,
} from '../../api/generated';
import { dayMonth, money } from '../../shared/format';
import { useSupplierCurrency } from '../../supplier/SupplierCurrency';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Sheet } from '../../ui/Sheet';
import { cn } from '../../ui/cn';

const WAYS: TareReturnAskRequestWay[] = ['COURIER', 'SELF'];

/** Залог за сданное: не больше внесённого — у постоянного клиента часть тары отдана без залога. */
const refundOf = (rows: PortalCustomerTare['rows'], items: Record<string, number>) =>
  rows.reduce((sum, row) => sum + Math.min((items[row.name] ?? 0) * row.deposit, row.held), 0);

/**
 * «Тара, которую нужно вернуть» в полученной заявке (макет «Клиент сдаёт пустую тару · А»): вся тара клиента,
 * а не только этой заявки — сдают её вместе. Просьба закрывается сама, когда продавец принял пустые.
 */
export function TareReturn() {
  const { t } = useTranslation();
  const currency = useSupplierCurrency();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const response = useGetPortalTare();
  const cancel = useCancelPortalTareReturn({
    mutation: { onSuccess: () => void queryClient.invalidateQueries({ queryKey: getGetPortalTareQueryKey() }) },
  });
  const tare = response.data?.status === 200 ? response.data.data : undefined;
  if (!tare?.rows?.length) return null;
  const { rows, ask } = tare;
  const due = rows.flatMap((row) => row.dueAt ?? []).sort()[0];
  const late = due !== undefined && new Date(due).getTime() < Date.now();
  return (
    <Card className="p-4" data-testid="tare-return">
      <section aria-labelledby="tare-return-title" className="flex flex-col gap-2 text-body text-ink">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="tare-return-title" className="m-0 text-label font-semibold">{t('orders.tare.title')}</h2>
          {due ? (
            <span className={cn('text-caption font-semibold', late ? 'text-gone' : 'text-sale-ink')}>
              {t(late ? 'orders.tare.wasDue' : 'orders.tare.due', { date: dayMonth(due) })}
            </span>
          ) : null}
        </div>
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {rows.map((row) => (
            <li key={row.name} className="flex justify-between gap-2">
              <span className="min-w-0">{row.name} × {row.atClient}</span>
              <span className="shrink-0 tabular-nums text-ink-muted">
                {row.held > 0 ? t('orders.tare.deposit', { sum: money(row.held, currency) }) : t('cart.tare.free')}
              </span>
            </li>
          ))}
        </ul>
        {ask ? (
          <div role="status" className="flex flex-col gap-1 rounded-[var(--radius-control)] bg-accent-soft p-3">
            <b>{t('orders.tare.sent')}</b>
            <span>{Object.entries(ask.items).map(([name, count]) => `${name} × ${count}`).join(', ')}</span>
            <span className="text-ink-muted">{t(`orders.tare.told.${ask.way}`)}</span>
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setOpen(true)}>{t(ask ? 'orders.tare.change' : 'orders.tare.open')}</Button>
          {ask ? <Button variant="outline" busy={cancel.isPending} onClick={() => cancel.mutate()}>{t('orders.tare.cancel')}</Button> : null}
        </div>
        {cancel.isError ? <p role="alert" className="m-0 text-sm text-gone">{t('orders.tare.failed')}</p> : null}
      </section>
      <Sheet open={open} onOpenChange={setOpen} title={t('orders.tare.what')}>
        {open ? <AskReturn tare={tare} onDone={() => setOpen(false)} /> : null}
      </Sheet>
    </Card>
  );
}

function AskReturn({ tare, onDone }: { tare: PortalCustomerTare; onDone: () => void }) {
  const { t } = useTranslation();
  const currency = useSupplierCurrency();
  const queryClient = useQueryClient();
  // Чаще всего сдают всё, что есть: сразу всё, а убавить — одно нажатие.
  const [items, setItems] = useState<Record<string, number>>(() =>
    Object.fromEntries(tare.rows.map((row) => [row.name, tare.ask ? tare.ask.items[row.name] ?? 0 : row.atClient])));
  const [way, setWay] = useState<TareReturnAskRequestWay>(tare.ask?.way ?? 'COURIER');
  const send = useAskPortalTareReturn({
    mutation: {
      onSuccess: () => {
        void queryClient.invalidateQueries({ queryKey: getGetPortalTareQueryKey() });
        onDone();
      },
    },
  });
  const chosen = Object.fromEntries(Object.entries(items).filter(([, count]) => count > 0));
  const refund = refundOf(tare.rows, items);
  return (
    <div className="flex flex-col gap-3 text-body text-ink">
      {tare.rows.map((row) => {
        const count = items[row.name] ?? 0;
        const set = (value: number) => setItems({ ...items, [row.name]: value });
        return (
          <div key={row.name} className="flex items-center gap-3">
            <span className="flex min-w-0 flex-1 flex-col">
              <b>{row.name}</b>
              <span className="text-caption text-ink-muted">
                {row.deposit > 0
                  ? t('orders.tare.have', { count: row.atClient, deposit: money(row.deposit, currency) })
                  : t('orders.tare.haveFree', { count: row.atClient })}
              </span>
            </span>
            <Button variant="outline" size="icon" aria-label={t('orders.tare.less', { name: row.name })}
              disabled={count <= 0} onClick={() => set(count - 1)}>−</Button>
            <b className="w-6 text-center tabular-nums" aria-live="polite">{count}</b>
            <Button variant="outline" size="icon" aria-label={t('orders.tare.more', { name: row.name })}
              disabled={count >= row.atClient} onClick={() => set(count + 1)}>+</Button>
          </div>
        );
      })}
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-2 font-semibold">{t('orders.tare.how')}</legend>
        {WAYS.map((value) => (
          <label key={value} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[var(--radius-control)] border-[1.5px] border-solid border-line px-3 py-2 has-[:checked]:border-accent has-[:checked]:bg-accent-soft">
            <input type="radio" name="tare-way" value={value} checked={way === value} onChange={() => setWay(value)}
              className="size-5 shrink-0 accent-[var(--color-accent)]" />
            <span className="flex flex-col">
              <b>{t(`orders.tare.way.${value}`)}</b>
              <span className="text-caption text-ink-muted">{t(`orders.tare.wayHint.${value}`)}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {refund > 0 ? (
        <p className="m-0 flex justify-between gap-2 font-semibold">
          <span>{t('orders.tare.refund')}</span><span className="tabular-nums">{money(refund, currency)}</span>
        </p>
      ) : null}
      {send.isError ? <p role="alert" className="m-0 text-sm text-gone">{t('orders.tare.failed')}</p> : null}
      <Button size="lg" busy={send.isPending} disabled={Object.keys(chosen).length === 0}
        onClick={() => send.mutate({ data: { way, items: chosen } })}>
        {t('orders.tare.send')}
      </Button>
    </div>
  );
}
