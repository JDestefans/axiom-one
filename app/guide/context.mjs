import { SCOPES } from './model.mjs';

const definitions = {
  journey: ['journey_transitions','id,phase,review_on,created_at','created_at','id'],
  profile: ['client_details','client_id,preferred_name,communication_preference,time_zone,priorities',null,'client_id'],
  intake: ['intake_assessments','id,version,submitted_at','submitted_at','id'],
  optimization: ['optimization_assessments','id,version,ratings,submitted_at','submitted_at','id'],
  goals: ['vector_goals','id,title,status,target_date,created_at','created_at','id'],
  protocols: ['protocol_entries','id,title,created_at','created_at','id'],
  adherence: ['protocol_logs','id,adherence,recorded_at','recorded_at','id'],
  biology: ['bio_observations','id,biomarker_code,canonical_value,canonical_unit,observed_at,reference_low,reference_high','observed_at','id'],
  bioGuidance: ['bio_guidance','id,kind,biomarker_code,low,high,recorded_at','recorded_at','id'],
  nutritionPlans: ['fuel_plans','id,goal,created_at,fuel_plan_decisions(actor_role,decision)','created_at','id'],
  nutritionCheckins: ['fuel_checkins','logged_on,complete_log,hunger,satiety,recovery,submitted_at','submitted_at','logged_on'],
  nutrition: ['fuel_entries','id,logged_on,kcal,protein_g,created_at','created_at','id'],
  wellness: ['wellness_entries','recorded_on,sleep_hours,energy,mood,stress','recorded_on','recorded_on'],
  checkins: ['weekly_checkins','week_of,submitted_at','submitted_at','week_of'],
  measurements: ['body_measurements','id,measured_on,weight_kg','measured_on','id'],
  sharedSummaries: ['guide_shared_summaries','id,created_at,shared','created_at','id'],
};

export async function guideAuthorization(db, clientId, service) {
  const result = await db.rpc('guide_authorized',{ target:clientId, service_name:service });
  return !result.error && result.data === true;
}

export async function loadGuideContext(db, clientId, service, topic) {
  if (!await guideAuthorization(db,clientId,service)) throw new Error('AI access is unavailable.');
  const scopes = (SCOPES[topic] ?? []).filter(scope => scope !== 'sharedSummaries' || service === 'core');
  const results = await Promise.all(scopes.map(async scope => {
    const [source, fields, order, id] = definitions[scope];
    let query = db.from(source).select(fields).eq('client_id',clientId);
    if (scope === 'sharedSummaries') query = query.eq('shared',true);
    if (order) query = query.order(order,{ascending:false});
    const {data,error} = await query.limit(['profile','journey'].includes(scope) ? 1 : 4);
    if (scope === 'journey' && error?.code === 'PGRST205') return [scope,[]];
    if (error) throw new Error('A requested context source is unavailable.');
    return [scope,(data ?? []).map(row => ({
      source, id:String(row[id]), timestamp:order ? row[order] ?? null : null, authorization:'authorized_at_retrieval',
      quality:[
        ...(!order || !row[order] ? ['timestamp_unavailable'] : []),
        ...(scope === 'biology' && row.reference_low == null && row.reference_high == null ? ['lab_limits_missing'] : []),
        ...(scope === 'nutritionCheckins' && !row.complete_log ? ['incomplete_log'] : []),
        ...(scope === 'measurements' && row.weight_kg == null ? ['weight_missing'] : []),
      ],
      display: recordFact(scope,row),
    }))];
  }));
  if (!await guideAuthorization(db,clientId,service)) throw new Error('AI access changed while retrieving context.');
  return Object.fromEntries(results);
}

function recordFact(scope,row) {
  switch(scope) {
    case 'journey': return `Coach-recorded journey phase · ${row.phase}${row.review_on ? ` · review ${row.review_on}` : ''}`;
    case 'profile': return 'A client profile is available.';
    case 'intake': return `An intake assessment was submitted (${row.version}).`;
    case 'optimization': return `An optimization assessment contains ${row.ratings?.length ?? 0} self-ratings.`;
    case 'goals': return `${row.title} · status ${row.status}`;
    case 'protocols': return `Documented protocol · ${row.title}`;
    case 'adherence': return `Recorded adherence · ${row.adherence}`;
    case 'biology': return `${row.biomarker_code} · ${row.canonical_value} ${row.canonical_unit}`;
    case 'bioGuidance': return `Documented ${row.kind.replaceAll('_',' ')} · ${row.biomarker_code}`;
    case 'nutritionPlans': {
      const roles = new Set((row.fuel_plan_decisions ?? []).filter(item=>item.decision==='approve').map(item=>item.actor_role));
      const declined = (row.fuel_plan_decisions ?? []).some(item=>item.decision==='decline');
      return `Plan goal · ${row.goal}; ${declined?'declined':roles.has('client')&&roles.has('consultant')?'dual approval recorded':'approval pending'}`;
    }
    case 'nutritionCheckins': return row.complete_log ? 'Nutrition check-in records a complete log.' : 'Nutrition check-in records an incomplete log.';
    case 'nutrition': return `Food entry · ${row.kcal} kcal and ${row.protein_g} g protein recorded.`;
    case 'wellness': return `Sleep ${row.sleep_hours} h · energy ${row.energy}/5 · mood ${row.mood}/5 · stress ${row.stress}/5`;
    case 'measurements': return row.weight_kg == null ? 'Measurement without a weight value.' : `Weight · ${row.weight_kg} kg`;
    case 'checkins': return 'A weekly check-in was submitted.';
    case 'sharedSummaries': return 'A client-approved conversation summary is available in the consultant’s shared GUIDE view.';
    default: throw new Error('Unexpected context scope.');
  }
}
