import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteMyCabinetPhoto, getMyCabinetPhoto, saveMyCabinetPhoto } from '../../api/generated';
import { compressImage } from '../../api/compressImage';
import { currentViewer } from '../../auth/oidcConfig';
import { Camera, User } from '../../ui/icons';
import { cn } from '../../ui/cn';
import { Sheet } from '../../ui/Sheet';

const KEY = ['my-photo'];

/**
 * Фото из профиля — одно на все магазины клиента; продавцы видят его вместо фото из WhatsApp.
 * Байты отдаются только со входом: показываются ссылкой на объект.
 * ponytail: прежняя ссылка на объект не отпускается при замене — фото меняют редко, это сотни КБ.
 */
export function useMyPhoto(active = true): string | null {
  const staff = currentViewer() === 'staff';
  const query = useQuery({
    queryKey: KEY,
    queryFn: async () => {
      const response = await getMyCabinetPhoto();
      return response.status === 200 ? URL.createObjectURL(response.data) : null;
    },
    enabled: active && !staff,
    staleTime: Infinity,
    retry: false,
  });
  return query.data ?? null;
}

/**
 * Круглое фото клиента или замена, если фото нет (по умолчанию значок). По нажатию фото открывается крупно.
 * `active` — можно ли спрашивать фото: без выбранного магазина сервер откажет.
 */
export function ProfileAvatar({ className, active = true, fallback }: { className?: string; active?: boolean; fallback?: ReactNode }) {
  const { t } = useTranslation();
  const photo = useMyPhoto(active);
  const [open, setOpen] = useState(false);
  if (!photo) {
    return (
      <span aria-hidden="true" className={cn('flex shrink-0 items-center justify-center rounded-full bg-ok-soft text-shop-ink', className)}>
        {fallback ?? <User className="size-1/2" />}
      </span>
    );
  }
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={t('profile.photo.zoom')}
        className={cn('shrink-0 cursor-zoom-in overflow-hidden rounded-full border-0 bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent', className)}>
        <img src={photo} alt={t('profile.photo.alt')} className="size-full object-cover" />
      </button>
      <Sheet open={open} onOpenChange={setOpen} title={t('profile.photo.alt')}>
        <img src={photo} alt={t('profile.photo.alt')} className="mx-auto block max-h-[70dvh] w-full rounded-[var(--radius-card)] object-contain" />
      </Sheet>
    </>
  );
}

const BUTTON = 'min-h-9 cursor-pointer rounded-[var(--radius-control)] border-2 border-solid px-3 text-caption font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-default disabled:opacity-60';

/** «Фото профиля»: загрузить, сменить, убрать. Сотруднику на своей витрине блока нет — он не клиент. */
export function PhotoBlock() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const photo = useMyPhoto();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (currentViewer() === 'staff') return null;

  const run = async (action: () => Promise<string | null>) => {
    setBusy(true);
    setFailed(false);
    try {
      queryClient.setQueryData(KEY, await action());
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const upload = (file: File) => run(async () => {
    const small = await compressImage(file);
    const response = await saveMyCabinetPhoto({ file: small });
    if (response.status !== 204) throw new Error('photo');
    return URL.createObjectURL(small);
  });

  return (
    <section className="flex items-center gap-3 rounded-[var(--radius-card)] border-2 border-solid border-hairline bg-surface p-3">
      {/* Плотнее (2026-12-11): фото 64, кнопки 36 — блок был выше своего содержания. */}
      <ProfileAvatar className="size-16" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <b className="text-lead font-extrabold text-ink">{t('profile.photo.title')}</b>
        <span className="text-caption text-ink-muted">{t('profile.photo.hint')}</span>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => input.current?.click()}
            className={cn(BUTTON, 'inline-flex items-center gap-2 border-shop bg-shop text-on-shop')}>
            <Camera aria-hidden="true" className="size-4" />
            {busy ? t('profile.photo.saving') : photo ? t('profile.photo.change') : t('profile.photo.add')}
          </button>
          {photo ? (
            <button type="button" disabled={busy} className={cn(BUTTON, 'border-line bg-surface text-ink')}
              onClick={() => run(async () => {
                await deleteMyCabinetPhoto();
                return null;
              })}>
              {t('profile.photo.remove')}
            </button>
          ) : null}
        </div>
        {failed ? <p role="alert" className="m-0 text-caption text-sale-ink">{t('profile.photo.failed')}</p> : null}
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void upload(file);
          }} />
      </div>
    </section>
  );
}
