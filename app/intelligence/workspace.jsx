import { useState } from 'react';
import { db, unwrap } from '../supabase';
import Messages from './messages';
import Photos from './photos';
import { Assessments, Feedback, RecordState, Records, useRows, useSave } from './records';

const panels = [
  ['overview', 'Overview'], ['profile', 'Profile'], ['intake', 'Intake'],
  ['optimization', 'Optimization'], ['vector', 'VECTOR'], ['protocol', 'PROTOCOL'],
  ['measurements', 'Measurements'], ['photos', 'Private photos'], ['wellness', 'Daily wellness'],
  ['weekly', 'Weekly check-ins'], ['messages', 'Messages'],
];

function Summary({ clientId, showMessages }) {
  const active = useRows(() => db.from('vector_goals').select('id,title,status')
    .eq('client_id', clientId).in('status', ['active', 'proposed']).order('created_at', { ascending: false }),
  `active:${clientId}`);
  const daily = useRows(() => db.from('wellness_entries').select('recorded_on,energy,mood,sleep_hours')
    .eq('client_id', clientId).order('recorded_on', { ascending: false }), `daily:${clientId}`);
  const weekly = useRows(() => db.from('weekly_checkins').select('week_of,next_step')
    .eq('client_id', clientId).order('week_of', { ascending: false }), `weekly:${clientId}`);
  const mostRecentDay = daily.rows[0];
  const mostRecentWeek = weekly.rows[0];

  return (
    <section>
      <h3>Client dashboard</h3>
      <div className="intelligence-grid">
        <article><h4>VECTOR goals</h4>
          {active.rows.slice(0, 3).map(goal => <p key={goal.id}>{goal.title} · {goal.status}</p>)}
          {active.loading || active.error || !active.rows.length ? <RecordState state={active} empty="No proposed or active goals." /> : null}
        </article>
        <article><h4>Latest wellness entry</h4>
          {mostRecentDay
            ? <><p>{mostRecentDay.recorded_on}</p><p>Sleep {mostRecentDay.sleep_hours} h · Energy {mostRecentDay.energy}/5 · Mood {mostRecentDay.mood}/5</p></>
            : <RecordState state={daily} />}
        </article>
        <article><h4>Latest weekly check-in</h4>
          {mostRecentWeek ? <><p>Week of {mostRecentWeek.week_of}</p><p>{mostRecentWeek.next_step}</p></>
            : <RecordState state={weekly} />}
        </article>
      </div>
      <button onClick={showMessages}>Open messages</button>
    </section>
  );
}

export default function IntelligenceWorkspace({ clientId, staffId, sharing }) {
  const [panel, setPanel] = useState('overview');
  const staff = Boolean(staffId);
  const scope = useRows(() => db.from('client_intelligence_consents').select('granted')
    .eq('client_id', clientId), `intelligence-consent:${clientId}`, { revalidate: staff });
  const { busy, save, status } = useSave();
  const signedConsent = scope.rows[0];

  function toggleConsent() {
    void save(async () => {
      const granted = !signedConsent?.granted;
      const table = db.from('client_intelligence_consents');
      if (signedConsent) {
        unwrap(await table.update({ granted }).eq('client_id', clientId).select('granted').single());
      } else {
        unwrap(await table.insert({ client_id: clientId, granted }));
      }
      scope.refresh();
    }, signedConsent?.granted ? 'Client intelligence sharing revoked.' : 'Client intelligence sharing allowed.');
  }

  if (staff && !signedConsent?.granted) {
    return (
      <section>
        <h3>Client intelligence</h3>
        {scope.rows.length ? <p>This client has not shared their client intelligence records.</p> : <RecordState state={scope} empty="This client has not shared their client intelligence records." />}
        {!scope.loading && !scope.error && <button onClick={scope.refresh}>Refresh consent</button>}
      </section>
    );
  }

  return (
    <div className="intelligence-workspace">
      {!staff && (
        <section>
          <h3>Client intelligence sharing</h3>
          <p>Your assigned consultant can see your client intelligence records and exchange messages with you when both sharing controls are enabled. Progress photos stay private.</p>
          {!sharing && <p>Profile and goals sharing is currently disabled.</p>}
          {scope.error && <RecordState state={scope} />}
          <button disabled={busy || scope.loading || scope.error} onClick={toggleConsent}>
            {signedConsent?.granted ? 'Revoke client intelligence sharing' : 'Allow client intelligence sharing'}
          </button>
          <Feedback status={status} />
        </section>
      )}
      <nav aria-label="Client intelligence" className="intelligence-nav">
        {panels.filter(([key]) => key !== 'photos' || !staff).map(([key, label]) => (
          <button key={key} type="button" aria-pressed={key === panel} onClick={() => setPanel(key)}>{label}</button>
        ))}
      </nav>
      {panel === 'overview' && <Summary clientId={clientId} showMessages={() => setPanel('messages')} />}
      {panel === 'intake' && <Assessments clientId={clientId} staff={staff} />}
      {panel === 'optimization' && <Assessments key="optimization" clientId={clientId} staff={staff} optimization />}
      {panel === 'messages' && <Messages clientId={clientId} staffId={staffId} sharing={sharing && signedConsent?.granted === true} />}
      {panel === 'photos' && !staff && <Photos clientId={clientId} />}
      {!['overview', 'intake', 'optimization', 'messages', 'photos'].includes(panel) &&
        <Records key={panel} kind={panel} clientId={clientId} staff={staff} />}
    </div>
  );
}

export function ReviewQueue({ staffId, openClient }) {
  const state = useRows(() => db.rpc('client_review_priorities'), `review:${staffId}`, { revalidate: true });
  const { busy, save, status } = useSave();

  return (
    <section>
      <h2>Consultant review priorities</h2>
      <p>New side-effect reports appear first, followed by recent check-ins and client messages. This queue tracks activity and is not clinical triage.</p>
      <button onClick={state.refresh}>Refresh priorities</button>
      <Feedback status={status} />
      {state.rows.map(row => (
        <article key={row.client_id}>
          <strong>{row.display_name}</strong>
          <p>{row.side_effect_reports} side-effect reports · {row.checkins} check-ins · {row.messages} messages</p>
          <div className="actions">
            <button onClick={() => openClient(row.client_id)}>Open client dashboard</button>
            <button disabled={busy} onClick={() => void save(async () => {
              const table = db.from('consultant_reviews');
              const previous = unwrap(await table.select('reviewed_through')
                .eq('client_id', row.client_id).eq('consultant_id', staffId).maybeSingle());
              if (!previous) {
                unwrap(await db.from('consultant_reviews').insert({
                  client_id: row.client_id, reviewed_through: row.latest_at,
                }));
              } else if (Date.parse(previous.reviewed_through) < Date.parse(row.latest_at)) {
                unwrap(await db.from('consultant_reviews').update({ reviewed_through: row.latest_at })
                  .eq('client_id', row.client_id).eq('consultant_id', staffId).lt('reviewed_through', row.latest_at));
              }
              state.refresh();
            }, 'Marked reviewed.')}>Mark reviewed</button>
          </div>
        </article>
      ))}
      <RecordState state={state} empty="No new activity to review." />
    </section>
  );
}
