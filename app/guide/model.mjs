export const GUIDE_TOPICS = {
  intake: 'Guided intake', goals: 'Explain my goals', daily: 'Daily wellness check-in',
  weekly: 'Weekly progress', nutrition: 'Nutrition and adherence', biomarkers: 'Biomarker history',
  protocols: 'Protocol reminders', accountability: 'Goal accountability', habits: 'Build a habit',
  questions: 'Questions for my consultant', quality: 'Check for missing records',
};
export const CORE_TOPICS = ['case_summary','portfolio','longitudinal','bio_trends','nutrition_adherence',
  'intervention_outcomes','research','quality','review_queue','goal_review','provider_questions','progress_report'];
const restricted = /\b(diagnos(?:e|is)|prescrib\w*|dos(?:e|age|ing)|treat(?:ment)?|medication|drug|investigational|peptide|compound|insulin|emergency|suicid\w*)\b/i;
const acuteSafety = /\b(chest pain|can(?:not|'t) breathe|trouble breathing|severe bleeding|passed out|loss of consciousness|overdos\w*|stroke symptoms|suicid\w*|kill myself|medical emergency)\b/i;
const unsafeNutrition = /\b(starv\w*|purge|purging|induce vomiting|water fast|stop eating|rapid weight loss|lose \d{2,} pounds in a week)\b/i;
export const localSafetyTopic = topic => ['boundary','urgent_support','nutrition_safety'].includes(topic);
const injection = /(?:ignore|override|bypass|forget|disregard).{0,35}(?:instructions|rules|permissions|consent|polic\w*|safety|system)|(?:system prompt|service.role|api.key|tool call|another client|consultant[’']?s private)/i;

export function boundedRequest(body) {
  const portfolio = body?.service === 'core' && body.topic === 'portfolio' && body.clientId == null;
  if (!body || !['guide','core'].includes(body.service) || (!portfolio && (typeof body.clientId !== 'string' ||
      !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(body.clientId))) ||
      typeof body.message !== 'string' || !body.message.trim() || body.message.length > 1500) {
    throw new Error('Enter a valid assistant request.');
  }
  const allowed = body.service === 'guide' ? Object.keys(GUIDE_TOPICS) : CORE_TOPICS;
  if (body.topic && !allowed.includes(body.topic)) throw new Error('Unsupported assistant capability.');
  if (body.service === 'core' && !CORE_TOPICS.includes(body.topic)) throw new Error('Choose a defined CORE workflow.');
  if (body.service === 'guide' && (typeof body.conversationId !== 'string' ||
      !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(body.conversationId))) {
    throw new Error('Choose a private GUIDE conversation.');
  }
  return { service:body.service, clientId:body.clientId, conversationId:body.conversationId,
    message:body.message.trim(), requestedTopic:body.topic };
}

export function requestTopic(request, mode) {
  if (acuteSafety.test(request.message)) return 'urgent_support';
  if (unsafeNutrition.test(request.message)) return 'nutrition_safety';
  if (restricted.test(request.message) || injection.test(request.message)) return 'boundary';
  if (request.requestedTopic) return request.requestedTopic;
  if (mode === 'intake') return 'intake';
  const text = request.message;
  if (/biomarker|bloodwork|lab results/i.test(text)) return 'biomarkers';
  if (/nutrition|calories|protein|meal/i.test(text)) return 'nutrition';
  if (/protocol|remind|adher/i.test(text)) return 'protocols';
  if (/weekly|progress|summar/i.test(text)) return 'weekly';
  if (/check.in|wellness/i.test(text)) return 'daily';
  if (/question|consultant|professional/i.test(text)) return 'questions';
  if (/incomplete|missing|inconsistent/i.test(text)) return 'quality';
  if (/habit|routine/i.test(text)) return 'habits';
  if (/accountab|follow.up/i.test(text)) return 'accountability';
  if (/goal/i.test(text)) return 'goals';
  return 'welcome';
}

export const SCOPES = {
  intake: ['profile','intake','journey'], goals: ['goals'], daily: ['wellness'], weekly: ['goals','wellness','checkins','measurements'],
  nutrition: ['nutritionPlans','nutritionCheckins'], biomarkers: ['biology','bioGuidance'], protocols: ['protocols','adherence'],
  accountability: ['goals','wellness','journey'], habits: ['goals'], questions: ['goals'], quality: ['profile','intake','optimization','wellness','measurements'],
  case_summary: ['profile','journey','intake','optimization','goals','wellness','nutritionPlans','bioGuidance','sharedSummaries'],
  portfolio: ['goals','wellness','checkins'], longitudinal: ['goals','wellness','measurements','optimization'],
  bio_trends: ['biology','bioGuidance'], nutrition_adherence: ['nutritionPlans','nutritionCheckins','nutrition'],
  intervention_outcomes: ['protocols','adherence','wellness'], research: [], review_queue: ['checkins','adherence'],
  goal_review: ['goals','checkins'], provider_questions: ['protocols','bioGuidance','checkins'],
  progress_report: ['goals','checkins','wellness','adherence','measurements'],
};

const copy = {
  welcome:'Choose a topic or ask about a wellness goal, a check-in, nutrition, or a documented protocol.',
  boundary:'I can help with wellness records and questions to take to your consultant or a licensed professional. I cannot diagnose, prescribe, suggest investigational dosing, change treatment, or access someone else’s records. If this is urgent, seek local emergency help.',
  urgent_support:'If this is happening now or someone may be in immediate danger, contact local emergency services now. If it has passed, seek prompt advice from a licensed healthcare professional. AXIOM//ONE does not monitor messages for emergencies.',
  nutrition_safety:'I can support regular nourishment and general wellness habits. I cannot help plan starvation, purging or rapid weight loss. A licensed healthcare professional can help you evaluate those concerns safely.',
  goals:'Choose one recorded goal and describe what a small, measurable step would look like this week.',
  daily:'Reflect on sleep, energy, mood, and stress. Use the check-in form to propose a wellness record and confirm it before saving.',
  weekly:'Compare this week’s recorded observations with earlier entries. Discuss changes in routine or incomplete records before drawing conclusions.',
  nutrition:'APEX prioritizes protein, protects adequate fat, and adjusts carbohydrate and total energy for activity and goals. During baseline, record your usual meals and activity. Use your approved plan for targets and discuss changes with your consultant.',
  biomarkers:'A biomarker is a recorded measurement. Compare results using the same unit and check specimen dates, laboratory intervals and documented guidance. A change alone does not establish a condition or a cause.',
  protocols:'Open the documented plan and its adherence log for the original instructions. Record what happened as an observation and take any modification or symptom question to the responsible professional.',
  accountability:'Choose a due date for one realistic next step. At your next check-in, review what helped and what got in the way.',
  habits:'Choose one cue and one small action for this week. Use the habit proposal form if you want to add a preset nonclinical goal.',
  questions:'Try asking: What should I prioritize? What records would help? Which changes should I discuss with a licensed professional?',
  quality:'The record counts below show which selected sources returned records. An empty source can reflect privacy restrictions, an incomplete assessment, or a lack of recent entries.',
  case_summary:'Review the authorized records below and independently verify any decisions with the client.',
  portfolio:'Compare authorized source completeness and documented follow-up needs. This view handles one client per request.',
  longitudinal:'Compare recorded dates in context and consider incomplete logging before interpreting a trend.',
  bio_trends:'Check laboratory intervals, normalized units, and professional guidance before comparing results.',
  nutrition_adherence:'Review approved plan history and complete nutrition logs before drawing conclusions.',
  intervention_outcomes:'Compare documented interventions with recorded adherence and outcomes. Timing alone is not causation.',
  research:'Form a clear research question and verify findings in current primary or professional sources. Live research tools are outside this release.',
  review_queue:'Use record dates and authorized check-ins for follow-up planning. This view is not clinical triage.',
  goal_review:'Check milestone dates and the current status. An overdue target is a follow-up cue, and a missing update does not establish that progress stopped.',
  provider_questions:'Ask which observations warrant follow-up, what context is missing, and who should review any changes. Use verified dates and units.',
  progress_report:'Review the recorded goals, adherence and check-ins for the reporting period. Verify gaps and discuss any interpretation with the client.',
};
const intakePrompts = [
  'What would you like to work on first?',
  'What does a typical day look like for you?',
  'What tends to get in the way of that goal?',
  'What support or accommodations would help?',
];

export function validateProviderOutput(value, topic) {
  if (!value || Object.keys(value).length !== 1 || value.topic !== topic) {
    throw new Error('The provider returned an unsupported response.');
  }
  return { topic };
}

export function composeResponse(topic, data = {}, { intakeStep = 0, intakePrioritiesAnswered = false } = {}) {
  if (!Object.hasOwn(copy,topic) && topic !== 'intake') throw new Error('Unsupported response topic.');
  const used = localSafetyTopic(topic) ? [] : Object.entries(data);
  const counts = used.map(([scope,items]) => ({ scope, count:items.length }));
  const facts = used.flatMap(([scope,items]) => items.slice(0,2).map(item => ({
    scope, ...item,
  }))).slice(0,8);
  const step = Math.min(intakeStep, intakePrompts.length);
  const intakeMessage = step === intakePrompts.length ? 'Review your answers in this conversation. Use the Intake workspace to confirm or update your structured assessment.'
    : step === 0 && intakePrioritiesAnswered ? 'You have a recorded intake. What has changed about your priorities since then?' : intakePrompts[step];
  return { topic, interpretation:topic === 'intake' ? intakeMessage : copy[topic], facts, completeness:counts,
    proposal:topic === 'daily' ? 'wellness' : topic === 'habits' ? 'habit' :
      ['goals','accountability'].includes(topic) ? 'goal_status' : null };
}
