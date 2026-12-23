import { useEffect, useState } from 'react';
import { db, unwrap } from '../supabase';
import { sections } from './sections';
import { intakeChoices, intakeConversationTopics, domains, intakeSteps, localDate, nextIntakeStep, ratingLabels, summarizeRatings } from './model.mjs';

const PAGE_SIZE = 20;

export function useRows(factory, identity, { revalidate = false, keepPrevious = false } = {}) {
  const [revision, setRevision] = useState(0);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [result, setResult] = useState(null);
  useEffect(() => {
    let request = null;
    function load() {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      Promise.resolve(factory().limit(limit + 1).abortSignal(controller.signal)).then(response => {
        if (!controller.signal.aborted) setResult({ rows: unwrap(response) });
      }).catch(() => {
        if (!controller.signal.aborted) setResult({ error: true });
      });
    }

    function refreshVisible() {
      if (document.visibilityState === 'visible') load();
    }

    if (!keepPrevious) setResult(null);
    load();
    const interval = revalidate ? window.setInterval(refreshVisible, 15000) : null;
    if (revalidate) {
      document.addEventListener('visibilitychange', refreshVisible);
      window.addEventListener('focus', refreshVisible);
    }
    return () => {
      request?.abort();
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', refreshVisible);
      window.removeEventListener('focus', refreshVisible);
    };
  }, [identity, limit, revision, revalidate, keepPrevious]); // The identity contains every query parameter.
  return {
    rows: result?.rows?.slice(0, limit) ?? [],
    error: result?.error,
    loading: !result,
    more: Boolean(result?.rows?.length > limit),
    loadMore: () => setLimit(size => size + PAGE_SIZE),
    refresh: () => setRevision(value => value + 1),
  };
}

export function RecordState({ state, empty = 'No entries yet.' }) {
  if (state.error) return <p role="alert">Unable to load entries. <button onClick={state.refresh}>Try again</button></p>;
  if (state.loading) return <p role="status">Loading…</p>;
  if (!state.rows.length) return <p>{empty}</p>;
  if (state.more) return <button onClick={state.loadMore}>Load more entries</button>;
  return null;
}

export function useSave() {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null);
  async function save(action, confirmation = 'Saved.') {
    if (busy) return;
    setBusy(true);
    setStatus(null);
    try {
      await action();
      setStatus({ message: confirmation });
    } catch (error) {
      setStatus({ error: true, message: error.code === '23505'
        ? 'There is already an entry for this date.'
        : error.code === '23514' ? 'Check the values and try again.'
        : (error.code ? 'Could not save. Check your access and try again.' : error.message) || 'Unable to save.' });
    } finally {
      setBusy(false);
    }
  }
  return { busy, save, status };
}

export function Feedback({ status }) {
  return status && <p role={status.error ? 'alert' : 'status'}>{status.message}</p>;
}

function Fields({ fields, values = {} }) {
  return fields.map(field => {
    const { key, label, options, initial, maxLength, ...attributes } = field;
    const shared = { name: key, defaultValue: values[key] ?? initial?.() ?? '', required: attributes.required };
    return (
      <label key={key}>{label}
        {options ? (
          <select aria-label={label} {...shared}><option value="">Choose an option</option>
            {options.map(option => <option key={option}>{option}</option>)}
          </select>
        ) : maxLength > 300
          ? <textarea {...shared} maxLength={maxLength} rows={3} />
          : <input {...shared} {...attributes} maxLength={maxLength} />}
      </label>
    );
  });
}

function valuesFrom(form, fields) {
  const data = new FormData(form);
  return Object.fromEntries(fields.map(field => {
    const value = String(data.get(field.key) ?? '').trim();
    if (field.required && !value) throw new Error(`Enter ${field.label.toLowerCase()}.`);
    return [field.key, value && field.type === 'number' ? Number(value) : value || null];
  }));
}

