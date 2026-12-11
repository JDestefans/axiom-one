'use client';

import { useEffect, useState } from 'react';
import { acceptanceRequest, agreementDownload, pendingAgreements } from '../shared/agreements.mjs';
import { db, unwrap } from './supabase';
import { downloadText } from './download';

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

export default function AgreementGate({children, activation=false, run, busy}) {
  const [rows,setRows] = useState(null);
  const [error,setError] = useState(false);
  const [attempt,retry] = useState(0);
  useEffect(() => {
    let live=true;
    setError(false);
    db.rpc('agreement_catalog').then(result => {
      if (!live) return;
      if (result.error) setError(true);
      else setRows(result.data ?? []);
    }, () => { if (live) setError(true); });
    return () => { live=false; };
  }, [attempt]);
  if (error) return <section><p role="alert">Unable to verify your agreements.</p><button onClick={()=>retry(attempt+1)}>Retry agreement check</button></section>;
  if (!rows) return <p role="status">Checking agreements…</p>;
  const pending = pendingAgreements(rows);
  function save(row, affirmed) {
    run(async () => {
      unwrap(await db.rpc('accept_client_agreement',acceptanceRequest(row,affirmed)));
      setRows(unwrap(await db.rpc('agreement_catalog')) ?? []);
    });
  }
  return <>
    {!!pending.length && <section aria-label="Required agreements">
      <h2>Review required agreements</h2>
      {pending.map(row => <Agreement key={row.id} {...{row,save,busy}}/>)}
    </section>}
    {!pending.length && children}
    {!activation && <section aria-label="Profile settings">
      <h2>Profile settings</h2>
      <h3>Agreements and downloads</h3>
      {rows.filter(row => row.accepted_at || (!row.mandatory && row.is_current)).map(row => <Agreement key={row.id} {...{row,save,busy}}/>)}
      {!rows.some(row=>row.accepted_at) && <p>No accepted agreements on file.</p>}
    </section>}
  </>;
}
