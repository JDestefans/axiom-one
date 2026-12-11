const sources = {
  profile: ['client_details', 'preferred_name,priorities', null, 'client_id', 1],
  intake: ['intake_assessments', 'id,version,priorities,routines,barriers,submitted_at', 'submitted_at'],
  optimization: ['optimization_assessments', 'id,version,ratings,submitted_at', 'submitted_at'],
  goals: ['vector_goals', 'id,title,status,target_date', 'created_at'],
  protocols: ['protocol_entries', 'id,title,documentation,created_at', 'created_at'],
  biology: ['bio_observations', 'id,biomarker_code,canonical_value,canonical_unit,observed_at', 'observed_at'],
  nutrition: ['fuel_entries', 'id,logged_on,meal,kcal,protein_g,carbs_g,fat_g,fiber_g,water_ml', 'created_at'],
  nutritionCheckins: ['fuel_checkins', 'logged_on,complete_log,hunger,satiety,recovery,activity_minutes', 'logged_on'],
  wellness: ['wellness_entries', 'recorded_on,sleep_hours,energy,mood,stress', 'recorded_on'],
  measurements: ['body_measurements', 'id,measured_on,weight_kg,waist_cm', 'measured_on'],
};

export async function loadClientContext(db, clientId, scopes) {
  const auth = await db.auth.getUser();
  if (auth.error || !auth.data?.user) throw new Error('A verified session is required.');
  const allowed = await db.rpc('fuel_context_allowed', { target: clientId });
  if (allowed.error || allowed.data !== true) throw new Error('Client context is unavailable.');
  const requested = [...new Set(scopes)];
  if (!requested.length || requested.some(scope => !Object.hasOwn(sources, scope))) throw new Error('Choose supported context scopes.');
  const results = await Promise.all(requested.map(async scope => {
    const [table, fields, order, owner = 'client_id', limit = 5] = sources[scope];
    let query = db.from(table).select(fields).eq(owner, clientId);
    if (order) query = query.order(order, { ascending: false });
    const response = await query.limit(limit);
    if (response.error) throw new Error(`Unable to load ${scope} context.`);
    return [scope, { source: table, records: response.data ?? [] }];
  }));
  const current = await db.rpc('fuel_context_allowed', { target: clientId });
  if (current.error || current.data !== true) throw new Error('Client context access changed.');
  return { version: 'client-context-v1', clientId, requestedBy: auth.data.user.id,
    retrievedAt: new Date().toISOString(), sections: Object.fromEntries(results) };
}

export function prepareReviewOutput(service, context, { summary, evidence }, { now = () => new Date() } = {}) {
  if (!['AXIOM//GUIDE', 'AXIOM//CORE'].includes(service) || typeof summary !== 'string' ||
      summary.trim().length < 1 || summary.length > 2000 || !Array.isArray(evidence) || !evidence.length || evidence.length > 20) {
    throw new Error('Invalid structured review candidate.');
  }
  const references = evidence.map(({ scope, index }) => {
    if (!Object.hasOwn(context.sections, scope) || !Number.isInteger(index) || index < 0 ||
      index >= context.sections[scope].records.length) throw new Error('Evidence must reference authorized context.');
    const section = context.sections[scope];
    const record = section.records[index];
    const row = record.id ?? record.logged_on ?? record.recorded_on ?? (scope === 'profile' ? context.clientId : null);
    if (!row) throw new Error('Evidence needs a stable record identifier.');
    return { scope, table: section.source, row };
  });
  return { version: 'review-candidate-v1', service, clientId: context.clientId, requestedBy: context.requestedBy,
    createdAt: now().toISOString(), contextRetrievedAt: context.retrievedAt,
    summary: summary.trim(), references, status: 'requires_human_review' };
}
