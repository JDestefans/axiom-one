const defaultPortal = 'https://axiom-one-sable-nine.vercel.app';
const configured = Deno.env.get('AXIOM_PORTAL_URL');
const isBeta = Deno.env.get('AXIOM_ENV') === 'beta';
const portal = new URL(configured || defaultPortal);

if (portal.protocol !== 'https:' || portal.username || portal.password ||
    portal.pathname !== '/' || portal.search || portal.hash ||
    (isBeta && portal.origin === defaultPortal)) {
  throw new Error('Configure the authorized AXIOM portal HTTPS origin.');
}

export const portalOrigin = portal.origin;
