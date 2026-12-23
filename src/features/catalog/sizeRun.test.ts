import { describe, expect, it } from 'vitest';
import { sizeRuns } from './sizeRun';

describe('размерный ряд коротко', () => {
  it('числа и буквы — двумя промежутками, порядок заведения не важен', () => {
    expect(sizeRuns(['52', '40', 'M', '46', 'XXL', 'XS', 'S'], [])).toEqual(['40–52', 'XS–XXL']);
  });
  it('указан один вид — второй из таблицы размеров', () => {
    expect(sizeRuns(['XS', 'XL'], [{ RUS: '40', INT: 'XS' }, { RUS: '52–54', INT: 'XL' }])).toEqual(['40–54', 'XS–XL']);
    expect(sizeRuns(['40', '56'], [{ RUS: '40' }, { RUS: '56' }])).toEqual(['40–56']);
  });
  it('один размер и свои слова — как есть', () => {
    expect(sizeRuns(['48'], [])).toEqual(['48']);
    expect(sizeRuns(['Один размер'], [{ RUS: 'Один размер', INT: 'Один размер' }])).toEqual(['Один размер']);
  });
});
