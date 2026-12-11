const notices = {
  activation:['Your AXIOM//ONE account is active','You can sign in to complete your profile.'],
  membership:['Your AXIOM//ONE membership was updated','Sign in to review your membership status.'],
  billing:['An AXIOM//ONE billing notice is available','Sign in to review your billing history.'],
  cancellation:['Your AXIOM//ONE cancellation was recorded','Sign in to check your membership end date.'],
  message:['You have a new AXIOM//ONE message','Open your secure workspace to read and reply.'],
  agreements:['AXIOM//ONE agreements were updated','Sign in to review the current documents and any required actions.'],
  privacy:['An AXIOM//ONE privacy update is available','Sign in to review your privacy settings or the status of your request.'],
};

function httpsUrl(value) {
  const url=new URL(value);
  if (url.protocol!=='https:'||url.username||url.password) throw new Error('An authorized HTTPS URL is required.');
  return url;
}

export function transactionalTemplate(kind,configuration) {
  const portal=httpsUrl(configuration.portal);
  if (portal.pathname!=='/'||portal.search||portal.hash) throw new Error('Use a portal origin without a path or query.');
  if (kind==='invitation'||kind==='recovery') {
    const auth=httpsUrl(configuration.authOrigin);
    const action=httpsUrl(configuration.actionLink);
    const keys=[...action.searchParams.keys()];
    if (keys.length!==new Set(keys).size || action.origin!==auth.origin||action.pathname!=='/auth/v1/verify'||action.hash||
        action.searchParams.get('type')!==(kind==='invitation'?'invite':'recovery')||
        !action.searchParams.get('token')||keys.some(key=>!['token','type','redirect_to'].includes(key))) {
      throw new Error('An approved one-time authentication link is required.');
    }
    const redirect=action.searchParams.get('redirect_to');
    if (redirect&&httpsUrl(redirect).origin!==portal.origin) throw new Error('The authentication link must return to your portal.');
    return kind==='invitation'?
      {subject:'Your AXIOM//ONE invitation',text:`Open this one-time link to set up your invited account.\n\n${action.href}\n\nIf you were not expecting an invitation, you may disregard this message.`}:
      {subject:'Reset your AXIOM//ONE password',text:`Use this one-time link to reset your password.\n\n${action.href}\n\nIf you did not request this link, you may disregard this message.`};
  }
  if (!Object.hasOwn(notices,kind)) throw new Error('Unknown transactional notice.');
  const [subject,description]=notices[kind];
  return {subject,text:`${description}\n\n${portal.origin}/\n\nYour AXIOM//ONE team`};
}
