import { useEffect, useRef, useState } from 'react';
import { db, unwrap } from '../supabase';
import { Feedback, RecordState, useRows, useSave } from '../intelligence/records';
import { pairedAssociation } from './model.mjs';

function Trend({ points, events, unit, active, setActive }) {
  const canvas = useRef(null);
  const layout = useRef(null);

  useEffect(() => {
    if (!points.length) return;
    const element = canvas.current;
    function draw() {
      const width = element.clientWidth;
      const height = 225;
      const dpi = window.devicePixelRatio || 1;
      element.width = width * dpi;
      element.height = height * dpi;
      const context = element.getContext('2d');
      if (!context || width < 75) return;
      context.scale(dpi, dpi);
      const margin = { left: 59, right: 14, top: 18, bottom: 36 };
      const left = margin.left;
      const right = width - margin.right;
      const bottom = height - margin.bottom;
      const low = Math.min(...points.map(point => Number(point.canonical_value)));
      const high = Math.max(...points.map(point => Number(point.canonical_value)));
      const first = Date.parse(points[0].observed_at);
      const last = Date.parse(points.at(-1).observed_at);
      const x = time => first === last ? (left + right) / 2 : left + (time - first) * (right - left) / (last - first);
      const y = value => low === high ? (margin.top + bottom) / 2 : bottom - (value - low) * (bottom - margin.top) / (high - low);
      context.font = '11px system-ui';
      context.strokeStyle = '#527481';
      context.fillStyle = '#b9d0da';
      for (const value of new Set([low, (low + high) / 2, high])) {
        context.beginPath();
        context.moveTo(left, y(value));
        context.lineTo(right, y(value));
        context.stroke();
        context.fillText(Number(value.toPrecision(5)).toString(), 3, y(value) + 4);
      }
      context.fillText(points[0].observed_at.slice(0, 10), left, bottom + 22);
      if (first !== last) {
        context.textAlign = 'right';
        context.fillText(points.at(-1).observed_at.slice(0, 10), right, bottom + 22);
        context.textAlign = 'left';
      }
      context.strokeStyle = '#ffd284';
      context.setLineDash([3, 4]);
      for (const event of events) {
        const time = Date.parse(event.created_at?.slice(0, 10));
        if (!Number.isFinite(time) || time < first || time > last) continue;
        context.beginPath();
        context.moveTo(x(time), margin.top);
        context.lineTo(x(time), bottom);
        context.stroke();
      }
      context.setLineDash([]);
      context.strokeStyle = '#45d8c6';
      context.beginPath();
      const coordinates = points.map(point => ({ x: x(Date.parse(point.observed_at)), y: y(Number(point.canonical_value)) }));
      coordinates.forEach((point, index) => index === 0 ? context.moveTo(point.x, point.y) : context.lineTo(point.x, point.y));
      context.stroke();
      coordinates.forEach((point, index) => {
        context.beginPath();
        context.fillStyle = index === active ? '#fff' : '#45d8c6';
        context.arc(point.x, point.y, index === active ? 5 : 3, 0, Math.PI * 2);
        context.fill();
      });
      layout.current = coordinates;
    }
    const observer = new ResizeObserver(draw);
    observer.observe(element);
    draw();
    return () => observer.disconnect();
  }, [points, events, active]);

  if (!points.length) return null;
  return (
    <>
      <canvas ref={canvas} className="bio-chart" role="img" aria-label={`Biomarker history chart in ${unit}. Use the recorded result selector for accessible data.`}
        onClick={event => {
          if (!layout.current) return;
          const bounds = event.currentTarget.getBoundingClientRect();
          const distance = point => Math.hypot(event.clientX - bounds.left - point.x, event.clientY - bounds.top - point.y);
          const nearest = layout.current.reduce((best, point, index) =>
            distance(point) < distance(layout.current[best]) ? index : best, 0);
          setActive(nearest);
        }} />
      <label>Recorded result
        <select aria-label="Recorded result" value={active} onChange={event => setActive(Number(event.target.value))}>
          {points.map((item, index) => <option value={index} key={item.id}>{item.observed_at.slice(0, 10)} · {item.canonical_value} {unit}</option>)}
        </select>
      </label>
    </>
  );
}

