import {useState} from 'react';
import {createPortal} from 'react-dom';
import {db,unwrap} from '../supabase';
import {Feedback,RecordState,useRows,useSave} from '../intelligence/records';
import {localDate} from '../intelligence/model.mjs';
import {compareBaselines,compareWindows,coreIntent,coreTopics,dateShift,guidance,panelsForSource,portfolioOrder,priorityReasons} from './model.mjs';
import {reportTemplates} from './reports.mjs';
import {catalogs,topics} from './research.mjs';

async function sessionHeader() {
  const token=unwrap(await db.auth.getSession())?.session?.access_token;
  if (!token) throw new Error('Sign in again to use CORE.');
  return {Authorization:`Bearer ${token}`};
}

async function askCore(message,clientId) {
  const topic=coreIntent(message,Boolean(clientId));
  const response=await fetch('/api/intelligence',{
    method:'POST',headers:{'Content-Type':'application/json',...(await sessionHeader())},
    body:JSON.stringify({service:'core',...(topic==='portfolio'?{}:{clientId}),topic,message}),
  });
  const body=await response.json().catch(()=>null);
  if (!response.ok) throw new Error(body?.error??'CORE is temporarily unavailable.');
  return body;
}

export function CommandCenter({staffId,openClient,requests}) {
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState('all');
  const [sort,setSort]=useState('priority');
  const [expanded,setExpanded]=useState(false);
  const state=useRows(()=>db.rpc('core_portfolio'),`core-portfolio:${staffId}`,{revalidate:true});
  const today=localDate();
  const filtered=portfolioOrder(state.rows,{query,filter,sort,today});

  return <section>
    <h2>AXIOM//CORE command center</h2>
    <p>Portfolio view for assigned clients with CORE consent. Priorities show recent activity and follow-up needs.</p>
    <p>{requests.filter(item=>['pending','delivery_review'].includes(item.status)).length} enrollment requests pending or in review · <a href="#consultant-enrollments">Open enrollment management</a></p>
    <div className="intelligence-grid">
      <label>Search CORE clients<input value={query} onChange={event=>setQuery(event.target.value)} /></label>
      <label>Filter portfolio<select aria-label="Filter portfolio" value={filter} onChange={event=>setFilter(event.target.value)}>
        <option value="all">All authorized clients</option><option value="priority">Any review priority</option>
        <option value="assessment">Intake review due</option><option value="symptoms">Symptom reports</option>
      </select></label>
      <label>Sort portfolio<select aria-label="Sort portfolio" value={sort} onChange={event=>setSort(event.target.value)}>
        <option value="priority">Review priorities</option><option value="recent">Recent activity</option><option value="name">Client name</option>
      </select></label>
    </div>
    <div className="actions">
      <button onClick={state.refresh}>Refresh CORE portfolio</button>
      <button onClick={()=>setExpanded(value=>!value)} aria-expanded={expanded}>Ask CORE about the portfolio</button>
    </div>
    {expanded&&<Assistant openClient={openClient} allowedClientIds={state.rows.map(row=>row.client_id)} />}
    {filtered.map(row=><article key={row.client_id}>
      <strong>{row.display_name}</strong>
      <p>Latest recorded activity · {row.last_activity?new Date(row.last_activity).toLocaleDateString():'Unavailable'}</p>
      <p>Intake review · {row.assessment_due} · {row.weekly_checkins} check-ins currently queued.</p>
      <p>Nutrition · {row.nutrition_complete} complete logs in 30 days. {row.nutrition_in_target} within 10% of the target approved at the time.</p>
      <div className="actions">
        <button onClick={()=>openClient(row.client_id,'core-case')}>Open CORE case for {row.display_name}</button>
        {priorityReasons(row,today).map(item=><button key={item.label} onClick={()=>openClient(row.client_id,item.panel)}>
          {item.label} ({item.count})
        </button>)}
      </div>
    </article>)}
    {state.rows.length>0&&!filtered.length&&<p>No clients match the current filters.</p>}
    <RecordState state={state} empty="No CORE-authorized clients." />
  </section>;
}