function RecordValues({ fields, row }) {
  return <dl className="record-values">{fields.filter(field => row[field.key] !== null && row[field.key] !== undefined)
    .map(field => <div key={field.key}><dt>{field.label}</dt><dd>{row[field.key]}</dd></div>)}</dl>;
}

export function Records({ kind, clientId, staff, protocolId }) {
  const config = sections[kind];
  const { table, fields, order, one, staffWrite, staffOnlyWrite, dateKey } = config;
  const state = useRows(() => {
    let query = db.from(table).select(fields.map(field => field.key)
      .concat(kind === 'vector' ? ['id', 'status'] : one || dateKey || kind === 'weekly' ? [] : ['id']).join(','))
      .eq('client_id', clientId);
    if (protocolId) query = query.eq('protocol_id', protocolId);
    return order ? query.order(order, { ascending: false }) : query;
  }, `${table}:${clientId}:${protocolId ?? ''}`);
  const { busy, save, status } = useSave();
  const [editing, setEditing] = useState(null);
  const canWrite = staff ? staffWrite : !staffOnlyWrite;
  const current = one ? state.rows[0] : editing;
  const goals = ['proposed', 'active', 'paused', 'completed'];

  function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    void save(async () => {
      const values = valuesFrom(form, fields);
      if (kind === 'measurements' && !Object.entries(values).some(([key, value]) => key !== dateKey && value !== null)) {
        throw new Error('Enter at least one measurement.');
      }
      if ((kind === 'weekly' ? values.week_of : dateKey ? values[dateKey] : '') > localDate()) {
        throw new Error('Choose today or an earlier date.');
      }
      if (current) {
        if (dateKey && values[dateKey] !== current[dateKey]) throw new Error('Keep the same date when editing.');
        if (dateKey) delete values[dateKey];
        let query = db.from(table).update(values).eq('client_id', clientId);
        if (dateKey) query = query.eq(dateKey, current[dateKey]);
        if (kind === 'vector') query = query.eq('id', current.id);
        unwrap(await query.select(fields[0].key).single());
      } else {
        unwrap(await db.from(table).insert({
          client_id: clientId, ...(protocolId ? { protocol_id: protocolId } : {}), ...values,
        }));
      }
      setEditing(null);
      form.reset();
      state.refresh();
    });
  }

  return (
    <section>
      <h3>{config.title}</h3>
      {kind === 'protocol' && <p>Record agreed plans and observations. Contact a qualified professional for treatment decisions. This portal is not monitored for emergencies.</p>}
      {canWrite && !state.loading && !state.error && (
        <form key={one ? String(Boolean(current)) : current?.id ?? current?.[dateKey] ?? 'new'} onSubmit={submit}>
          <Fields fields={fields} values={current ?? {}} />
          <div className="actions">
            <button disabled={busy}>{current ? 'Save changes' : 'Save entry'}</button>
            {editing && <button type="button" onClick={() => setEditing(null)}>Cancel edit</button>}
          </div>
        </form>
      )}
      <Feedback status={status} />
      {(!one || !canWrite) && state.rows.map(row => (
        <article key={row.id ?? row[order] ?? clientId}>
          <RecordValues fields={fields} row={row} />
          {kind === 'vector' && (
            <label>Status
              <select aria-label="Status" value={row.status} disabled={busy} onChange={event => {
                const next = event.target.value;
                void save(async () => {
                  unwrap(await db.from(table).update({ status: next }).eq('id', row.id)
                    .eq('client_id', clientId).eq('status', row.status).select('id').single());
                  state.refresh();
                });
              }}>
                {goals.map(goal => <option key={goal}>{goal}</option>)}
              </select>
            </label>
          )}
          {canWrite && (dateKey || kind === 'vector') && <button onClick={() => setEditing(row)}>Edit entry</button>}
          {kind === 'protocol' && (
            <ProtocolActivity clientId={clientId} staff={staff} protocolId={row.id} />
          )}
        </article>
      ))}
      {(!one || !canWrite || state.loading || state.error) && <RecordState state={state} />}
    </section>
  );
}

