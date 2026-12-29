import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { ToastProvider, useToast } from '../../../contexts/ToastContext';

let notify: ReturnType<typeof useToast>;
function Probe() {
  const value = useToast();
  return <button onClick={() => { notify = value; }}>grab</button>;
}

beforeEach(() => {
  vi.useFakeTimers();
  render(<ToastProvider><Probe /></ToastProvider>);
  fireEvent.click(screen.getByText('grab'));
});
const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

test('announces errors as alerts and successes as status messages', () => {
  act(() => { notify('error', 'Broken'); notify('success', 'Saved'); });
  expect(screen.getByText('Broken').parentElement).toHaveAttribute('role', 'alert');
  expect(screen.getByText('Saved').parentElement).toHaveAttribute('role', 'status');
});

test('successes disappear after 4 seconds and errors after 8', () => {
  act(() => { notify('error', 'Broken'); notify('success', 'Saved'); });
  advance(4000);
  expect(screen.queryByText('Saved')).toBeNull();
  expect(screen.getByText('Broken')).toBeInTheDocument();
  advance(4000);
  expect(screen.queryByText('Broken')).toBeNull();
});

test('conflict: identical messages are separate toasts, dismissed one at a time', () => {
  act(() => { notify('error', 'Same'); notify('error', 'Same'); });
  fireEvent.click(screen.getAllByLabelText('Dismiss')[0]);
  expect(screen.getAllByText('Same')).toHaveLength(1);
});

test('conflict: with too many toasts the newest four stay', () => {
  act(() => { for (let index = 1; index <= 6; index += 1) notify('error', `Toast ${index}`); });
  expect(screen.getAllByText(/^Toast/).map((element) => element.textContent)).toEqual(['Toast 3', 'Toast 4', 'Toast 5', 'Toast 6']);
});

test('useToast needs its provider', () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  expect(() => renderHook(() => useToast())).toThrow('useToast must be used inside ToastProvider.');
  vi.mocked(console.error).mockRestore();
});
