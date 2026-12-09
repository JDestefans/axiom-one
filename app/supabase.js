import { createClient } from '@supabase/supabase-js';

export const productionOrigin = 'https://axiom-one-sable-nine.vercel.app';

export const db = typeof window === 'undefined' ? null : createClient(
  'https://bwkutvqrkyfbwjbycmcg.supabase.co',
  'sb_publishable_FqI1GWyLfeFi6Yk0_PTbeA_hBS3vynN',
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
    throw new Error('This action is available on the production domain.');
  }

  const { data, error } = await db.functions.invoke(name, { body });
  if (!error) return data;

  if (error.context instanceof Response) {
    const details = await error.context.json().catch(() => null);
    if (typeof details?.error === 'string') throw new Error(details.error);
  }
  throw new Error(fallback);
}
