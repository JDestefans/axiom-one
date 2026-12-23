export const domains = Object.freeze([
  'Sleep', 'Energy', 'Nutrition habits', 'Hydration', 'Movement', 'Strength and mobility',
  'Recovery', 'Stress management', 'Mood', 'Focus', 'Social support', 'Daily routines',
]);

export const ratingLabels = ['Needs the most support', 'Needs support', 'Mixed', 'Going well', 'Going very well'];

export function summarizeRatings(ratings) {
  if (ratings.length !== domains.length ||
      ratings.some(rating => !Number.isInteger(rating) || rating < 1 || rating > 5)) {
    throw new Error('Choose a rating from 1 to 5 for each domain.');
  }
  return {
    mean: (ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length).toFixed(1),
    lowest: domains.filter((_, index) => ratings[index] === Math.min(...ratings)),
  };
}

export function localDate(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

export function mondayOf(date = new Date()) {
  const monday = new Date(date);
  monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
  return localDate(monday);
}

// A guide may choose among approved prompts. It has no access to persistence or care plans.
export const intakeSteps = Object.freeze([
  { key: 'priorities', label: 'What would you like to work on first?', required: true },
  { key: 'routines', label: 'What does a typical day look like?', required: true },
  { key: 'barriers', label: 'What makes your priorities difficult to work on?', required: true },
  { key: 'support', label: 'What support or accommodations would help?', required: false },
]);

export function nextIntakeStep(answers, guide = remaining => remaining[0]) {
  const remaining = intakeSteps.filter(step => !Object.hasOwn(answers, step.key)).map(step => step.key);
  if (!remaining.length) return null;
  const suggestion = guide(Object.freeze(remaining));
  const key = remaining.includes(suggestion) ? suggestion : remaining[0];
  return intakeSteps.find(step => step.key === key);
}

export const intakeChoices = {
  priorities: {
    'Body composition and fitness': ['Weight management','Muscle and strength','Endurance and conditioning','Mobility and balance','Training consistency','Sport performance','Recovery and soreness'],
    'Nutrition and energy': ['Meal planning','Protein and balanced meals','Hydration','Eating habits and appetite','Energy through the day','Nutrition around training'],
    'Sleep, stress and focus': ['Sleep schedule','Sleep quality','Stress and recovery','Focus and attention','Mental energy','Mood and emotional wellbeing','Screen time and digital habits'],
    'Daily life and coaching': ['Work-life balance','Habit building','Accountability','Social support','Healthy aging','Understanding wearable trends','Preparing questions about lab results','Discussing clinician-directed care with my care team'],
    'Still exploring': ['I’m not sure where to start'],
  },
  routines: {
    'Schedule': ['Regular daytime schedule','Shift work or irregular hours','Frequent travel','Caregiving or family commitments'],
    'Movement': ['Mostly seated','Active during the day','New to training','Train regularly','Returning after a break'],
    'Meals and recovery': ['Regular meals','Meal timing varies','Cook most meals','Often eat away from home','Consistent sleep schedule','Sleep timing varies'],
  },
  barriers: {
    'Practical barriers': ['Limited time','Budget or food access','Equipment or facility access','Travel or schedule changes','Limited support','Accessibility needs'],
    'Consistency and recovery': ['Low energy','Sleep disruption','Stress','Unsure what to do first','Hard to keep routines going','Pain, injury or a health concern to discuss with my care team','No major barrier right now'],
  },
  support: {
    'Coaching preferences': ['Small steps and simple instructions','A structured plan','Flexible routines','Regular check-ins','Help tracking progress','Help preparing questions for my coach','Accessible formats or accommodations','I’m not sure yet'],
  },
};

export function intakeConversationTopics(priorities) {
  const selected=new Set((priorities ?? '').split('\n').filter(line=>line.startsWith('• ')).map(line=>line.slice(2)));
  return Object.values(intakeChoices.priorities).flat().filter(label=>selected.has(label));
}

export function intakeConversationPrompt(topic) {
  return `My intake priority is ${topic}. Help me identify one practical wellness step and one question to discuss with my coach.`;
}
