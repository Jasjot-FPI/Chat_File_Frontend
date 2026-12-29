import { createEvent, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { X } from 'lucide-react';
import { describe, expect, test, vi } from 'vitest';
import { Avatar, Button, ConfirmDialog, EmptyState, Field, IconButton, Modal, SkeletonRows, Toggle } from '../../../components/ui';

test('Button does not submit forms unless asked to', () => {
  render(<><Button>Plain</Button><Button type="submit" variant="danger">Send</Button></>);
  expect(screen.getByRole('button', { name: 'Plain' })).toHaveAttribute('type', 'button');
  expect(screen.getByRole('button', { name: 'Send' })).toHaveAttribute('type', 'submit');
});

test('IconButton is named by its label', async () => {
  const onClick = vi.fn();
  render(<IconButton danger icon={X} label="Remove" onClick={onClick} />);
  await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
  expect(onClick).toHaveBeenCalledTimes(1);
});

test('Field reports the typed value and shows its hint', () => {
  const onChange = vi.fn();
  render(<Field hint="Be brief" label="Title" onChange={onChange} value="" />);
  fireEvent.change(screen.getByLabelText(/Title/), { target: { value: 'New' } });
  expect(onChange).toHaveBeenCalledWith('New');
  expect(screen.getByText('Be brief')).toBeInTheDocument();
});

describe('Toggle', () => {
  test.each([true, false])('asks for the opposite of %s', async (checked) => {
    const onChange = vi.fn();
    render(<Toggle checked={checked} label="Chat" onChange={onChange} />);
    await userEvent.click(screen.getByRole('switch', { name: 'Chat', checked }));
    expect(onChange).toHaveBeenCalledWith(!checked);
  });
  test('conflict: cannot be changed while a change is being saved', async () => {
    const onChange = vi.fn();
    render(<Toggle checked disabled label="Chat" onChange={onChange} />);
    await userEvent.click(screen.getByRole('switch'));
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe('Modal', () => {
  test('opens as a dialog and closes from its button', async () => {
    const onClose = vi.fn();
    render(<Modal onClose={onClose} title="Details" wide>Content</Modal>);
    expect(screen.getByRole('dialog', { name: 'Details' })).toHaveAttribute('open');
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
  test('conflict: Escape asks React to close instead of letting the browser close it', () => {
    const onClose = vi.fn();
    render(<Modal onClose={onClose} title="Details">Content</Modal>);
    const dialog = screen.getByRole('dialog');
    const cancel = createEvent('cancel', dialog, { cancelable: true });
    fireEvent(dialog, cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('ConfirmDialog', () => {
  const props = { title: 'Delete?', message: 'Gone forever.', action: 'Delete' };
  test('confirms or cancels', async () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    render(<ConfirmDialog {...props} busy={false} onClose={onClose} onConfirm={onConfirm} />);
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
  test('conflict: cannot be confirmed twice', async () => {
    const onConfirm = vi.fn();
    render(<ConfirmDialog {...props} busy onClose={vi.fn()} onConfirm={onConfirm} />);
    await userEvent.click(screen.getByRole('button', { name: 'Working…' }));
    expect(onConfirm).not.toHaveBeenCalled();
  });
});

test('EmptyState and SkeletonRows describe themselves', () => {
  render(<><EmptyState icon={X} title="Nothing here">Add one.</EmptyState><SkeletonRows rows={3} /></>);
  expect(screen.getByRole('heading', { name: 'Nothing here' })).toBeInTheDocument();
  expect(screen.getByRole('status', { name: 'Loading' }).children).toHaveLength(3);
});

test('Avatar shows two initials and whether the person is online', () => {
  const { rerender } = render(<Avatar name="ada  king lovelace" online />);
  expect(screen.getByText('AK')).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'Online' })).toBeInTheDocument();
  rerender(<Avatar name="Ada" />);
  expect(screen.getByText('A')).toBeInTheDocument();
  expect(screen.queryByRole('img')).toBeNull();
});
