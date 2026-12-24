import { useState } from 'react';
import { db, unwrap } from '../supabase';
import { Feedback, RecordState, useRows, useSave } from './records';

const endOfWeek = start => new Date(Date.parse(start) + 6 * 86400000).toISOString().slice(0,10);

export default function WeeklyReview({clientId,staffId,openMessages}) {
  const [chosen,setChosen]=useState('');
  const checkins=useRows(()=>db.from('weekly_checkins').select('week_of,wins,challenges,next_step')
    .eq('client_id',clientId).order('week_of',{ascending:false}),`weekly-review-checkins:${clientId}`,{revalidate:true});
  const reflection=checkins.rows.find(row=>row.week_of===chosen) ?? checkins.rows[0];
  return <section aria-label="Weekly coach review">
    <h3>Weekly coach review</h3>
    <p>Share what went well and what got in the way. Your coach can respond with an observation and one action to try.</p>
    <RecordState state={checkins} empty="Submit a weekly reflection to start a review."/>
    {reflection && <>
      <label>Week of<select value={reflection.week_of} onChange={event=>setChosen(event.target.value)}>
        {checkins.rows.map(row=><option key={row.week_of} value={row.week_of}>{row.week_of}</option>)}
      </select></label>
      <WeekReview key={reflection.week_of} {...{clientId,staffId,reflection,openMessages}}/>
    </>}
  </section>;
}

function WeekReview({clientId,staffId,reflection,openMessages}) {
  const {week_of:week}=reflection;
  const dates={since:week,through:endOfWeek(week)};
  const wellbeing=useRows(()=>db.from('wellness_entries').select('recorded_on').eq('client_id',clientId)
    .gte('recorded_on',dates.since).lte('recorded_on',dates.through),`weekly-review-wellness:${clientId}:${week}`);
  const reviews=useRows(()=>db.from('weekly_coach_reviews')
    .select('id,consultant_id,observation,proposed_action,created_at,weekly_review_responses(decision,created_at)')
    .eq('client_id',clientId).eq('week_of',week).order('created_at',{ascending:false}),
    `weekly-review-published:${clientId}:${week}`,{revalidate:true});
  const {busy,save,status}=useSave();
  const published=reviews.rows.some(row=>row.consultant_id===staffId);
  const needsMigration=reviews.error;
  return <>
    <dl className="record-values">
      <div><dt>What went well</dt><dd>{reflection.wins}</dd></div>
      <div><dt>What got in the way</dt><dd>{reflection.challenges}</dd></div>
      <div><dt>Client’s next step</dt><dd>{reflection.next_step}</dd></div>
      <div><dt>Wellness days logged</dt><dd>{wellbeing.loading?'Checking…':wellbeing.error?'Unavailable':`${wellbeing.rows.length} of 7`}</dd></div>
    </dl>
    {needsMigration ? <p role="status">Coach reviews are unavailable in this environment. Reflections are still available below.</p>
      : <RecordState state={reviews} empty={staffId?'No review published.':'Your coach has not published a review for this week.'}/>}
    {staffId && !reviews.loading && !needsMigration && !published && <form onSubmit={event=>{
      event.preventDefault();
      const form=event.currentTarget;
      const values=new FormData(form);
      const observation=String(values.get('observation')).trim();
      const proposed_action=String(values.get('proposed_action')).trim();
      if(!window.confirm('Publish this review to the client?')) return;
      void save(async()=>{
        unwrap(await db.from('weekly_coach_reviews').insert({client_id:clientId,week_of:week,observation,proposed_action}));
        form.reset();
        reviews.refresh();
      },'Weekly review published.');
    }}>
      <label>Coach observation<textarea name="observation" rows={4} required maxLength={1500}/></label>
      <label>Proposed next action<textarea name="proposed_action" rows={3} required maxLength={600}/></label>
      <button disabled={busy}>Publish weekly review</button>
    </form>}
    {reviews.rows.map(row=>{
      const response=Array.isArray(row.weekly_review_responses)?row.weekly_review_responses[0]:row.weekly_review_responses;
      return <article key={row.id}>
        <h4>Coach feedback</h4>
        <p className="preserve-lines">{row.observation}</p>
        <h5>Proposed next action</h5><p className="preserve-lines">{row.proposed_action}</p>
        {response && <p>{response.decision==='accepted'?'Client accepted this action.':'Client wants to discuss this action.'}</p>}
        {!staffId && !response && <div className="actions">
          {[['accepted','Accept next action'],['discuss','Discuss before deciding']].map(([decision,label])=><button
            key={decision} disabled={busy} onClick={()=>void save(async()=>{
              unwrap(await db.from('weekly_review_responses').insert({review_id:row.id,decision}));
              reviews.refresh();
            },'Response saved.')}>{label}</button>)}
        </div>}
        {!staffId && response?.decision==='discuss' && <button onClick={openMessages}>Open coach messages</button>}
      </article>;
    })}
    <Feedback status={status}/>
  </>;
}
