'use client';

import { useEffect, useState } from 'react';
import { acceptanceRequest, agreementDownload, pendingAgreements } from '../shared/agreements.mjs';
import { db, unwrap } from './supabase';
import { downloadText } from './download';
import { accountClasses,betaAdmissionRequired } from '../shared/beta.mjs';

function download(row) {
  const {filename, text} = agreementDownload(row);
  downloadText(filename,text);
}

function Agreement({row, save, busy}) {
  const [affirmed,setAffirmed] = useState(false);
  return <details>
    <summary>{row.title} · v{row.revision}{row.mandatory?' · Required':' · Optional'}</summary>
    <p>{row.summary}</p>
    <p>Effective {new Date(row.effective_at).toLocaleDateString()}</p>
    <div className="agreement-text">{row.content}</div>
    {row.accepted_at ? (
      <>
        <p>Accepted {new Date(row.accepted_at).toLocaleString()}</p>
        <button type="button" onClick={() => download(row)}>Download accepted agreement</button>
      </>
    ) : <>
      <label className="check">
        <input type="checkbox" checked={affirmed}
          onChange={event => setAffirmed(event.target.checked)}/>
        I have read and voluntarily accept this version.
      </label>
      <button type="button" disabled={!affirmed || busy} onClick={() => save(row,affirmed)}>Accept this agreement</button>
    </>}
  </details>;
}

export default function AgreementGate({children, profileTools, activation=false, run, busy}) {
  const [rows,setRows] = useState(null);
  const [entry,setEntry] = useState(null);
  const [adultAffirmed,setAdultAffirmed] = useState(false);
  const [error,setError] = useState(false);
  const [attempt,retry] = useState(0);
  useEffect(() => {
    let live=true;
    setError(false);
    Promise.all([db.rpc('agreement_catalog'),db.rpc('beta_entry_status')]).then(([catalog,status])=>{
      if(!live)return;
      if(catalog.error||status.error||!status.data)setError(true);
      else {setRows(catalog.data??[]);setEntry(status.data);}
    },()=>{if(live)setError(true);});
    return () => { live=false; };
  }, [attempt]);
  if (error) return <section><p role="alert">Unable to verify your agreements.</p><button onClick={()=>retry(attempt+1)}>Retry agreement check</button></section>;
  if (!rows) return <p role="status">Checking agreements…</p>;
  const pending = pendingAgreements(rows);
  function save(row, affirmed) {
    run(async () => {
      unwrap(await db.rpc('accept_client_agreement',acceptanceRequest(row,affirmed)));
      setRows(unwrap(await db.rpc('agreement_catalog')) ?? []);
      setEntry(unwrap(await db.rpc('beta_entry_status')));
    });
  }
  const betaBlocked=betaAdmissionRequired(entry);
  const settings = !activation && <>
    <section id="profile-settings" aria-label="Profile settings">
      <h2>Profile settings</h2>
      {entry&&<p>Account classification · {accountClasses[entry.classification]}</p>}
      <h3>Agreements and downloads</h3>
      {rows.filter(row => row.accepted_at || (!row.mandatory && row.is_current)).map(row => <Agreement key={row.id} {...{row,save,busy}}/>)}
      {!rows.some(row=>row.accepted_at) && <p>No accepted agreements on file.</p>}
    </section>
    {profileTools}
  </>;
  const renderWorkspace = typeof children === 'function';
  return <>
    {(pending.length>0 || betaBlocked) && <section aria-label="Getting started">
      <h2>Getting started</h2>
      <p>Finish the account requirements below to unlock your intake.</p>
      <ol>
        {entry?.classification==='private_beta' && !entry.adult_confirmed && <li>Confirm your eligibility.</li>}
        {pending.length>0 && <li>Review and accept the required agreements.</li>}
        <li>Complete intake after your account opens.</li>
      </ol>
    </section>}
    {entry?.classification==='private_beta'&&betaBlocked&&<section aria-label="Private beta eligibility">
      <h2>Private beta enrollment</h2>
      <p>Participation is voluntary and complimentary.</p>
      {!entry.release_enabled&&<p>Private beta access is pending release approval.</p>}
      {!entry.adult_confirmed&&<>
        <label className="check"><input type="checkbox" checked={adultAffirmed}
          onChange={event=>setAdultAffirmed(event.target.checked)}/> I confirm that I am at least 18 years old and legally an adult where I live.</label>
        <button disabled={!adultAffirmed||busy} onClick={()=>run(async()=>{
          unwrap(await db.rpc('beta_confirm_adult',{affirmed:true}));
          setEntry(unwrap(await db.rpc('beta_entry_status')));
        })}>Confirm adult eligibility</button>
      </>}
      {entry.release_enabled&&entry.adult_confirmed&&!pending.length&&<p>Required beta documents are awaiting verification.</p>}
    </section>}
    {!!pending.length && <section aria-label="Required agreements">
      <h2>Review required agreements</h2>
      {pending.map(row => <Agreement key={row.id} {...{row,save,busy}}/>)}
    </section>}
    {!pending.length && !betaBlocked && (renderWorkspace ? children(settings) : children)}
    {(!renderWorkspace || pending.length > 0 || betaBlocked) && settings}
  </>;
}
