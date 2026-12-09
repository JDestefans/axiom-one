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
