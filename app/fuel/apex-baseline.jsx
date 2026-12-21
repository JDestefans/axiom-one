import { db, unwrap } from '../supabase';
import { Feedback, RecordState, useSave } from '../intelligence/records';
import { baselineReport, offsetDate } from './apex.mjs';
import { Targets } from './plans';

const stages = {
  start: 'Baseline assessment', extend: 'Baseline assessment', restart: 'Baseline assessment',
  waive: 'Plan development · baseline waived', review: 'Baseline review', approve: 'Plan development',
  reassess: 'Reassessment', maintain: 'Maintenance',
};
const labels = {
  start: 'Start 14-day assessment', extend: 'Extend assessment', restart: 'Restart 14-day assessment',
  review: 'Send to baseline review', approve: 'Finish review and allow plan proposals',
  waive: 'Waive assessment', reassess: 'Start reassessment', maintain: 'Record maintenance',
};
const value = (number, unit) => number == null ? 'Missing' : `${Number(number).toFixed(1)} ${unit}`;

export function ApexBaseline({ clientId, staff, history, records, day, estimate, ready, onLog }) {
  const { busy, save, status } = useSave();
  const event = history.rows[0];
  const report = event && ready ? baselineReport(event, day, records) : null;
  const finished = report?.remaining === 0;
  const actions = !event ? ['start','waive']
    : ['start','extend','restart','reassess'].includes(event.action) ? [...(finished ? ['review'] : []),'extend','restart','waive']
    : event.action === 'review' ? ['approve','restart','waive'] : ['reassess','maintain'];

  function record(eventSubmission) {
    eventSubmission.preventDefault();
    const data = new FormData(eventSubmission.currentTarget);
    const action = data.get('action');
    const newWindow = ['start','restart','reassess'].includes(action);
    const starts_on = !event || newWindow ? day : event.starts_on;
    const ends_on = action === 'extend' ? offsetDate(event.ends_on, Number(data.get('extension')))
      : !event || newWindow ? offsetDate(day, 13) : event.ends_on;
    void save(async () => {
      unwrap(await db.from('apex_baseline_events').insert({
        client_id: clientId, action, starts_on, ends_on, rationale: String(data.get('rationale')).trim(),
      }));
      history.refresh();
    }, 'APEX baseline decision recorded.');
  }

  return <section>
    <h4>APEX Baseline</h4>
    <p>{event ? stages[event.action] : 'Onboarding · awaiting baseline start'}</p>
    <p>Record your usual habits during the assessment. Seek timely healthcare or nutritional support whenever needed.</p>
    <RecordState state={history} />
    <Feedback status={status} />
    {event && <p>{event.starts_on} – {event.ends_on} · {event.rationale}</p>}
    {!staff && <button type="button" onClick={onLog}>Log daily nutrition and check-in</button>}
    {report && (
      <>
        <h5>APEX Baseline Intelligence Report</h5>
        <p>Day {report.elapsed} of {report.duration} · {report.remaining} remaining · {report.completion}% of daily records complete.</p>
        <p>Measurements · {value(report.latestWeight,'kg')} weight · {value(report.latestWaist,'cm')} waist.</p>
        <p>Weight trend · {value(report.weeklyRate,'% per week')}.</p>
        <p>Average over recorded complete days · {value(report.average?.kcal,'kcal')} · {value(report.average?.protein_g,'g protein')} · {value(report.average?.fat_g,'g fat')} · {value(report.average?.carbs_g,'g carbohydrate')} · {value(report.average?.fiber_g,'g fiber')} · {value(report.average?.water_ml,'mL water')}.</p>
        <p>Daily averages where recorded · {value(report.activity,'min activity')} · {value(report.sleep,'h sleep')} · {value(report.hunger,'/ 5 hunger')} · {value(report.energy,'/ 5 energy')}. {report.concerns} check-ins describe a tolerability concern.</p>
        <p>Preliminary expenditure · {estimate.tdee ? `${estimate.tdee} kcal/day from the equation` : 'Equation estimate unavailable'} · {report.observed == null ? 'insufficient matched intake and weight data' : `${Math.round(report.observed)} kcal/day from reported intake and weight`}. Fluid shifts and incomplete logs limit confidence.</p>
        <p>{report.message}</p>
        {estimate.plan && <><h6>Proposed APEX targets for review</h6><Targets plan={estimate.plan} /></>}
        <details><summary>Missing daily records</summary>
          {report.missing.length ? <ul>{report.missing.map(row => <li key={row.date}>{row.date} · {row.fields.join(', ')}</li>)}</ul> : <p>All elapsed days have each required record.</p>}
        </details>
      </>
    )}
    {staff && !history.error && !history.loading && <form onSubmit={record}>
      <label>Baseline decision<select name="action">{actions.map(action => <option key={action} value={action}>{labels[action]}</option>)}</select></label>
      {actions.includes('extend') && <label>Additional days for an extension<input name="extension" type="number" min="1" max="42" defaultValue="7" /></label>}
      <label>Decision rationale<textarea name="rationale" required maxLength="1500" /></label>
      <button disabled={busy}>Save baseline decision</button>
    </form>}
    {history.rows.length > 1 && <details><summary>Baseline decision history</summary>
      <ul>{history.rows.map(row => <li key={row.id}>{new Date(row.created_at).toLocaleString()} · {labels[row.action]} · {row.rationale}</li>)}</ul>
    </details>}
  </section>;
}
