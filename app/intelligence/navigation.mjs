export const clientSections = [
  { key:'today', label:'Today', panels:['overview'] },
  { key:'journey', label:'Journey', panels:['journey','goal-picker','intake','wellness','fuel','protocol','weekly'] },
  { key:'guide', label:'GUIDE', panels:['guide'] },
  { key:'progress', label:'Progress', panels:['vector','optimization','bio','measurements','photos'] },
  { key:'coach', label:'Coach', panels:['relationship','messages','profile'] },
];

export function sectionForPanel(panel) {
  return clientSections.find(section=>section.panels.includes(panel))??clientSections[0];
}

export const clientTools = {
  overview:['Today',''],
  'goal-picker':['Choose a goal','Start with one goal and see your first step.'],
  journey:['Your plan','See where you are and what comes next.'],
  intake:['Get started','Tell your coach about your goals, routines and support needs.'],
  wellness:['Daily check-in','Record sleep, energy, mood and stress.'],
  fuel:['Food & water','Log meals and hydration, or review your nutrition plan.'],
  protocol:['Routines','Review documented routines and add an update.'],
  weekly:['Weekly reflection','Share a win, a challenge and your next step.'],
  guide:['GUIDE','Ask a question or prepare for a coach review.'],
  vector:['Goals','Review what you’re working toward.'],
  optimization:['Wellness profile','Reflect on how you feel across key areas.'],
  bio:['Lab results','Review your results and see changes over time.'],
  measurements:['Measurements','Log weight and other measurements.'],
  photos:['Private photos','Manage your private progress photos.'],
  relationship:['Your coach','See your next review and feedback.'],
  messages:['Messages','Send an update or ask your coach a question.'],
  profile:['Profile & settings','Manage your profile, privacy, agreements and security.'],
};

export function clientView(value) {
  return Object.hasOwn(clientTools,value ?? '') ? value : 'overview';
}
