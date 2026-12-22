'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Enrollments from './enrollments';
import AgreementGate from './agreements';
import BetaFeedback from './beta-feedback';
import BetaAdmin from './beta-admin';
import ClientExport from './client-export';
import SandboxMembership from './sandbox-membership';
import { BioReviewQueue } from './bio/workspace';
import { FuelReviewQueue } from './fuel/workspace';
import { CommandCenter, Evidence } from './core/workspace';
import {RecordState,useRows} from './intelligence/records';
import IntelligenceWorkspace, { ReviewQueue } from './intelligence/workspace';
import { db, invokeEnrollment, productionOrigin, unwrap } from './supabase';

function PasswordForm({ busy, mandatory, save }) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');

  return (
    <form onSubmit={event => {
      event.preventDefault();
      if (save(password, confirmation)) {
        setPassword('');
        setConfirmation('');
      }
    }}>
      <label>New password
        <input type="password" autoComplete="new-password" minLength={12}
          maxLength={mandatory ? 72 : undefined} required value={password}
          onChange={event => setPassword(event.target.value)} />
      </label>
      <label>Confirm password
        <input type="password" autoComplete="new-password" minLength={12}
          maxLength={mandatory ? 72 : undefined} required value={confirmation}
          onChange={event => setConfirmation(event.target.value)} />
      </label>
      <button disabled={busy}>{mandatory ? 'Change temporary password' : 'Save password'}</button>
    </form>
  );
}

function usePortal(mode) {
  const [portal, setPortal] = useState(null);
  const [message, notify] = useState('');
  const [busy, setBusy] = useState(false);
  const operation = useRef(false);
  const revision = useRef(0);

  const reload = useCallback(async () => {
    const current = ++revision.current;
    const commit = next => {
      if (current === revision.current) setPortal(next);
    };

    try {
      const { data: { user }, error } = await db.auth.getUser();
      if (error && error.name !== 'AuthSessionMissingError') throw error;
      if (!user) return commit({});
      const profile = unwrap(await db.from('profiles').select('id,display_name,role,active')
        .eq('id', user.id).maybeSingle());
      if(mode==='coach'&&!['admin','consultant'].includes(profile?.role))return commit({user,wrongPortal:'/client'});
      if(mode==='client'&&profile&&profile.role!=='client')return commit({user,wrongPortal:'/coach'});
      if(user.app_metadata?.axiom_temporary_password===true)return commit({user,mandatory:true});
      if (!profile?.active) return commit({ user, profile });

      if (profile.role === 'client') {
        const [consent, goals] = await Promise.all([
          db.from('sharing_consents').select('granted,version,changed_at').eq('client_id', user.id).maybeSingle(),
          db.from('goals').select('id,title,status'),
        ]);
        return commit({ user, profile, consent: unwrap(consent), goals: unwrap(goals) });
      }

      if (!['admin', 'consultant'].includes(profile.role)) return commit({ user, profile });
      const assurance = unwrap(await db.auth.mfa.getAuthenticatorAssuranceLevel());
      if (assurance?.currentLevel !== 'aal2') return commit({ user, profile });

      const [clients, requests, goals] = await Promise.all([
        db.from('profiles').select('id,display_name').eq('role', 'client'),
        db.from('enrollment_requests')
          .select('id,email,status,created_at,invited_user_id,archived_at,manual_test')
          .order('created_at', { ascending: false }),
        db.from('goals').select('id,client_id,title,status'),
      ]);
      commit({
        user, profile, staff: true,
        clients: unwrap(clients), requests: unwrap(requests), goals: unwrap(goals),
      });
    } catch (error) {
      commit({ unavailable: true });
      throw error;
    }
  }, [mode]);

  function run(action) {
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    notify('');
    void (async () => {
      try {
        await action();
      } catch (error) {
        notify(error.message || 'Request failed.');
      } finally {
        operation.current = false;
        setBusy(false);
      }
    })();
  }

  useEffect(() => {
    void reload().catch(() => notify('Unable to load your secure session.'));
    const { data: { subscription } } = db.auth.onAuthStateChange(event => {
      if (event === 'SIGNED_OUT') {
        revision.current++;
        setPortal({});
        notify('');
      }
    });
    return () => {
      revision.current++;
      subscription.unsubscribe();
    };
  }, [reload]);

  return { portal, message, notify, busy, run, reload };
}

