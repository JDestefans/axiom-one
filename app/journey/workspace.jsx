import { pathForGoal } from './goal-paths.mjs';
import { useState } from 'react';
import { db, unwrap } from '../supabase';
import { localDate } from '../intelligence/model.mjs';
import { Feedback, RecordState, useRows, useSave } from '../intelligence/records';
import { ConsultantGuidance } from '../core/workspace';
import { planState } from '../fuel/model.mjs';
import { phases, phaseDetails, journeyPhase, planDay } from './model.mjs';

const read = (table, columns, client) => db.from(table).select(columns).eq('client_id',client);
const destinations = {
  intake:'Open guided intake', weekly:'Open weekly check-in', fuel:'Log food or hydration',
  wellness:'Log wellness', measurements:'Log measurements', messages:'Open messages', vector:'Review goals',
};
const labels = { completed:'Complete', pending:'Ready', skipped:'Skipped', rescheduled:'Rescheduled' };
const dateOffset = (day, amount) => new Date(Date.parse(day)+amount*86400000).toISOString().slice(0,10);

function useJourney(clientId) {
  const day = localDate();
  const phasesState = useRows(()=>read('journey_transitions','*',clientId).order('id',{ascending:false}), `journey-phase:${clientId}`,{revalidate:true});
  const assignments = useRows(()=>read('journey_assignments','*',clientId).order('due_on',{ascending:false}).order('id'),
    `journey-assignments:${clientId}`,{revalidate:true});
  const events = useRows(()=>read('journey_action_events','*',clientId).order('id',{ascending:false}),
    `journey-actions:${clientId}`,{revalidate:true});
  const baseline = useRows(()=>read('apex_baseline_events','action,starts_on,ends_on',clientId).order('created_at',{ascending:false}).order('id',{ascending:false}),
    `journey-baseline:${clientId}`);
  const plan = useRows(()=>read('fuel_plans','id,kcal,protein_g,water_ml,fuel_plan_decisions(actor_role,decision)',clientId).order('created_at',{ascending:false}).order('id'),
    `journey-plan:${clientId}`);
  const intake = useRows(()=>read('intake_assessments','id',clientId),`journey-intake:${clientId}`);
  const goals = useRows(()=>read('vector_goals','id,title,status',clientId).in('status',['active','proposed']).order('created_at',{ascending:false}),`journey-goals:${clientId}`);
  const totals = useRows(()=>db.rpc('fuel_daily_totals',{target:clientId,since:day,through:day}),`journey-nutrition:${clientId}:${day}`);
  const wellness = useRows(()=>read('wellness_entries','recorded_on',clientId).eq('recorded_on',day),`journey-wellness:${clientId}:${day}`);
  const measurements = useRows(()=>read('body_measurements','measured_on',clientId).eq('measured_on',day),`journey-measurements:${clientId}:${day}`);
  const weekStart = dateOffset(day,-((new Date(day+'T00:00:00Z').getUTCDay()+6)%7));
  const week = useRows(()=>read('weekly_checkins','week_of,next_step',clientId).eq('week_of',weekStart),`journey-week:${clientId}:${weekStart}`);
  const coachReviews = useRows(()=>read('weekly_coach_reviews','id,week_of,proposed_action,weekly_review_responses(decision)',clientId)
    .order('week_of',{ascending:false}).order('created_at',{ascending:false}),`journey-weekly-coach-review:${clientId}`,{revalidate:true});
  const approved = plan.rows.find(row=>planState(row)==='Approved');
  const phase = journeyPhase(phasesState.rows,baseline.rows[0],approved);
  return {day,phasesState,assignments,events,baseline,approved,phase,intake,goals,totals,wellness,measurements,week,coachReviews};
}

