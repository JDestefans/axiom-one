import { createClient } from '@supabase/supabase-js';
import { httpsOrigin } from '../shared/beta-configuration.mjs';
import { publicBackend } from '../shared/platform.mjs';

export const productionOrigin = httpsOrigin(process.env.NEXT_PUBLIC_AXIOM_PORTAL || publicBackend.portal);

export const db = typeof window === 'undefined' ? null : createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL || publicBackend.url,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || publicBackend.publishableKey,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storage: {
        getItem(key) {
          return sessionStorage.getItem(key) ?? localStorage.getItem(key);
        },
        setItem(key, value) {
          const remember = localStorage.getItem('axiom-remember') === 'yes';
          (remember ? localStorage : sessionStorage).setItem(key, value);
          (remember ? sessionStorage : localStorage).removeItem(key);
        },
        removeItem(key) {
          localStorage.removeItem(key);
          sessionStorage.removeItem(key);
        },
      },
    },
  },
);

export function unwrap({ data, error }) {
  if (error) throw error;
  return data;
}

export async function invokeEnrollment(name, body, fallback) {
  if (window.location.origin !== productionOrigin) {
    throw new Error('Open the configured AXIOM//ONE portal to perform this action.');
  }

  const { data, error } = await db.functions.invoke(name, { body });
  if (!error) return data;

  if (error.context instanceof Response) {
    const details = await error.context.json().catch(() => null);
    if (typeof details?.error === 'string') throw new Error(details.error);
  }
  throw new Error(fallback);
}
