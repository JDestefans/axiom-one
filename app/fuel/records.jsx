import { useState } from 'react';
import { db, unwrap } from '../supabase';
import { Feedback, RecordState, useRows, useSave } from '../intelligence/records';
import { localDate } from '../intelligence/model.mjs';
import { dayTotals, metrics } from './model.mjs';

const meals = ['breakfast','lunch','dinner','snack','hydration'];
const fields = 'id,meal,label,' + metrics.map(([key]) => key).join(',');
function itemFields(row) {
  return { label: row.label, meal: row.meal, ...Object.fromEntries(metrics.map(([key]) => [key, Number(row[key] ?? 0)])) };
}

export function NutritionTotals({ values }) {
  return <dl className="record-values">
    {metrics.map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{Number(values[key] ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}</dd></div>)}
  </dl>;
}

export function FoodLog({ clientId, day, staff, onChange, totals }) {
  const entries = useRows(() => db.from('fuel_entries').select(fields).eq('client_id',clientId)
    .eq('logged_on',day).order('created_at', { ascending: false }), `fuel-log:${clientId}:${day}`);
  const library = useRows(() => db.from('fuel_library').select('id,name,kind,items').eq('client_id',clientId)
    .order('created_at', { ascending: false }), `fuel-library:${clientId}`);
  const [selected, setSelected] = useState([]);
  const { busy, save, status } = useSave();

  function refresh() { entries.refresh(); onChange(); }
  function add(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    void save(async () => {
      const values = Object.fromEntries(metrics.map(([key,,max]) => {
        const number = Number(data.get(key) ?? 0);
        if (!Number.isFinite(number) || number < 0 || number > max) throw new Error(`Check the ${key} amount.`);
        return [key, number];
      }));
      const label = String(data.get('label')).trim();
      if (!label || !Object.values(values).some(Boolean)) throw new Error('Enter a name and at least one nonzero amount.');
      unwrap(await db.from('fuel_entries').insert({
        client_id: clientId, logged_on: day, label, meal: data.get('meal'), ...values,
      }));
      form.reset();
      refresh();
    }, 'Food or drink logged.');
  }

  function saveLibrary(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    void save(async () => {
      const rows = entries.rows.filter(item => selected.includes(item.id));
      const kind = data.get('kind');
      if (!rows.length || rows.length > 40 || (kind === 'food' && rows.length !== 1)) {
        throw new Error('Select one entry for a saved food, or up to 40 for a meal or plan.');
      }
      const name = String(data.get('name')).trim();
      if (!name) throw new Error('Name the saved selection.');
      unwrap(await db.from('fuel_library').insert({ client_id: clientId, name, kind,
        items: rows.slice().reverse().map(itemFields) }));
      setSelected([]);
      form.reset();
      library.refresh();
    }, 'Reusable foods or meals saved.');
  }

  return (
    <section>
      <h4>Food, meals and hydration</h4>
      <p>Logged amounts apply to the serving eaten. Zero in an omitted field means no amount was entered.</p>
      {totals && <NutritionTotals values={totals} />}
      <Feedback status={status} />
      {!staff && (
        <form onSubmit={add}>
          <div className="intelligence-grid">
            <label>Food or drink name<input name="label" maxLength={160} required /></label>
            <label>Meal<select aria-label="Meal" name="meal">{meals.map(meal => <option key={meal}>{meal}</option>)}</select></label>
            {metrics.map(([key, label, max]) => <label key={key}>{label}
              <input aria-label={label} type="number" name={key} min="0" max={max} step="0.01" />
            </label>)}
          </div>
          <button disabled={busy}>Log food or drink</button>
        </form>
      )}
      {entries.rows.map(row => (
        <article key={row.id}>
          <strong>{row.label}</strong>
          <p>{row.meal} · {row.kcal} kcal · {row.protein_g} g protein · {row.water_ml} mL water</p>
          <details><summary>All nutrients</summary><NutritionTotals values={row} /></details>
          {!staff && (
            <div className="actions">
              <label className="check"><input type="checkbox" checked={selected.includes(row.id)}
                onChange={event => setSelected(ids => event.target.checked ? [...ids,row.id] : ids.filter(id => id !== row.id))} />
                Select {row.label}
              </label>
              <button disabled={busy} onClick={() => {
                if (!window.confirm('Remove this food or drink entry?')) return;
                void save(async () => {
                  unwrap(await db.from('fuel_entries').delete().eq('client_id',clientId).eq('id',row.id).select('id').single());
                  setSelected(ids => ids.filter(id => id !== row.id));
                  refresh();
                }, 'Entry removed.');
              }}>Remove entry</button>
            </div>
          )}
        </article>
      ))}
      <RecordState state={entries} empty="No food or drink logged for this date." />
      {!staff && selected.length > 0 && (
        <form onSubmit={saveLibrary}>
          <label>Reusable name<input name="name" maxLength={120} required /></label>
          <label>Save as<select aria-label="Save as" name="kind"><option value="food">Saved food</option>
            <option value="meal">Meal template</option><option value="plan">Meal plan</option></select></label>
          <button disabled={busy}>Save selection</button>
        </form>
      )}
      {!staff && (
        <>
          <h4>Saved foods, meals and plans</h4>
          {library.rows.map(item => (
            <article key={item.id}>
              <strong>{item.name}</strong>
              <p>{item.kind} · {item.items.length} items · {dayTotals(item.items).kcal.toLocaleString()} kcal</p>
              <details><summary>Show saved items</summary><ul>{item.items.map((food,index) => <li key={index}>{food.label}</li>)}</ul></details>
              <button disabled={busy} onClick={() => {
                if (!window.confirm(`Log ${item.items.length} saved items on ${day}?`)) return;
                void save(async () => {
                  unwrap(await db.from('fuel_entries').insert(item.items.map(food => ({
                    ...itemFields(food), client_id: clientId, logged_on: day,
                  }))));
                  refresh();
                }, 'Saved foods logged.');
              }}>Log {item.name}</button>
            </article>
          ))}
          <RecordState state={library} empty="No reusable foods, meals or plans yet." />
        </>
      )}
    </section>
  );
}

