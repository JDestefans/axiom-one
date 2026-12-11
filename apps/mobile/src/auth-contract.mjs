export function recoveryCode(url, expectedScheme, verifiedHost) {
  const parsed = new URL(url);
  const nativePath = parsed.hostname === 'auth' && parsed.pathname === '/callback';
  const httpsPath = Boolean(verifiedHost) && parsed.protocol === 'https:' &&
    parsed.hostname === verifiedHost && parsed.pathname === '/auth/callback';
  if (!(parsed.protocol === expectedScheme + ':' && nativePath) && !httpsPath) throw new Error('This app link is unavailable.');
  if (parsed.hash || parsed.searchParams.has('access_token') || parsed.searchParams.has('refresh_token')) {
    throw new Error('Use a secure one-time recovery code.');
  }
  const code = parsed.searchParams.get('code');
  if (!code || !/^[A-Za-z0-9._~-]{10,512}$/.test(code)) throw new Error('The recovery link has expired or is incomplete.');
  return code;
}

export function sessionStage({ user, profile, recovery }) {
  if (!user) return 'signin';
  if (recovery) return 'recovery';
  if (user.app_metadata?.axiom_temporary_password === true) return 'temporary';
  if (!profile) return 'activation';
  if (profile.role !== 'client' || !profile.active) return 'restricted';
  return 'active';
}

export function secureIssue(error) {
  if (error?.code === '23505') return 'This record already exists.';
  if (error?.code === '42501') return 'You do not have access to this record.';
  if (error?.status === 401) return 'Your session expired. Sign in again.';
  if (error?.name === 'TypeError') return 'The network is unavailable. Try again when connected.';
  return 'The request could not be completed. Check your inputs and try again.';
}
