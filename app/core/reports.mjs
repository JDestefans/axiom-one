const observations = [
  'bio_observations','bio_monitoring','protocol_entries','protocol_logs','vector_goals',
  'body_measurements','wellness_entries','weekly_checkins','intake_assessments',
  'optimization_assessments','fuel_entries',
];

export const reportTemplates = {
  intake:{label:'Initial client assessment',days:180,sources:['intake_assessments']},
  baseline:{label:'Baseline optimization profile',days:180,sources:['optimization_assessments','bio_monitoring','body_measurements']},
  weekly:{label:'Weekly progress summary',days:7,sources:observations},
  monthly:{label:'Monthly progress report',days:30,sources:observations},
  bio:{label:'Biological trend report',days:90,sources:['bio_observations','bio_monitoring']},
  fuel:{label:'Nutrition adherence report',days:30,sources:['fuel_entries']},
  goals:{label:'Goal progress report',days:90,sources:['vector_goals','weekly_checkins']},
  comprehensive:{label:'Coaching progress report',days:90,sources:observations},
};