export default function History({ clientId, marker, refreshKey, monitoring }) {
  const key = `${clientId}:${marker.code}`;
  const results = useRows(() => db.from('bio_observations').select('id,raw_name,raw_value,raw_unit,canonical_value,observed_at,reference_low,reference_high,laboratory,source,notes,report_id,confirmed_at')
    .eq('client_id', clientId).eq('biomarker_code', marker.code)
    .order('observed_at', { ascending: false }).order('id', { ascending: false }), `bio-history:${key}:${refreshKey}`);
  const guidelines = useRows(() => db.from('bio_guidance').select('id,kind,low,high,source_note,recorded_at')
    .eq('client_id', clientId).eq('biomarker_code', marker.code).order('recorded_at', { ascending: false }),
  `bio-guidance:${key}:${refreshKey}`);
  const protocol = useRows(() => db.from('protocol_entries').select('id,title,created_at')
    .eq('client_id', clientId).order('created_at', { ascending: false }), `bio-protocol:${clientId}`);
  const protocolLogs = useRows(() => db.from('protocol_logs').select('id,adherence,outcome,recorded_at')
    .eq('client_id', clientId).order('recorded_at', { ascending: false }), `bio-adherence:${clientId}`);
  const wellness = useRows(() => db.from('wellness_entries').select('recorded_on,sleep_hours,energy,notes')
    .eq('client_id', clientId).order('recorded_on', { ascending: false }), `bio-wellness:${clientId}`);
  const measures = useRows(() => db.from('body_measurements').select('measured_on,weight_kg,waist_cm')
    .eq('client_id', clientId).order('measured_on', { ascending: false }), `bio-measure:${clientId}`);
  const goals = useRows(() => db.from('vector_goals').select('id,title,status,target_date')
    .eq('client_id', clientId).order('created_at', { ascending: false }), `bio-goals:${clientId}`);
  const [range, setRange] = useState('all');
  const [overlay, setOverlay] = useState(true);
  const [active, setActive] = useState(null);

  const cutoff = range === 'all' ? -Infinity : Date.now() - Number(range) * 86400000;
  const points = results.rows.filter(item => Date.parse(item.observed_at) >= cutoff).reverse();
  const activeIndex = active === null ? points.length - 1 : Math.min(active, points.length - 1);
  const reading = points[activeIndex];
  const day = reading?.observed_at.slice(0, 10);
  const sameDay = (rows, dateField) => rows.filter(row => row[dateField]?.slice(0, 10) === day);
  const labIntervals = points.filter(item => item.reference_low !== null || item.reference_high !== null).length;
  const baseline = monitoring?.baseline;
  const prior = points[activeIndex - 1];
  const intervals = ['professional_target', 'clinical_threshold'].map(kind => guidelines.rows.find(item => item.kind === kind)).filter(Boolean);
  const sleep = pairedAssociation(points, wellness.rows.map(item => ({ ...item, date: item.recorded_on })), 'sleep_hours');
  const weight = pairedAssociation(points, measures.rows.map(item => ({ ...item, date: item.measured_on })), 'weight_kg');

  return (
    <>
      <section>
        <h4>{marker.name} history</h4>
        <p>{marker.domain} · {marker.canonical_unit}</p>
        <label>Visible time range
          <select aria-label="Visible time range" value={range} onChange={event => { setRange(event.target.value); setActive(null); }}>
            <option value="all">All loaded results</option><option value="90">Past 90 days</option><option value="365">Past year</option>
          </select>
        </label>
        <label className="check"><input type="checkbox" checked={overlay} onChange={event => setOverlay(event.target.checked)} /> Show documented interventions on the chart</label>
        {overlay && <p>Dashed markers show the dates protocol entries were documented.</p>}
        <Trend points={points} events={overlay ? protocol.rows : []} unit={marker.canonical_unit} active={activeIndex} setActive={setActive} />
        <RecordState state={results} empty="No confirmed results for this biomarker." />
        {!points.length && results.rows.length > 0 && <p>No loaded results in this time range.</p>}
        {reading && (
          <>
            <article>
              <h5>{day} · {reading.canonical_value} {marker.canonical_unit}</h5>
              <p>Original · {reading.raw_name}, {reading.raw_value} {reading.raw_unit}; {reading.laboratory || 'laboratory unspecified'}</p>
              <p>Source · {reading.source.replaceAll('_', ' ')} · confirmed {new Date(reading.confirmed_at).toLocaleString()}</p>
              <p>Lab reference interval · {reading.reference_low === null && reading.reference_high === null ? 'Unavailable'
                : `${reading.reference_low ?? '—'} to ${reading.reference_high ?? '—'} ${reading.raw_unit}`}</p>
              <p>Personal baseline · {baseline == null ? 'Not recorded' :
                `${baseline} ${marker.canonical_unit} as of ${monitoring.baseline_on}; change ${(Number(reading.canonical_value) - Number(baseline)).toFixed(4)}`}</p>
              {prior && <p>Change since previous loaded result · {(Number(reading.canonical_value) - Number(prior.canonical_value)).toFixed(4)} {marker.canonical_unit}</p>}
              {reading.notes && <p className="preserve-lines">{reading.notes}</p>}
            </article>
            <p>{points.length} results in view · {labIntervals} with a lab reference limit · {points.length - labIntervals} missing reference limits</p>
            {points.filter(item => item.observed_at.slice(0, 10) === day).length > 1 &&
              <p>More than one result was recorded on this date. Check source documents before comparing values.</p>}
          </>
        )}
        <p>Targets, thresholds and lab intervals come from different sources. No optimization ranges are inferred.</p>
        {guidelines.error && <RecordState state={guidelines} />}
        {intervals.map(item => <article key={item.id}>
          <strong>{item.kind === 'professional_target' ? 'Professionally established target' : 'Documented clinical threshold'}</strong>
          <p>{item.low ?? '—'} to {item.high ?? '—'} {marker.canonical_unit}</p>
          <p className="preserve-lines">{item.source_note}</p>
        </article>)}
      </section>
      <section>
        <h4>Related activity</h4>
        <p>Same-date observations and correlations can inform discussion. They do not show cause and effect.</p>
        {day && (
          <>
            {sameDay(protocol.rows, 'created_at').map(item => <p key={item.id}>Protocol documented · {item.title}</p>)}
            {sameDay(protocolLogs.rows, 'recorded_at').map(item => <p key={item.id}>Adherence · {item.adherence}. {item.outcome}</p>)}
            {sameDay(wellness.rows, 'recorded_on').map(item => <p key={item.recorded_on}>Wellness · {item.sleep_hours} h sleep, energy {item.energy}/5. {item.notes}</p>)}
            {sameDay(measures.rows, 'measured_on').map(item => <p key={item.measured_on}>Body measurements · {item.weight_kg ?? '—'} kg, waist {item.waist_cm ?? '—'} cm</p>)}
          </>
        )}
        {goals.rows.slice(0, 5).map(goal => <p key={goal.id}>VECTOR · {goal.title} · {goal.status}{goal.target_date ? ` · target date ${goal.target_date}` : ''}</p>)}
        <p>Paired dates among loaded records · Sleep {sleep.count}{sleep.correlation !== null ? ` (r = ${sleep.correlation.toFixed(2)})` : ''};
          {' '}weight {weight.count}{weight.correlation !== null ? ` (r = ${weight.correlation.toFixed(2)})` : ''}. Correlation needs at least three paired dates and variation in both values.</p>
        {[protocol, protocolLogs, wellness, measures, goals].some(state => state.error) && <p role="alert">Some related records could not be loaded.</p>}
      </section>
    </>
  );
}