function ProtocolActivity(props) {
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={event => setOpen(event.currentTarget.open)}>
      <summary>Adherence and outcomes</summary>
      {open && <Records kind="protocolLog" {...props} />}
    </details>
  );
}

function GuidedIntake({clientId,onSubmit,onNext}) {
  const draft=useRows(()=>db.from('journey_intake_drafts').select('priorities,routines,barriers,support')
    .eq('client_id',clientId), `intake-draft:${clientId}`);
  const [local,setLocal]=useState(null);
  const [revisit,setRevisit]=useState(null);
  const [submitted,setSubmitted]=useState(false);
  const [choiceError,setChoiceError]=useState(false);
  const {busy,save,status}=useSave();
  const answers=local ?? Object.fromEntries(Object.entries(draft.rows[0] ?? {}).filter(([,value])=>value!=null));
  const step=nextIntakeStep(answers);
  const answered=Object.keys(answers).length;
  const earlier=revisit?.key===step?.key ? (revisit?.value ?? '') : '';
  const earlierLines=earlier.split('\n');
  if(draft.loading && local===null) return <p role="status">Loading your saved answers…</p>;
  function persist(next) {
    if(draft.error) { setLocal(next); return; }
    void save(async()=>{
      const values=Object.fromEntries(intakeSteps.map(item=>[item.key,next[item.key] ?? null]));
      const table=db.from('journey_intake_drafts');
      if(draft.rows.length) unwrap(await table.update(values).eq('client_id',clientId).select('client_id').single());
      else unwrap(await table.upsert({client_id:clientId,...values}));
      setLocal(next);
    },'Draft saved.');
  }
  if (submitted) return <div className="guided-intake">
    <h4>Intake complete</h4>
    <p role="status">Intake submitted. Open Journey to see the next step.</p>
    <p>Your coach can review your answers once you enable the applicable sharing permissions.</p>
    {intakeConversationTopics(answers.priorities).length>0 && <>
      <h5>Topics to discuss with GUIDE</h5>
      <ul>{intakeConversationTopics(answers.priorities).map(topic=><li key={topic}>{topic}</li>)}</ul>
      {onNext && <button onClick={()=>onNext('guide')}>Explore recommendations in GUIDE</button>}
    </>}
    {onNext && <button onClick={()=>onNext('journey')}>Open your journey</button>}
  </div>;
  return <div className="guided-intake">
    <span className="journey-tag">DISCOVER · {step ? `QUESTION ${answered+1} OF ${intakeSteps.length}` : 'REVIEW'}</span>
    <progress value={answered} max={intakeSteps.length} aria-label="Intake progress" />
    {draft.error && <p role="status">Draft saving is unavailable. Keep this page open until you submit.</p>}
    {step ? <form key={step.key} onSubmit={event=>{
      event.preventDefault();
      const data=new FormData(event.currentTarget);
      const allowed=Object.values(intakeChoices[step.key]).flat();
      const selected=data.getAll('choice').filter(value=>allowed.includes(value));
      const note=String(data.get('other') ?? '').trim();
      if(step.required && !selected.length && !note) { setChoiceError(true); return; }
      setChoiceError(false);
      persist({...answers,[step.key]:[
        ...selected.map(value=>'• '+value), ...(note?[note]:[]),
      ].join('\n')});
    }}>
      <fieldset>
        <legend>{step.label}</legend>
        <p>Select all that apply.</p>
        {Object.entries(intakeChoices[step.key]).map(([group,options])=><div key={group}>
          <h4>{group}</h4>
          {options.map(option=><label className="check" key={option}>
            <input type="checkbox" name="choice" value={option} defaultChecked={earlierLines.includes('• '+option)} />{option}
          </label>)}
        </div>)}
      </fieldset>
      <label>Something else (optional)<textarea name="other" rows={2} maxLength={500}
        defaultValue={earlierLines.filter(line=>!line.startsWith('• ')).join('\n')} /></label>
      {choiceError && <p role="alert">Select at least one option or add your own.</p>}
      <div className="actions">
        <button disabled={busy}>Continue</button>
        {!step.required && <button type="button" disabled={busy} onClick={()=>persist({...answers,[step.key]:''})}>Skip this question</button>}
        {answered>0 && <button type="button" disabled={busy} onClick={()=>{
          const next={...answers};
          setChoiceError(false);
          const key=intakeSteps[answered-1].key;
          setRevisit({key,value:next[key]});
          delete next[key];
          persist(next);
        }}>Previous question</button>}
      </div>
    </form> : <>
      <RecordValues fields={intakeSteps} row={answers}/>
      <div className="actions">
        <button disabled={busy} onClick={()=>void save(async()=>{
          await onSubmit(answers);
          setSubmitted(true);
          if(!draft.error) await db.from('journey_intake_drafts').delete().eq('client_id',clientId);
        },'Intake submitted. Open Journey to see the next step.')}>Submit intake</button>
        <button disabled={busy} onClick={()=>persist({})}>Restart intake</button>
      </div>
    </>}
    <Feedback status={status}/>
  </div>;
}