function SignIn({ busy, run, reload, notify, mode }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);

  useEffect(() => setRemember(localStorage.getItem('axiom-remember') === 'yes'), []);

  function rememberDevice(value) {
    setRemember(value);
    localStorage.setItem('axiom-remember', value ? 'yes' : 'no');
  }

  return (
    <section className="portal-sign-in">
      <h1>{mode==='coach'?'Coach sign-in':mode==='client'?'Client sign-in':'Welcome back'}</h1>
      <p>{mode==='coach'?'Assigned client work, reviews, and enrollment. Coach accounts require multi-factor authentication.':'Sign in with the email on your invitation to open your coaching workspace.'}</p>
      <form onSubmit={event => {
        event.preventDefault();
        run(async () => {
          rememberDevice(remember);
          const result = await db.auth.signInWithPassword({ email: email.trim(), password });
          setPassword('');
          unwrap(result);
          await reload();
        });
      }}>
        <label>Email
          <input type="email" autoComplete="username" required value={email}
            onChange={event => setEmail(event.target.value)} />
        </label>
        <label>Password
          <input type="password" autoComplete="current-password" required value={password}
            onChange={event => setPassword(event.target.value)} />
        </label>
        <label className="check">
          <input type="checkbox" checked={remember}
            onChange={event => rememberDevice(event.target.checked)} />
          Remember this device (private devices only)
        </label>
        <button disabled={busy}>Sign in</button>
      </form>
      <p>First login or no password yet?</p>
      <button disabled={busy} onClick={() => run(async () => {
        if (!email.trim()) throw new Error('Enter your email first.');
        rememberDevice(remember);
        unwrap(await db.auth.signInWithOtp({
          email: email.trim(),
          options: { shouldCreateUser: false, emailRedirectTo: process.env.NEXT_PUBLIC_AXIOM_EMAIL_RETURN_URL || productionOrigin },
        }));
        notify('Check your email for a sign-in link.');
      })}>Send email sign-in link</button>
    </section>
  );
}

function StaffMfa({ busy, run, reload }) {
  const [factor, setFactor] = useState(null);
  const [code, setCode] = useState('');

  return (
    <>
      <h2>Multifactor authentication required</h2>
      <button disabled={busy || Boolean(factor)} onClick={() => run(async () => {
        const factors = unwrap(await db.auth.mfa.listFactors());
        const verified = factors.totp.find(item => item.status === 'verified');
        if (verified) {
          setFactor({ id: verified.id });
          return;
        }
        const enrolled = unwrap(await db.auth.mfa.enroll({
          factorType: 'totp', friendlyName: `AXIOM ONE ${Date.now()}`,
        }));
        setFactor({ id: enrolled.id, secret: enrolled.totp.secret });
      })}>Set up or verify authenticator</button>
      {factor && (
        <form onSubmit={event => {
          event.preventDefault();
          run(async () => {
            unwrap(await db.auth.mfa.challengeAndVerify({ factorId: factor.id, code }));
            setFactor(null);
            setCode('');
            await reload();
          });
        }}>
          {factor.secret && <><p>Enter this setup key in your authenticator.</p><code>{factor.secret}</code></>}
          <label>Six-digit code
            <input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}"
              required value={code} onChange={event => setCode(event.target.value)} />
          </label>
          <button disabled={busy}>Verify</button>
        </form>
      )}
    </>
  );
}

const coachSections = {
  overview:'Command Center', clients:'Clients', core:'CORE Intelligence', reviews:'Review Queue',
  messages:'Messages', research:'Research', reports:'Reports', beta:'Beta Management', 'consultant-enrollments':'Enrollment', settings:'Settings',
};

function currentCoachSection() {
  const section=window.location.hash.slice(1);
  return Object.hasOwn(coachSections,section)?section:'overview';
}

