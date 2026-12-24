import { useEffect, useRef, useState } from 'react';
import { clientSections, clientTools, clientView, sectionForPanel } from './navigation.mjs';
import GoalPicker from '../journey/goal-picker';
import JourneyWorkspace, { CoachJourney } from '../journey/workspace';
import { db, unwrap } from '../supabase';
import Messages from './messages';
import BioWorkspace from '../bio/workspace';
import FuelWorkspace from '../fuel/workspace';
import GuideWorkspace from '../guide/workspace';
import CoreWorkspace from '../core/workspace';
import Photos from './photos';
import WeeklyReview from './weekly-review';
import { Assessments, Feedback, RecordState, Records, useRows, useSave } from './records';

const panels = [
  ['overview', 'Overview'], ['journey', 'Your path'], ['relationship', 'Coaching'], ['profile', 'Profile'], ['intake', 'Intake'],
  ['optimization', 'Optimization'], ['vector', 'VECTOR'], ['protocol', 'PROTOCOL'],
  ['measurements', 'Measurements'], ['photos', 'Private photos'], ['wellness', 'Daily wellness'],
  ['weekly', 'Weekly check-ins'], ['messages', 'Messages'], ['bio', 'BIO'], ['fuel', 'FUEL'], ['guide', 'GUIDE'],
];

function Summary({ clientId, openPanel }) {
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
          {active.rows.map(goal => <p key={goal.id}>{goal.title} · {goal.status}</p>)}
          {active.loading || active.error || active.more || !active.rows.length ? <RecordState state={active} empty="No proposed or active goals." /> : null}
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
      <button onClick={()=>openPanel('messages')}>Open messages</button>
    </section>
  );
}

const tourStops = [
  ['Today','Start here. Check your next action, finish any setup steps, or log a quick update.'],
  ['Plan','Choose your goals together, complete intake, and use the plan to find daily and weekly activities.'],
  ['Ask','Use GUIDE to explore an intake topic or prepare a question for your coach. You choose when to send a message.'],
  ['Progress','See your goals, measurements, and results over time. Photos start private and sharing is optional.'],
  ['Coach','Send your coach an update or question and check for feedback. Account is at the top for privacy and agreements.'],
];

function ClientTour({step,setStep,finish}) {
  const title=useRef(null);
  useEffect(()=>{ if(step>=0) title.current?.focus({preventScroll:true}); },[step]);
  if(step===null) return null;
  const first=step===-1;
  const current=tourStops[step];
  return <section aria-label="App tour">
    <h2 ref={title} tabIndex={-1}>{first?'Take a quick tour':current[0]}</h2>
    {!first && <p>Step {step+1} of {tourStops.length}</p>}
    <p>{first?'See where to start, what to log, and how to work with your coach.':current[1]}</p>
    <div className="actions">
      {step>0 && <button onClick={()=>setStep(step-1)}>Previous step</button>}
      {step===tourStops.length-1 ? <button onClick={finish}>Finish tour</button>
        : <button onClick={()=>setStep(step+1)}>{first?'Start tour':'Next step'}</button>}
      <button className="client-back" onClick={finish}>Skip tour</button>
    </div>
  </section>;
}

