import { publicBackend } from './platform.mjs';

export function releaseEnvironments(env) {
  const inputs = {
    development: {
      backend: env.AXIOM_DEVELOPMENT_SUPABASE_ORIGIN || publicBackend.url,
      portal: env.AXIOM_DEVELOPMENT_WEB_ORIGIN || publicBackend.portal,
    },
    staging: {backend:env.AXIOM_STAGING_SUPABASE_ORIGIN, portal:env.AXIOM_STAGING_WEB_ORIGIN},
    commercial: {backend:env.AXIOM_COMMERCIAL_SUPABASE_ORIGIN, portal:env.AXIOM_COMMERCIAL_WEB_ORIGIN},
  };
  const result = {};
  for (const [tier,values] of Object.entries(inputs)) {
    result[tier] = {};
    for (const [kind,value] of Object.entries(values)) {
      let url;
      try { url = new URL(value); } catch { throw new Error(`Set the ${tier} ${kind} origin.`); }
      if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
        throw new Error(`Use an HTTPS origin for the ${tier} ${kind} without credentials, a path or query.`);
      }
      result[tier][kind] = url.origin;
    }
  }
  for (const kind of ['backend', 'portal']) {
    const origins = Object.values(result).map(tier=>tier[kind]);
    if (new Set(origins).size !== origins.length) throw new Error(`Use distinct ${kind} origins for all release environments.`);
  }
  return result;
}
