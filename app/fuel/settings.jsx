import { useState } from 'react';
import { db, unwrap } from '../supabase';
import { Feedback, useSave } from '../intelligence/records';
import { activityFactors, cmToInches, goals, inchesToCm, kgToPounds, poundsToKg } from './model.mjs';

export function FuelSettings({ clientId, current, refresh }) {
  const [units, setUnits] = useState(current?.units ?? 'us');
  const [weight, setWeight] = useState(current?.weight_kg ? Number(current.weight_kg) : '');
  const [height, setHeight] = useState(current?.height_cm ? Number(current.height_cm) : '');
  const [goalWeight, setGoalWeight] = useState(current?.goal_weight_kg ? Number(current.goal_weight_kg) : '');
  const { busy, save, status } = useSave();

  function dimension(label, value, setValue, from, to, unit, required) {
    return <label>{label} ({unit})
      <input type="number" min="1" step="any" required={required}
        value={value === '' ? '' : units === 'us' ? Number(to(value).toFixed(5)) : Number(value.toFixed(5))}
        onChange={event => setValue(event.target.value === '' ? '' :
          units === 'us' ? from(Number(event.target.value)) : Number(event.target.value))} />
    </label>;
  }

  return (
    <section>
      <h4>Energy and goal inputs</h4>
      <p>For synthetic adult wellness planning. If any clinical or restrictive-eating concerns apply, pause target planning.</p>
      <form onSubmit={event => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const bodyFat = data.get('body_fat_pct');
        const finite = [Number(weight),Number(height),Number(data.get('age'))].every(Number.isFinite);
        void save(async () => {
          if (!finite || weight < 35 || weight > 400 || height < 120 || height > 230 ||
            (goalWeight !== '' && (goalWeight < 35 || goalWeight > 400))) throw new Error('Check the age, height and weight inputs.');
          if (data.get('protein_basis') === 'goal' && goalWeight === '') throw new Error('Enter a goal weight for that protein basis.');
          if ((data.get('protein_basis') === 'lean' || data.has('body_fat_reliable')) &&
            (!data.has('body_fat_reliable') || bodyFat === '')) throw new Error('Enter a reliable body-composition measurement to use lean mass.');
          const values = { units, age: Number(data.get('age')), formula_input: data.get('formula_input'),
            weight_kg: Number(weight.toFixed(3)), height_cm: Number(height.toFixed(2)),
            goal_weight_kg: goalWeight === '' ? null : Number(goalWeight.toFixed(3)),
            body_fat_pct: bodyFat === '' ? null : Number(bodyFat), body_fat_reliable: data.has('body_fat_reliable'),
            activity: data.get('activity'), exercise_kcal: Number(data.get('exercise_kcal')),
            goal: data.get('goal'), protein_basis: data.get('protein_basis'), review_hold: data.has('review_hold'),
          };
          if (current) unwrap(await db.from('fuel_settings').update(values).eq('client_id', clientId).select('client_id').single());
          else unwrap(await db.from('fuel_settings').insert({ client_id: clientId, ...values }));
          refresh();
        }, 'Planning inputs saved.');
      }}>
        <div className="intelligence-grid">
          <label>Units<select aria-label="Units" value={units} onChange={event => setUnits(event.target.value)}>
            <option value="us">US (lb, in)</option><option value="metric">Metric (kg, cm)</option>
          </select></label>
          <label>Adult age<input type="number" required min="18" max="100" name="age" defaultValue={current?.age ?? ''} /></label>
          {dimension('Current weight', weight, setWeight, poundsToKg, kgToPounds, units === 'us' ? 'lb' : 'kg', true)}
          {dimension('Height', height, setHeight, inchesToCm, cmToInches, units === 'us' ? 'in' : 'cm', true)}
          {dimension('Goal weight', goalWeight, setGoalWeight, poundsToKg, kgToPounds, units === 'us' ? 'lb' : 'kg', false)}
          <label>Mifflin equation input<select aria-label="Mifflin equation input" name="formula_input" required defaultValue={current?.formula_input ?? ''}>
            <option value="">Choose an equation constant</option><option value="female_constant">Female equation (−161)</option>
            <option value="male_constant">Male equation (+5)</option>
          </select></label>
          <label>Measured body fat (%)<input type="number" min="4" max="70" step="0.01" name="body_fat_pct" defaultValue={current?.body_fat_pct ?? ''} /></label>
          <label>Usual activity excluding extra exercise<select aria-label="Usual activity excluding extra exercise" name="activity" defaultValue={current?.activity ?? 'low'}>
            {Object.entries(activityFactors).map(([key, factor]) => <option key={key} value={key}>{key} · {factor}×</option>)}
          </select></label>
          <label>Extra exercise (average kcal/day)<input required type="number" min="0" max="1000" step="1" name="exercise_kcal" defaultValue={current?.exercise_kcal ?? 0} /></label>
          <label>Nutrition goal<select aria-label="Nutrition goal" name="goal" defaultValue={current?.goal ?? 'wellness'}>
            {Object.entries(goals).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select></label>
          <label>Protein calculation basis<select aria-label="Protein calculation basis" name="protein_basis" defaultValue={current?.protein_basis ?? 'current'}>
            <option value="current">Current weight</option><option value="goal">Goal weight</option><option value="lean">Lean body mass</option>
          </select></label>
        </div>
        <label className="check"><input type="checkbox" name="body_fat_reliable" defaultChecked={current?.body_fat_reliable} /> The body-fat value comes from a reliable measurement</label>
        <label className="check"><input type="checkbox" name="review_hold" defaultChecked={current?.review_hold} />
          Pause plans for a restrictive-eating concern, pregnancy, breastfeeding, a condition, medication, or another reason needing licensed review
        </label>
        <button disabled={busy}>Save planning inputs</button>
      </form>
      <Feedback status={status} />
    </section>
  );
}