export default function IntelligenceWorkspace({ clientId, staffId, sharing, initialPanel = 'overview', openClient, displayName, accountTools }) {
  const [fuelView,setFuelView]=useState(initialPanel.startsWith('fuel-') ? initialPanel.slice(5) : 'daily');
  const [panel, setPanel] = useState(initialPanel.startsWith('core-') ? 'core' : initialPanel === 'bio-reports' ? 'bio' : initialPanel.startsWith('fuel-') ? 'fuel' : initialPanel);
  const staff = Boolean(staffId);
  const heading = useRef(null);
  const moved = useRef(false);
  const [largeText,setLargeText]=useState(false);
  const [tourStep,setTourStep]=useState(null);
  const tourKey=`axiom:client-tour:v1:${clientId}`;
  useEffect(()=>{
    if(staff) return;
    try { setTourStep(window.localStorage.getItem(tourKey)==='done'?null:-1); }
    catch { setTourStep(-1); }
  },[staff,tourKey]);
  function finishTour() {
    setTourStep(null);
    try { window.localStorage.setItem(tourKey,'done'); }
    catch { /* The dismissal remains active for this session. */ }
    heading.current?.focus({preventScroll:true});
  }
  useEffect(()=>{
    if(staff) return;
    try { setLargeText(window.localStorage.getItem('axiom:text-size')==='large'); }
    catch { /* The device may disable local storage. */ }
  },[staff]);
  useEffect(()=>{
    if(staff || !largeText) return;
    document.documentElement.dataset.axiomText='large';
    return ()=>{delete document.documentElement.dataset.axiomText;};
  },[largeText,staff]);
  function chooseTextSize(event) {
    const enabled=event.target.checked;
    setLargeText(enabled);
    try { window.localStorage.setItem('axiom:text-size',enabled?'large':'standard'); }
    catch { /* The preference remains active for this session. */ }
  }
  useEffect(()=>{
    if(staff) return;
    function restore() {
      const query=new URLSearchParams(window.location.search);
      setFuelView(query.get('view')==='fuel' && query.get('tab')==='baseline' ? 'baseline' : 'daily');
      setPanel(clientView(query.get('view')));
    }
    restore();
    window.addEventListener('popstate',restore);
    return ()=>window.removeEventListener('popstate',restore);
  },[staff]);
  useEffect(()=>{
    if(!staff && moved.current) {
      heading.current?.focus({preventScroll:true});
      window.scrollTo(0,0);
    }
  },[panel,fuelView,staff]);
  function openPanel(next, tab='daily') {
    if(!staff && (next!==panel || (next==='fuel' && tab!==fuelView))) {
      const url=new URL(window.location.href);
      if(next==='overview') url.searchParams.delete('view');
      else url.searchParams.set('view',next);
      if(next==='fuel' && tab==='baseline') url.searchParams.set('tab','baseline');
      else url.searchParams.delete('tab');
      url.hash='';
      window.history.pushState(null,'',url);
      moved.current=true;
    }
    if(next==='fuel') setFuelView(tab);
    setPanel(next);
  }
  function openBaseline() { openPanel('fuel','baseline'); }
  const group = sectionForPanel(panel);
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
    <div className={staff ? 'intelligence-workspace' : 'intelligence-workspace client-journey'}>
      {!staff && <div className="client-workspace-bar">
        <span>AXIOM<span className="brand-slash">//</span>ONE</span>
        <button type="button" onClick={()=>openPanel('profile')} aria-current={panel==='profile'?'page':undefined}>Account</button>
      </div>}
      {!staff&&<nav aria-label="Client sections" className="client-primary">
        {clientSections.map(item=><button key={item.key} type="button" aria-pressed={item.key===group.key} aria-current={item.key===group.key?'page':undefined}
          onClick={()=>openPanel(item.panels[0])}>{item.label}</button>)}
      </nav>}
      {staff ? <nav aria-label="Client intelligence" className="intelligence-nav">
        {[...panels.filter(([key])=>key!=='relationship'),['core','CORE']].map(([key,label])=>(
          <button key={key} type="button" aria-pressed={key===panel} onClick={()=>openPanel(key)}>{key==='photos'?'Shared photos':label}</button>))}
      </nav> : <>
        <h1 className="client-visually-hidden" ref={heading} tabIndex={-1}>{clientTools[panel]?.[0] ?? 'Client workspace'}</h1>
        {panel!==group.panels[0] && <button className="client-back" type="button"
          onClick={()=>openPanel(group.panels[0])}>← Back to {group.label}</button>}
        {panel==='vector' && <h2 className="client-page-title">Your progress</h2>}

      </>}
      {!staff && panel==='overview' && <ClientTour step={tourStep} setStep={setTourStep} finish={finishTour}/>}
      {staff && panel === 'overview' && <><CoachJourney clientId={clientId} openPanel={openPanel} /><Summary clientId={clientId} openPanel={openPanel} /></>}
      {staff && panel === 'journey' && <CoachJourney clientId={clientId} openPanel={openPanel} />}
      {!staff && ['overview','journey','relationship'].includes(panel) &&
        <JourneyWorkspace key={panel} {...{clientId,displayName,panel,openPanel,openBaseline}} />}
      {!staff && group.panels.length>1 && (panel===group.panels[0] || panel==='vector') &&
          <nav aria-label="Client intelligence" className="client-tool-list">
            {group.panels.filter(key=>key!==group.panels[0]).map(key=><button key={key} type="button" onClick={()=>openPanel(key)}>
              <strong>{clientTools[key][0]}</strong><span>{clientTools[key][1]}</span><span aria-hidden="true">→</span>
            </button>)}
          </nav>}
      {!staff && panel==='goal-picker' && <GoalPicker clientId={clientId} onSaved={()=>openPanel('overview')} />}
      {panel === 'intake' && <Assessments clientId={clientId} staff={staff} onNext={openPanel} />}
      {panel === 'optimization' && <Assessments key="optimization" clientId={clientId} staff={staff} optimization />}
      {panel === 'messages' && <Messages clientId={clientId} staffId={staffId} sharing={sharing && signedConsent?.granted === true} />}
      {panel === 'bio' && <BioWorkspace clientId={clientId} staffId={staffId} sharing={sharing && signedConsent?.granted === true}
        initialView={initialPanel === 'bio-reports' ? 'reports' : 'overview'} />}
      {panel === 'fuel' && <FuelWorkspace clientId={clientId} staffId={staffId} sharing={sharing && signedConsent?.granted === true}
        key={fuelView} initialView={fuelView} />}
      {panel === 'core' && staff && <CoreWorkspace clientId={clientId} staffId={staffId} openClient={openClient}
        initialView={initialPanel.startsWith('core-') ? initialPanel.slice(5) : 'case'} />}
      {panel === 'guide' && <GuideWorkspace clientId={clientId} staffId={staffId} onOpenIntake={()=>openPanel('intake')} />}
      {panel === 'weekly' && <WeeklyReview clientId={clientId} staffId={staffId} openMessages={()=>openPanel('messages')}/> }
      {panel === 'photos' && <Photos clientId={clientId} staffId={staffId} sharing={sharing && signedConsent?.granted === true} />}
      {!['overview', 'journey', 'goal-picker', 'relationship', 'intake', 'optimization', 'messages', 'photos', 'bio', 'fuel', 'guide', 'core'].includes(panel) &&
        <Records key={panel} kind={panel} clientId={clientId} staff={staff} />}
      {!staff && panel==='profile' && (
        <section>
          <h3>Client intelligence sharing</h3>
          <p>Your assigned consultant can see your client intelligence records and exchange messages with you when both sharing controls are enabled. Photos start private and have their own sharing controls.</p>
          {!sharing && <p>Profile and goals sharing is currently disabled.</p>}
          {scope.error && <RecordState state={scope} />}
          <button disabled={busy || scope.loading || scope.error} onClick={toggleConsent}>
            {signedConsent?.granted ? 'Revoke client intelligence sharing' : 'Allow client intelligence sharing'}
          </button>
          <Feedback status={status} />
        </section>
      )}
      {!staff && panel==='profile' && <>
        <section aria-label="Display settings">
          <h2>Display</h2>
          <button onClick={()=>{setTourStep(0);openPanel('overview');}}>Replay app tour</button>
          <label className="check"><input type="checkbox" checked={largeText} onChange={chooseTextSize}/>Use larger text</label>
        </section>
        {accountTools}
      </>}
    </div>
  );
}

