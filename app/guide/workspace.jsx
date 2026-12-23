import { useEffect, useState } from 'react';
import { db, unwrap } from '../supabase';
import { Feedback, RecordState, useRows, useSave } from '../intelligence/records';
import { intakeConversationPrompt, intakeConversationTopics, localDate } from '../intelligence/model.mjs';
import { GUIDE_TOPICS } from './model.mjs';
import { ConsultantGuidance } from '../core/workspace';

const habits = {
  sleep_routine:'Practice a wind-down routine', movement_break:'Take regular movement breaks',
  journal:'Write a brief wellness reflection',
};

export default function GuideWorkspace({ clientId, staffId, onOpenIntake }) {
  if (staffId) return <SharedSummaries clientId={clientId} />;
  return <PrivateGuide clientId={clientId} onOpenIntake={onOpenIntake} />;
}

function SharedSummaries({clientId}) {
  const shared=useRows(()=>db.from('guide_shared_summaries').select('id,summary,created_at')
    .eq('client_id',clientId).eq('shared',true).order('created_at',{ascending:false}),
  `guide-staff-summaries:${clientId}`,{revalidate:true});
  return <section>
    <h3>Shared GUIDE summaries</h3>
    <p>Each summary was explicitly shared by this client. Private conversations have separate access controls.</p>
    {shared.rows.map(row=><article key={row.id}><small>{new Date(row.created_at).toLocaleString()}</small>
      <p className="preserve-lines">{row.summary}</p></article>)}
    <RecordState state={shared} empty="No conversation summaries shared." />
  </section>;
}

function PrivateGuide({clientId,onOpenIntake}) {
  const consent=useRows(()=>db.from('guide_consents').select('guide_enabled,core_enabled').eq('client_id',clientId),
    `guide-consent:${clientId}`,{keepPrevious:true});
  const threads=useRows(()=>db.from('guide_conversations').select('id,title,mode,created_at').eq('client_id',clientId)
    .order('created_at',{ascending:false}).order('id'),`guide-threads:${clientId}`,{keepPrevious:true});
  const [selected,setSelected]=useState(null);
  const [starter,setStarter]=useState(null);
  const intake=useRows(()=>db.from('intake_assessments').select('priorities')
    .eq('client_id',clientId).order('submitted_at',{ascending:false}).order('id',{ascending:false}),`guide-intake-topics:${clientId}`);
  const topics=intakeConversationTopics(intake.rows[0]?.priorities);
  const [availability,setAvailability]=useState('Checking assistant availability…');
  const [usageSince]=useState(()=>new Date(Date.now()-86400000).toISOString());
  const usage=useRows(()=>db.from('guide_usage').select('id,created_at').eq('actor_id',clientId).gte('created_at',usageSince)
    .order('created_at',{ascending:false}),`guide-usage:${clientId}`,{revalidate:true});

  useEffect(()=>{
    const controller=new AbortController();
    fetch('/api/intelligence',{signal:controller.signal}).then(response=>{
      if (!response.ok) throw new Error('Unavailable');
      return response.json();
    }).then(result=>setAvailability(result.provider==='synthetic'?'Assistant online · synthetic provider':'Assistant online · configured provider'))
      .catch(()=>{if(!controller.signal.aborted)setAvailability('Assistant temporarily unavailable.');});
    return ()=>controller.abort();
  },[]);
  const state=useSave();
  const value=consent.rows[0];
  const active=threads.rows.find(row=>row.id===selected) ?? threads.rows[0];
  const enabled=value?.guide_enabled===true && !consent.error;

  function setConsent(field,allowed) {
    void state.save(async()=>{
      if (value) {
        unwrap(await db.from('guide_consents').update({[field]:allowed}).eq('client_id',clientId).select('client_id').single());
      } else {
        unwrap(await db.from('guide_consents').insert({client_id:clientId,[field]:allowed}));
      }
      consent.refresh();
    },allowed?'Consent saved.':'Consent revoked.');
  }

  function create(mode,topic) {
    void state.save(async()=>{
      const row=unwrap(await db.from('guide_conversations').insert({
        client_id:clientId,mode,title:topic ?? (mode==='intake'?'Guided intake':'Wellness conversation'),
      }).select('id').single());
      setStarter(topic ? { id:row.id, message:intakeConversationPrompt(topic) } : null);
      setSelected(row.id);
      threads.refresh();
    },'Private conversation created.');
  }

  return <section>
    <h3>AXIOM//GUIDE</h3>
    <ConsultantGuidance clientId={clientId} />
    <p>Ask a wellness question, organize an observation or prepare for your next review. Use fictional details while testing.</p>
    <p role="status">{availability}</p>
    {!usage.loading&&!usage.error&&<p>{usage.rows.length} / 20 requests reserved in the past 24 hours. Hourly limit: 5.</p>}
    <details open={!enabled && !consent.loading ? true : undefined}>
      <summary>Privacy and assistant consent</summary>
      <p>Chats are private by default. Use the summary control to share a separate note with an assigned consultant and revoke future access. Deleting a conversation removes its turns, proposals and shared summaries from the active app. Approval and privacy audit events do not contain conversation text. Copies already viewed or downloaded, and backups retained by infrastructure, are outside this control.</p>
      <div className="actions">
        <button disabled={state.busy||consent.loading||consent.error} onClick={()=>setConsent('guide_enabled',!enabled)}>
          {enabled?'Disable GUIDE':'Enable GUIDE'}
        </button>
        <button disabled={state.busy||consent.loading||consent.error} onClick={()=>setConsent('core_enabled',!value?.core_enabled)}>
          {value?.core_enabled?'Revoke CORE context consent':'Allow CORE context consent'}
        </button>
      </div>
      <p>CORE context consent permits an assigned consultant with MFA and active sharing to use authorized client records. A private GUIDE transcript is excluded.</p>
    </details>

    {consent.error && <RecordState state={consent} />}
    <Feedback status={state.status} />
    {enabled && <div className="actions">
      <button disabled={state.busy} onClick={()=>create('chat')}>New conversation</button>
      <button disabled={!enabled||state.busy} onClick={onOpenIntake ?? (()=>create('intake'))}>Start guided intake</button>
    </div>}
    {topics.length>0 && <section aria-label="Intake conversation topics">
      <h4>Explore recommendations from your intake</h4>
      <p>Choose a topic to open a private conversation. Review and send the starter question when you’re ready.</p>
      {!enabled && <p>Enable GUIDE to start a conversation.</p>}
      <div className="actions">{topics.map(topic=><button key={topic} disabled={!enabled||state.busy}
        onClick={()=>create('chat',topic)}>{topic}</button>)}</div>
    </section>}
    {threads.rows.length>0 && <label>Conversation history
      <select aria-label="Conversation history" value={active?.id??''} onChange={event=>setSelected(event.target.value)}>
        {threads.rows.map(row=><option key={row.id} value={row.id}>{row.title} · {new Date(row.created_at).toLocaleString()}</option>)}
      </select>
    </label>}
    <RecordState state={threads} empty="No private conversations yet." />
    {active&&<Conversation key={active.id} clientId={clientId} thread={active} enabled={enabled} initialMessage={starter?.id===active.id ? starter.message : ''} onDelete={()=>{setSelected(null);threads.refresh();}} />}
  </section>;
}

