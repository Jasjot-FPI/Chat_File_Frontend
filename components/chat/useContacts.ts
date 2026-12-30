import { useEffect, useState } from 'react';
import { apiRoutes } from '../../constants/api-routes';
import { timing } from '../../constants/app';
import { useAuth } from '../../contexts/AuthContext';
import type { Contact } from './types';

/** People who can chat and match the search. Null until the first answer. */
export function useContacts(search: string, enabled = true): Contact[] | null {
  const { request } = useAuth();
  const [contacts, setContacts] = useState<Contact[] | null>(null);
  const query = search.trim();

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const timer = setTimeout(() => {
      request<{ contacts: Contact[] }>(apiRoutes.chat.contacts(query))
        .then((result) => { if (active) setContacts(result.contacts); })
        .catch(() => { if (active) setContacts([]); });
    }, timing.contactSearchDelay);
    return () => { active = false; clearTimeout(timer); };
  }, [enabled, query, request]);

  return contacts;
}