export function ReviewQueue({ staffId, openClient, compact=false }) {
  const state = useRows(() => db.rpc('client_review_priorities'), `review:${staffId}`, { revalidate: true });
  const { busy, save, status } = useSave();

  return (
    <section>
      <h2>Consultant review priorities</h2>
      <p>New side-effect reports appear first, followed by recent check-ins and client messages. This queue tracks activity and is not clinical triage.</p>
      {!compact&&<button onClick={state.refresh}>Refresh priorities</button>}
      <Feedback status={status} />
      {(compact?state.rows.slice(0,3):state.rows).map(row => (
        <article key={row.client_id}>
          <strong>{row.display_name}</strong>
          <p>Latest activity {new Date(row.latest_at).toLocaleString()}</p>
          <div className="actions">
            {row.side_effect_reports > 0 && <button onClick={() => openClient(row.client_id, 'protocol')}>
              View side-effect reports ({row.side_effect_reports})
            </button>}
            {row.checkins > 0 && <button onClick={() => openClient(row.client_id, 'weekly')}>
              View check-ins ({row.checkins})
            </button>}
            {row.messages > 0 && <button onClick={() => openClient(row.client_id, 'messages')}>
              View messages ({row.messages})
            </button>}
            <button onClick={() => openClient(row.client_id)}>Open client dashboard</button>
            {!compact&&<button disabled={busy} onClick={() => {
              const through = new Date(row.latest_at).toLocaleString();
              if (!window.confirm(`Mark all queued activity through ${through} reviewed? Newer activity stays in the queue.`)) return;
              void save(async () => {
                const table = db.from('consultant_reviews');
                const key = { client_id: row.client_id, consultant_id: staffId };
                const previous = unwrap(await table.select('reviewed_through').match(key).maybeSingle());
                if (!previous) {
                  const result = await db.from('consultant_reviews').insert({
                    client_id: row.client_id, reviewed_through: row.latest_at,
                  });
                  if (result.error?.code !== '23505') {
                    unwrap(result);
                    state.refresh();
                    return;
                  }
                }
                // Compare timestamps in Postgres to retain sub-millisecond precision.
                unwrap(await db.from('consultant_reviews').update({ reviewed_through: row.latest_at })
                  .match(key).lt('reviewed_through', row.latest_at));
                state.refresh();
              }, 'Marked reviewed.');
            }}>Mark reviewed</button>}
          </div>
        </article>
      ))}
      <RecordState state={state} empty="No new activity to review." />
    </section>
  );
}