function ActionList({data,clientId,openPanel}) {
  const {busy,save,status}=useSave();
  const stats=data.totals.rows[0];
  const actions=planDay({
    day:data.day,phase:data.phase[0],assignments:data.assignments.rows,events:data.events.rows,
    intakeDone:!!data.intake.rows.length,weekDone:!!data.week.rows.length,
    tracked:new Set([data.wellness.rows.length&&'wellness',data.measurements.rows.length&&'measurement',
      stats?.kcal>0&&stats?.water_ml>0&&'nutrition'].filter(Boolean)),
  });
  function record(event,action) {
    event.preventDefault();
    const fields=new FormData(event.currentTarget);
    const value=fields.get('status');
    void save(async()=>{
      unwrap(await db.from('journey_action_events').insert({
        client_id:clientId,action_key:action.key,action_day:action.due_on,status:value,
        rescheduled_for:value==='rescheduled'?fields.get('rescheduled_for'):null,
      }));
      data.events.refresh();
    },'Action updated.');
  }
  const actionHistoryUnavailable=[data.assignments,data.events].some(state=>state.loading||state.error||state.more);
  return <section className="journey-section">
    <h3>Your action list</h3>
    {data.events.error && <p role="status">Action history is unavailable. You can still open a task and add its record.</p>}
    {data.events.more && <button onClick={data.events.loadMore}>Load more action history</button>}
    {data.assignments.more && <button onClick={data.assignments.loadMore}>Load more coach assignments</button>}
    <Feedback status={status} />
    {!actions.length && <p>{data.intake.loading?'Loading actions…':'Your list is clear. You can revisit your journey or check in with your coach.'}</p>}
    <ul className="journey-actions">{actions.map(action=><li key={action.key}>
      <div><span className="journey-tag">{action.source} · {labels[action.status]}</span><h4>{action.title}</h4><p>{action.purpose}</p>
        <p className="journey-detail">By {action.due_on} · {action.criteria}</p></div>
      <div className="actions"><button onClick={()=>openPanel(action.destination)}>{destinations[action.destination]}</button></div>
      {!actionHistoryUnavailable && action.status==='pending' && <details>
        <summary>Action options</summary>
        <form onSubmit={event=>record(event,action)}>
          <label>Update status<select name="status"><option value="completed">Mark complete</option><option value="skipped">Skip this action</option><option value="rescheduled">Reschedule</option></select></label>
          <label>New date for rescheduling<input type="date" name="rescheduled_for" min={dateOffset(data.day,1)} defaultValue={dateOffset(data.day,1)} /></label>
          <button disabled={busy}>Save action status</button>
        </form>
        <button onClick={()=>openPanel('messages')}>Discuss with your coach</button>
      </details>}
    </li>)}</ul>
  </section>;
}

function SetupChecklist({data,openPanel}) {
  const intakeReady=!data.intake.loading && !data.intake.error && data.intake.rows.length>0;
  const goalReady=!data.goals.loading && !data.goals.error && data.goals.rows.length>0;
  const intakeState=data.intake.loading?'Checking':data.intake.error?'Unavailable':intakeReady?'Complete':'To do';
  const goalState=data.goals.loading?'Checking':data.goals.error?'Unavailable':goalReady?'Saved':'To do';
  const steps=<ol className="setup-checklist">
    <li><strong>Required agreements</strong><span>Cleared for access</span><button onClick={()=>openPanel('profile')}>View agreements</button></li>
    <li><strong>Coaching goal</strong><span>{goalState}</span>
      {!goalReady && !data.goals.loading && <button onClick={()=>openPanel('goal-picker')}>Choose a coaching goal</button>}</li>
    <li><strong>Guided intake</strong><span>{intakeState}</span>
      {!intakeReady && !data.intake.loading && <button onClick={()=>openPanel('intake')}>Open guided intake</button>}</li>
  </ol>;
  return <section className="journey-section" aria-label="Getting started">
    {intakeReady&&goalReady ? <details><summary>Getting started · complete</summary>{steps}</details>
      : <><h3>Getting started</h3>{steps}</>}
  </section>;
}

