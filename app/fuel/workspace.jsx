import { useState } from 'react';
import { db, unwrap } from '../supabase';
import { Feedback, RecordState, useRows, useSave } from '../intelligence/records';
import { localDate } from '../intelligence/model.mjs';
import { FoodLog, CheckIn } from './records';
import { FuelSettings } from './settings';
import { Plans, Targets, planState } from './plans';
import { dayTotals, estimate, goals, kgToPounds, nutritionAnalysis } from './model.mjs';

const tabs = [['daily','Daily nutrition'],['inputs','Planning inputs'],['plans','Targets and reviews'],['progress','Progress and context']];
function earlier(day, offset) {
  return new Date(Date.parse(day) - offset * 86400000).toISOString().slice(0,10);
}

export default function FuelWorkspace({ clientId, staffId, sharing, initialView }) {
  const consent = useRows(() => db.from('fuel_consents').select('granted').eq('client_id',clientId), `fuel-consent:${clientId}`,
    { revalidate: Boolean(staffId) });
  const { busy, save, status } = useSave();
  const value = consent.rows[0];
  return (
    <section>
      <h3>AXIOM//FUEL</h3>
      {!staffId && (
        <>
          <p>Use synthetic data only. Nutrition records require a separate sharing grant in addition to profile and client intelligence sharing.</p>
          {!sharing && <p>Enable profile and client intelligence sharing before an assigned consultant can review FUEL.</p>}
          <button disabled={busy || consent.loading || consent.error} onClick={() => {
            const granted = !value?.granted;
            void save(async () => {
              if (value) unwrap(await db.from('fuel_consents').update({ granted }).eq('client_id',clientId).select('granted').single());
              else unwrap(await db.from('fuel_consents').insert({ client_id: clientId, granted }));
              consent.refresh();
            }, granted ? 'FUEL sharing allowed.' : 'FUEL sharing revoked.');
          }}>{value?.granted ? 'Revoke FUEL sharing' : 'Allow FUEL sharing'}</button>
          <Feedback status={status} />
        </>
      )}
      {consent.error && <RecordState state={consent} />}
      {staffId && !consent.error && !value?.granted &&
        <p>{consent.loading ? 'Checking FUEL access…' : 'This client has not shared their FUEL records.'}</p>}
      {(!staffId || value?.granted) && <FuelRecords clientId={clientId} staffId={staffId} initialView={initialView} />}
    </section>
  );
}

