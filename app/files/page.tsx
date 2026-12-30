import { Suspense } from 'react';
import { AppShell } from '../../components/AppShell';
import { FileManager } from '../../components/files/FileManager';
import { SkeletonRows } from '../../components/ui';
import { pageMetadata } from '../../constants/metadata';

export const metadata = pageMetadata.files;

export default function FilesPage() {
  return (
    <AppShell module="fileManagerEnabled">
      <Suspense fallback={<SkeletonRows />}><FileManager /></Suspense>
    </AppShell>
  );
}
