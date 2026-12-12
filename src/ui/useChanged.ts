import { useEffect, useState } from 'react';

// ponytail: растёт на число показанных заявок за сессию — десятки строк; чистить, если станут тысячи.
const memory = new Map<string, unknown>();

/**
 * Значение только что сменилось: `true` на `ms` после смены, при первом показе — `false`.
 * Для подсветки того, что изменилось само (статус заявки пришёл с сервера), а не того,
 * что просто появилось на экране.
 */
export function useChanged<T>(value: T, ms = 1600, memo?: string): boolean {
  // `memo` — память прошлого значения сквозь пересоздание: строка заявки при смене статуса
  // переезжает в другой раздел списка и создаётся заново, а смену показать всё равно надо.
  const [seen, setSeen] = useState<T>(() => (memo !== undefined && memory.has(memo) ? memory.get(memo) as T : value));
  if (memo !== undefined) memory.set(memo, value);
  const [changed, setChanged] = useState(false);
  // Смена во время отрисовки, а не в эффекте: подсветка встаёт в том же кадре, что и новое значение.
  if (!Object.is(seen, value)) {
    setSeen(value);
    setChanged(true);
  }
  useEffect(() => {
    if (!changed) return undefined;
    const timer = setTimeout(() => setChanged(false), ms);
    return () => clearTimeout(timer);
  }, [changed, seen, ms]);
  return changed;
}