export default function JourneyWorkspace({clientId,displayName,panel,openPanel,openBaseline}) {
  const data=useJourney(clientId);
  const [phaseKey,phaseLabel,mission]=data.phase;
  const current=data.baseline.rows[0];
  const baselineDay=current && Math.min((Date.parse(current.ends_on)-Date.parse(current.starts_on))/86400000+1,
    Math.max(1,(Date.parse(data.day)-Date.parse(current.starts_on))/86400000+1));
  const review=data.phasesState.rows[0]?.review_on;
  const stats=data.totals.rows[0];
  const recentReview=data.coachReviews.rows[0];
  const response=Array.isArray(recentReview?.weekly_review_responses)
    ? recentReview.weekly_review_responses[0] : recentReview?.weekly_review_responses;
  const actions=new Map();
  for(const goal of data.goals.rows) {
    const path=pathForGoal(goal);
    if(!path) continue;
    const records=data[path.record].rows;
    const recorded=path.record==='totals'
      ? records.some(row=>Number(row.kcal)>0 || Number(row.water_ml)>0)
      : records.length>0;
    if(recorded) continue;
    const existing=actions.get(path.destination);
    if(existing) existing.goals.push(goal.title);
    else actions.set(path.destination,{label:path.action,goals:[goal.title]});
  }
  const nextStep = !data.goals.rows.length ? ['Choose your goals','goal-picker']
    : !data.intake.rows.length ? ['Continue your intake','intake']
    : ['View your plan','journey'];
  if(panel==='relationship') return <div className="journey-space">
    <section className="journey-hero"><span className="journey-tag">YOUR HUMAN COACH</span><h2>Coaching, together</h2>
      <p>{review ? `Your coach scheduled a review for ${review}.` : 'Check in, ask a question, or bring an observation to your next review.'}</p>
      <button onClick={()=>openPanel('messages')}>Open messages</button>
    </section><ConsultantGuidance clientId={clientId}/>
  </div>;
  if(panel==='journey') return <div className="journey-space">
    <section className="journey-hero"><span className="journey-tag">YOUR APEX JOURNEY</span><h2>{phaseLabel}</h2><p>{mission}</p>
      {phaseKey==='discover' ? <button onClick={()=>openPanel('intake')}>{data.intake.rows.length?'Review your intake':'Continue onboarding'}</button>
        : <button onClick={openBaseline}>Open APEX baseline</button>}
    </section>
    <section className="journey-section"><h3>Your path</h3><ol className="journey-path">{phases.map(([id,title,description])=>
      <li key={id} aria-current={id===phaseKey?'step':undefined}><strong>{title}</strong><p>{description}</p></li>)}</ol></section>
    <section className="journey-section"><h3>Coaching decisions</h3>
      {data.phasesState.rows.map(item=><p key={item.id}>{item.created_at?.slice(0,10)} · {phaseDetails(item.phase)[1]} · {item.rationale}</p>)}
      <RecordState state={data.phasesState} empty="Coaching decisions will appear here as you and your coach review your plan." />
    </section>
  </div>;
  return <div className="journey-space">
    <section className="journey-hero">
      <span className="journey-tag">{phaseLabel}{phaseKey==='establish' && baselineDay && current.action!=='review' ? ` · Day ${baselineDay}` : current?.action==='review'?' · Awaiting baseline review':''}</span>
      <h2>Today, {displayName || 'welcome back'}</h2>
      {data.goals.rows.length ? <>
        <h3>Your goals</h3>
        <ul>{data.goals.rows.map(goal=><li key={goal.id}>{goal.title}{goal.status==='proposed'?' · For coach review':''}</li>)}</ul>
        {data.goals.more && <button onClick={data.goals.loadMore}>Show more goals</button>}
        <button className="client-back" onClick={()=>openPanel('goal-picker')}>Add goals</button>
      </> : <p>{mission}</p>}
      <div className="goal-next">
        <h3>Your next steps</h3>
        {data.goals.loading ? <p role="status">Loading your goal…</p> : <>
          {data.goals.error && <p role="status">Your saved goal is unavailable right now.</p>}
          {!data.goals.error && actions.size>0 ? <ul className="setup-checklist">
            {[...actions].map(([destination,action])=><li key={destination}>
              <button onClick={()=>openPanel(destination)}>{action.goals.length>1 && destination==='wellness' ? 'Log one wellness check-in' : action.label}</button>
              <p>Supports {action.goals.join(' and ')}.</p>
            </li>)}
          </ul> : <button onClick={()=>openPanel(data.goals.error?'journey':nextStep[1])}>
            {data.goals.error?'Open your plan':nextStep[0]}
          </button>}
        </>}
      </div>
      <div className="client-quick-actions goal-shortcuts">
        <button onClick={()=>openPanel('wellness')}>Daily check-in</button>
        <button onClick={()=>openPanel('fuel')}>Log food or water</button>
        {nextStep[1]!=='journey' || actions.size>0 ? <button onClick={()=>openPanel('journey')}>View your plan</button> : null}
      </div>
    </section>
    <SetupChecklist data={data} openPanel={openPanel}/>
    <div className="journey-today">
      <div>
        {recentReview && <section className="journey-section">
          <h3>Your latest coach review</h3>
          <p>Week of {recentReview.week_of}</p>
          <p>{response?.decision==='accepted'?'Agreed action':response?.decision==='discuss'?'Action to discuss':'Proposed action'} · {recentReview.proposed_action}</p>
          <button onClick={()=>openPanel('weekly')}>Read weekly feedback</button>
        </section>}
        <ActionList {...{data,clientId,openPanel}} />
        {data.week.rows[0] && <section className="journey-section"><h3>Your next step from check-in</h3><p>{data.week.rows[0].next_step}</p>
          <button onClick={()=>openPanel('weekly')}>Open weekly review</button></section>}</div>
      <aside className="journey-aside">
        <section className="journey-section"><h3>Food and hydration today</h3>
          {stats ? <dl className="journey-nutrition">
            {[['protein_g','Protein','g'],['water_ml','Water','mL'],['kcal','Energy','kcal']].map(([key,label,unit])=>
              <div key={key}><dt>{label}</dt><dd>{stats[key]==null?'Missing':`${stats[key]} ${unit}`}{data.approved?.[key]!=null && ` / ${data.approved[key]} target`}</dd></div>)}
          </dl> : <RecordState state={data.totals} empty="No food or hydration logged today."/>}
          <button onClick={()=>openPanel('fuel')}>Open nutrition</button>
        </section>
        <section className="journey-section"><h3>Your coach</h3><p>{review?`Next review · ${review}`:'Bring questions and observations to your coach as you go.'}</p>
          <button onClick={()=>openPanel('relationship')}>Open coaching</button></section>
        <section className="journey-section"><h3>GUIDE</h3><p>{phaseKey==='establish'?'Ask how to record your usual habits.':'Prepare a question or reflect on today’s actions.'}</p>
          <button onClick={()=>openPanel('guide')}>Ask GUIDE</button></section>
      </aside>
    </div>
  </div>;
}

