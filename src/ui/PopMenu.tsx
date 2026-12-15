import type { ReactNode } from 'react';
import { cn } from './cn';
import { Sheet } from './Sheet';
import { useWideScreen } from './useWideScreen';

/**
 * Выпадающее меню, которое на телефоне — шторка снизу (как во front и в iOS: меню у кнопки
 * на узком экране уходит за край и прячется под пальцем). На мониторе — прежнее меню у кнопки
 * с классами `className`; закрывать щелчком мимо и Esc его по-прежнему должен владелец,
 * но только на мониторе: в шторке щелчок «мимо кнопки» — это щелчок по самой шторке.
 *
 * В шторке пункты не ниже 48 — под палец.
 */
export function PopMenu({ open, onOpenChange, title, className, children }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Название меню: заголовок шторки и имя `role="menu"`. */
  title: string;
  className?: string;
  children: ReactNode;
}) {
  const wide = useWideScreen();
  if (!wide) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange} title={title}>
        <div role="menu" aria-label={title} className="flex flex-col gap-1 [&_[role^=menuitem]]:min-h-12 [&_[role^=menuitem]]:text-body">
          {children}
        </div>
      </Sheet>
    );
  }
  // Закрытое — скрыто, но в разметке: в нём бывает пояснение, на которое ссылается экран (прайс-лист).
  return <div role="menu" aria-label={title} hidden={!open} className={cn('qo-menu', className)}>{children}</div>;
}
