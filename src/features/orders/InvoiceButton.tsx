import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { downloadMyInvoice, type PortalOrderDto } from '../../api/generated';
import { fileNameFrom, saveFile } from '../../shared/download';
import { FileText } from '../../ui/icons';
import { orderDay } from './orderText';

/**
 * «Скачать счёт» — и в списке «Мои заявки», и на странице заявки: раньше кнопка жила только
 * на странице, и клиент, раскрывший заявку в списке, решал, что счёта нет.
 * <p>
 * Счёт скачивается вызовом, а не ссылкой на его адрес: переход по адресу не несёт ни токена,
 * ни выбранного поставщика — вместо документа человек получил бы отказ. Кнопки нет, пока счёт
 * не выписан: кнопка, ведущая в пустоту, хуже её отсутствия.
 */
export function InvoiceButton({ order, className }: { order: PortalOrderDto; className: string }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!order.invoiceAvailable) return null;

  async function download() {
    setBusy(true);
    setFailed(false);
    try {
      const invoice = await downloadMyInvoice(order.id);
      if (invoice.status !== 200) {
        setFailed(true);
        return;
      }
      await saveFile(invoice.data, fileNameFrom(invoice.headers, `invoice-${order.id}.pdf`));
    } catch {
      // Молчаливая кнопка хуже отказа: человек нажимает второй раз и решает, что кабинет сломан.
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" data-testid="order-invoice" className={className} disabled={busy}
        aria-label={t('orders.invoiceAria', { day: orderDay(order.createdAt) })}
        onClick={() => void download()}>
        <FileText aria-hidden="true" className="size-5" />
        {busy ? t('orders.invoicePreparing') : t('orders.invoice')}
      </button>
      {failed ? <p role="alert" className="w-full text-sm text-gone">{t('orders.invoiceFailed')}</p> : null}
    </>
  );
}