function TurnResponse({response,enabled,propose}) {
  const reflection=typeof response?.interpretation==='string' ? response.interpretation : 'Response unavailable.';
  const completeness=Array.isArray(response?.completeness)?response.completeness.filter(item=>
    typeof item?.scope==='string'&&Number.isInteger(item.count)):[];
  const facts=Array.isArray(response?.facts)?response.facts.filter(item=>
    typeof item?.display==='string'&&typeof item.source==='string'):[];
  return <>
    <p className="preserve-lines">{reflection}</p>
    {completeness.length>0 && <p>{completeness.map(item=>`${item.scope} ${item.count}`).join(' · ')}</p>}
    {facts.length>0 && <details><summary>Recorded facts and sources</summary>
      <ul>{facts.map((item,index)=><li key={index}>
        {item.display}
        <small>{item.source} · {typeof item.timestamp==='string'?item.timestamp:'date unavailable'}
          {Array.isArray(item.quality)&&item.quality.some(value=>typeof value==='string')
            ? ` · ${item.quality.filter(value=>typeof value==='string').join(', ').replaceAll('_',' ')}` : ''}
        </small>
      </li>)}</ul>
    </details>}
    {enabled && ['wellness','habit','goal_status'].includes(response?.proposal) &&
      <button onClick={()=>propose(response.proposal)}>Prepare {response.proposal.replaceAll('_',' ')} proposal</button>}
  </>;
}