export default function CoreWorkspace({clientId,staffId,openClient,initialView='case'}) {
  return <ScopedCoreWorkspace {...{clientId,staffId,openClient,initialView}} />;
}

function ScopedCoreWorkspace({clientId,staffId,openClient,initialView}) {
  const authority=useRows(()=>db.rpc('core_case_access',{target:clientId}),`core-case-access:${clientId}`,{revalidate:true});
  if (!authority.rows.length) return <section><h3>AXIOM//CORE</h3>
    <RecordState state={authority} empty="CORE consent is required for this case." />
    <button onClick={authority.refresh}>Recheck CORE access</button>
  </section>;
  return <CaseWorkspace key={clientId} {...{clientId,staffId,openClient,initialView}} />;
}

function CaseWorkspace({clientId,staffId,openClient,initialView}) {
  const [panel,setPanel]=useState(initialView);
  const [report,setReport]=useState(null);
  const [reportType,setReportType]=useState('comprehensive');
  const cases=useRows(()=>db.from('core_case_items').select('*,core_decisions(id,decision,rationale,created_at)')
    .eq('client_id',clientId).eq('consultant_id',staffId).order('created_at',{ascending:false}),`core-case:${clientId}`,{keepPrevious:true});
  const session=useSave();
  const today=localDate();
  const end=dateShift(today,-89);
  const timeline=useRows(()=>db.rpc('core_timeline',{target:clientId,since:end,through:today}),`core-timeline:${clientId}:${today}`);
  async function addItem(values) {
    unwrap(await db.from('core_case_items').insert({client_id:clientId,...values}));
    cases.refresh();
    timeline.refresh();
  }

  async function freshReport(type) {
    const template=type?reportTemplates[type]:null;
    const since=template?dateShift(today,1-template.days):end;
    const allowed=await db.rpc('guide_authorized',{target:clientId,service_name:'core'});
    if(allowed.error||allowed.data!==true)throw new Error('CORE access unavailable.');
    let query=db.rpc('core_timeline',{target:clientId,since,through:today});
    if(template)query=query.in('source_table',template.sources);
    const fresh=unwrap(await query.limit(301));
    const confirmation=await db.rpc('guide_authorized',{target:clientId,service_name:'core'});
    if(confirmation.error||confirmation.data!==true)throw new Error('CORE access changed.');
    return {format:'AXIOM authorized client summary v1',clientId,from:since,through:today,title:template?.label,
      exportedAt:new Date().toISOString(),truncated:fresh.length>300,
      limitations:'Authorized records only. Dates show observed timing and cannot establish causation.',records:fresh.slice(0,300)};
  }

  function exportReport() {
    void session.save(async()=>{
      const payload=await freshReport();
      const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));
      const anchor=document.createElement('a');anchor.href=url;anchor.download='axiom-core-case-summary.json';anchor.click();
      window.setTimeout(()=>URL.revokeObjectURL(url),1000);
    },'Authorized summary exported.');
  }
  function printProgress() {
    setReport(null);
    void session.save(async()=>{
      const payload=await freshReport(reportType);
      setReport(payload);
    },'Report prepared.');
  }
  return <section>
    <h3>AXIOM//CORE case workspace</h3>
    <nav className="intelligence-nav" aria-label="CORE workspace">
      {[['case','Case file'],['timeline','Client timeline'],['ask','Ask CORE'],['evidence','Evidence research']].map(([key,label])=>
        <button key={key} aria-pressed={panel===key} onClick={()=>setPanel(key)}>{label}</button>)}
    </nav>
    {panel==='case'&&<>
      <button disabled={session.busy} onClick={exportReport}>Export 90-day record summary</button>
      <label>Report template<select value={reportType} onChange={event=>setReportType(event.target.value)}>
        {Object.entries(reportTemplates).map(([key,template])=><option key={key} value={key}>{template.label}</option>)}
      </select></label>
      <button disabled={session.busy} onClick={printProgress}>Prepare printable progress report</button>
      <Feedback status={session.status} />
      <CaseFile cases={cases} addItem={addItem} refresh={()=>{cases.refresh();timeline.refresh();}} />
    </>}
    {panel==='timeline'&&<Timeline state={timeline} clientId={clientId} openClient={openClient} addItem={addItem} />}
    {panel==='ask'&&<Assistant clientId={clientId} openClient={openClient} />}
    {panel==='evidence'&&<Evidence />}
    {report&&createPortal(<div className="axiom-print-sheet" role="dialog" aria-labelledby="report-title">
      <div className="actions report-screen-actions">
        <button onClick={()=>setReport(null)}>Close report</button>
        <button disabled={session.busy} onClick={()=>void session.save(async()=>{
          setReport(null);
          const latest=await freshReport(reportType);
          setReport(latest);
          requestAnimationFrame(()=>requestAnimationFrame(()=>window.print()));
        },'Report prepared for printing.')}>Print or save PDF</button>
      </div>
      <p className="report-brand">AXIOM//ONE</p>
      <h1 id="report-title">{report.title}</h1>
      <p>{report.from} through {report.through} · Prepared {report.exportedAt.slice(0,10)}</p>
      <p>Nonmedical coaching observations. {report.limitations} Review this report before sharing. Discuss laboratory interpretation and treatment decisions with a licensed healthcare professional.</p>
      {report.truncated&&<p>Showing the first 300 authorized records in this period.</p>}
      <table><caption>Authorized timeline records</caption>
        <thead><tr><th scope="col">Date</th><th scope="col">Record</th><th scope="col">Observation</th><th scope="col">Source</th></tr></thead>
        <tbody>{report.records.map((record,index)=><tr key={index}>
          <td>{record.event_on}</td><td>{record.category} · {record.label}</td>
          <td>{[record.value,record.unit].filter(value=>value!=null).join(' ')}{record.details&&<p>{record.details}</p>}</td>
          <td>{record.source_table}</td>
        </tr>)}</tbody>
      </table>
      {!report.records.length&&<p>No authorized records in this period.</p>}
    </div>,document.body)}
  </section>;
}

