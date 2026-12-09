import { useState } from 'react';
import { db, invokeEnrollment, unwrap } from './supabase';
import { enrollmentActions } from './enrollment-actions.mjs';

const labels = {
  send: 'Send invitation',
  create: 'Create manual test account',
  edit: 'Edit email',
  retry: 'Retry',
  cancel: 'Cancel request',
  revoke: 'Revoke enrollment',
  archive: 'Archive',
};

const statusLabels = {
  pending: 'Pending',
  sending: 'Sending',
  sent: 'Sent',
  delivery_review: 'Delivery review',
  revoked: 'Revoked',
  accepted: 'Accepted',
};

function AuditHistory({ id }) {
  const [state, setState] = useState({});
  async function load() {
    setState({ loading: true });
    try {
      const events = unwrap(await db.from('enrollment_audit')
        .select('id,event_at,old_status,new_status,old_email,new_email,archived_at')
        .eq('request_id', id)
        .order('id', { ascending: false }));
      setState({ events });
    } catch {
      setState({ error: true });
    }
  }

  return (
    <details onToggle={event => {
      if (event.currentTarget.open) void load();
    }}>
      <summary>Audit history</summary>
      {state.loading && <p role="status">Loading history…</p>}
      {state.error && <p role="alert">Unable to load audit history.</p>}
      {state.events?.length === 0 && <p>No audit events recorded.</p>}
      {!!state.events?.length && (
        <ol>
          {state.events.map(event => (
            <li key={event.id}>
              <time dateTime={event.event_at}>{new Date(event.event_at).toLocaleString()}</time>
              {event.archived_at ? ' · Archived' : ''}
              {event.old_status !== event.new_status && (
                <> · {event.old_status ? `${statusLabels[event.old_status]} → ` : ''}{statusLabels[event.new_status]}</>
              )}
              {event.old_email && event.old_email !== event.new_email && (
                <> · Email changed from {event.old_email} to {event.new_email}</>
              )}
            </li>
          ))}
        </ol>
      )}
    </details>
  );
}

export default function Enrollments({ requests, role, busy, run, reload, notify }) {
  const [email, setEmail] = useState('');
  const [editing, setEditing] = useState(null);
  const [credential, setCredential] = useState(null);
  const [showArchived, setShowArchived] = useState(false);
  const [auditVersion, setAuditVersion] = useState(0);
  const active = requests.filter(request => !request.archived_at);
  const archived = requests.filter(request => request.archived_at);

  async function refresh() {
    await reload();
    setAuditVersion(version => version + 1);
  }

  function createRequest(event) {
    event.preventDefault();
    void run(async () => {
      unwrap(await db.from('enrollment_requests').insert({ email: email.trim().toLowerCase() }));
      setEmail('');
      await refresh();
      notify('Pending request saved.');
    });
  }

  function perform(request, action, replacementEmail = null) {
    if (['send', 'create', 'cancel', 'revoke', 'archive'].includes(action) &&
      !window.confirm(`${labels[action]} for ${request.email}?`)) return;

    void run(async () => {
      if (action === 'send' || action === 'create') {
        let credentialsIssued = false;
        try {
          if (action === 'send') {
            const data = await invokeEnrollment('axiom-invite', { action, id: request.id },
              'Delivery could not be confirmed. Review the request before retrying.');
            if (data?.status !== 'sent') throw new Error('Delivery could not be confirmed.');
            notify('Invitation issued.');
          } else {
            const data = await invokeEnrollment('axiom-test-account', { action, id: request.id },
              'Account creation could not be confirmed. Review the request before retrying.');
            if (!data?.email || !data?.temporaryPassword) {
              throw new Error('Account creation could not be confirmed.');
            }
            setCredential({ email: data.email, password: data.temporaryPassword });
            credentialsIssued = true;
          }
        } finally {
          if (!credentialsIssued) await refresh();
        }
        return;
      }

      unwrap(await db.rpc('manage_enrollment', {
        target: request.id,
        operation: action === 'revoke' ? 'cancel' : action,
        replacement_email: replacementEmail?.trim().toLowerCase() ?? null,
      }));
      setEditing(null);
      await refresh();
      notify({
        cancel: 'Request canceled.',
        revoke: 'Enrollment revoked.',
        edit: 'Email updated. The request is pending.',
        retry: 'Request returned to pending. Choose a delivery action to proceed.',
        archive: 'Enrollment archived.',
      }[action]);
    });
  }

  function renderRequest(request) {
    const actions = enrollmentActions(request, role);
    return (
      <article key={request.id}>
        <strong>{request.email}</strong>
        <p>{statusLabels[request.status] ?? request.status}{request.manual_test ? ' · Manual test account' : ''}</p>
        {editing?.id === request.id && actions.includes('edit') ? (
          <form onSubmit={event => {
            event.preventDefault();
            perform(request, 'edit', editing.email);
          }}>
            <label>New email
              <input type="email" required maxLength={254} value={editing.email}
                onChange={event => setEditing({ id: request.id, email: event.target.value })} />
            </label>
            <div className="actions">
              <button disabled={busy}>Save email</button>
              <button type="button" disabled={busy} onClick={() => setEditing(null)}>Discard edit</button>
            </div>
          </form>
        ) : (
          <div className="actions">
            {actions.map(action => (
              <button key={action} type="button" disabled={busy || Boolean(credential)}
                onClick={() => action === 'edit'
                  ? setEditing({ id: request.id, email: request.email })
                  : perform(request, action)}>
                {labels[action]}
              </button>
            ))}
          </div>
        )}
        <AuditHistory key={auditVersion} id={request.id} />
      </article>
    );
  }

  return (
    <>
      <h2>Enrollment requests</h2>
      <p>Test accounts only.</p>
      <form onSubmit={createRequest}>
        <label>Test email
          <input type="email" required maxLength={254} value={email}
            onChange={event => setEmail(event.target.value)} />
        </label>
        <button disabled={busy || Boolean(credential)}>Create pending request</button>
      </form>
      {credential && (
        <section aria-label="Temporary credentials">
          <h3>Manual test account created</h3>
          <p>Give the tester these credentials privately. The password is shown once and must be changed at sign-in.</p>
          <p>{credential.email}</p>
          <p><code>{credential.password}</code></p>
          <button type="button" onClick={() => {
            setCredential(null);
            void run(refresh);
          }}>Hide temporary password</button>
        </section>
      )}
      {active.map(renderRequest)}
      {!active.length && <p>No active enrollment requests.</p>}
      <button type="button" aria-expanded={showArchived} onClick={() => setShowArchived(!showArchived)}>
        {showArchived ? 'Hide archived enrollments' : 'Show archived enrollments'} ({archived.length})
      </button>
      {showArchived && archived.map(renderRequest)}
    </>
  );
}
