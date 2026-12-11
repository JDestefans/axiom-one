import { db, unwrap } from '../supabase';
import { Feedback, RecordState, useSave } from '../intelligence/records';
import { bounds, goals, validatePlan } from './model.mjs';

const labels = { kcal:'Target calories', protein_g:'Target protein (g)', carbs_g:'Target carbohydrate (g)',
  fat_g:'Target fat (g)', fiber_g:'Target fiber (g)', water_ml:'Target water (mL)' };

export function planState(plan) {
  const decisions = plan.fuel_plan_decisions ?? [];
  if (decisions.some(item => item.decision === 'decline')) return 'Declined';
  const roles = new Set(decisions.filter(item => item.decision === 'approve').map(item => item.actor_role));
  if (roles.has('client') && roles.has('consultant')) return 'Approved';
  if (roles.has('client')) return 'Awaiting consultant approval';
  if (roles.has('consultant')) return 'Awaiting client approval';
  return 'Proposed';
}

export function Targets({ plan }) {
  return <dl className="record-values">
    {Object.entries(labels).map(([key,label]) => <div key={key}><dt>{label}</dt><dd>{plan[key]}</dd></div>)}
  </dl>;
}

export function Plans({ clientId, staffId, userId, settings, estimate, plans, analysis }) {
  const { busy, save, status } = useSave();
  const blocked = estimate.hold || (analysis.symptoms || analysis.low >= 2 || analysis.weeklyRate < -1
    ? 'Recent observations require licensed review before proposing or approving changes in this workspace.' : '');

  const decision = (event, plan) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const choice = event.nativeEvent.submitter.value;
    if (!window.confirm(`Record your decision to ${choice} this plan?`)) return;
    void save(async () => {
      unwrap(await db.from('fuel_plan_decisions').insert({ plan_id: plan.id,
        actor_role: staffId ? 'consultant' : 'client', decision: choice, feedback: String(data.get('feedback')).trim() || null }));
      plans.refresh();
    }, 'Decision recorded.');
  };

  function propose(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void save(async () => {
      const values = Object.fromEntries(Object.keys(labels).map(key => [key, Number(data.get(key))]));
      validatePlan(values);
      const rationale = String(data.get('rationale')).trim();
      if (!rationale) throw new Error('Record why you are proposing these targets.');
      const changed = Object.keys(labels).some(key => estimate.plan[key] !== values[key]);
      unwrap(await db.from('fuel_plans').insert({ ...values, client_id: clientId, goal: settings.goal,
        protein_basis: staffId && values.protein_g !== estimate.plan.protein_g ? 'consultant_override' : settings.protein_basis,
        rationale: changed ? rationale : estimate.rationale + ' ' + rationale }));
      plans.refresh();
    }, 'Proposal saved for client and consultant review.');
  }

  return (
    <section>
      <h4>Nutrition targets and adjustment history</h4>
      <p>Targets take effect only after the client and an authorized consultant approve the same proposal. This tool supports adult wellness planning with synthetic data.</p>
      <Feedback status={status} />
      {blocked && <p role="status">{blocked}</p>}
      {estimate.plan && !blocked && (
        <form key={JSON.stringify(estimate.plan)} onSubmit={propose}>
          <h5>{staffId ? 'Propose or override targets' : 'Propose estimated targets'}</h5>
          <p>{estimate.rationale}</p>
          <div className="intelligence-grid">
            {Object.entries(labels).map(([key,label]) => <label key={key}>{label}
              <input name={key} type="number" min={bounds[key][0]} max={bounds[key][1]} step="1"
                readOnly={!staffId} required defaultValue={estimate.plan[key]} />
            </label>)}
          </div>
          <label>{staffId ? 'Consultant rationale and feedback' : 'Reason for proposing this plan'}<textarea name="rationale" maxLength={1500} required /></label>
          <button disabled={busy}>Save proposal for review</button>
        </form>
      )}
      {plans.rows.map(plan => {
        const state = planState(plan);
        const decided = plan.fuel_plan_decisions?.some(item => item.actor_id === userId);
        return (
          <article key={plan.id}>
            <strong>{goals[plan.goal]} · {state}</strong>
            <small>{new Date(plan.created_at).toLocaleString()}</small>
            <Targets plan={plan} />
            <p className="preserve-lines">Protein basis · {plan.protein_basis.replaceAll('_',' ')}. {plan.rationale}</p>
            {plan.fuel_plan_decisions?.map(item => <p key={item.actor_id} className="preserve-lines">
              {item.actor_role}: {item.decision}{item.feedback ? ` · ${item.feedback}` : ''}
            </p>)}
            {!decided && state !== 'Declined' && state !== 'Approved' && (
              <form onSubmit={event => decision(event,plan)}>
                <label>Review feedback<textarea name="feedback" maxLength={1500} /></label>
                <div className="actions">
                  <button disabled={busy || !!blocked} value="approve">Approve proposal</button>
                  <button disabled={busy} value="decline">Decline proposal</button>
                </div>
              </form>
            )}
          </article>
        );
      })}
      <RecordState state={plans} empty="No proposed targets." />
    </section>
  );
}