function CaseFile({cases,addItem,refresh}) {
  const [kind,setKind]=useState('note');
  const action=useSave();
  const [selected,setSelected]=useState(null);
  const today=localDate();
  return <section>
    <h4>Notes, tasks and recommendations</h4>
    <p>Case notes and decision text stay inside this consultant’s case file. Approving a preset recommendation publishes only the educational message to the client.</p>
    <form onSubmit={event=>{
      event.preventDefault();const form=event.currentTarget;const input=new FormData(form);
      void action.save(async()=>{
        const title=String(input.get('title')).trim(),body=String(input.get('body')).trim();
        if(!title||!body) throw new Error('Enter a title and case notes.');
        await addItem({kind,title,body,due_on:input.get('due_on')||null,
          education_topic:kind==='recommendation'?input.get('topic'):null});
        form.reset();
      },'Case item saved.');
    }}>
      <label>Case item type<select aria-label="Case item type" value={kind} onChange={event=>setKind(event.target.value)}>
        <option value="note">Consultant note</option><option value="task">Review task or reminder</option><option value="recommendation">Wellness education recommendation</option>
      </select></label>
      <label>Case title<input name="title" maxLength={160} required /></label>
      <label>Internal case notes<textarea name="body" maxLength={3000} required /></label>
      {kind==='task'&&<label>Follow-up date<input type="date" name="due_on" min={today} required /></label>}
      {kind==='recommendation'&&<label>Client education message<select name="topic" aria-label="Client education message">
        {Object.entries(guidance).map(([key,copy])=><option key={key} value={key}>{copy}</option>)}
      </select></label>}
      <button disabled={action.busy}>Save case item</button>
    </form>
    <Feedback status={action.status}/>
    {cases.rows.map(item=><article key={item.id}>
      <strong>{item.title}</strong><small>{item.origin==='core'?'CORE observation':'Consultant'} · {item.kind}{item.kind==='note'?'':` · ${item.state}`}</small>
      <p className="preserve-lines">{item.body}</p>
      {item.due_on&&<p>Follow-up {item.due_on}</p>}
      {item.source_table&&<p>Source reference · {item.source_table} / {item.source_ref}</p>}
      {item.education_topic&&<p>Client message · {guidance[item.education_topic]}</p>}
      {item.kind!=='note'&&['pending','deferred'].includes(item.state)&&<button onClick={()=>setSelected(selected===item.id?null:item.id)}>Review {item.title}</button>}
      {selected===item.id&&['pending','deferred'].includes(item.state)&&
        <Decision item={item} refresh={()=>{setSelected(null);refresh();}} />}
      {item.core_decisions?.length>0&&<details><summary>Decision history</summary>
        {item.core_decisions.slice().sort((a,b)=>b.created_at.localeCompare(a.created_at)).map(record=>
          <p key={record.id}>{new Date(record.created_at).toLocaleString()} · {record.decision} · {record.rationale}</p>)}
      </details>}
    </article>)}
    <RecordState state={cases} empty="No case items yet." />
  </section>;
}

