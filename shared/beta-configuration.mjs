import {publicBackend} from './platform.mjs';

export function httpsOrigin(value) {
  let url;
  try { url=new URL(value); } catch { throw new Error('An HTTPS origin is required.'); }
  if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash){
    throw new Error('An HTTPS origin is required, without credentials, paths or query parameters.');
  }
  return url.origin;
}

export function verifyBetaConfiguration(env) {
  if(env.NEXT_PUBLIC_AXIOM_ENV!=='beta')return;
  const portal=httpsOrigin(env.NEXT_PUBLIC_AXIOM_PORTAL);
  const backend=httpsOrigin(env.NEXT_PUBLIC_SUPABASE_URL);
  const key=env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if(portal===publicBackend.portal||backend===publicBackend.url||
    typeof key!=='string'||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)||key===publicBackend.publishableKey){
    throw new Error('Beta requires a separate portal, Supabase origin and publishable key.');
  }
  if(env.AXIOM_AI_SUPABASE_URL&&httpsOrigin(env.AXIOM_AI_SUPABASE_URL)!==backend){
    throw new Error('The beta AI API must use the same Supabase origin as the portal.');
  }
}