function FuelRecords({ clientId, staffId, initialView = 'daily' }) {
  const [panel,setPanel] = useState(initialView);
  const [day,setDay] = useState(localDate);
  const [revision,setRevision] = useState(0);
  const from = earlier(day,27);
  const staff = Boolean(staffId);
  const settings = useRows(() => db.from('fuel_settings').select('*').eq('client_id',clientId), `fuel-settings:${clientId}`, { keepPrevious: true });
  const totals = useRows(() => db.rpc('fuel_daily_totals',{ target:clientId,since:from,through:day }),
    `fuel-totals:${clientId}:${day}:${revision}`);
  const checkins = useRows(() => db.from('fuel_checkins').select('*').eq('client_id',clientId).gte('logged_on',from)
    .lte('logged_on',day).order('logged_on',{ ascending:false }), `fuel-checkins:${clientId}:${day}:${revision}`);
  const weights = useRows(() => db.from('body_measurements').select('measured_on,weight_kg').eq('client_id',clientId)
    .gte('measured_on',from).lte('measured_on',day).order('measured_on',{ ascending:false }), `fuel-weights:${clientId}:${day}`);
  const plans = useRows(() => db.from('fuel_plans').select('*,fuel_plan_decisions(actor_id,actor_role,decision,feedback,decided_at)')
    .eq('client_id',clientId).order('created_at',{ ascending:false }).order('id'), `fuel-plans:${clientId}`, { keepPrevious:true, revalidate:true });
  const profile = settings.rows[0];
  const estimateResult = profile ? estimate(profile) : { hold:'Save planning inputs before proposing targets.' };
  const active = !estimateResult.hold ? plans.rows.find(plan => planState(plan)==='Approved') : null;
  const summary = nutritionAnalysis(totals.rows,checkins.rows,weights.rows,active,profile?.goal);
  const weekly = nutritionAnalysis(totals.rows.filter(item=>item.logged_on>=earlier(day,6)),
    checkins.rows.filter(item=>item.logged_on>=earlier(day,6)),weights.rows,active,profile?.goal);
  const renew = () => setRevision(value=>value+1);
  const current = totals.rows.find(item=>item.logged_on===day) ?? dayTotals([]);
  const ready = !totals.loading && !checkins.loading && !weights.loading && !totals.error && !checkins.error && !weights.error &&
    !totals.more && !checkins.more && !weights.more;
  const incomplete = [totals,checkins,weights].filter(state=>state.more);

  return (
    <>
      <nav className="intelligence-nav" aria-label="Nutrition workspace">
        {tabs.map(([key,label]) => <button key={key} type="button" aria-pressed={key===panel} onClick={()=>{ if (key==='plans') setDay(localDate()); setPanel(key); }}>{label}</button>)}
      </nav>
      {['daily','progress'].includes(panel) && <label>Nutrition date
        <input type="date" value={day} max={localDate()} onChange={event => {
          if (event.target.value && event.target.value<=localDate()) setDay(event.target.value);
        }} /></label>}
      {panel==='daily' && (
        <>
          {active ? <><h4>Approved targets · {goals[active.goal]}</h4><Targets plan={active} /></> : <p>No approved nutrition plan is active.</p>}
          {totals.error && <RecordState state={totals} />}
          <FoodLog key={`food:${day}`} {...{clientId,day,staff}} totals={totals.error || totals.loading ? null : current} onChange={renew} />
          {checkins.loading && <p role="status">Loading nutrition check-in…</p>}
          {checkins.error && <RecordState state={checkins} />}
          {!checkins.loading && !checkins.error &&
            <CheckIn key={`checkin:${day}`} {...{clientId,day,staff}} checkin={checkins.rows.find(item=>item.logged_on===day)} refresh={renew} />}
        </>
      )}
      {panel==='inputs' && (
        <>
          {settings.error && <RecordState state={settings} />}
          {!staff && !settings.error && !settings.loading && <FuelSettings clientId={clientId} current={profile} refresh={settings.refresh} />}
          {estimateResult.basal && (
            <article>
              <h4>Energy estimates</h4>
              <p>Mifflin–St Jeor · {estimateResult.mifflin} kcal/day</p>
              {estimateResult.katch !== null && <p>Katch–McArdle · {estimateResult.katch} kcal/day</p>}
              <p>Estimated expenditure · {estimateResult.tdee} kcal/day, with a planning uncertainty band of {estimateResult.low}–{estimateResult.high} kcal/day.</p>
              <p>Uses {estimateResult.katch === null ? 'Mifflin–St Jeor' : 'Katch–McArdle'} × the activity factor, plus {estimateResult.exercise} kcal/day of separately entered exercise.</p>
              {estimateResult.hold && <p>{estimateResult.hold}</p>}
            </article>
          )}
          {!estimateResult.basal && estimateResult.hold && <p>{estimateResult.hold}</p>}
        </>
      )}
      {panel==='plans' && (
        <>
          {incomplete.map((state,index)=><button key={index} onClick={state.loadMore}>Load more planning records</button>)}
          <Plans {...{clientId,staffId,settings:profile,plans}} userId={staffId || clientId}
            estimate={ready ? estimateResult : { hold:'Load the planning records to check for safety concerns before proposing targets.' }} analysis={summary} />
        </>
      )}
      {panel==='progress' && (
        <section>
          <h4>Weekly progress and recommendations</h4>
          <p>Seven days ending {day} · {weekly.complete}/7 complete logs with calories entered.</p>
          {weekly.adherence && <p>{weekly.adherence.calorie}/{weekly.complete} days within 10% of the calorie target · {weekly.adherence.protein}/{weekly.complete} days at 90% or more of the protein target.</p>}
          {weekly.average && <p>Complete-day average · {Math.round(weekly.average.kcal)} kcal · {Math.round(weekly.average.protein_g)} g protein.</p>}
          <p>{summary.weeklyRate===null ? 'Weight trend needs three measurements spanning at least seven days.' :
            `Weight trend · ${summary.weeklyRate.toFixed(2)}% per week, based on the loaded four-week records.`}</p>
          <p>Observed expenditure estimate · {summary.observed===null || summary.observed < 1000 || summary.observed > 7000 ? 'Insufficient or implausible matched data' : `${Math.round(summary.observed)} kcal/day`}
            {estimateResult.tdee ? ` · Equation estimate ${estimateResult.tdee} kcal/day` : ''}.</p>
          <p>Observed expenditure is an approximate intake-and-weight estimate affected by logging error and fluid changes.</p>
          <p>{ready ? estimateResult.hold || summary.message : 'Load all available records before interpreting trends.'}</p>
          {[totals,checkins,weights].filter(state=>state.error).map((state,index)=><RecordState key={index} state={state} />)}
          {incomplete.map((state,index)=><button key={index} onClick={state.loadMore}>Load more recent records</button>)}
          <h5>Nutrition check-in history</h5>
          {checkins.rows.slice(0,7).map(item=><article key={item.logged_on}>
            <strong>{item.logged_on}</strong>
            <p>Hunger {item.hunger}/5 · Satiety {item.satiety}/5 · Recovery {item.recovery}/5 · {item.activity_minutes} min activity</p>
            {item.performance_notes && <p>{item.performance_notes}</p>}
            {item.symptoms && <p>{item.symptoms}</p>}
          </article>)}
          <Context clientId={clientId} day={day} units={profile?.units ?? 'us'} weights={weights.rows} totals={totals.rows} />
        </section>
      )}
    </>
  );
}