function PortfolioSnapshot({staffId}) {
  const state=useRows(()=>db.rpc('core_portfolio'),`coach-overview:${staffId}`,{revalidate:true});
  if(!state.rows.length)return <RecordState state={state} empty="Portfolio totals appear for clients with CORE sharing enabled."/>;
  const totals=state.rows.reduce((total,row)=>({
    labs:total.labs+Number(row.lab_reports??0), goals:total.goals+Number(row.goal_milestones??0),
    tasks:total.tasks+Number(row.pending_actions??0), complete:total.complete+Number(row.nutrition_complete??0),
    inTarget:total.inTarget+Number(row.nutrition_in_target??0),
  }),{labs:0,goals:0,tasks:0,complete:0,inTarget:0});
  return <section>
    <h3>Shared portfolio</h3>
    <p>{totals.labs} lab reports for review · {totals.goals} goal milestones due · {totals.tasks} coaching actions</p>
    <p>{totals.inTarget} of {totals.complete} complete nutrition logs within their approved targets.</p>
    <a href="#core">Open CORE portfolio</a>
  </section>;
}

function JourneyQueue({clients,staffId,openClient}) {
  const state=useRows(()=>db.from('journey_transitions').select('client_id,phase,review_on,id').order('id',{ascending:false}),
    `journey-queue:${staffId}`,{revalidate:true});
  const newest=new Map();
  for(const row of state.rows) if(!newest.has(row.client_id)) newest.set(row.client_id,row);
  return <section className="journey-section">
    <h3>Client journeys</h3>
    <p>Open a client’s journey to review their stage, schedule a review or assign an action.</p>
    <ul className="journey-actions">{clients.map(client=>{
      const journey=newest.get(client.id);
      return <li key={client.id}><h4>{client.display_name}</h4>
        <p className="journey-detail">{journey ? `${journey.phase.charAt(0).toUpperCase()}${journey.phase.slice(1)}${journey.review_on ? ` · Review ${journey.review_on}` : ''}` : 'Open journey for current status'}</p>
        <button onClick={()=>openClient(client.id,'journey')}>Open journey for {client.display_name}</button></li>;
    })}</ul>
    {state.error && <RecordState state={state}/>}
    {state.more && <button onClick={state.loadMore}>Load more journey decisions</button>}
  </section>;
}

