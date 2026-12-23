import { bySize } from './VariantPicker';

const NUMERIC = /^\d+(?:[.,]\d+)?(?:\s*[-–/]\s*\d+(?:[.,]\d+)?)*$/;
const LETTER = /^(?:XXS|XS|S|M|L|X+L|\dXL)$/i;

const span = (first: string, last: string) => (first === last ? first : `${first}–${last}`);

/**
 * Размерный ряд коротко: числа и буквы — каждые своим промежутком («40–52», «XS–XXL»), прочее («Один размер») —
 * как есть. Продавец указал только один вид — второй берётся из таблицы размеров строк, если он там есть.
 */
export function sizeRuns(labels: string[], rows: { RUS?: string; INT?: string }[]): string[] {
  const text = labels.map((label) => label.trim()).filter(Boolean);
  const pick = (pattern: RegExp, fallback: (string | undefined)[]) => {
    const own = text.filter((label) => pattern.test(label));
    return own.length > 0 ? own : fallback.filter((value): value is string => !!value && pattern.test(value));
  };
  const numbers = pick(NUMERIC, rows.map((row) => row.RUS))
    .flatMap((label) => label.match(/\d+(?:[.,]\d+)?/g) ?? [])
    .sort((a, b) => Number(a.replace(',', '.')) - Number(b.replace(',', '.')));
  const letters = pick(LETTER, rows.map((row) => row.INT)).sort(bySize);
  return [
    ...(numbers.length > 0 ? [span(numbers[0], numbers[numbers.length - 1])] : []),
    ...(letters.length > 0 ? [span(letters[0], letters[letters.length - 1])] : []),
    ...new Set(text.filter((label) => !NUMERIC.test(label) && !LETTER.test(label))),
  ];
}
