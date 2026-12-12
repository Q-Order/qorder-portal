import { useState } from 'react';

/**
 * «+1» всплывает над значком корзины и тает, когда позиций стало больше (макеты «Движение и отклик», 2026-12-12).
 * Только на росте: убрали позицию или открыли экран — молчит. Число — сколько позиций прибавилось,
 * а не штук: добавили ещё мешков к уже взятой позиции — позиций столько же, «+1» не врёт.
 * `undefined` — корзины ещё нет (грузится или ответ не 200): первое настоящее число — отсчёт, а не прирост (иначе «+5» при каждом входе).
 * Смена магазина — новый `key` у вызывающего, отсчёт заново.
 * Диктору не нужен — счётчик рядом и так читается числом; при «спокойно» и «меньше движения» скрыт (index.css).
 */
export function PlusOne({ value }: { value: number | undefined }) {
  const [state, setState] = useState({ seen: value, diff: 0, beat: 0 });
  if (value !== undefined && state.seen === undefined) setState({ ...state, seen: value });
  else if (value !== undefined && state.seen !== undefined && value !== state.seen) {
    setState({ seen: value, diff: value - state.seen, beat: value > state.seen ? state.beat + 1 : state.beat });
  }
  if (state.beat === 0 || state.diff <= 0) return null;
  return (
    <span key={state.beat} aria-hidden="true" data-testid="plus-one"
      className="qo-plus pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap text-sm font-extrabold text-sale">
      +{state.diff}
    </span>
  );
}