export function CheckIn({ clientId, day, checkin, staff, refresh }) {
  const { busy, save, status } = useSave();

  return (
    <section>
      <h4>Nutrition check-in</h4>
      <p>Report appetite, recovery and digestion for review. This portal is not monitored for emergencies.</p>
      {checkin ? (
        <article>
          <p>{checkin.complete_log ? 'Food log marked complete' : 'Food log marked incomplete'}</p>
          <p>Hunger {checkin.hunger}/5 · Satiety {checkin.satiety}/5 · Recovery {checkin.recovery}/5 · Activity {checkin.activity_minutes} min</p>
          {checkin.performance_notes && <p className="preserve-lines">Performance · {checkin.performance_notes}</p>}
          {checkin.symptoms && <p className="preserve-lines">Gastrointestinal or other symptoms · {checkin.symptoms}</p>}
          {checkin.notes && <p className="preserve-lines">{checkin.notes}</p>}
        </article>
      ) : staff ? <p>No nutrition check-in on this date.</p> : (
        <form onSubmit={event => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          void save(async () => {
            unwrap(await db.from('fuel_checkins').insert({
              client_id: clientId, logged_on: day, complete_log: data.has('complete_log'),
              hunger: Number(data.get('hunger')), satiety: Number(data.get('satiety')), recovery: Number(data.get('recovery')),
              activity_minutes: Number(data.get('activity_minutes')), symptoms: String(data.get('symptoms')).trim() || null,
              performance_notes: String(data.get('performance_notes')).trim() || null,
              notes: String(data.get('notes')).trim() || null,
            }));
            refresh();
          }, 'Nutrition check-in saved.');
        }}>
          <div className="intelligence-grid">
            {[['hunger','Hunger (1 low to 5 high)'],['satiety','Satiety (1 low to 5 high)'],['recovery','Recovery (1 low to 5 high)']].map(([key,label]) => (
              <label key={key}>{label}<input type="number" name={key} min="1" max="5" required /></label>
            ))}
            <label>Activity minutes<input type="number" name="activity_minutes" min="0" max="1440" required defaultValue={0} /></label>
          </div>
          <label>Gastrointestinal or other symptoms<textarea name="symptoms" maxLength={1000} /></label>
          <label>Performance observations<textarea name="performance_notes" maxLength={1000} /></label>
          <label>Nutrition notes<textarea name="notes" maxLength={1500} /></label>
          <label className="check"><input type="checkbox" name="complete_log" /> I logged all food and drink for this day</label>
          <button disabled={busy || day > localDate()}>Save nutrition check-in</button>
        </form>
      )}
      <Feedback status={status} />
    </section>
  );
}
