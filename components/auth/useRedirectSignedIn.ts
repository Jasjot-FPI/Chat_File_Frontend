import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../contexts/AuthContext';
import { homePath } from './functions';

/** For pages that only make sense for visitors: sends everyone else to their start page. */
export function useRedirectSignedIn() {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (!isLoading && user) router.replace(homePath(user));
  }, [isLoading, router, user]);
}
