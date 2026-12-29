import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AppShell } from '../../components/AppShell';
import { FileManager } from '../../components/files/FileManager';
import { SkeletonRows } from '../../components/ui';

export const metadata: Metadata = { title: 'File Manager' };

export default function FilesPage() {
  return (
    <AppShell module="fileManagerEnabled">
      <Suspense fallback={<SkeletonRows />}><FileManager /></Suspense>
    </AppShell>
  );
}
