const collections = {
  client_details:['client_id','preferred_name,pronouns,time_zone,communication_preference,priorities,accessibility_needs,background'],
  intake_assessments:['id','id,version,priorities,routines,barriers,support,submitted_at'],
  optimization_assessments:['id','id,version,ratings,submitted_at'],
  vector_goals:['id','id,title,success_measure,target_date,status,created_at'],
  protocol_entries:['id','id,title,documentation,created_at'],
  protocol_logs:['id','id,protocol_id,adherence,side_effects,outcome,recorded_at'],
  body_measurements:['id','id,measured_on,weight_kg,waist_cm,hips_cm,chest_cm'],
  wellness_entries:['recorded_on','recorded_on,sleep_hours,energy,mood,stress,notes'],
  weekly_checkins:['week_of','week_of,wins,challenges,next_step,submitted_at'],
  client_messages:['id','id,sender_id,consultant_id,body,sent_at'],
  bio_reports:['id','id,file_name,media_type,file_bytes,sha256,laboratory,created_at'],
  bio_observations:['id','id,biomarker_code,canonical_value,canonical_unit,raw_name,raw_value,raw_unit,observed_at,laboratory,reference_low,reference_high,notes,source,report_id,confirmed_at'],
  bio_monitoring:['biomarker_code','biomarker_code,tracked,baseline,baseline_on'],
  fuel_entries:['id','id,logged_on,meal,label,kcal,protein_g,carbs_g,fat_g,fiber_g,water_ml,sodium_mg,potassium_mg,magnesium_mg,created_at'],
  fuel_checkins:['logged_on','logged_on,complete_log,hunger,satiety,recovery,activity_minutes,performance_notes,symptoms,notes'],
  fuel_library:['id','id,name,kind,items,created_at'],
  fuel_plans:['id','id,goal,kcal,protein_g,carbs_g,fat_g,fiber_g,water_ml,protein_basis,rationale,created_at'],
  guide_conversations:['id','id,title,mode,created_at'],
  guide_turns:['id','id,conversation_id,message,response,provider,model,prompt_version,created_at'],
  guide_shared_summaries:['id','id,conversation_id,summary,shared,created_at'],
  core_client_guidance:['id','id,topic,created_at'],
  sharing_consents:['client_id','granted,version,changed_at'],
  client_intelligence_consents:['client_id','granted,version'],
  bio_consents:['client_id','granted,version'],
  fuel_consents:['client_id','granted,version'],
  guide_consents:['client_id','guide_enabled,core_enabled'],
};

const journeyCollections = {
  weekly_coach_reviews:['id','id,week_of,consultant_id,observation,proposed_action,created_at,weekly_review_responses(decision,created_at)'],
  journey_intake_drafts:['client_id','priorities,routines,barriers,support'],
  journey_transitions:['id','phase,rationale,review_on,created_at'],
  journey_assignments:['id','title,purpose,criteria,due_on,destination,priority,created_at'],
  journey_action_events:['id','action_key,action_day,status,rescheduled_for,created_at'],
};
const pageSize = 200;

async function activeClient(db, expectedId) {
  const {data,error} = await db.auth.getUser();
  const user = data?.user;
  if (error || !user || user.id !== expectedId || user.app_metadata?.axiom_temporary_password === true) {
    throw new Error('Sign in again before downloading records.');
  }
  const profile = await db.from('profiles').select('id,role,active,display_name').eq('id',expectedId).maybeSingle();
  if (profile.error || profile.data?.role !== 'client' || !profile.data.active) {
    throw new Error('Client export is unavailable for this account.');
  }
  return profile.data;
}

export async function exportClientRecords(db, clientId) {
  await activeClient(db,clientId);
  const records = {};
  const limitedCollections = [];
  let size = 0;
  for (const [table,[key,fields]] of Object.entries({...collections,...journeyCollections})) {
    const rows = [];
    for (let page=0;page<10;page++) {
      let query=db.from(table).select([...new Set([key,...fields.split(',')])].join(',')).eq('client_id',clientId);
      if (rows.length) query=query.gt(key,rows.at(-1)[key]);
      const result=await query.order(key).limit(pageSize);
      if (page===0 && Object.hasOwn(journeyCollections,table) && result.error?.code==='PGRST205') break;
      if (result.error || !Array.isArray(result.data)) throw new Error('Unable to retrieve all requested record categories. Try again.');
      size+=JSON.stringify(result.data).length;
      if (size>8_000_000) throw new Error('This export is too large for your device. Request a full copy through support.');
      rows.push(...result.data);
      if (result.data.length<pageSize) break;
      if (page===9) limitedCollections.push(table);
    }
    records[table]=rows;
  }
  const profile=await activeClient(db,clientId);
  return {version:1, exported_at:new Date().toISOString(), profile:{display_name:profile.display_name},
    scope:'Client workspace records. Saved files and separate agreement receipts are available in their own workspaces.',
    limited_collections:limitedCollections,records};
}
