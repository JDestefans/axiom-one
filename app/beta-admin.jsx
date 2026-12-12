'use client';

import { useCallback,useEffect,useState } from 'react';
import { accountClasses, feedbackCategories, flagAudiences } from '../shared/beta.mjs';
import { db,unwrap } from './supabase';

function EditableClass({row,type,busy,onChange}) {
  const [value,setValue]=useState(row.classification);
  return <div className="actions">
    <label>Classification for {row.display_name??row.email}<select value={value} disabled={busy}
      onChange={event=>setValue(event.target.value)}>
      {Object.entries(accountClasses).map(([key,label])=><option key={key} value={key}>{label}</option>)}
    </select></label>
    <button disabled={busy||value===row.classification} onClick={()=>onChange(row.id,type,value)}>Save classification</button>
  </div>;
}

function BetaFlag({flag,clients,selected,busy,save,assign}) {
  const [audience,setAudience]=useState(flag.audience);
  const [enabled,setEnabled]=useState(flag.enabled);
  const [target,setTarget]=useState('');
  const targetSelected=selected.some(entry=>entry.feature===flag.feature&&entry.client_id===target);
  return <article>
    <h4>{flag.feature.replaceAll('_',' ')}</h4>
    <label>Audience<select value={audience} onChange={event=>setAudience(event.target.value)}>
      {Object.entries(flagAudiences).map(([key,label])=><option key={key} value={key}>{label}</option>)}
    </select></label>
    <label className="check"><input type="checkbox" checked={enabled} onChange={event=>setEnabled(event.target.checked)}/> Enabled</label>
    <button disabled={busy} onClick={()=>save(flag.feature,audience,enabled)}>Save feature flag</button>
    {flag.audience==='selected'&&<>
      <label>Participant<select value={target} onChange={event=>setTarget(event.target.value)}>
        <option value="">Choose participant</option>
        {clients.map(row=><option key={row.id} value={row.id}>{row.display_name}</option>)}
      </select></label>
      <button disabled={busy||!target} onClick={()=>assign(flag.feature,target,!targetSelected)}>
        {targetSelected?'Remove participant':'Allow participant'}
      </button>
    </>}
  </article>;
}

function FeedbackReport({row,busy,run,refresh}) {
  const [category,setCategory]=useState(row.category);
  const [priority,setPriority]=useState(row.priority);
  const [status,setStatus]=useState(row.status);
  const [screenshot,setScreenshot]=useState('');
  return <article>
    <p>{feedbackCategories[row.category]} · {row.platform} · v{row.app_version}{row.rating?` · ${row.rating}/5`:''}</p>
    <p>{row.detail}</p>
    <label>Category<select value={category} onChange={event=>setCategory(event.target.value)}>
      {Object.entries(feedbackCategories).filter(([key])=>key!=='usability'||row.rating).map(([key,label])=>
        <option key={key} value={key}>{label}</option>)}
    </select></label>
    <label>Priority<select value={priority} onChange={event=>setPriority(event.target.value)}>
      {['low','normal','high'].map(key=><option key={key} value={key}>{key}</option>)}
    </select></label>
    <label>Resolution<select value={status} onChange={event=>setStatus(event.target.value)}>
      {['new','reviewing','resolved'].map(key=><option key={key} value={key}>{key}</option>)}
    </select></label>
    <button disabled={busy} onClick={()=>run(async()=>{
      unwrap(await db.rpc('beta_review_feedback',{report:row.id,category_value:category,priority_value:priority,status_value:status}));
      await refresh();
    })}>Update feedback</button>
    {row.has_screenshot&&<button disabled={busy} onClick={()=>run(async()=>{
      if(screenshot){setScreenshot('');return;}
      setScreenshot(unwrap(await db.rpc('beta_feedback_screenshot',{report:row.id}))??'');
    })}>{screenshot?'Hide screenshot':'View shared screenshot'}</button>}
    {screenshot&&<img className="progress-photo" alt="Participant-provided screenshot" src={`data:image/png;base64,${screenshot}`}/>}
  </article>;
}

function BetaAccess({row,last,busy,change}) {
  const [reason,setReason]=useState('operational_review');
  if(row.classification!=='private_beta'||last?.action==='terminate')return null;
  const actions=row.active?['suspend','terminate']:last?.action==='suspend'?['reactivate','terminate']:['terminate'];
  return <div className="actions">
    <label>Access change reason for {row.display_name}<select value={reason} onChange={event=>setReason(event.target.value)}>
      <option value="operational_review">Operational review</option><option value="participant_request">Participant request</option>
      <option value="security_review">Security review</option><option value="beta_ended">Beta ended</option>
    </select></label>
    {actions.map(action=><button key={action} disabled={busy} onClick={()=>{
      if(action==='terminate'&&!window.confirm('End this participant’s beta access? This cannot be undone here.'))return;
      change(row.id,action,reason);
    }}>{action==='terminate'?'End beta access':action==='suspend'?'Suspend access':'Reactivate access'}</button>)}
  </div>;
}

