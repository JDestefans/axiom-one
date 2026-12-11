import 'react-native-url-polyfill/auto';
import { createClient, processLock } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';
import { publicBackend } from '../../../shared/platform.mjs';
import { createChunkedStorage } from './secure-storage.mjs';

const memory = new Map<string,string>();
export const deviceStore = Platform.OS === 'web' ? {
  getItem: async (key:string)=>memory.get(key) ?? null,
  setItem: async (key:string,value:string)=>{memory.set(key,value);},
  removeItem: async (key:string)=>{memory.delete(key);},
} : {
  getItem: (key:string)=>SecureStore.getItemAsync(key),
  setItem: (key:string,value:string)=>SecureStore.setItemAsync(key,value,{keychainAccessible:SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY}),
  removeItem: (key:string)=>SecureStore.deleteItemAsync(key),
};

export const portal = process.env.EXPO_PUBLIC_AXIOM_PORTAL || publicBackend.portal;
export const scheme = String(Constants.expoConfig?.scheme ?? 'axiomone-development');
export const recoveryRedirect = process.env.EXPO_PUBLIC_AXIOM_RECOVERY_REDIRECT || `${scheme}://auth/callback`;
export const recoveryHost = recoveryRedirect.startsWith('https:') ? new URL(recoveryRedirect).hostname : undefined;
export const db = createClient(
  process.env.EXPO_PUBLIC_SUPABASE_URL || publicBackend.url,
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || publicBackend.publishableKey,
  { auth: {storage:createChunkedStorage(deviceStore),persistSession:true,autoRefreshToken:true,detectSessionInUrl:false,flowType:'pkce',lock:processLock} },
);

export function unwrap<T extends {data:unknown,error:unknown}>(reply:T):T["data"] {
  if (reply.error) throw reply.error;
  return reply.data;
}

export async function owned(table:string, id:string, fields:string, configure?: (query:any)=>any) {
  const query=db.from(table).select(fields).eq('client_id',id);
  return (unwrap(await (configure ? configure(query) : query)) ?? []) as Record<string,any>[];
}

export async function write(table:string,values:Record<string,unknown>) {
  unwrap(await db.from(table).insert(values));
}

export async function change(table:string,values:Record<string,unknown>,where:Record<string,string|number|boolean>) {
  const query=db.from(table).update(values).match(where).select();
  if(!(unwrap(await query) ?? []).length) throw new Error('The record was unavailable.');
}
