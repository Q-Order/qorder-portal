import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  createPortalSupportTicket,
  getGetPortalNotificationsQueryKey,
  getGetPortalUnreadSummaryQueryKey,
  getGetPortalSupportTicketQueryKey,
  getGetPortalSupportTicketsQueryKey,
  replyPortalSupportTicket,
  uploadPortalSupportAttachment,
  useGetPortalSupportTicket,
  useGetPortalSupportTickets,
  type SupportTicketDto,
} from '../../api/generated';
import { rules } from '../../api/rules.generated';
import { shortDate } from '../../shared/format';
import { BackTitle } from '../../ui/BackTitle';
import { Button } from '../../ui/Button';
import { ChevronRight, MessageCircleQuestion } from '../../ui/icons';
import { cn } from '../../ui/cn';
import { AttachmentImage, PhotoPicker, PickedPhotos, useQuestionPhotos } from '../questions/QuestionPhotos';

type Kind = SupportTicketDto['kind'];
const KINDS: Kind[] = ['BUG', 'COMPLAINT', 'IDEA', 'WISH', 'OTHER'];
/** В эти состояния больше не пишут — нужно новое обращение. */
const FINAL: SupportTicketDto['status'][] = ['CLOSED', 'RELEASED', 'DECLINED'];

const FIELD = cn(
  'w-full rounded-[var(--radius-control)] border-2 border-field-line bg-canvas px-3.5 py-3 text-base text-ink',
  'focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent',
);

/** Где написано: подставляется само, без содержимого страницы. */
function context(): Record<string, string> {
  return {
    browser: navigator.userAgent.slice(0, 300),
    screen: `${window.innerWidth}×${window.innerHeight}`,
    lang: document.documentElement.lang || navigator.language,
  };
}

/**
 * «Поддержка Q-Order» в кабинете клиента (docs/backend.md §18.48). Сначала развилка:
 * вопрос о товаре, цене и сроках — продавцу в «Вопросы»; проблема с приложением — сюда, платформе.
 * Иначе претензии к товару уходили бы не тем людям. Продавец обращений клиента не видит.
 */
export function SupportPage() {
  const { t } = useTranslation();
  const { ticketId } = useParams<{ ticketId?: string }>();
  if (ticketId) return <TicketScreen id={ticketId} />;
  return (
    <div className="flex flex-col gap-4 pb-20 lg:max-w-3xl">
      <BackTitle title={t('support.title')} subtitle={t('support.subtitle')} to="/more" />
      <Link to="/questions"
        className="flex min-h-16 items-center gap-3.5 rounded-[var(--radius-card)] border-2 border-solid border-hairline bg-surface p-4 text-ink no-underline hover:border-line focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
        <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-[0.875rem] bg-ok-soft text-shop-ink">
          <MessageCircleQuestion className="size-6" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <b className="text-body font-extrabold">{t('support.toSeller')}</b>
          <span className="text-caption text-ink-muted">{t('support.toSellerNote')}</span>
        </span>
        <ChevronRight aria-hidden="true" className="size-6 shrink-0 text-ink-faint" />
      </Link>
      <NewTicket />
      <TicketList />
    </div>
  );
}

function NewTicket() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<Kind>('BUG');
  const [text, setText] = useState('');
  const [sent, setSent] = useState(false);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const photos = useQuestionPhotos(uploadPortalSupportAttachment);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setFailed(false);
    setSent(false);
    setBusy(true);
    try {
      const response = await createPortalSupportTicket({ kind, text: text.trim(), context: context(),
        fileIds: photos.ids.length ? photos.ids : undefined });
      if (response.status !== 201) throw new Error(String(response.status));
      setText('');
      photos.reset();
      setSent(true);
      await queryClient.invalidateQueries({ queryKey: getGetPortalSupportTicketsQueryKey() });
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} aria-labelledby="support-new"
      className="flex flex-col gap-3 rounded-[var(--radius-card)] border-2 border-solid border-hairline bg-surface p-4">
      <h2 id="support-new" className="m-0 text-lg font-extrabold text-ink">{t('support.appProblem')}</h2>
      <p className="m-0 text-caption text-ink-muted">{t('support.appProblemNote')}</p>
      <label className="flex flex-col gap-1 text-body font-bold text-ink">
        {t('support.kindLabel')}
        <select className={FIELD} value={kind} onChange={(event) => setKind(event.target.value as Kind)}>
          {KINDS.map((value) => <option key={value} value={value}>{t(`support.kind.${value}`)}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-body font-bold text-ink">
        {t('support.text')}
        <textarea required rows={3} value={text} maxLength={rules.PortalSupportTicketRequest.text.maxLength}
          onChange={(event) => setText(event.target.value)} className={cn(FIELD, 'font-normal')} />
      </label>
      <PickedPhotos photos={photos} />
      {failed ? <p role="alert" className="m-0 text-sm text-gone">{t('support.failed')}</p> : null}
      {sent ? <p role="status" className="m-0 text-sm text-ink-muted">{t('support.sent')}</p> : null}
      <div className="flex items-center justify-end gap-2">
        <PhotoPicker photos={photos} />
        <Button type="submit" disabled={text.trim() === '' || photos.uploading || busy}>{t('support.send')}</Button>
      </div>
    </form>
  );
}

