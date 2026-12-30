import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import UsersPage from '../../../app/super-admin/users/page';
import { answer, auth, bodyOf, callsTo, resetAuth } from '../helpers/auth-mock';
import { conflict, deferred, superAdmin } from '../helpers/fixtures';
import { notify } from '../helpers/toast-mock';

vi.mock('../../../contexts/AuthContext', () => import('../helpers/auth-mock'));
vi.mock('../../../contexts/ToastContext', () => import('../helpers/toast-mock'));
vi.mock('next/navigation', () => import('../helpers/navigation-mock'));

let routes: Parameters<typeof answer>[0];
beforeEach(() => { resetAuth(superAdmin); routes = {}; answer(routes); });
const toast = (tone: string, text: string) => waitFor(() => expect(notify).toHaveBeenCalledWith(tone, text));

describe('users', () => {
  const usersPath = '/api/super-admin/users';
  const ann = { id: 'u1', displayName: 'Ann', email: 'ann@example.test', phone: null as string | null, isActive: true, chatEnabled: false, fileManagerEnabled: true, createdAt: '2026-01-05T10:00:00.000Z' };
  const bob = { ...ann, id: 'u2', displayName: 'Bob', email: 'bob@example.test', isActive: false, chatEnabled: true, fileManagerEnabled: false };
  const annPath = `${usersPath}/u1`;

  beforeEach(() => { routes[`GET ${usersPath}`] = () => ({ users: [ann, bob] }); });
  async function show() {
    render(<UsersPage />);
    await screen.findByRole('table');
  }
  const names = () => screen.getAllByRole('row').slice(1).map((row) => within(row).getAllByRole('cell')[0].textContent);
  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  const toggle = (name: string) => fireEvent.click(screen.getByRole('switch', { name }));
  const dialog = () => within(screen.getByRole('dialog'));
  const fill = (label: RegExp, value: string) => fireEvent.change(dialog().getByLabelText(label), { target: { value } });
  const submit = (name: string) => fireEvent.click(dialog().getByRole('button', { name }));
  const search = (value: string) => fireEvent.change(screen.getByLabelText('Search by name or email'), { target: { value } });

  test('can be filtered', async () => {
    await show();
    const visible = (value: string) => {
      fireEvent.change(screen.getByLabelText('Filter users'), { target: { value } });
      return names();
    };
    expect(visible('all')).toEqual(['Ann', 'Bob']);
    expect(visible('active')).toEqual(['Ann']);
    expect(visible('inactive')).toEqual(['Bob']);
    expect(visible('chat')).toEqual(['Bob']);
    expect(visible('files')).toEqual(['Ann']);
  });

  test('explain an empty list and an empty search', async () => {
    routes[`GET ${usersPath}`] = () => ({ users: [] });
    routes[`GET ${usersPath}?search=a%26b`] = () => ({ users: [] });
    render(<UsersPage />);
    expect(await screen.findByText('No users yet')).toBeInTheDocument();
    search(' a&b ');
    expect(await screen.findByText('No matching users')).toBeInTheDocument();
    await waitFor(() => expect(callsTo('GET', `${usersPath}?search=a%26b`)).toHaveLength(1));
  });

  test('can be retried after an error', async () => {
    routes[`GET ${usersPath}`] = () => { throw new Error('x'); };
    render(<UsersPage />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load users.');
    routes[`GET ${usersPath}`] = () => ({ users: [ann] });
    click('Try again');
    await screen.findByRole('table');
  });

  test('conflict: a slow older search does not replace newer results', async () => {
    const slow = deferred<object>();
    routes[`GET ${usersPath}?search=a`] = () => slow.promise;
    routes[`GET ${usersPath}?search=ab`] = () => ({ users: [bob] });
    await show();
    search('a');
    await waitFor(() => expect(callsTo('GET', `${usersPath}?search=a`)).toHaveLength(1));
    search('ab');
    await waitFor(() => expect(names()).toEqual(['Bob']));
    await act(async () => { slow.resolve({ users: [ann] }); });
    expect(names()).toEqual(['Bob']);
  });

  describe('updating', () => {
    test.each([
      ['Chat access for Ann', { chatEnabled: true }, 'Chat enabled for Ann.'],
      ['File Manager access for Ann', { fileManagerEnabled: false }, 'File Manager disabled for Ann.'],
    ])('%s is saved', async (label, change, text) => {
      routes[`PATCH ${annPath}`] = () => ({ user: { ...ann, ...change } });
      await show();
      const before = screen.getByRole('switch', { name: label }).getAttribute('aria-checked');
      toggle(label);
      await toast('success', text);
      expect(bodyOf('PATCH', annPath)).toEqual(change);
      expect(screen.getByRole('switch', { name: label })).not.toHaveAttribute('aria-checked', before);
    });

    test('conflict: a user cannot be changed again until the first change is saved', async () => {
      const pending = deferred<object>();
      routes[`PATCH ${annPath}`] = () => pending.promise;
      await show();
      toggle('Chat access for Ann');
      expect(screen.getByRole('switch', { name: 'File Manager access for Ann' })).toBeDisabled();
      expect(screen.getByRole('switch', { name: 'Chat access for Bob' })).toBeEnabled();
      toggle('Chat access for Ann');
      await act(async () => { pending.resolve({ user: { ...ann, chatEnabled: true } }); });
      expect(callsTo('PATCH', annPath)).toHaveLength(1);
      expect(screen.getByRole('switch', { name: 'Chat access for Ann', checked: true })).toBeEnabled();
    });

    test('conflict: a rejected change leaves the switch as it was', async () => {
      routes[`PATCH ${annPath}`] = () => { throw conflict(); };
      await show();
      toggle('Chat access for Ann');
      await toast('error', 'A record with those details already exists.');
      expect(screen.getByRole('switch', { name: 'Chat access for Ann', checked: false })).toBeEnabled();
    });

    test('conflict: the values returned by the server win over the ones on screen', async () => {
      routes[`PATCH ${annPath}`] = () => ({ user: { ...ann, displayName: 'Anna', chatEnabled: true } });
      await show();
      toggle('Chat access for Ann');
      await screen.findByText('Anna');
      expect(names()).toEqual(['Anna', 'Bob']);
    });

    test('details are edited', async () => {
      routes[`PATCH ${annPath}`] = () => ({ user: { ...ann, displayName: 'Anna', phone: '+919876543210' } });
      await show();
      click('Edit Ann');
      fill(/Name/, 'Anna');
      fill(/Mobile number/, '9876543210');
      submit('Save changes');
      await toast('success', 'User details saved.');
      expect(bodyOf('PATCH', annPath)).toEqual({ displayName: 'Anna', email: ann.email, phone: '9876543210' });
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.getByText('+919876543210')).toBeInTheDocument();
    });

    test('conflict: an email in use keeps the dialog and the typed email', async () => {
      routes[`PATCH ${annPath}`] = () => { throw conflict(); };
      await show();
      click('Edit Ann');
      fill(/Email/, 'bob@example.test');
      submit('Save changes');
      await toast('error', 'A record with those details already exists.');
      expect(dialog().getByLabelText(/Email/)).toHaveValue('bob@example.test');
      expect(names()).toEqual(['Ann', 'Bob']);
    });

    test('accounts are deactivated after confirmation, and activated', async () => {
      routes[`PATCH ${annPath}`] = () => ({ user: { ...ann, isActive: false } });
      routes[`PATCH ${usersPath}/u2`] = () => ({ user: { ...bob, isActive: true } });
      await show();
      click('Deactivate Ann');
      expect(auth.request).toHaveBeenCalledTimes(1);
      submit('Deactivate');
      await toast('success', 'Ann was deactivated.');
      click('Activate Bob');
      await toast('success', 'Bob can sign in again.');
      expect(screen.getByRole('button', { name: 'Activate Ann' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Deactivate Bob' })).toBeInTheDocument();
    });
  });

  describe('creating', () => {
    async function create() {
      await show();
      click('Create user');
      fill(/Name/, 'Cy');
      fill(/Email/, 'cy@example.test');
      fill(/Initial password/, 'long enough password');
      fireEvent.click(dialog().getByRole('switch', { name: 'Chat access' }));
      submit('Create user');
    }
    test('sends the account and reloads', async () => {
      routes[`POST ${usersPath}`] = () => ({});
      await create();
      await toast('success', 'Account created for Cy.');
      expect(bodyOf('POST', usersPath)).toEqual({ displayName: 'Cy', email: 'cy@example.test', phone: '', password: 'long enough password', chatEnabled: true, fileManagerEnabled: false });
      expect(screen.queryByRole('dialog')).toBeNull();
      await waitFor(() => expect(callsTo('GET', usersPath)).toHaveLength(2));
    });
    test('conflict: a duplicate email keeps the form so it can be corrected', async () => {
      routes[`POST ${usersPath}`] = () => { throw conflict(); };
      await create();
      await toast('error', 'A record with those details already exists.');
      expect(dialog().getByLabelText(/Name/)).toHaveValue('Cy');
      routes[`POST ${usersPath}`] = () => ({});
      fill(/Email/, 'cy2@example.test');
      submit('Create user');
      await toast('success', 'Account created for Cy.');
      expect(bodyOf('POST', usersPath).email).toBe('cy2@example.test');
    });
    test('conflict: the form cannot be sent twice', async () => {
      const pending = deferred<object>();
      routes[`POST ${usersPath}`] = () => pending.promise;
      await create();
      submit('Saving…');
      await act(async () => { pending.resolve({}); });
      expect(callsTo('POST', usersPath)).toHaveLength(1);
    });
  });

  describe('resetting a password', () => {
    const path = `${annPath}/reset-password`;
    async function reset() {
      await show();
      click('Reset password for Ann');
      fill(/New password/, 'another password');
      submit('Reset password');
    }
    test('sends the new password', async () => {
      routes[`POST ${path}`] = () => undefined;
      await reset();
      await toast('success', 'Password changed for Ann.');
      expect(bodyOf('POST', path)).toEqual({ password: 'another password' });
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    test('conflict: an account changed meanwhile keeps the dialog open', async () => {
      routes[`POST ${path}`] = () => { throw conflict('The account changed.'); };
      await reset();
      await toast('error', 'The account changed.');
      expect(dialog().getByRole('button', { name: 'Reset password' })).toBeEnabled();
    });
  });
});
