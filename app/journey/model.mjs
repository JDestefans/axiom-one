export const phases = [
  ['discover','Discover','Tell your coach what you want to change and what support would help.'],
  ['establish','Establish','Record your usual habits so you and your coach have a starting point.'],
  ['design','Design','Review your baseline and agree on the first plan together.'],
  ['execute','Execute','Practice the daily actions that support your approved goals.'],
  ['evolve','Evolve','Review what is working and agree on the next adjustment.'],
  ['sustain','Sustain','Keep the routines that work and decide when to set a new objective.'],
];

export const phaseDetails = id => phases.find(([key]) => key === id) ?? phases[0];

export function journeyPhase(events, baseline, approved) {
  const explicit = events[0]?.phase;
  if (explicit) return phaseDetails(explicit);
  if (['start','extend','restart','reassess','review'].includes(baseline?.action)) return phaseDetails('establish');
  if (approved) return phaseDetails('execute');
  if (['approve','waive'].includes(baseline?.action)) return phaseDetails('design');
  if (baseline?.action === 'maintain') return phaseDetails('sustain');
  return phaseDetails('discover');
}

const standard = {
  intake:['Share your starting point','Help your coach understand what you want to work on.','Submit the guided intake.','intake'],
  nutrition:['Log food and water','See how daily habits compare with your starting point or agreed plan.','Record meals and water for the day.','fuel'],
  wellness:['Check in with yourself','Give your next review context about energy and recovery.','Record sleep, energy and mood.','wellness'],
  measurement:['Record your starting measurements','Build a comparable record over time.','Log a measurement using your usual routine.','measurements'],
  reflection:['Prepare your weekly reflection','Bring wins, obstacles and a question to your coach.','Submit the weekly check-in.','weekly'],
};

export function planDay({phase,day,assignments,events,tracked,intakeDone,weekDone}) {
  const keys = phase === 'discover' ? (intakeDone ? [] : ['intake'])
    : phase === 'establish' ? ['nutrition','wellness','measurement']
    : phase === 'design' ? ['reflection']
    : ['nutrition','wellness',...(!weekDone ? ['reflection'] : [])];
  const delayed = events.filter(row=>row.rescheduled_for===day && Object.hasOwn(standard,row.action_key));
  const generated = [...new Set([...keys,...delayed.map(row=>row.action_key)])].map(key => {
    const [title,purpose,criteria,destination] = standard[key];
    return {key,title,purpose,criteria,destination,source:'Journey',due_on:delayed.find(row=>row.action_key===key)?.action_day ?? day,priority:'routine'};
  });
  const result = [];
  const seen = new Set();
  const assigned = assignments.filter(row=>row.due_on<=day)
    .map(row=>({...row,key:row.id,source:'Your coach'}));
  for (const action of [...assigned, ...generated]) {
    const historical = events.filter(row=>row.action_key===action.key && row.action_day===action.due_on);
    const latest = historical[0];
    const status = latest?.status ?? (tracked.has(action.key) ? 'completed' : 'pending');
    const due = latest?.rescheduled_for ?? action.due_on;
    if (due!==day && !(action.source==='Your coach' && status==='pending')) continue;
    if (seen.has(action.destination)) continue;
    seen.add(action.destination);
    result.push({...action,status:status==='rescheduled' && due===day ? 'pending' : status});
  }
  return result.sort((a,b)=>Number(b.priority==='focus')-Number(a.priority==='focus'));
}
