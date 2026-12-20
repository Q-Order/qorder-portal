import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiRequest } from '../../api/client';
import { compressImage } from '../../api/compressImage';
import { uploadPortalQuestionAttachment } from '../../api/generated';

/** Столько фото принимает сервер к одному сообщению. */
const MAX_PHOTOS = 3;

type Picked = { key: string; preview: string; id?: string; failed?: boolean };

/**
 * Фото к вопросу (и снимок к обращению в поддержку — своя ручка `upload`): выбранный снимок сразу уходит
 * на сервер, к сообщению прикладывается его id.
 * Превью — из файла в браузере: у загруженного ещё нет адреса, ветки пока нет.
 */
/** Загрузка снимка: ответ 201 с `id` — снимок принят. */
type Upload = (body: { file: Blob }) => Promise<{ status: number; data: unknown }>;

export function useQuestionPhotos(upload: Upload = uploadPortalQuestionAttachment) {
  const [picked, setPicked] = useState<Picked[]>([]);
  const add = async (files: FileList | null) => {
    const room = MAX_PHOTOS - picked.length;
    for (const file of Array.from(files ?? []).slice(0, Math.max(room, 0))) {
      const key = crypto.randomUUID();
      setPicked((now) => [...now, { key, preview: URL.createObjectURL(file) }]);
      try {
        const response = await upload({ file: await compressImage(file) });
        const id = response.status === 201 ? (response.data as { id?: string }).id : undefined;
        setPicked((now) => now.map((one) => (one.key === key ? { ...one, id, failed: !id } : one)));
      } catch {
        setPicked((now) => now.map((one) => (one.key === key ? { ...one, failed: true } : one)));
      }
    }
  };

  const remove = (key: string) => {
    setPicked((now) => {
      now.filter((one) => one.key === key).forEach((one) => URL.revokeObjectURL(one.preview));
      return now.filter((one) => one.key !== key);
    });
  };

  const reset = () => {
    picked.forEach((one) => URL.revokeObjectURL(one.preview));
    setPicked([]);
  };

  return {
    picked,
    add,
    remove,
    reset,
    full: picked.length >= MAX_PHOTOS,
    /** Пока снимок грузится, отправлять нельзя: вопрос ушёл бы без него. */
    uploading: picked.some((one) => !one.id && !one.failed),
    ids: picked.flatMap((one) => (one.id ? [one.id] : [])),
  };
}

/** Кнопка «прикрепить фото» и превью выбранных. */
export function PhotoPicker({ photos, disabled }: { photos: ReturnType<typeof useQuestionPhotos>; disabled?: boolean }) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        aria-label={t('questions.attachPhoto')}
        title={t('questions.attachPhoto')}
        disabled={disabled || photos.full}
        onClick={() => input.current?.click()}
        className="inline-flex size-12 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-control)] border border-hairline bg-surface text-ink-muted transition-colors duration-150 hover:border-accent hover:text-accent-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-default disabled:opacity-40"
      >
        <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="size-5">
          <path d="M13.5 7.5 8 13a2 2 0 1 1-2.8-2.8l6-6a3.2 3.2 0 0 1 4.5 4.5l-6.2 6.2a4.5 4.5 0 0 1-6.3-6.3L9 3"
            stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        hidden
        data-testid="question-photo-input"
        onChange={(event) => {
          void photos.add(event.currentTarget.files);
          event.currentTarget.value = '';
        }}
      />
    </>
  );
}

/** Превью выбранных фото с кнопкой «убрать». */
export function PickedPhotos({ photos }: { photos: ReturnType<typeof useQuestionPhotos> }) {
  const { t } = useTranslation();
  if (photos.picked.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {photos.picked.map((one) => (
        <span key={one.key} className="relative">
          <img
            src={one.preview}
            alt={t('questions.photo')}
            className={`size-16 rounded-lg object-cover ${one.id ? '' : 'opacity-50'} ${one.failed ? 'ring-2 ring-gone' : ''}`}
          />
          <button
            type="button"
            aria-label={t('questions.removePhoto')}
            onClick={() => photos.remove(one.key)}
            className="absolute -right-2 -top-2 inline-flex size-6 cursor-pointer items-center justify-center rounded-full border-0 bg-ink text-xs text-surface"
          >
            ×
          </button>
        </span>
      ))}
      {photos.picked.some((one) => one.failed) && (
        <p role="alert" className="m-0 w-full text-sm text-gone">{t('questions.photoFailed')}</p>
      )}
    </div>
  );
}

/**
 * Фото в сообщении ветки. Адрес отдаёт байты только со входом: файл берётся запросом
 * с токеном и показывается ссылкой на объект. Через 90 дней файл удаляется по сроку.
 */
export function AttachmentImage({ url }: { url: string }) {
  const { t } = useTranslation();
  const [src, setSrc] = useState<string | null>(null);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    let made: string | null = null;
    let live = true;
    apiRequest<{ data: Blob }>(url, { method: 'GET' })
      .then((response) => {
        made = URL.createObjectURL(response.data);
        if (live) setSrc(made);
      })
      .catch(() => { if (live) setGone(true); });
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [url]);

  if (gone) return <span className="text-caption text-ink-muted">{t('questions.attachmentGone')}</span>;
  if (!src) return <span aria-hidden="true" className="block size-32 rounded-xl bg-sunk" />;
  return (
    <a href={src} target="_blank" rel="noreferrer">
      <img src={src} alt={t('questions.photo')} loading="lazy" decoding="async"
        className="max-h-48 max-w-[12rem] rounded-xl object-cover" />
    </a>
  );
}