export function Assessments({ clientId, staff, optimization = false, onNext }) {
  const table = optimization ? 'optimization_assessments' : 'intake_assessments';
  const columns = optimization ? 'id,submitted_at,ratings' : 'id,submitted_at,priorities,routines,barriers,support';
  const state = useRows(() => db.from(table).select(columns).eq('client_id', clientId)
    .order('submitted_at', { ascending: false }), `${table}:${clientId}`);
  const { busy, save, status } = useSave();
  const title = optimization ? 'AXIOM Optimization Profile' : 'Structured intake';

  return (
    <section>
      <h3>{title}</h3>
      {optimization
        ? <p>Rate the past seven days. The score is the arithmetic mean of 12 equally weighted self-ratings. Lowest-rated domains suggest discussion topics. Scores are non-diagnostic.</p>
        : <p>Answer guided questions about your priorities, routines and support. Review your answers before submitting.</p>}
      {!staff && (optimization ? (
        <form onSubmit={event => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = new FormData(form);
          const ratings = domains.map(domain => Number(data.get(domain)));
          void save(async () => {
            summarizeRatings(ratings);
            unwrap(await db.from(table).insert({ client_id: clientId, ratings }));
            form.reset();
            state.refresh();
          });
        }}>
          <div className="intelligence-grid">{domains.map(domain => (
            <label key={domain}>{domain}
              <select name={domain} required defaultValue="">
                <option value="">Choose a rating</option>
                {ratingLabels.map((label, index) => <option key={label} value={index + 1}>{index + 1} · {label}</option>)}
              </select>
            </label>
          ))}</div>
          <button disabled={busy}>Save optimization profile</button>
        </form>
      ) : <GuidedIntake clientId={clientId} onNext={onNext} onSubmit={async answers=>{
        unwrap(await db.from(table).insert({client_id:clientId,...answers}));
        state.refresh();
      }}/>)}
      <Feedback status={status} />
      {state.rows.map(row => (
        <article key={row.id}>
          <h4>{new Date(row.submitted_at).toLocaleDateString()}</h4>
          {optimization ? <OptimizationResult ratings={row.ratings} /> : <RecordValues fields={intakeSteps} row={row} />}
        </article>
      ))}
      <RecordState state={state} />
    </section>
  );
}

function OptimizationResult({ ratings }) {
  const { mean, lowest } = summarizeRatings(ratings);
  return (
    <>
      <p>Self-rating average {mean} / 5</p>
      <p>Discussion topics · {lowest.join(', ')}</p>
      <dl className="record-values">{domains.map((domain, index) => (
        <div key={domain}><dt>{domain}</dt><dd>{ratings[index]} / 5</dd></div>
      ))}</dl>
    </>
  );
}
