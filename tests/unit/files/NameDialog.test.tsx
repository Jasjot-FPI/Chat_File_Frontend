import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { NameDialog } from '../../../components/files/NameDialog';

const handlers = { onSubmit: vi.fn(), onClose: vi.fn() };
const dialog = (busy = false) => <NameDialog action="Rename" busy={busy} initial="Old" title="Rename folder" {...handlers} />;
const rename = (value: string) => fireEvent.change(screen.getByLabelText('Name'), { target: { value } });
const action = () => screen.getByRole('button', { name: 'Rename' });

test('submits a new name', async () => {
  render(dialog());
  rename('New');
  await userEvent.click(action());
  expect(handlers.onSubmit).toHaveBeenCalledWith('New');
});

test('conflict: an unchanged or blank name cannot be submitted', () => {
  render(dialog());
  expect(action()).toBeDisabled();
  rename('   ');
  expect(action()).toBeDisabled();
});

test('conflict: cannot be submitted twice while saving', () => {
  const { rerender } = render(dialog());
  rename('New');
  rerender(dialog(true));
  expect(action()).toBeDisabled();
});

test('can be cancelled', async () => {
  render(dialog());
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(handlers.onClose).toHaveBeenCalledTimes(1);
});
