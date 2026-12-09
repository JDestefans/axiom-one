export function enrollmentActions(request, role) {
  if (request.archived_at) return [];
  const { status } = request;
  const actions = [];

  if (status === 'pending') {
    if (!request.manual_test) actions.push('send');
    if (role === 'admin') actions.push('create');
  }
  if ((status === 'pending' || status === 'delivery_review') && !request.invited_user_id) {
    actions.push('edit');
    if (status === 'delivery_review') actions.push('retry');
  }
  if (status === 'pending' || status === 'delivery_review') actions.push('cancel');
  if (status === 'sent') actions.push('revoke');
  if (status === 'revoked' || status === 'accepted') actions.push('archive');
  return actions;
}
