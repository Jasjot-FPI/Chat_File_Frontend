import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test, vi } from 'vitest';
import { metadata as chatMetadata } from '../../../app/chat/page';
import { metadata as filesMetadata } from '../../../app/files/page';
import RootLayout, { metadata } from '../../../app/layout';

vi.mock('../../../contexts/AuthContext', () => import('../helpers/auth-mock'));
vi.mock('../../../contexts/ToastContext', () => import('../helpers/toast-mock'));
vi.mock('next/font/google', () => ({ Geist: () => ({ variable: 'sans' }), Geist_Mono: () => ({ variable: 'mono' }) }));

test('the layout wraps pages in an English document', () => {
  const html = renderToStaticMarkup(<RootLayout params={Promise.resolve({})}><p>Page</p></RootLayout>);
  expect(html).toMatch(/^<html lang="en" class="sans mono/);
  expect(html).toContain('<p>Page</p>');
  expect(metadata.title).toEqual({ default: 'Chat & Files', template: '%s | Chat & Files' });
  expect([chatMetadata.title, filesMetadata.title]).toEqual(['Chat', 'File Manager']);
});
