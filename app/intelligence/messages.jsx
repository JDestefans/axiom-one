import { useEffect, useState } from 'react';
import { db, unwrap } from '../supabase';
import { Feedback, RecordState, useRows, useSave } from './records';

export default function Messages({ clientId, staffId, sharing }) {
  const [choice, setChoice] = useState('');
  const assignments = useRows(() => db.from('client_assignments').select('consultant_id')
    .eq('client_id', clientId).eq('active', true).order('consultant_id'), `assignments:${clientId}`);
  const tracked = useRows(() => db.from('client_messages').select('consultant_id')
    .eq('client_id', clientId).order('sent_at', { ascending: false }), `threads:${clientId}`);
  const active = assignments.rows.map(assignment => assignment.consultant_id);
  const peers = [...new Set([...active, ...tracked.rows.map(message => message.consultant_id)])];
  const consultant = staffId || choice || peers[0];

  return (
    <section>
      <h3>Secure messages</h3>
      <p>Use this thread for routine communication. Messages are not monitored for emergencies.</p>
      {!staffId && peers.length > 1 && (
        <label>Conversation
          <select value={consultant} onChange={event => setChoice(event.target.value)}>
            {peers.map((peer, index) => <option key={peer} value={peer}>Consultant {index + 1}{active.includes(peer) ? '' : ' · previous assignment'}</option>)}
          </select>
        </label>
      )}
      {!staffId && tracked.more && <button onClick={tracked.loadMore}>Find more conversations</button>}
      {!staffId && !consultant && <RecordState state={assignments} empty="No consultant conversation is available." />}
      {consultant && <Thread key={consultant} clientId={clientId} consultantId={consultant} staff={Boolean(staffId)}
        canSend={Boolean(staffId || (sharing && active.includes(consultant)))} />}
    </section>
  );
}

function Thread({ clientId, consultantId, staff, canSend }) {
  const state = useRows(() => db.from('client_messages').select('id,body,sender_id,sent_at')
    .eq('client_id', clientId).eq('consultant_id', consultantId).order('sent_at', { ascending: false })
    .order('id', { ascending: false }), `messages:${clientId}:${consultantId}`);
  const { busy, save, status } = useSave();

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') state.refresh();
    }, 30000);
    return () => window.clearInterval(interval);
  }, []);

  return (
    <>
      <button onClick={state.refresh}>Refresh messages</button>
      {state.rows.map(message => (
        <article key={message.id}>
          <strong>{message.sender_id === clientId ? (staff ? 'Client' : 'You') : (staff ? 'You' : 'Consultant')}</strong>
          <small>{new Date(message.sent_at).toLocaleString()}</small>
          <p className="preserve-lines">{message.body}</p>
        </article>
      ))}
      <RecordState state={state} empty="No messages in this conversation." />
      {canSend ? (
        <form onSubmit={event => {
          event.preventDefault();
          const form = event.currentTarget;
          const body = String(new FormData(form).get('message')).trim();
          void save(async () => {
            if (!body) throw new Error('Enter a message.');
            unwrap(await db.from('client_messages').insert({ client_id: clientId, consultant_id: consultantId, body }));
            form.reset();
            state.refresh();
          }, 'Message sent.');
        }}>
          <label>Message<textarea name="message" rows={4} maxLength={2000} required /></label>
          <button disabled={busy}>Send message</button>
        </form>
      ) : <p>Sending requires an active assignment and sharing consent.</p>}
      <Feedback status={status} />
    </>
  );
}