export function CoachJourney({clientId,openPanel}) {
  const data=useJourney(clientId);
  const {busy,save,status}=useSave();
  function submit(event,kind) {
    event.preventDefault();
    const form=event.currentTarget;
    const fields=Object.fromEntries(new FormData(form));
    if(kind==='transition') fields.review_on ||= null;
    void save(async()=>{
      unwrap(await db.from(kind==='transition'?'journey_transitions':'journey_assignments').insert({client_id:clientId,...fields}));
      if(kind==='transition') data.phasesState.refresh();
      else data.assignments.refresh();
      form.reset();
    },kind==='transition'?'Journey decision saved.':'Coach action assigned.');
  }
  return <section className="journey-section coach-journey">
    <span className="journey-tag">CLIENT JOURNEY</span><h3>{data.phase[1]}</h3><p>{data.phase[2]}</p>
    <div className="actions"><button onClick={()=>openPanel('intake')}>Review intake</button><button onClick={()=>openPanel('fuel')}>Review APEX and targets</button></div>
    <Feedback status={status}/>
    <RecordState state={data.phasesState} empty="No explicit coaching decision recorded."/>
    {!data.phasesState.error && !data.phasesState.loading && <details><summary>Record a journey decision</summary>
      <p>Establish requires a submitted intake. Design requires a reviewed or waived baseline. Active phases require a plan approved by both participants.</p>
      <form onSubmit={event=>submit(event,'transition')}>
        <label>Phase<select name="phase" defaultValue={data.phase[0]}>{phases.map(([id,title])=><option value={id} key={id}>{title}</option>)}</select></label>
        <label>Reason for the decision<textarea name="rationale" required maxLength={1500}/></label>
        <label>Next review (optional)<input type="date" name="review_on" min={data.day}/></label>
        <button disabled={busy}>Save journey decision</button>
      </form>
    </details>}
    <RecordState state={data.assignments} empty="No coach-assigned actions."/>
    {!data.assignments.error && !data.assignments.loading && <details><summary>Assign an action</summary>
      <form onSubmit={event=>submit(event,'assignment')}>
        <label>Action title<input name="title" required maxLength={100}/></label>
        <label>Why it matters<textarea name="purpose" required maxLength={600}/></label>
        <label>Completion criteria<textarea name="criteria" required maxLength={600}/></label>
        <label>Due date<input name="due_on" type="date" required min={data.day} defaultValue={data.day}/></label>
        <label>Destination<select name="destination">{Object.entries(destinations).filter(([key])=>key!=='intake').map(([key,title])=><option key={key} value={key}>{title}</option>)}</select></label>
        <label>Priority<select name="priority"><option value="routine">Routine</option><option value="focus">Focus</option></select></label>
        <button disabled={busy}>Assign action</button>
      </form>
    </details>}
    {data.assignments.rows.map(row=><p key={row.id}>{row.title} · {row.due_on} · {labels[data.events.rows.find(event=>event.action_key===row.id)?.status] ?? 'Assigned'}</p>)}
  </section>;
}