export function Monitoring({ clientId, marker, staff, current, reload }) {
  const { busy, save, status } = useSave();
  function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const number = key => data.get(key) === '' ? null : Number(data.get(key));
    void save(async () => {
      if (staff) {
        const low = number('low'), high = number('high');
        if ((low === null && high === null) || (low !== null && high !== null && low > high)) throw new Error('Check the documented limits.');
        const source = String(data.get('source')).trim();
        if (!source) throw new Error('Describe the source and responsible professional.');
        unwrap(await db.from('bio_guidance').insert({
          client_id: clientId, biomarker_code: marker.code, kind: data.get('kind'), low, high, source_note: source,
        }));
        form.reset();
      } else {
        const baseline = number('baseline'), baseline_on = data.get('baseline_on') || null;
        if ((baseline === null) !== (baseline_on === null)) throw new Error('Enter both the personal baseline and its date, or leave both blank.');
        const values = { tracked: data.has('tracked'), baseline, baseline_on };
        if (current) {
          unwrap(await db.from('bio_monitoring').update(values).eq('client_id', clientId)
            .eq('biomarker_code', marker.code).select('biomarker_code').single());
        } else unwrap(await db.from('bio_monitoring').insert({ client_id: clientId, biomarker_code: marker.code, ...values }));
      }
      reload();
    });
  }

  return (
    <section>
      <h4>{staff ? 'Document a target or threshold' : 'Tracking and personal baseline'}</h4>
      <p>{marker.name} · {marker.canonical_unit}</p>
      <form key={marker.code} onSubmit={submit}>
        {staff ? (
          <>
            <label>Guidance type<select aria-label="Guidance type" name="kind"><option value="professional_target">Professional target</option>
              <option value="clinical_threshold">Clinical threshold</option></select></label>
            <label>Lower documented limit<input type="number" step="any" name="low" /></label>
            <label>Upper documented limit<input type="number" step="any" name="high" /></label>
            <label>Professional and source<textarea name="source" required maxLength={1000} /></label>
          </>
        ) : (
          <>
            <label className="check"><input type="checkbox" name="tracked" defaultChecked={current?.tracked ?? true} /> Track this biomarker</label>
            <label>Personal baseline<input type="number" step="any" name="baseline" defaultValue={current?.baseline ?? ''} /></label>
            <label>Baseline date<input type="date" name="baseline_on" defaultValue={current?.baseline_on ?? ''} /></label>
          </>
        )}
        <button disabled={busy}>{staff ? 'Save documented guidance' : 'Save monitoring preferences'}</button>
      </form>
      <Feedback status={status} />
    </section>
  );
}