function Decision({item,refresh}) {
  const [choice,setChoice]=useState('approve');
  const {busy,save,status}=useSave();
  return <form onSubmit={event=>{
    event.preventDefault();const data=new FormData(event.currentTarget);
    if(choice==='approve'&&item.kind==='recommendation'&&!window.confirm('Publish this reviewed educational message to the client’s GUIDE workspace?')) return;
    void save(async()=>{
      unwrap(await db.rpc('core_decide_item',{target:item.id,choice,reason:String(data.get('reason')).trim(),
        replacement:data.get('replacement')||null,followup:data.get('followup')||null}));
      refresh();
    },'Decision saved.');
  }}>
    <label>Decision<select aria-label="Decision" value={choice} onChange={event=>setChoice(event.target.value)}>
      <option value="approve">Approve or complete</option><option value="modify">Modify internal review text</option>
      <option value="dismiss">Dismiss</option><option value="defer">Defer</option>
    </select></label>
    <label>Decision reason<textarea name="reason" required maxLength={1000} /></label>
    {choice==='modify'&&<label>Updated review text<textarea name="replacement" required maxLength={3000} defaultValue={item.body}/></label>}
    {choice==='defer'&&<label>Next review date<input name="followup" type="date" min={localDate()} required/></label>}
    <button disabled={busy}>Record decision</button><Feedback status={status}/>
  </form>;
}

function Timeline({state,clientId,openClient,addItem}) {
  const [category,setCategory]=useState('all');
  const [anchor,setAnchor]=useState('');
  const [windowDays,setWindowDays]=useState(30);
  const action=useSave();
  const events=state.rows;
  const options=[...new Set(events.map(item=>item.category))];
  const interventions=events.filter(item=>item.source_table==='protocol_entries');
  const visible=events.filter(item=>category==='all'||item.category===category);
  return <section>
    <h4>Authorized client timeline</h4>
    <p>90-day activity window with designated biomarker baselines. Documentation dates and record changes establish timing. Different routines, adherence, lab conditions and missing records can affect comparisons.</p>
    <label>Timeline category<select aria-label="Timeline category" value={category} onChange={event=>setCategory(event.target.value)}>
      <option value="all">All records</option>{options.map(item=><option key={item}>{item}</option>)}
    </select></label>
    <label>Compare around a documented intervention<select aria-label="Compare around a documented intervention" value={anchor} onChange={event=>setAnchor(event.target.value)}>
      <option value="">Choose an intervention</option>{interventions.map(item=><option key={item.source_ref} value={item.event_on}>{item.event_on} · {item.label}</option>)}
    </select></label>
    {anchor&&<>
      <label>Comparison window<select aria-label="Comparison window" value={windowDays} onChange={event=>setWindowDays(Number(event.target.value))}>
        {[14,30,45].map(item=><option key={item} value={item}>{item} days on each side</option>)}
      </select></label>
      <Comparison records={events} anchor={anchor} windowDays={windowDays}/>
    </>}
    <Baseline records={events} />
    <Feedback status={action.status} />
    {visible.map(item=><article key={`${item.source_table}:${item.source_ref}`}>
      <strong>{item.event_on} · {item.category} · {item.label}</strong>
      <p>{item.value??''} {item.unit??''} {item.details??''}</p>
      <small>{item.source_table} / {item.source_ref}</small>
      <div className="actions">
        {panelsForSource[item.source_table]&&<button onClick={()=>openClient(clientId,panelsForSource[item.source_table])}>Open source workspace</button>}
        {['bio_observations','protocol_logs','vector_goals','weekly_checkins','wellness_entries','body_measurements'].includes(item.source_table)&&
          <button disabled={action.busy} onClick={()=>void action.save(async()=>{
            await addItem({kind:'observation',origin:'core',title:`Review ${item.label}`.slice(0,160),
              body:`Recorded on ${item.event_on}. Verify context, completeness and possible confounders before reaching a conclusion.`,
              source_table:item.source_table,source_ref:item.source_ref});
          },'Source-backed observation queued for review.')}>Queue observation for review</button>}
      </div>
    </article>)}
    <RecordState state={state} empty="No authorized timeline records in this period." />
  </section>;
}

