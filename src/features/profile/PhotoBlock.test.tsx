import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PhotoBlock } from './PhotoBlock';
import { renderScreen } from '../../test/render';

const api = vi.hoisted(() => ({
  getMyCabinetPhoto: vi.fn(() => Promise.resolve({ status: 204, data: '' })),
  saveMyCabinetPhoto: vi.fn((_body: { file: File }) => Promise.resolve({ status: 204, data: undefined })),
  deleteMyCabinetPhoto: vi.fn(() => Promise.resolve({ status: 204, data: undefined })),
}));
vi.mock('../../api/generated', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/generated')>()),
  ...api,
}));
vi.mock('../../api/compressImage', () => ({ compressImage: (file: File) => Promise.resolve(file) }));

describe('фото профиля', () => {
  it('загружает снимок, показывает его и убирает', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:me');
    const { container } = renderScreen(<PhotoBlock />);
    const file = new File([new Uint8Array([1])], 'me.png', { type: 'image/png' });

    await userEvent.upload(container.querySelector('input[type=file]') as HTMLInputElement, file);

    await waitFor(() => expect(screen.getAllByRole('img', { name: 'Ваше фото' })[0]).toHaveAttribute('src', 'blob:me'));
    expect(api.saveMyCabinetPhoto).toHaveBeenCalledWith({ file });

    await userEvent.click(screen.getByRole('button', { name: 'Открыть фото крупно' }));
    expect(await screen.findByRole('dialog', { name: 'Ваше фото' })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');

    await userEvent.click(screen.getByRole('button', { name: 'Убрать' }));
    await waitFor(() => expect(screen.queryByRole('img', { name: 'Ваше фото' })).toBeNull());
    expect(api.deleteMyCabinetPhoto).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Загрузить фото' })).toBeInTheDocument();
  });
});
