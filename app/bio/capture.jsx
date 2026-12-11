import { useState } from 'react';
import { db, unwrap } from '../supabase';
import { Feedback, useSave } from '../intelligence/records';
import { localDate } from '../intelligence/model.mjs';
import { extractCandidates, MAX_ORIGINAL_BYTES, parseLabCSV, reviewResult } from './model.mjs';

const originalTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'text/csv'];
const emptyRow = name => ({
  raw_name: name ?? '', raw_value: '', raw_unit: '', date: localDate(), reference_low: '', reference_high: '',
});
export const bucketName = 'bio-reports-private';

export async function downloadOriginal(report) {
  const file = unwrap(await db.storage.from(bucketName).download(`${report.client_id}/${report.id}`));
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = report.file_name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function mediaType(file, bytes) {
  const head = new Uint8Array(bytes.slice(0, 12));
  const text = new TextDecoder().decode(head);
  if (text.startsWith('%PDF-')) return 'application/pdf';
  if (head[0] === 255 && head[1] === 216 && head[2] === 255) return 'image/jpeg';
  if (head[0] === 137 && text.slice(1, 4) === 'PNG') return 'image/png';
  if (text.startsWith('RIFF') && text.slice(8, 12) === 'WEBP') return 'image/webp';
  if (/\.csv$/i.test(file.name)) return 'text/csv';
  throw new Error('Choose a recognizable PDF, JPEG, PNG, WebP, or CSV file.');
}

export default function Capture({ clientId, registry, conversions, reportList, onSaved, marker }) {
  const [rows, setRows] = useState([emptyRow(marker?.code)]);
  const [selectedReport, setSelectedReport] = useState(null);
  const [laboratory, setLaboratory] = useState('');
  const [notes, setNotes] = useState('');
  const [source, setSource] = useState('manual');
  const [importInfo, setImportInfo] = useState('');
  const [preview, setPreview] = useState(null);
  const upload = useSave();
  const confirmation = useSave();

  function updateRow(index, field, value) {
    setRows(previous => previous.map((row, i) => i === index ? { ...row, [field]: value } : row));
  }

  async function preserve(file, lab) {
    const bytes = await file.arrayBuffer();
    const type = mediaType(file, bytes);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    const table = db.from('bio_reports');
    const fields = 'id,client_id,laboratory,file_name,media_type';
    let report = unwrap(await table.select(fields).eq('client_id', clientId).eq('sha256', hash).maybeSingle());
    if (!report) {
      report = unwrap(await db.from('bio_reports').insert({
        client_id: clientId, file_name: file.name, laboratory: lab, media_type: type,
        file_bytes: file.size, sha256: hash,
      }).select(fields).single());
    }
    const path = `${clientId}/${report.id}`;
    const storage = db.storage.from(bucketName);
    const result = await storage.upload(path, file, { contentType: type, upsert: false, cacheControl: '0' });
    if (result.error && !unwrap(await storage.exists(path))) throw result.error;
    return { report, bytes, type };
  }

  function uploadOriginal(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get('file');
    const lab = String(data.get('lab')).trim();
    const date = String(data.get('collected_on'));
    void upload.save(async () => {
      if (!(file instanceof File) || !file.size || file.size > MAX_ORIGINAL_BYTES || !lab) {
        throw new Error('Choose a file up to 10 MB and enter the laboratory.');
      }
      setImportInfo('');
      const { report, bytes, type } = await preserve(file, lab);
      setSelectedReport(report);
      setSource('report_transcription');
      setRows([{ ...emptyRow(marker?.code), date }]);
      reportList.refresh();
      if (type === 'text/csv') {
        try {
          setRows(parseLabCSV(new TextDecoder().decode(bytes)));
          setSource('csv');
        } catch (error) {
          setImportInfo(`Original preserved. ${error.message}`);
        }
      } else if (type === 'application/pdf') {
        try {
          const { pdfLines } = await import('./pdf');
          const { lines, truncated } = await pdfLines(bytes);
          const candidates = extractCandidates(lines, registry, conversions, date);
          if (candidates.length) {
            setRows(candidates);
            setSource('pdf_text');
            setImportInfo(truncated ? 'Candidates found in the first 20 pages. Check the remaining pages manually.' :
              'Check all candidates and add any missing values from the original.');
          } else setImportInfo('No structured values were detected. Transcribe results from the original.');
        } catch {
          setImportInfo('Text extraction was unavailable. The original is preserved for transcription.');
        }
      } else setImportInfo('Image preserved. Enter the results from the original.');
      form.reset();
    }, 'Original report preserved.');
  }

  function prepare(event) {
    event.preventDefault();
    void confirmation.save(async () => {
      const seen = new Set();
      const results = rows.map((row, index) => {
        try {
          const item = reviewResult(row, registry, conversions);
          if (!selectedReport && !laboratory.trim() && (item.reference_low !== null || item.reference_high !== null)) {
            throw new Error('Enter the laboratory for its reference interval.');
          }
          const key = `${item.marker.code}:${item.observed_at}:${item.normalized}`;
          if (seen.has(key)) throw new Error('Duplicate result in this draft.');
          seen.add(key);
          return item;
        } catch (error) {
          throw new Error(`Row ${index + 1}. ${error.message}`);
        }
      });
      setPreview(results);
    }, 'Review the draft against the original before confirming.');
  }

  function confirm() {
    void confirmation.save(async () => {
      const values = preview.map(({ marker: ignored, normalized, ...value }) => ({
        ...value, client_id: clientId, source, report_id: selectedReport?.id ?? null,
        laboratory: selectedReport?.laboratory ?? (laboratory.trim() || null), notes: notes.trim() || null,
      }));
      const result = await db.from('bio_observations').insert(values);
      if (result.error?.code === '23505') {
        throw new Error('At least one matching result already exists. No results were added. Remove duplicates and resubmit.');
      }
      if (result.error?.code === '23514') throw new Error(result.error.message);
      unwrap(result);
      setPreview(null);
      setRows([emptyRow(marker?.code)]);
      onSaved();
    }, 'Confirmed results saved.');
  }

  return (
    <>
      <section>
        <h4>Preserve and import a report</h4>
        <p>Files stay private. Use synthetic documents only. For CSV use name, value, unit and collected_on (YYYY-MM-DD). Optional columns are reference_low and reference_high.</p>
        <form onSubmit={uploadOriginal}>
          <label>Original file<input name="file" type="file" required accept={originalTypes.join(',') + ',.csv'} /></label>
          <label>Report laboratory<input name="lab" required maxLength={160} /></label>
          <label>Default specimen date<input name="collected_on" type="date" required defaultValue={localDate()} max={localDate()} /></label>
          <button disabled={upload.busy || confirmation.busy || !!preview}>Preserve original and prepare draft</button>
        </form>
        <Feedback status={upload.status} />
        {importInfo && <p role="status">{importInfo}</p>}
      </section>
      <section>
        <h4>{preview ? 'Confirm biomarker results' : 'Enter biomarker results'}</h4>
        {!preview ? (
          <form onSubmit={prepare}>
            <label>Original report
              <select aria-label="Original report" value={selectedReport?.id ?? ''} onChange={event => {
                const report = reportList.rows.find(item => item.id === event.target.value);
                setSelectedReport(report ?? null);
                setSource(report ? 'report_transcription' : 'manual');
                setRows([emptyRow(marker?.code)]);
              }}>
                <option value="">Manual entry without a report</option>
                {reportList.rows.map(report => <option key={report.id} value={report.id}>{report.file_name}</option>)}
              </select>
            </label>
            {selectedReport ? <p>Laboratory · {selectedReport.laboratory}</p> :
              <label>Laboratory for manual entries<input maxLength={160} value={laboratory} onChange={e => setLaboratory(e.target.value)} /></label>}
            <datalist id="bio-marker-names">{registry.map(item => <option key={item.code} value={item.name} />)}</datalist>
            {rows.map((row, index) => (
              <fieldset key={index}>
                <legend>Result {index + 1}</legend>
                <div className="intelligence-grid">
                  <label>Biomarker name<input list="bio-marker-names" value={row.raw_name} required maxLength={160} onChange={e => updateRow(index, 'raw_name', e.target.value)} /></label>
                  <label>Reported value<input inputMode="decimal" required value={row.raw_value} onChange={e => updateRow(index, 'raw_value', e.target.value)} /></label>
                  <label>Reported unit<input required value={row.raw_unit} maxLength={40} onChange={e => updateRow(index, 'raw_unit', e.target.value)} /></label>
                  <label>Collection date<input type="date" max={localDate()} required value={row.date} onChange={e => updateRow(index, 'date', e.target.value)} /></label>
                  <label>Lab reference low<input inputMode="decimal" value={row.reference_low} onChange={e => updateRow(index, 'reference_low', e.target.value)} /></label>
                  <label>Lab reference high<input inputMode="decimal" value={row.reference_high} onChange={e => updateRow(index, 'reference_high', e.target.value)} /></label>
                </div>
                {rows.length > 1 && <button type="button" onClick={() => setRows(items => items.filter((_, i) => i !== index))}>Remove result {index + 1}</button>}
              </fieldset>
            ))}
            <label>Observations or nutrition context<textarea value={notes} maxLength={1000} onChange={e => setNotes(e.target.value)} /></label>
            <div className="actions">
              <button type="button" disabled={rows.length >= 100 || upload.busy} onClick={() => setRows(items => [...items, emptyRow(marker?.code)])}>Add result</button>
              <button disabled={confirmation.busy || upload.busy}>Review draft</button>
            </div>
          </form>
        ) : (
          <>
            <p>Check values, units, dates and reference limits. Only confirmed results appear in history.</p>
            {preview.map((item, index) => <article key={index}>
              <strong>{item.marker.name}</strong>
              <p>{item.observed_at.slice(0, 10)} · {item.raw_value} {item.raw_unit} → {item.normalized} {item.marker.canonical_unit}</p>
              {(item.reference_low !== null || item.reference_high !== null) &&
                <p>Lab reference interval {item.reference_low ?? '—'} to {item.reference_high ?? '—'} {item.raw_unit}</p>}
            </article>)}
            <div className="actions">
              <button disabled={confirmation.busy} onClick={() => setPreview(null)}>Edit draft</button>
              <button disabled={confirmation.busy} onClick={confirm}>Confirm and save {preview.length} results</button>
            </div>
          </>
        )}
        <Feedback status={confirmation.status} />
      </section>
    </>
  );
}