function Context({ clientId,day,units,weights,totals }) {
  const wellness = useRows(()=>db.from('wellness_entries').select('recorded_on,sleep_hours,energy')
    .eq('client_id',clientId).eq('recorded_on',day),`fuel-wellness:${clientId}:${day}`);
  const biology = useRows(()=>db.from('bio_observations').select('id,biomarker_code,canonical_value,canonical_unit,observed_at')
    .eq('client_id',clientId).gte('observed_at',day).lt('observed_at',earlier(day,-1)).order('observed_at'),`fuel-bio:${clientId}:${day}`);
  const protocol = useRows(()=>db.from('protocol_entries').select('id,title,created_at')
    .eq('client_id',clientId).order('created_at',{ascending:false}),`fuel-protocol:${clientId}`);
  const goalsState = useRows(()=>db.from('vector_goals').select('id,title,status')
    .eq('client_id',clientId).order('created_at',{ascending:false}),`fuel-goals:${clientId}`);
  const weight = weights.find(item=>item.measured_on===day)?.weight_kg;
  return (
    <section>
      <h5>Related records and goals</h5>
      <p>Co-occurring records describe timing. They cannot establish medical causation.</p>
      {weight != null && <p>Weight on {day} · {Number(units==='us'?kgToPounds(weight):weight).toFixed(1)} {units==='us'?'lb':'kg'}</p>}
      {wellness.rows.map(row=><p key={row.recorded_on}>Wellness · sleep {row.sleep_hours} h · energy {row.energy}/5</p>)}
      {biology.rows.map(row=><p key={row.id}>BIO · {row.biomarker_code.replaceAll('_',' ')} · {row.canonical_value} {row.canonical_unit}</p>)}
      {protocol.rows.slice(0,5).map(row=><p key={row.id}>PROTOCOL · {row.title} · documented {row.created_at?.slice(0,10)}</p>)}
      {goalsState.rows.slice(0,5).map(row=><p key={row.id}>VECTOR · {row.title} · {row.status}</p>)}
      {weights.filter(item=>item.weight_kg!=null).slice(0,7).map(item=><p key={item.measured_on}>
        {item.measured_on} · {Number(units==='us'?kgToPounds(item.weight_kg):item.weight_kg).toFixed(1)} {units==='us'?'lb':'kg'}
        {' · '}{totals.find(entry=>entry.logged_on===item.measured_on)?.kcal ?? '—'} logged kcal
      </p>)}
    </section>
  );
}

export function FuelReviewQueue({ staffId,openClient }) {
  const queue=useRows(()=>db.rpc('fuel_review_queue'),`fuel-review:${staffId}`,{revalidate:true});
  return <section>
    <h2>FUEL review queue</h2>
    <p>Nutrition proposals and recent symptom reports. The queue does not rank clinical urgency.</p>
    <button onClick={queue.refresh}>Refresh FUEL queue</button>
    {queue.rows.map(row=><article key={row.client_id}>
      <strong>{row.display_name}</strong>
      <p>{row.pending_plans} proposals · {row.symptom_checkins} recent symptom check-ins</p>
      <div className="actions">
        {row.pending_plans>0 && <button onClick={()=>openClient(row.client_id,'fuel-plans')}>Review nutrition targets</button>}
        {row.symptom_checkins>0 && <button onClick={()=>openClient(row.client_id,'fuel-progress')}>Review nutrition check-ins</button>}
      </div>
    </article>)}
    <RecordState state={queue} empty="No FUEL items to review." />
  </section>;
}
