export const guidance = {
  wellness_log: 'Try keeping a brief record of sleep, energy, and recovery before your next check-in.',
  meal_log: 'Bring a complete food log and one question about your agreed targets to your next review.',
  goal_checkin: 'Choose one small step toward your current goal and record what made it easier or harder.',
  prepare_questions: 'Write down what changed, when you noticed it, and what you want to ask your healthcare professional.',
};

export const panelsForSource = {
  bio_observations:'bio',bio_monitoring:'bio',protocol_entries:'protocol',protocol_logs:'protocol',
  body_measurements:'measurements',wellness_entries:'wellness',weekly_checkins:'weekly',
  vector_goals:'vector',client_messages:'messages',fuel_entries:'fuel',fuel_plans:'fuel-plans',
  intake_assessments:'intake',optimization_assessments:'optimization',bio_reports:'bio-reports',
};

export function priorityReasons(row, today) {
  const signals = [];
  const add = (count, label, panel) => { if (Number(count)>0) signals.push({ count:Number(count),label,panel }); };
  add(row.symptom_reports,'Symptom reports for review','protocol');
  add(row.lab_reports,'New lab reports','bio-reports');
  add(row.unread_messages,'Client messages for review','messages');
  add(row.weekly_checkins,'Weekly check-ins for review','weekly');
  add(row.pending_actions,'Outstanding case or nutrition actions','core-case');
  add(row.goal_milestones,'Goal milestones due within 7 days or overdue','vector');
  if (row.assessment_due && row.assessment_due<=today) signals.push({count:1,label:'Intake review due by 90-day schedule',panel:'intake'});
  return signals;
}

export function portfolioOrder(rows,{query='',filter='all',sort='priority',today}={}) {
  return rows.filter(row=>row.display_name.toLowerCase().includes(query.trim().toLowerCase()) &&
    (filter==='all' || (filter==='priority' && priorityReasons(row,today).length>0) ||
      (filter==='assessment'&&row.assessment_due&&row.assessment_due<=today) ||
      (filter==='symptoms'&&Number(row.symptom_reports)>0)))
    .slice().sort((a,b)=>{
      if (sort==='name') return a.display_name.localeCompare(b.display_name);
      if (sort==='recent') return Date.parse(b.last_activity??'1970-01-01')-Date.parse(a.last_activity??'1970-01-01');
      return Number(Number(b.symptom_reports)>0)-Number(Number(a.symptom_reports)>0) ||
        Number(Number(b.lab_reports)>0)-Number(Number(a.lab_reports)>0) ||
        priorityReasons(b,today).length-priorityReasons(a,today).length || a.display_name.localeCompare(b.display_name);
    });
}

export function dateShift(day, offset) {
  return new Date(Date.parse(day)+offset*86400000).toISOString().slice(0,10);
}

export function compareWindows(events, anchor, windowDays) {
  const start=dateShift(anchor,-windowDays), finish=dateShift(anchor,windowDays);
  const bins=new Map();
  for(const row of events) {
    if (row.value==null || !row.unit || row.category==='BIO baseline' || row.event_on<start || row.event_on>finish ||
        row.event_on===anchor || !Number.isFinite(Number(row.value))) continue;
    const key=`${row.category}:${row.label}:${row.unit}`;
    const group=bins.get(key)??{label:row.label,category:row.category,unit:row.unit,before:[],after:[]};
    group[row.event_on<anchor?'before':'after'].push(row);
    bins.set(key,group);
  }
  const avg=rows=>rows.length ? rows.reduce((sum,row)=>sum+Number(row.value),0)/rows.length : null;
  return [...bins.values()].map(group=>{
    const before=avg(group.before);
    const after=avg(group.after);
    return {...group,beforeMean:before,afterMean:after,delta:before==null||after==null?null:after-before};
  });
}

export function compareBaselines(events) {
  const baselines=events.filter(row=>row.category==='BIO baseline'&&row.value!=null);
  return baselines.flatMap(baseline=>{
    const current=events.filter(row=>row.category==='BIO'&&row.label===baseline.label&&row.unit===baseline.unit&&row.value!=null)
      .sort((a,b)=>b.event_on.localeCompare(a.event_on))[0];
    if (!current || current.event_on<baseline.event_on) return [];
    return [{ baseline,current,delta:Number(current.value)-Number(baseline.value) }];
  });
}

export const coreTopics = {
  case_summary:'Case summary', portfolio:'Portfolio priorities', longitudinal:'90-day progress', bio_trends:'Biomarker comparisons',
  nutrition_adherence:'Nutrition adherence', intervention_outcomes:'Intervention follow-up',
  research:'Research preparation', quality:'Missing information', review_queue:'Review priorities',
  goal_review:'Goal milestones', provider_questions:'Questions for healthcare providers', progress_report:'Weekly progress report',
};

export function coreIntent(text, hasClient) {
  if (!hasClient || /which clients|portfolio|my caseload/i.test(text)) return 'portfolio';
  if (/provider questions|healthcare provider|questions for/i.test(text)) return 'provider_questions';
  if (/weekly.*report|progress report/i.test(text)) return 'progress_report';
  if (/biomarker|laborator|baseline/i.test(text)) return 'bio_trends';
  if (/nutrition|meal|calorie|macro/i.test(text)) return 'nutrition_adherence';
  if (/intervention|protocol|adverse|after .*change/i.test(text)) return 'intervention_outcomes';
  if (/goal|stall|milestone/i.test(text)) return 'goal_review';
  if (/missing|incomplete|monitor/i.test(text)) return 'quality';
  if (/90 days|longitudinal|trend|progress/i.test(text)) return 'longitudinal';
  if (/queue|review priorit/i.test(text)) return 'review_queue';
  if (/research|evidence/i.test(text)) return 'research';
  return 'case_summary';
}
