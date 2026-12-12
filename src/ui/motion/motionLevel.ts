import { createContext, useContext, useSyncExternalStore } from 'react';

/** Итоговый уровень движения кабинета — атрибут `data-motion` на оболочке. */
export type MotionLevel = 'calm' | 'lively' | 'vivid';
/** Выбор продавца — как в перечислении сервера (`CabinetMotion`). */
export type MotionChoice = 'CALM' | 'LIVELY' | 'VIVID';

/** Что ограничивает движение помимо выбора продавца. */
export interface MotionEnv {
  reduce: boolean;
  saveData: boolean;
  /** Память устройства, ГБ; `undefined` — браузер не сообщает. */
  deviceMemory?: number;
}

const LEVELS: MotionLevel[] = ['calm', 'lively', 'vivid'];
/**
 * Меньшее из выбора продавца и ограничений: система просит меньше движения —
 * спокойно; экономия трафика или слабое устройство — не выше «живо». Страницы денег
 * больше не приглушаются: «ярко» везде (решение владельца 2026-12-12).
 */
export function motionLevel(choice: MotionChoice, env: MotionEnv): MotionLevel {
  if (env.reduce) return 'calm';
  let level = LEVELS.indexOf(choice.toLowerCase() as MotionLevel);
  const weak = env.saveData || (env.deviceMemory !== undefined && env.deviceMemory <= 4);
  if (weak) level = Math.min(level, 1);
  return LEVELS[level];
}

const REDUCE = '(prefers-reduced-motion: reduce)';

function subscribeReduce(onChange: () => void): () => void {
  const query = window.matchMedia?.(REDUCE);
  query?.addEventListener?.('change', onChange);
  return () => query?.removeEventListener?.('change', onChange);
}

const reduceNow = () => !!window.matchMedia?.(REDUCE).matches;

type NavigatorHints = Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };

/** Уровень для открытой страницы; меняется, когда человек включает «уменьшить движение». */
export function useMotionLevel(choice: MotionChoice): MotionLevel {
  const reduce = useSyncExternalStore(subscribeReduce, reduceNow, () => false);
  const hints = navigator as NavigatorHints;
  return motionLevel(choice, {
    reduce,
    saveData: !!hints.connection?.saveData,
    deviceMemory: hints.deviceMemory,
  });
}

/** Уровень для кода, который не видит атрибута; вне оболочки — «спокойно». */
export const MotionLevelContext = createContext<MotionLevel>('calm');

export function useMotion(): MotionLevel {
  return useContext(MotionLevelContext);
}
