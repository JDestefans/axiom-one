import { useState } from 'react';
import { db, unwrap } from '../supabase';
import { Feedback, RecordState, useRows, useSave } from '../intelligence/records';
import Capture, { downloadOriginal } from './capture';
import History, { Monitoring } from './history';

export default function BioWorkspace({ clientId, staffId, sharing, initialView = 'overview' }) {
  const scope = useRows(() => db.from('bio_consents').select('granted').eq('client_id', clientId),
    `bio-consent:${clientId}`, { revalidate: Boolean(staffId) });
  const consent = scope.rows[0];
  const { busy, save, status } = useSave();

  function toggle() {
    const granted = consent?.granted !== true;
    void save(async () => {
      const table = db.from('bio_consents');
      if (consent) unwrap(await table.update({ granted }).eq('client_id', clientId).select('granted').single());
      else unwrap(await table.insert({ client_id: clientId, granted }));
      scope.refresh();
    }, granted ? 'Biological data sharing allowed.' : 'Biological data sharing revoked.');
  }

  return (
    <section>
      <h3>AXIOM//BIO</h3>
      {!staffId && (
        <>
          <p>Use synthetic data only. Biological records and reports require a separate opt-in in addition to profile and client intelligence sharing.</p>
          {!sharing && <p>Profile and client intelligence sharing must also be enabled for the consultant to see BIO records.</p>}
          <button disabled={busy || scope.loading || scope.error} onClick={toggle}>
            {consent?.granted ? 'Revoke biological data sharing' : 'Allow biological data sharing'}
          </button>
          <Feedback status={status} />
        </>
      )}
      {scope.error && <RecordState state={scope} />}
      {staffId && !scope.error && !consent?.granted && <p>{scope.loading ? 'Checking biological data access…' : 'The client has not shared their biological data.'}</p>}
      {(!staffId || consent?.granted) && <BioRecords clientId={clientId} staffId={staffId} initialView={initialView} />}
    </section>
  );
}

function BioRecords({ clientId, staffId, initialView }) {
  const [view, setView] = useState(initialView);
  const [selected, setSelected] = useState('');
  const [revision, setRevision] = useState(0);
  const [trackedOnly, setTrackedOnly] = useState(false);
  const registry = useRows(() => db.from('bio_registry').select('code,name,domain,canonical_unit,aliases').order('domain').order('name'),
    'bio-registry');
  const conversions = useRows(() => db.from('bio_unit_conversions').select('biomarker_code,input_unit,factor').order('biomarker_code'),
    'bio-conversions');
  const reports = useRows(() => db.from('bio_reports').select('id,client_id,laboratory,file_name,media_type,created_at')
    .eq('client_id', clientId).order('created_at', { ascending: false }), `bio-reports:${clientId}`);
  const preferences = useRows(() => db.from('bio_monitoring').select('biomarker_code,tracked,baseline,baseline_on')
    .eq('client_id', clientId).order('biomarker_code'), `bio-monitoring:${clientId}`, { keepPrevious: true });
  const recent = useRows(() => db.from('bio_observations').select('id,biomarker_code,canonical_value,canonical_unit,observed_at,reference_low,reference_high')
    .eq('client_id', clientId).order('observed_at', { ascending: false }), `bio-overview:${clientId}:${revision}`);
  const tracked = preferences.rows.filter(item => item.tracked);
  const visible = trackedOnly ? registry.rows.filter(item => tracked.some(pref => pref.biomarker_code === item.code)) : registry.rows;
  const marker = visible.find(item => item.code === selected) ?? visible[0];
  const reload = () => {
    setRevision(count => count + 1);
    reports.refresh();
    preferences.refresh();
  };

  return (
    <>
      <nav className="intelligence-nav" aria-label="Biological intelligence">
        {[['overview','BIO dashboard'],['history','Biomarkers'],['capture','Add or import results'],['reports','Laboratory reports'],['monitoring','Monitoring']].map(([key, label]) => (
          <button type="button" key={key} aria-pressed={view === key} onClick={() => setView(key)}>{label}</button>
        ))}
      </nav>
      {(view === 'history' || view === 'monitoring') && (
        <>
          <label className="check"><input type="checkbox" checked={trackedOnly} onChange={event => setTrackedOnly(event.target.checked)} /> Show tracked biomarkers only</label>
          {marker && <label>Biomarker
            <select aria-label="Biomarker" value={marker.code} onChange={event => setSelected(event.target.value)}>
              {[...new Set(visible.map(item => item.domain))].map(domain => (
                <optgroup key={domain} label={domain}>
                  {visible.filter(item => item.domain === domain).map(item => <option key={item.code} value={item.code}>{item.name}</option>)}
                </optgroup>
              ))}
            </select>
          </label>}
          {trackedOnly && !marker && !preferences.loading && <p>No tracked biomarkers are visible. Turn off the filter to choose a biomarker.</p>}
          {preferences.error && <RecordState state={preferences} />}
          {preferences.more && <button onClick={preferences.loadMore}>Load more preferences</button>}
        </>
      )}
      {(registry.error || registry.loading || registry.more) && <RecordState state={registry} />}
      {(conversions.error || conversions.more) && <RecordState state={conversions} />}
      {view === 'overview' && (
        <section>
          <h4>Biological intelligence dashboard</h4>
          <p>{tracked.length} tracked biomarkers · {recent.rows.length} recent confirmed results loaded</p>
          {recent.rows.slice(0, 6).map(result => (
            <article key={result.id}>
              <strong>{registry.rows.find(item => item.code === result.biomarker_code)?.name ?? result.biomarker_code}</strong>
              <p>{result.observed_at.slice(0, 10)} · {result.canonical_value} {result.canonical_unit}</p>
              <p>{result.reference_low === null && result.reference_high === null ? 'Lab reference limits missing' : 'Lab reference limits recorded'}</p>
              <button onClick={() => { setTrackedOnly(false); setSelected(result.biomarker_code); setView('history'); }}>Open biomarker history</button>
            </article>
          ))}
          {(recent.loading || recent.error || !recent.rows.length) && <RecordState state={recent} empty="No confirmed results yet." />}
        </section>
      )}
      {view === 'history' && marker && <History key={marker.code} clientId={clientId} marker={marker} refreshKey={revision}
        monitoring={preferences.rows.find(item => item.biomarker_code === marker.code)} />}
      {view === 'capture' && (
        <>
          {!registry.loading && !registry.error && !conversions.loading && !conversions.error &&
            <Capture clientId={clientId} registry={registry.rows} conversions={conversions.rows} reportList={reports} onSaved={reload} marker={marker} />}
          {reports.more && <button onClick={reports.loadMore}>Load more reports for selection</button>}
        </>
      )}
      {view === 'reports' && <ReportList reports={reports} />}
      {view === 'monitoring' && marker && !preferences.loading && !preferences.error &&
        <Monitoring key={marker.code} clientId={clientId} marker={marker} staff={Boolean(staffId)} reload={reload}
          current={preferences.rows.find(item => item.biomarker_code === marker.code)} />}
    </>
  );
}