export default function BetaAdmin({admin,busy,run}) {
  const [state,setState]=useState(null);
  const [feedback,setFeedback]=useState([]);
  const [accessHistory,setAccessHistory]=useState(null);
  const [error,setError]=useState(false);
  const [feature,setFeature]=useState('');
  const refresh=useCallback(async()=>{
    const [inbox,workspace,history]=await Promise.all([db.rpc('beta_feedback_inbox'),
      admin?db.rpc('beta_admin_workspace'):Promise.resolve({data:null}),
      admin?db.rpc('beta_access_history'):Promise.resolve({data:[]})]);
    setFeedback(unwrap(inbox)??[]);
    setState(unwrap(workspace));
    setAccessHistory(history.error?null:history.data??[]);
    setError(false);
  },[admin]);
  useEffect(()=>{refresh().catch(()=>setError(true));},[refresh]);
  const rpc=(name,args)=>run(async()=>{unwrap(await db.rpc(name,args));await refresh();});
  return <section aria-label={admin?'Beta management':'Beta feedback inbox'}>
    <h2>{admin?'Beta management':'Beta feedback inbox'}</h2>
    {error&&<p role="alert">Beta data is unavailable.</p>}
    <button disabled={busy} onClick={()=>run(refresh)}>Refresh beta workspace</button>
    {state&&<>
      <p>{state.release_enabled?'Beta release gate enabled':'Beta release gate closed'} · {state.clients.filter(c=>c.active&&c.classification==='private_beta'&&c.beta_eligible).length} active beta accounts</p>
      <details><summary>Invitations and classifications</summary>{state.invites.map(row=><article key={row.id}>
        <p>{row.email} · {row.status} · {accountClasses[row.classification]}</p>
        {row.status==='pending'&&<EditableClass {...{row,busy}} type="invitation"
          onChange={(target,target_type,classification_value)=>rpc('assign_membership',{target,target_type,classification_value})}/>}
      </article>)}</details>
      <details><summary>Participants, agreements and engagement</summary>{state.clients.map(row=><article key={row.id}>
        <p>{row.display_name} · {accountClasses[row.classification]} · {row.active?(row.classification==='private_beta'&&!row.beta_eligible?'Admission pending':'Active'):'Inactive'}</p>
        <p>{row.accepted_required} of 8 beta agreements · {row.adult_confirmed?'Adult eligibility confirmed':'Adult confirmation pending'} · {row.sharing_enabled?'Consultant sharing enabled':'Consultant sharing disabled'}</p>
        <p>Sharing scopes · Client intelligence {row.intelligence_sharing?'on':'off'} · BIO {row.biological_sharing?'on':'off'} · FUEL {row.nutrition_sharing?'on':'off'} · CORE {row.core_enabled?'on':'off'}</p>
        <p>{row.active_days} beta feature days in 30 days · {row.outstanding_actions} outstanding consultant actions</p>
        {accessHistory&&<BetaAccess {...{row,busy}} last={accessHistory.find(event=>event.client_id===row.id)}
          change={(target,action_value,reason_value)=>rpc('manage_beta_access',{target,action_value,reason_value})}/>}
        <EditableClass {...{row,busy}} type="client"
          onChange={(target,target_type,classification_value)=>rpc('assign_membership',{target,target_type,classification_value})}/>
      </article>)}</details>
      <details><summary>Feature flags and usage</summary>
      <label>New feature key<input value={feature} maxLength={50} onChange={event=>setFeature(event.target.value)} placeholder="experimental_analysis"/></label>
      <button disabled={busy||!/^[a-z][a-z0-9_]{1,49}$/.test(feature)||state.flags.some(flag=>flag.feature===feature)}
        onClick={()=>run(async()=>{
          unwrap(await db.rpc('beta_configure_flag',{requested:feature,audience_value:'internal',enabled_value:false}));
          setFeature('');await refresh();
        })}>Add disabled flag</button>
      {state.flags.map(flag=><div key={flag.feature}>
        <p>{state.usage[flag.feature]??0} participant-days in the last 30 days</p>
        <BetaFlag {...{flag,busy}} clients={state.clients} selected={state.selected}
          save={(requested,audience_value,enabled_value)=>rpc('beta_configure_flag',{requested,audience_value,enabled_value})}
          assign={(requested,target,enabled_value)=>rpc('beta_assign_flag',{requested,target,enabled_value})}/>
      </div>)}</details>
      {accessHistory&&<details><summary>Access history</summary>{accessHistory.map(event=><p key={event.id}>
        {event.client_id} · {event.action} · {event.reason.replaceAll('_',' ')} · Actor {event.actor_id??'former admin'} · {new Date(event.recorded_at).toLocaleString()}
      </p>)}</details>}
      <details><summary>Classification history</summary>{state.audit.map(row=><p key={row.id}>
        {row.client_id??row.request_id} · Actor {row.actor_id??'system'} · {accountClasses[row.previous_class]} → {accountClasses[row.new_class]} · {new Date(row.changed_at).toLocaleString()}
      </p>)}</details>
    </>}
    <details><summary>Feedback · {feedback.length}</summary>{feedback.map(row=>
      <FeedbackReport key={row.id} {...{row,busy,run,refresh}}/>)}
    </details>
  </section>;
}
