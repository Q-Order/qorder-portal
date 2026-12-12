import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dragToClose, project, rubberband, shouldClose } from './dragToClose';

describe('dragToClose', () => {
  it('проекция: скорость 1000 px/с долетает примерно на полкадра экрана вперёд', () => {
    expect(project(1000)).toBeCloseTo(499, 0);
    expect(project(0)).toBe(0);
  });

  it('за краем лист поддаётся всё меньше и не дальше предела', () => {
    expect(Math.abs(rubberband(-20, 40))).toBeLessThan(20);
    expect(Math.abs(rubberband(-10000, 40))).toBeLessThan(40);
  });

  it('медленно до середины — закрыть; чуть-чуть, но броском — закрыть; чуть-чуть медленно — вернуть', () => {
    expect(shouldClose(350, 0, 600)).toBe(true);
    expect(shouldClose(60, 1200, 600)).toBe(true);
    expect(shouldClose(60, 100, 600)).toBe(false);
    expect(shouldClose(-10, 3000, 600)).toBe(false);
  });
});

describe('dragToClose: жест', () => {
  let sheet: HTMLElement;
  let close: ReturnType<typeof vi.fn<() => void>>;
  let cleanup: (() => void) | undefined;

  /** jsdom не умеет `Touch`: событие с подставленными касаниями и временем. */
  const touch = (type: string, y: number, t: number, x = 100) => {
    const e = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(e, 'touches', { value: type === 'touchend' ? [] : [{ clientX: x, clientY: y }] });
    Object.defineProperty(e, 'timeStamp', { value: t });
    sheet.dispatchEvent(e);
    return e;
  };
  /** Палец от `from` до `to` шагами по 10px каждые `ms` миллисекунд. */
  const drag = (from: number, to: number, ms: number) => {
    touch('touchstart', from, 0);
    let t = 0;
    for (let y = from + 10; y <= to; y += 10) touch('touchmove', y, (t += ms));
    touch('touchend', to, t);
  };

  beforeEach(() => {
    vi.useFakeTimers();
    sheet = document.createElement('div');
    sheet.dataset.state = 'open';
    Object.defineProperty(sheet, 'offsetHeight', { value: 600 });
    document.body.appendChild(sheet);
    close = vi.fn<() => void>();
    cleanup = dragToClose(close, 100_000)(sheet) ?? undefined;
  });
  afterEach(() => {
    cleanup?.();
    sheet.remove();
    vi.useRealTimers();
  });

  it('медленный рывок на 80px — лист возвращается на место', () => {
    drag(300, 380, 40);
    expect(sheet.style.transform).toBe('translateY(0px)');
    vi.advanceTimersByTime(500);
    expect(sheet.style.transform).toBe('');
    expect(close).not.toHaveBeenCalled();
  });

  it('бросок — лист уезжает вниз и закрывается', () => {
    drag(300, 380, 8);
    expect(sheet.style.transform).toBe('translateY(600px)');
    vi.advanceTimersByTime(500);
    expect(close).toHaveBeenCalledOnce();
  });

  it('пока тянут — помечен как тянущийся, после отпускания — нет; вбок лист не трогают', () => {
    touch('touchstart', 300, 0);
    touch('touchmove', 330, 16);
    expect(sheet.dataset.dragging).toBe('');
    touch('touchend', 330, 16);
    expect(sheet.dataset.dragging).toBeUndefined();
    vi.advanceTimersByTime(500);

    touch('touchstart', 300, 0, 100);
    expect(touch('touchmove', 305, 16, 160).defaultPrevented).toBe(false);
    expect(sheet.style.transform).toBe('');
  });

  it('правая панель: смахивание вправо броском закрывает, вертикальный жест её не трогает', () => {
    cleanup?.();
    Object.defineProperty(sheet, 'offsetWidth', { value: 400 });
    cleanup = dragToClose(close, 100_000, 'x')(sheet) ?? undefined;

    touch('touchstart', 300, 0, 100);
    expect(touch('touchmove', 340, 16, 102).defaultPrevented).toBe(false);
    touch('touchend', 340, 16, 102);
    expect(sheet.style.transform).toBe('');

    touch('touchstart', 300, 0, 100);
    let t = 0;
    for (let x = 110; x <= 180; x += 10) touch('touchmove', 300, (t += 8), x);
    expect(sheet.style.transform).toBe('translateX(80px)');
    touch('touchend', 300, t, 180);
    expect(sheet.style.transform).toBe('translateX(400px)');
    vi.advanceTimersByTime(500);
    expect(close).toHaveBeenCalledOnce();
  });

  it('левая панель: смахивание влево броском закрывает, вправо от покоя — нет', () => {
    cleanup?.();
    Object.defineProperty(sheet, 'offsetWidth', { value: 300 });
    cleanup = dragToClose(close, 100_000, 'x', -1)(sheet) ?? undefined;

    touch('touchstart', 300, 0, 100);
    touch('touchmove', 300, 16, 130);
    expect(sheet.style.transform).toBe('');
    touch('touchend', 300, 16, 130);

    touch('touchstart', 300, 0, 200);
    let t = 0;
    for (let x = 190; x >= 140; x -= 10) touch('touchmove', 300, (t += 8), x);
    expect(sheet.style.transform).toBe('translateX(-60px)');
    touch('touchend', 300, t, 140);
    expect(sheet.style.transform).toBe('translateX(-300px)');
    vi.advanceTimersByTime(500);
    expect(close).toHaveBeenCalledOnce();
  });

  it('левая панель: ряд, который ещё листается влево, забирает жест себе — панель не едет', () => {
    cleanup?.();
    Object.defineProperty(sheet, 'offsetWidth', { value: 300 });
    cleanup = dragToClose(close, 100_000, 'x', -1)(sheet) ?? undefined;
    const row = document.createElement('div');
    row.style.overflowX = 'auto';
    Object.defineProperty(row, 'scrollWidth', { value: 600 });
    Object.defineProperty(row, 'clientWidth', { value: 300 });
    sheet.appendChild(row);

    const on = (type: string, x: number, t: number) => {
      const e = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(e, 'touches', { value: type === 'touchend' ? [] : [{ clientX: x, clientY: 300 }] });
      Object.defineProperty(e, 'timeStamp', { value: t });
      row.dispatchEvent(e);
      return e;
    };
    on('touchstart', 200, 0);
    expect(on('touchmove', 170, 16).defaultPrevented).toBe(false);
    on('touchend', 170, 16);
    expect(sheet.style.transform).toBe('');
  });
});