function ReportList({ reports }) {
  const [selected, setSelected] = useState(null);
  const { busy, save, status } = useSave();
  return (
    <section>
      <h4>Laboratory reports</h4>
      <Feedback status={status} />
      {reports.rows.map(report => (
        <article key={report.id}>
          <strong>{report.file_name}</strong>
          <p>{report.laboratory} · added {new Date(report.created_at).toLocaleDateString()}</p>
          <div className="actions">
            <button disabled={busy} onClick={() => void save(() => downloadOriginal(report), 'Original downloaded.')}>Download original</button>
            <button aria-expanded={selected === report.id} onClick={() => setSelected(selected === report.id ? null : report.id)}>
              {selected === report.id ? 'Hide confirmed results' : 'View confirmed results'}
            </button>
          </div>
          {selected === report.id && <ReportResults key={report.id} report={report} />}
        </article>
      ))}
      <RecordState state={reports} empty="No preserved original reports." />
    </section>
  );
}

function ReportResults({ report }) {
  const results = useRows(() => db.from('bio_observations').select('id,raw_name,raw_value,raw_unit,observed_at,canonical_value,canonical_unit')
    .eq('client_id', report.client_id).eq('report_id', report.id).order('observed_at', { ascending: false }),
  `bio-report-results:${report.id}`);
  return (
    <div>
      <ul>{results.rows.map(result => <li key={result.id}>
        {result.observed_at.slice(0, 10)} · {result.raw_name} · {result.raw_value} {result.raw_unit}
        {' '}({result.canonical_value} {result.canonical_unit} normalized)
      </li>)}</ul>
      <RecordState state={results} empty="This report has no confirmed results." />
    </div>
  );
}

export function BioReviewQueue({ staffId, openClient }) {
  const queue = useRows(() => db.rpc('bio_review_queue'), `bio-queue:${staffId}`, { revalidate: true });
  const { busy, save, status } = useSave();
  function complete(report) {
    if (!window.confirm('Mark the currently queued results for this report reviewed?')) return;
    void save(async () => {
      const table = db.from('bio_report_reviews');
      const key = { report_id: report.report_id, consultant_id: staffId };
      const previous = unwrap(await table.select('reviewed_through').match(key).maybeSingle());
      if (!previous) {
        const result = await db.from('bio_report_reviews').insert({ report_id: report.report_id, reviewed_through: report.last_confirmed_at });
        if (result.error?.code !== '23505') {
          unwrap(result);
          queue.refresh();
          return;
        }
      }
      unwrap(await db.from('bio_report_reviews').update({ reviewed_through: report.last_confirmed_at })
        .match(key).lt('reviewed_through', report.last_confirmed_at));
      queue.refresh();
    }, 'Report results marked reviewed.');
  }
  return (
    <section>
      <h2>BIO report review</h2>
      <p>Newly confirmed results grouped by laboratory report.</p>
      <button onClick={queue.refresh}>Refresh BIO review queue</button>
      <Feedback status={status} />
      {queue.rows.map(report => <article key={report.report_id}>
        <strong>{report.display_name} · {report.laboratory}</strong>
        <p>{report.confirmed_count} confirmed results · latest {new Date(report.last_confirmed_at).toLocaleString()}</p>
        <div className="actions">
          <button onClick={() => openClient(report.client_id, 'bio-reports')}>Open BIO reports</button>
          <button disabled={busy} onClick={() => complete(report)}>Mark report reviewed</button>
        </div>
      </article>)}
      <RecordState state={queue} empty="No biological reports awaiting review." />
    </section>
  );
}