function StaffDashboard({ portal, busy, run, reload, notify, savePassword }) {
  const [section,setSection]=useState('overview');
  const [search,setSearch]=useState('');
  const [selectedClient,setSelectedClient]=useState(null);
  const { clients, goals, requests, profile }=portal;
  const selected=clients.find(client=>client.id===selectedClient?.id);
  const dashboardHeading=useRef(null);
  const sectionHeading=useRef(null);

  useEffect(()=>{
    const sync=()=>{setSection(currentCoachSection());setSelectedClient(null);};
    sync();
    window.addEventListener('hashchange',sync);
    return ()=>window.removeEventListener('hashchange',sync);
  },[]);
  useEffect(()=>{ if(selectedClient)dashboardHeading.current?.focus(); },[selectedClient]);
  function openClient(id,panel='overview') { setSelectedClient({id,panel}); }

  return <div className="coach-shell">
    <nav aria-label="Coach navigation" className="coach-nav">
      {Object.entries(coachSections).map(([key,label])=><a key={key} href={'#'+key}
        aria-current={section===key?'location':undefined}
        onClick={()=>requestAnimationFrame(()=>sectionHeading.current?.focus())}>{label}</a>)}
    </nav>
    <div className="coach-content">
      <h2 ref={sectionHeading} tabIndex={-1}>{coachSections[section]}</h2>
      {section==='overview'&&<>
        <div className="metrics">
          <article><small>Authorized clients</small><h3>{clients.length}</h3></article>
          <article><small>Pending requests</small><h3>{requests.filter(request=>request.status==='pending').length}</h3></article>
          <article><small>Shared goals</small><h3>{goals.length}</h3></article>
        </div>
        <JourneyQueue clients={clients} staffId={profile.id} openClient={openClient}/>
        <PortfolioSnapshot staffId={profile.id}/>
        <ReviewQueue staffId={profile.id} openClient={openClient} compact/>
        <div className="actions"><a href="#reviews">Open review queues</a><a href="#clients">Find a client</a></div>
      </>}
      {selected&&<section>
        <h3 ref={dashboardHeading} tabIndex={-1}>{selected.display_name} · Client dashboard</h3>
        <button onClick={()=>{setSelectedClient(null);sectionHeading.current?.focus();}}>Close client dashboard</button>
        <IntelligenceWorkspace key={selected.id+':'+selectedClient.panel} clientId={selected.id} staffId={profile.id}
          initialPanel={selectedClient.panel} openClient={openClient}/>
      </section>}
      {['clients','messages','reports'].includes(section)&&<>
        <label>Search clients<input value={search} placeholder="Client name" onChange={event=>setSearch(event.target.value)}/></label>
        {clients.filter(client=>client.display_name.toLowerCase().includes(search.toLowerCase())).map(client=>
          <article key={client.id}>
            <strong>{client.display_name}</strong>
            <div className="actions">
              {section==='clients'&&<button onClick={()=>openClient(client.id)}>Open client dashboard</button>}
              {section!=='reports'&&<button onClick={()=>openClient(client.id,'messages')}>Open messages for {client.display_name}</button>}
              {section==='reports'&&<button onClick={()=>openClient(client.id,'core-case')}>Prepare report for {client.display_name}</button>}
            </div>
          </article>)}
        {!clients.length&&<p>No assigned clients with active consent.</p>}
      </>}
      {section==='reviews'&&<>
        <ReviewQueue staffId={profile.id} openClient={openClient}/>
        <BioReviewQueue staffId={profile.id} openClient={openClient}/>
        <FuelReviewQueue staffId={profile.id} openClient={openClient}/>
      </>}
      {section==='core'&&<CommandCenter staffId={profile.id} openClient={openClient} requests={requests}/>}
      {section==='research'&&<Evidence/>}
      {section==='consultant-enrollments'&&<Enrollments requests={requests} role={profile.role} {...{busy,run,reload,notify}}/>}
      {section==='beta'&&<>
        {process.env.NEXT_PUBLIC_AXIOM_BILLING_SANDBOX==='true'&&profile.role==='admin'&&<SandboxMembership admin/>}
        <BetaAdmin admin={profile.role==='admin'} {...{busy,run}}/>
      </>}
      {section==='settings'&&<section><h3>Account security</h3><PasswordForm {...{busy}} save={savePassword}/></section>}
    </div>
  </div>;
}

function Activation({ busy, run, reload }) {
  const [name, setName] = useState('');
  return (
    <section>
      <h1>Activate client account</h1>
      <p>Choose the name you want to see in your workspace. Next, a short intake helps you prepare for your first coach review. Sharing starts disabled. You can manage it from Coach → Profile.</p>
      <form onSubmit={event => {
        event.preventDefault();
        run(async () => {
          unwrap(await db.rpc('activate_client', { display: name.trim() }));
          await reload();
        });
      }}>
        <label>Display name
          <input required maxLength={100} value={name} onChange={event => setName(event.target.value)} />
        </label>
        <button disabled={busy}>Activate account</button>
      </form>
    </section>
  );
}