function Baseline({records}) {
  const pairs=compareBaselines(records);
  if (!pairs.length) return null;
  return <section>
    <h5>Biomarker baseline comparisons</h5>
    {pairs.map(({baseline,current,delta})=><p key={baseline.label}>{baseline.label} · {baseline.value} {baseline.unit} on {baseline.event_on}
      {' → '}{current.value} {current.unit} on {current.event_on} · change {delta.toFixed(2)}. Sources {baseline.source_ref} and {current.source_ref}.</p>)}
  </section>;
}

function Comparison({records,anchor,windowDays}) {
  const groups=compareWindows(records,anchor,windowDays);
  return <section>
    <h5>Before and after {anchor}</h5>
    <p>Means use matching units and exclude the documentation date. Missing measurements and changes in routine, concurrent interventions, or lab methods may affect the result. Observed differences cannot establish causation.</p>
    {!groups.length&&<p>No numeric observations fall within both comparison windows.</p>}
    {groups.map(item=><p key={`${item.category}:${item.label}:${item.unit}`}>{item.label} · before {item.beforeMean?.toFixed(2)??'missing'} ({item.before.length})
      {' · '}after {item.afterMean?.toFixed(2)??'missing'} ({item.after.length}) {item.unit}
      {item.delta!==null?` · change ${item.delta.toFixed(2)}`:''}</p>)}
  </section>;
}

function Assistant({clientId,openClient,allowedClientIds}) {
  const [question,setQuestion]=useState('');
  const [result,setResult]=useState(null);
  const {busy,save,status}=useSave();
  const examples=clientId?['Summarize progress over the last 90 days','Compare biomarkers against baseline',
    'Which goals need a milestone review?','Summarize nutrition adherence this month','What happened after a documented intervention?',
    'Prepare questions for the healthcare provider','Generate a weekly progress report']:['Which clients require my attention this week?'];
  return <section>
    <h4>Ask AXIOM//CORE</h4>
    <p>CORE surfaces authorized records and review cues. Verify sources and exercise professional judgment before acting.</p>
    <div className="actions">{examples.map(item=><button key={item} onClick={()=>setQuestion(item)}>{item}</button>)}</div>
    <form onSubmit={event=>{
      event.preventDefault();setResult(null);
      void save(async()=>setResult(await askCore(question,clientId)),'CORE response ready.');
    }}>
      <label>Question for CORE<textarea value={question} onChange={event=>setQuestion(event.target.value)} rows={3} maxLength={1500} required /></label>
      <button disabled={busy}>{busy?'Reviewing records…':'Ask CORE'}</button>
    </form>
    <Feedback status={status} />
    {result&&<article>
      <h5>{coreTopics[result.response.topic]??'Safety boundary'}</h5>
      <p>{result.response.interpretation}</p>
      {result.provenance&&<small>{result.provenance.provider} · {result.provenance.model} · {result.provenance.version}</small>}
      {result.response.completeness?.length>0&&<p>Available samples · {result.response.completeness.map(item=>`${item.scope} ${item.count}`).join(' · ')}</p>}
      {result.response.facts?.map(item=><p key={`${item.source}:${item.id}`}>{item.display}
        <small>{item.source} / {item.id} · {item.timestamp??'date unavailable'}</small></p>)}
      {result.response.items?.filter(row=>allowedClientIds?.includes(row.clientId)).map(row=><div key={row.clientId}><strong>{row.name}</strong>
        <p>{row.reasons.map(item=>`${item.label} (${item.count})`).join(' · ')}</p>
        <button onClick={()=>openClient(row.clientId,'core-case')}>Open case for {row.name}</button>
      </div>)}
      {result.response.timeline&&<AssistantTimeline result={result.response.timeline} clientId={clientId} openClient={openClient} />}
    </article>}
  </section>;
}

