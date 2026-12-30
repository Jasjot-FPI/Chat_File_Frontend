import type { Metadata } from 'next';
import { appDescription, appName } from './app';

/** Defaults for every page, provided by app/layout.tsx. Page titles are shown as "Chat | Chat & Files". */
export const rootMetadata: Metadata = {
  title: { default: appName, template: `%s | ${appName}` },
  description: appDescription,
  applicationName: appName,
};

/** Title and description of each page. Anything left out comes from rootMetadata. */
export const pageMetadata = {
  // The template does not apply to the page next to the root layout, so this is the whole title.
  home: { title: appName, description: 'Your modules at a glance.' },
  login: { title: 'Sign in', description: 'Sign in to your account.' },
  forgotPassword: { title: 'Forgot password', description: 'Choose a new password with an OTP.' },
  chat: { title: 'Chat', description: 'Message your colleagues in real time.' },
  files: { title: 'File Manager', description: 'Store, preview and organize shared files.' },
  superAdmin: { title: 'Overview', description: 'Accounts and module access across the platform.' },
  users: { title: 'Users', description: 'Create accounts and choose which modules each person can use.' },
} satisfies Record<string, Metadata>;