export default function Portal({mode='home'}) {
  const { portal, message, busy, run, reload, notify } = usePortal(mode);
  const { user, profile, consent, goals, mandatory, staff, unavailable, wrongPortal } = portal ?? {};

  function savePassword(password, confirmation) {
    if (password.length < 12 || password !== confirmation) {
      notify('Use at least 12 characters and matching passwords.');
      return false;
    }
    run(async () => {
      if (mandatory) {
        if (new TextEncoder().encode(password).length > 72) {
          throw new Error('Choose a password no longer than 72 bytes.');
        }
        const data = await invokeEnrollment('axiom-test-account', { action: 'change', password },
          'Unable to change your temporary password.');
        if (data?.status !== 'changed') throw new Error('Password change could not be confirmed.');
        unwrap(await db.auth.signOut({ scope: 'local' }));
        localStorage.removeItem('axiom-remember');
        notify('Password changed. Sign in with your new password to activate your account.');
        return;
      }
      unwrap(await db.auth.updateUser({ password }));
      notify('Password saved. You can now use password sign-in.');
    });
    return true;
  }

  function changeConsent() {
    run(async () => {
      const result = unwrap(await db.from('sharing_consents').update({ granted: !consent.granted })
        .eq('client_id', user.id).select('granted').single());
      await reload();
      notify(result.granted ? 'Sharing enabled.' : 'Sharing revoked.');
    });
  }

  function signOut() {
    run(async () => {
      unwrap(await db.auth.signOut());
      localStorage.removeItem('axiom-remember');
    });
  }

  const clientWorkspace = !!(user && profile?.active && profile.role==='client' && !wrongPortal && !mandatory);
  return (
    <main className={'portal portal-'+mode+(clientWorkspace?' portal-member':'')}>
      {!clientWorkspace && <header className="portal-header"><div>AXIOM<span>//</span>ONE <small>PRIVATE BETA CANDIDATE · v0.12.0</small></div>
        <nav aria-label="Portal links"><a href="/coach" aria-current={mode==='coach'?'page':undefined}>Coach portal</a>
          <a href="/client" aria-current={mode==='client'?'page':undefined}>Client portal</a></nav>
      </header>}
      {message && <p role="status">{message}</p>}
      {!portal && <p>Loading secure session…</p>}
      {unavailable && (
        <>
          <button disabled={busy} onClick={() => run(reload)}>Reload secure session</button>{' '}
          <button disabled={busy} onClick={signOut}>Sign out</button>
        </>
      )}
      {portal && !user && !unavailable && <SignIn {...{ busy, run, reload, notify, mode }} />}
      {user && (
        <div key={user.id}>
          {!clientWorkspace && <button disabled={busy} onClick={signOut}>Sign out</button>}
          {wrongPortal ? (
            <section><h1>Open your portal</h1><p>This account belongs in the {wrongPortal==='/client'?'client':'coach'} portal.</p>
              <a href={wrongPortal}>Continue to your portal</a></section>
          ) : mandatory ? (
            <section>
              <h1>Change your temporary password</h1>
              <p>Set a new password before activating your test account.</p>
              <PasswordForm key="mandatory" mandatory busy={busy} save={savePassword} />
            </section>
          ) : !profile ? (
            <AgreementGate activation {...{busy,run}}>
              <Activation {...{ busy, run, reload }} />
            </AgreementGate>
          ) : !profile.active ? (
            <p>Account inactive.</p>
          ) : profile.role === 'client' ? (
            <AgreementGate {...{busy,run}} profileTools={<><BetaFeedback {...{busy,run}}/><button disabled={busy} onClick={signOut}>Sign out</button></>}>
              {settings => <IntelligenceWorkspace clientId={user.id} displayName={profile.display_name} sharing={consent?.granted === true}
                accountTools={<>
                  <section>
                    <h2>Sharing consent</h2>
                    <p>Sharing lets your assigned coach see your profile and shared goals. Use fictional records during testing.</p>
                    {consent && <><p>Sharing {consent.granted?'enabled':'disabled'}</p>
                      <button disabled={busy} onClick={changeConsent}>{consent.granted?'Revoke sharing':'Allow sharing'}</button></>}
                  </section>
                  {settings}
                  {process.env.NEXT_PUBLIC_AXIOM_BILLING_SANDBOX==='true'&&<SandboxMembership/>}
                  <ClientExport clientId={user.id} {...{busy,run}}/>
                  <section>
                    <h2>Account security</h2>
                    <PasswordForm key="account" busy={busy} save={savePassword} />
                  </section>
                  <details className="client-legacy-goals"><summary>Earlier shared goals</summary>
                    {goals.length ? goals.map(goal=><p key={goal.id}>{goal.title} · {goal.status}</p>) : <p>No earlier shared goals.</p>}
                  </details>
                  <p>Coaching is educational and nonmedical. Contact emergency services if you need immediate help.</p>
                </>}/>}
            </AgreementGate>
          ) : (
            <section>
              <h1>Welcome, {profile.display_name}</h1>
              {staff ? <StaffDashboard {...{ portal, busy, run, reload, notify, savePassword }} /> : <StaffMfa {...{ busy, run, reload }} />}
            </section>
          )}
        </div>
      )}
    </main>
  );
}