function AssistantTimeline({result,clientId,openClient}) {
  const {records, since, through}=result;
  const counts=Object.entries(records.reduce((all,row)=>({...all,[row.category]:(all[row.category]??0)+1}),{}));
  const anchor=records.find(row=>row.source_table==='protocol_entries');
  return <section>
    <h5>Authorized records from {since} to {through}</h5>
    <p>{records.length} entries{result.truncated?' in the returned sample':''}. {counts.map(([key,count])=>`${key} ${count}`).join(' · ')}</p>
    {!records.length&&<p>No authorized records were available for comparison.</p>}
    <Baseline records={records}/>
    {anchor&&<Comparison records={records} anchor={anchor.event_on} windowDays={30}/>}
    {records.slice(0,6).map(row=><p key={`${row.source_table}:${row.source_ref}`}>{row.event_on} · {row.label} {row.value??''} {row.unit??''}
      <small>{row.source_table} / {row.source_ref}</small></p>)}
    <button onClick={()=>openClient(clientId,'core-timeline')}>Open full client timeline</button>
  </section>;
}

export function Evidence() {
  const [catalog,setCatalog]=useState('pubmed');
  const [topic,setTopic]=useState('sleep');
  const [result,setResult]=useState(null);
  const {busy,save,status}=useSave();
  return <section>
    <h4>Evidence search</h4>
    <p>Searches use general topics. Keep client identifiers and case details out of research requests. Labels describe source design or status. Published guidelines can document established practice. Trials and preprints can be preliminary. Mechanisms and unsupported claims require separate evidence.</p>
    <form onSubmit={event=>{
      event.preventDefault();setResult(null);
      void save(async()=>{
        const response=await fetch(`/api/core-research?catalog=${catalog}&topic=${topic}`,{headers:await sessionHeader()});
        const body=await response.json().catch(()=>null);
        if(!response.ok) throw new Error(body?.error??'Source unavailable.');
        setResult(body);
      },'Source lookup completed.');
    }}>
      <label>Research source<select aria-label="Research source" value={catalog} onChange={event=>setCatalog(event.target.value)}>
        {Object.entries(catalogs).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
      <label>Research topic<select aria-label="Research topic" value={topic} onChange={event=>setTopic(event.target.value)}>
        {Object.entries(topics).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
      <button disabled={busy}>{busy?'Retrieving source…':'Find published records'}</button>
    </form>
    <Feedback status={status}/>
    {result&&<>
      <p>{result.source} · retrieved {new Date(result.retrievedAt).toLocaleString()}</p>
      {!result.items.length&&<p>The source returned no usable matching records.</p>}
      {result.items.map(item=><article key={item.id}>
        <h5>{item.title}</h5><p>{item.design} · {item.date||'publication date unavailable'}</p>
        {item.summary&&<p>{item.summary}</p>}<p>{item.limitation}</p>
        <a href={item.url} target="_blank" rel="noopener noreferrer">Open source record {item.id}</a>
      </article>)}
      {result.items.length>1&&<p>Compare populations, methods, outcomes and conflicts in the linked records. Conflicting findings require independent verification.</p>}
    </>}
  </section>;
}

export function ConsultantGuidance({clientId}) {
  const state=useRows(()=>db.from('core_client_guidance').select('id,topic,created_at').eq('client_id',clientId)
    .order('created_at',{ascending:false}),`core-guidance:${clientId}`,{revalidate:true});
  return <section>
    <h4>Consultant-approved education</h4>
    {state.rows.map(item=><article key={item.id}><p>{guidance[item.topic]}</p>
      <small>Consultant-approved · {new Date(item.created_at).toLocaleDateString()}</small></article>)}
    <RecordState state={state} empty="No approved guidance shared yet."/>
  </section>;
}