function Conversation({clientId,thread,enabled,onDelete,initialMessage}) {
  const [message,setMessage]=useState(initialMessage);
  const [draftKind,setDraftKind]=useState(null);
  const [sharing,setSharing]=useState(false);
  const [reply,setReply]=useState(null);
  const turns=useRows(()=>db.from('guide_turns').select('id,message,response,provider,model,prompt_version,created_at')
    .eq('client_id',clientId).eq('conversation_id',thread.id).order('created_at',{ascending:false}).order('id',{ascending:false}),
  `guide-turns:${thread.id}`,{keepPrevious:true});
  const summaries=useRows(()=>db.from('guide_shared_summaries').select('id,summary,shared,created_at')
    .eq('client_id',clientId).eq('conversation_id',thread.id).order('created_at',{ascending:false}),
  `guide-summaries:${thread.id}`,{keepPrevious:true});
  const {busy,save,status}=useSave();

  function send(text,topic) {
    void save(async()=>{
      if (!enabled || !text.trim()) throw new Error('Enter a message and enable GUIDE.');
      const session=unwrap(await db.auth.getSession())?.session;
      if (!session?.access_token) throw new Error('Sign in again to use GUIDE.');
      const res=await fetch('/api/intelligence',{
        method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.access_token}`},
        body:JSON.stringify({service:'guide',clientId,conversationId:thread.id,message:text,...(topic?{topic}:{})}),
      });
      const result=await res.json().catch(()=>null);
      if (!res.ok) throw new Error(result?.error||'GUIDE is temporarily unavailable.');
      setReply(result.provenance);
      setMessage('');
      turns.refresh();
    },'Response received.');
  }

  return <section className="guide-workspace">
    <h4>{thread.title}</h4>
    <p>Recorded facts come from authorized records. Assistant reflections are suggestions for discussion.</p>
    <div className="actions">
      <button disabled={!enabled||busy} onClick={()=>send('Help me reflect on today’s wellness.','daily')}>Daily check-in</button>
      <button disabled={!enabled||busy} onClick={()=>send('Review my weekly progress.','weekly')}>Weekly progress</button>
      {thread.mode==='intake' && !turns.rows.some(row=>row.response?.topic==='intake') && <button disabled={!enabled||busy} onClick={()=>send('Let’s begin or continue guided intake.','intake')}>Start intake questions</button>}
    </div>
    <details>
      <summary>Suggested questions</summary>
      <div className="actions">
        {Object.entries(GUIDE_TOPICS).filter(([key])=>!['daily','weekly','intake'].includes(key)).map(([key,label])=>
          <button key={key} disabled={!enabled||busy} onClick={()=>send(label,key)}>{label}</button>)}
      </div>
    </details>
    <RecordState state={turns} empty="Send a message to start this conversation." />
    <div aria-label="Private conversation">
      {turns.rows.slice().reverse().map(row=><div key={row.id} className="guide-turn">
        <article className="guide-user"><strong>You</strong><p className="preserve-lines">{row.message}</p></article>
        <article>
          <strong>GUIDE · reflection</strong>
          <small>{row.provider} · {row.model} · {row.prompt_version}</small>
          <TurnResponse response={row.response} enabled={enabled} propose={setDraftKind} />
        </article>
      </div>)}
    </div>
    <form onSubmit={event=>{event.preventDefault();send(message);}}>
      <label>Message to GUIDE<textarea aria-label="Message to GUIDE" value={message} onChange={event=>setMessage(event.target.value)}
        maxLength={1500} rows={3} required disabled={!enabled||busy} /></label>
      <button disabled={!enabled||busy}>{busy?'Working…':'Send to GUIDE'}</button>
    </form>
    <Feedback status={status} />
    {reply && <p>Last response · {reply.provider==='fallback'?'local fallback':reply.provider} · {reply.model}</p>}
    <ProposalReview clientId={clientId} threadId={thread.id} enabled={enabled} kind={draftKind} setKind={setDraftKind} />
    <details open={sharing} onToggle={event=>setSharing(event.currentTarget.open)}>
      <summary>Share a separate summary</summary>
      <p>Write only what you want an authorized consultant to see. Sharing a summary does not share the conversation.</p>
      {enabled && <form onSubmit={event=>{
        event.preventDefault();
        const form=event.currentTarget;
        const summary=String(new FormData(form).get('summary')).trim();
        void save(async()=>{
          if (!summary) throw new Error('Write a summary before sharing.');
          unwrap(await db.from('guide_shared_summaries').insert({client_id:clientId,conversation_id:thread.id,summary}));
          form.reset();
          summaries.refresh();
        },'Summary shared.');
      }}>
        <label>Summary to share<textarea name="summary" required maxLength={1500} /></label>
        <button disabled={busy}>Share summary with consultant</button>
      </form>}
      {summaries.rows.map(row=><article key={row.id}>
        <strong>{row.shared?'Shared summary':'Revoked summary'}</strong>
        <p className="preserve-lines">{row.summary}</p>
        {row.shared && <button disabled={busy} onClick={()=>void save(async()=>{
          unwrap(await db.from('guide_shared_summaries').update({shared:false}).eq('client_id',clientId).eq('id',row.id).eq('shared',true).select('id').single());
          summaries.refresh();
        },'Summary access revoked.')}>Revoke summary access</button>}
      </article>)}
      <RecordState state={summaries} empty="No summaries created." />
    </details>
    <button disabled={busy} onClick={()=>{
      if (!window.confirm('Delete this private conversation, its proposals and shared summaries from the active app? Approved changes stay in your records.')) return;
      void save(async()=>{
        unwrap(await db.from('guide_conversations').delete().eq('client_id',clientId).eq('id',thread.id).select('id').single());
        onDelete();
      },'Conversation deleted.');
    }}>Delete conversation</button>
  </section>;
}

function ProposalReview({clientId,threadId,enabled,kind,setKind}) {
  const {busy,save,status}=useSave();
  const proposals=useRows(()=>db.from('guide_proposals').select('id,kind,habit,goal_id,next_status,recorded_on,sleep_hours,energy,mood,stress,approved_at')
    .eq('client_id',clientId).eq('conversation_id',threadId).order('created_at',{ascending:false}),
  `guide-proposals:${threadId}`,{keepPrevious:true});
  const goals=useRows(()=>db.from('vector_goals').select('id,title,status').eq('client_id',clientId).order('created_at',{ascending:false}),
    `guide-goals:${clientId}`);

  function prepare(event) {
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    const fields={};
    if (kind==='habit') fields.habit=data.get('habit');
    if (kind==='goal_status') { fields.goal_id=data.get('goal'); fields.next_status=data.get('status'); }
    if (kind==='wellness') {
      fields.recorded_on=data.get('date');
      for (const field of ['sleep_hours','energy','mood','stress']) fields[field]=Number(data.get(field));
    }
    void save(async()=>{
      unwrap(await db.from('guide_proposals').insert({client_id:clientId,conversation_id:threadId,kind,...fields}));
      setKind(null);
      proposals.refresh();
    },'Proposal ready for your review.');
  }

  function approve(item) {
    if (!window.confirm('Approve this proposed change to your own record?')) return;
    void save(async()=>{
      const result=await db.rpc('guide_approve',{proposal:item.id});
      if (result.error?.code==='23505') throw new Error('A wellness entry already exists for that date. Your original entry was preserved.');
      unwrap(result);
      proposals.refresh();
      goals.refresh();
    },'Proposed change approved and saved.');
  }

  return <section>
    <h5>Proposed changes</h5>
    <p>Only your explicit approval can save a nonclinical goal or wellness change from GUIDE.</p>
    {enabled && kind && <form key={kind} onSubmit={prepare}>
      {kind==='habit' && <label>Preset habit<select name="habit" aria-label="Preset habit">
        {Object.entries(habits).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>}
      {kind==='goal_status' && <>
        <label>Existing goal<select name="goal" aria-label="Existing goal" required defaultValue="">
          <option value="">Choose a goal</option>{goals.rows.map(goal=><option key={goal.id} value={goal.id}>{goal.title}</option>)}</select></label>
        <label>Proposed status<select name="status" aria-label="Proposed status"><option>active</option><option>paused</option><option>completed</option></select></label>
        {goals.more && <button type="button" onClick={goals.loadMore}>Load older goals</button>}
      </>}
      {kind==='wellness' && <div className="intelligence-grid">
        <label>Wellness date<input name="date" type="date" required max={localDate()} defaultValue={localDate()} /></label>
        <label>Sleep hours<input name="sleep_hours" type="number" step=".25" min="0" max="24" required /></label>
        {['energy','mood','stress'].map(field=><label key={field}>{field} (1–5)<input name={field} type="number" min="1" max="5" required /></label>)}
      </div>}
      <div className="actions"><button disabled={busy}>Prepare proposal</button><button type="button" onClick={()=>setKind(null)}>Cancel draft</button></div>
    </form>}
    <Feedback status={status} />
    {proposals.rows.map(item=><article key={item.id}>
      <strong>{item.kind.replaceAll('_',' ')} · {item.approved_at?'Approved':'Awaiting your approval'}</strong>
      {item.kind==='habit' && <p>{habits[item.habit]}</p>}
      {item.kind==='goal_status' && <p>{goals.rows.find(goal=>goal.id===item.goal_id)?.title??'Existing goal'} → {item.next_status}</p>}
      {item.kind==='wellness' && <p>{item.recorded_on} · sleep {item.sleep_hours} h · energy {item.energy}/5 · mood {item.mood}/5 · stress {item.stress}/5</p>}
      {enabled && !item.approved_at && <button disabled={busy} onClick={()=>approve(item)}>Approve and save change</button>}
    </article>)}
    <RecordState state={proposals} empty="No record changes awaiting review." />
  </section>;
}
