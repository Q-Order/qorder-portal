import { existsSync, readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Номер — одна логика на front, portal и admin: `phone.ts` одинаков во всех
 * трёх, поле `Plus7Input.tsx` — в портале и админке (у front своё, с Mantine).
 * Копии сверяются побайтно; соседнего проекта рядом нет — сверять не с чем.
 */
const COPIES: Record<string, string[]> = {
  'phone.ts': ['front', 'portal', 'admin'],
  'Plus7Input.tsx': ['portal', 'admin'],
  'selectPicker.ts': ['front', 'portal', 'admin'],
};

describe('копии кода номера', () => {
  // В сборке образа папка — /app, соседей нет: проверки заводятся, но пропускаются,
  // иначе пустой набор роняет прогон («No test found in suite»).
  const self = basename(process.cwd());
  for (const [file, projects] of Object.entries(COPIES)) {
    for (const project of projects.filter((p) => p !== self)) {
      const copy = resolve('..', project, 'src/shared', file);
      it.skipIf(!projects.includes(self) || !existsSync(copy))(`${file} совпадает с ${project}`, () => {
        expect(readFileSync(copy, 'utf8')).toBe(readFileSync(resolve('src/shared', file), 'utf8'));
      });
    }
  }
});