function TicketList() {
  const { t } = useTranslation();
  const query = useGetPortalSupportTickets();
  const tickets = query.data?.status === 200 ? query.data.data : [];
  if (tickets.length === 0) return null;
  return (
    <section aria-labelledby="support-mine" className="flex flex-col gap-2.5">
      <h2 id="support-mine" className="m-0 text-lg font-extrabold text-ink">{t('support.mine')}</h2>
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {tickets.map((ticket) => (
          <li key={ticket.id}>
            <Link to={`/support/${ticket.id}`}
              className={cn('flex items-center gap-3 rounded-[var(--radius-card)] border-2 border-solid p-3.5 text-ink no-underline',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                ticket.unread ? 'border-hit-soft bg-hit-soft/50' : 'border-hairline bg-surface hover:border-line')}>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate text-body font-bold">{ticket.text}</span>
                <span className="text-caption text-ink-muted">
                  № {ticket.number} · {t(`support.kind.${ticket.kind}`)} · {shortDate(ticket.createdAt)} · {t(`support.status.${ticket.status}`)}
                  {ticket.unread ? <b className="text-ink"> · {t('support.newAnswer')}</b> : null}
                </span>
              </span>
              <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-ink-faint" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Переписка обращения своим экраном; открыл — ответ прочитан, плашка о нём гаснет на сервере. */
function TicketScreen({ id }: { id: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const query = useGetPortalSupportTicket(id);
  const ticket = query.data?.status === 200 ? query.data.data : undefined;
  const [text, setText] = useState('');
  const [failed, setFailed] = useState(false);
  const photos = useQuestionPhotos(uploadPortalSupportAttachment);

  async function reply(event: FormEvent) {
    event.preventDefault();
    setFailed(false);
    try {
      const response = await replyPortalSupportTicket(id, { text: text.trim() || undefined,
        fileIds: photos.ids.length ? photos.ids : undefined });
      if (response.status !== 200) throw new Error(String(response.status));
      setText('');
      photos.reset();
      await queryClient.invalidateQueries({ queryKey: getGetPortalSupportTicketQueryKey(id) });
    } catch {
      setFailed(true);
    }
  }

  useEffect(() => {
    // Сервер при открытии отметил ответы прочитанными и погасил плашку: список, колокольчик и сводка
    // непрочитанного (число у магазина) должны это узнать, иначе оно держится до 30 с.
    if (!ticket) return;
    void queryClient.invalidateQueries({ queryKey: getGetPortalSupportTicketsQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getGetPortalNotificationsQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getGetPortalUnreadSummaryQueryKey() });
  }, [ticket, queryClient]);

  return (
    <div className="flex flex-col gap-4 pb-20 lg:max-w-3xl">
      <BackTitle title={ticket ? `№ ${ticket.number}` : t('support.title')}
        subtitle={ticket ? `${t(`support.kind.${ticket.kind}`)} · ${t(`support.status.${ticket.status}`)}` : undefined} to="/support" />
      {!ticket ? (query.isPending ? null : <p role="alert" className="m-0 text-gone">{t('support.failed')}</p>) : (
        <>
          <ol className="m-0 flex list-none flex-col gap-2.5 p-0" aria-label={t('support.conversation')}>
            {(ticket.messages ?? []).map((message) => (
              <li key={message.id} className={cn('flex max-w-[85%] flex-col gap-1 rounded-2xl px-3.5 py-2.5',
                message.fromPlatform ? 'self-start bg-surface border border-hairline' : 'self-end bg-accent-soft')}>
                <span className="text-xs text-ink-muted">
                  {message.fromPlatform ? t('support.us') : t('support.you')} · {shortDate(message.createdAt)}
                </span>
                {message.text ? <span className="whitespace-pre-wrap text-body text-ink">{message.text}</span> : null}
                {message.fileIds && message.fileIds.length === 0
                  ? <span className="text-xs text-ink-subtle">{t('support.screenshotsExpired')}</span> : null}
                {message.fileIds && message.fileIds.length > 0 ? (
                  <span className="flex flex-wrap gap-2">
                    {message.fileIds.map((file) => <AttachmentImage key={file} url={`/api/portal/support/${id}/files/${file}`} />)}
                  </span>
                ) : null}
              </li>
            ))}
          </ol>
          {FINAL.includes(ticket.status) ? <p className="m-0 text-caption text-ink-muted">{t('support.closedHint')}</p> : (
            <form onSubmit={(event) => void reply(event)} className="flex flex-col gap-2">
              <label className="flex flex-col gap-1 text-body font-bold text-ink">
                {t('support.reply')}
                <textarea rows={2} value={text} maxLength={rules.PortalSupportMessageRequest.text.maxLength}
                  onChange={(event) => setText(event.target.value)} className={cn(FIELD, 'font-normal')} />
              </label>
              <PickedPhotos photos={photos} />
              {failed ? <p role="alert" className="m-0 text-sm text-gone">{t('support.failed')}</p> : null}
              <div className="flex items-center justify-end gap-2">
                <PhotoPicker photos={photos} />
                <Button type="submit" disabled={(text.trim() === '' && photos.ids.length === 0) || photos.uploading}>
                  {t('support.send')}
                </Button>
              </div>
            </form>
          )}
        </>
      )}
    </div>
  );
}
