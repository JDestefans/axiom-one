export const goals = {
  fat_loss: 'Fat loss', maintenance: 'Maintenance', muscle: 'Muscle development',
  recomposition: 'Recomposition', endurance: 'Endurance', wellness: 'General wellness',
};
export const activityFactors = { low: 1.2, light: 1.35, moderate: 1.5, high: 1.65 };
export const bounds = {
  kcal: [1500, 5000], protein_g: [40, 300], carbs_g: [100, 800], fat_g: [35, 220],
  fiber_g: [15, 70], water_ml: [1500, 4500],
};
export const metrics = [
  ['kcal', 'Calories', 6000], ['protein_g', 'Protein (g)', 400], ['carbs_g', 'Carbohydrate (g)', 900],
  ['fat_g', 'Fat (g)', 400], ['fiber_g', 'Fiber (g)', 150], ['water_ml', 'Water (mL)', 10000],
  ['sodium_mg', 'Sodium (mg)', 20000], ['potassium_mg', 'Potassium (mg)', 20000], ['magnesium_mg', 'Magnesium (mg)', 10000],
];

export const poundsToKg = pounds => pounds * 0.45359237;
export const kgToPounds = kg => kg / 0.45359237;
export const inchesToCm = inches => inches * 2.54;
export const cmToInches = cm => cm / 2.54;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const round = Math.round;
const mean = numbers => numbers.reduce((sum, number) => sum + number, 0) / numbers.length;

export function validatePlan(plan) {
  for (const [key, [min, max]] of Object.entries(bounds)) {
    if (!Number.isInteger(plan[key]) || plan[key] < min || plan[key] > max) {
      throw new Error(`Check the ${key.replaceAll('_', ' ')} limit (${min}–${max}). A qualified clinician can review needs outside these limits.`);
    }
  }
  const total = plan.protein_g * 4 + plan.carbs_g * 4 + plan.fat_g * 9;
  if (Math.abs(total - plan.kcal) > 50 || plan.fat_g * 9 < plan.kcal * .2 || plan.fat_g * 9 > plan.kcal * .4) {
    throw new Error('Match macronutrients to calories within 50 kcal and keep fat between 20% and 40% of energy.');
  }
  return plan;
}

export function estimate(settings) {
  if (!settings || settings.review_hold) return { hold: 'Planning is paused. Seek licensed clinical or dietetic review before changing intake.' };
  const weight = Number(settings.weight_kg);
  const height = Number(settings.height_cm);
  const age = Number(settings.age);
  if (age < 18 || age > 100 || !Number.isFinite(age) || weight < 35 || weight > 400 || height < 120 || height > 230 ||
    !Number.isFinite(weight) || !Number.isFinite(height) || !activityFactors[settings.activity]) return { hold: 'Enter valid adult planning measurements.' };

  const fatPercent = Number(settings.body_fat_pct);
  const lean = settings.body_fat_reliable && fatPercent >= 4 && fatPercent <= 70 ? weight * (1 - fatPercent / 100) : null;
  const mifflin = 10 * weight + 6.25 * height - 5 * age + (settings.formula_input === 'male_constant' ? 5 : -161);
  const katch = lean === null ? null : 370 + 21.6 * lean;
  const basal = katch ?? mifflin;
  const exercise = Number(settings.exercise_kcal);
  const tdee = basal * activityFactors[settings.activity] + exercise;
  const bmi = weight / ((height / 100) ** 2);
  const goalBMI = settings.goal_weight_kg ? Number(settings.goal_weight_kg) / ((height / 100) ** 2) : null;
  const energy = { mifflin: round(mifflin), katch: katch === null ? null : round(katch), basal: round(basal),
    tdee: round(tdee), low: round(tdee * .85), high: round(tdee * 1.15), exercise };
  if (bmi < 18.5 || (goalBMI !== null && goalBMI < 18.5)) {
    return { ...energy, hold: 'The current or goal weight needs licensed clinical or dietetic review before changing intake.' };
  }
  const adjustment = settings.goal === 'fat_loss' ? -Math.min(250, tdee * .1)
    : settings.goal === 'muscle' ? Math.min(200, tdee * .08) : settings.goal === 'endurance' ? Math.min(150, tdee * .06) : 0;
  const kcal = round((tdee + adjustment) / 10) * 10;
  const basis = settings.protein_basis === 'lean' ? lean : settings.protein_basis === 'goal' ? Number(settings.goal_weight_kg) : weight;
  if (!basis) return { ...energy, hold: 'Enter the measurement required for the selected protein calculation.' };
  const rate = ({ fat_loss: 1.6, maintenance: 1.2, muscle: 1.6, recomposition: 1.6, endurance: 1.4, wellness: 1.2 })[settings.goal];
  const protein_g = round(basis * (settings.protein_basis === 'lean' ? rate + .25 : rate));
  const fat_g = round(.28 * kcal / 9);
  const carbs_g = round((kcal - 4 * protein_g - 9 * fat_g) / 4);
  const candidate = { kcal, protein_g, fat_g, carbs_g, fiber_g: round(14 * kcal / 1000),
    water_ml: round(clamp(weight * 30, 1500, 3500) / 50) * 50 };
  const protein = `${round(basis)} kg (${settings.protein_basis} weight × ${settings.protein_basis === 'lean' ? rate + .25 : rate} g/kg)`;
  try { validatePlan(candidate); } catch (error) { return { ...energy, hold: error.message }; }
  return { ...energy, plan: candidate, protein, adjustment: round(adjustment),
    rationale: `${lean === null ? 'Mifflin–St Jeor' : 'Katch–McArdle'} × ${activityFactors[settings.activity]} + ${exercise} kcal extra exercise; ${round(adjustment)} kcal goal adjustment; protein based on ${protein}.` };
}

export function dayTotals(entries) {
  return Object.fromEntries(metrics.map(([key]) => [key, entries.reduce((sum, row) => sum + Number(row[key] ?? 0), 0)]));
}

export function nutritionAnalysis(entries, checkins, weights, active, goal) {
  const complete = checkins.filter(item => item.complete_log && entries.some(entry =>
    entry.logged_on === item.logged_on && Number(entry.kcal) > 0));
  const daily = complete.map(item => dayTotals(entries.filter(entry => entry.logged_on === item.logged_on)));
  const average = daily.length ? Object.fromEntries(['kcal','protein_g'].map(key => [key, mean(daily.map(item => item[key]))])) : null;
  const samples = weights.filter(item => Number(item.weight_kg) > 0)
    .sort((a,b) => a.measured_on.localeCompare(b.measured_on));
  const duration = samples.length > 1 ? (Date.parse(samples.at(-1).measured_on) - Date.parse(samples[0].measured_on)) / 86400000 : 0;
  const days = samples.map(item => (Date.parse(item.measured_on) - Date.parse(samples[0].measured_on)) / 86400000);
  const values = samples.map(item => Number(item.weight_kg));
  const center = days.length ? mean(days) : 0;
  const weightCenter = values.length ? mean(values) : 0;
  const variance = days.reduce((sum, day) => sum + (day-center)**2, 0);
  const slope = samples.length >= 3 && duration >= 7 && variance
    ? days.reduce((sum, day, index) => sum + (day-center)*(values[index]-weightCenter), 0)/variance : null;
  const overlap = complete.filter(item => samples.length && item.logged_on >= samples[0].measured_on &&
    item.logged_on <= samples.at(-1).measured_on);
  const observed = slope === null || samples.length < 4 || duration < 13 || overlap.length < 14 ||
    overlap.length / (duration + 1) < .8 ? null
    : mean(overlap.map(item => dayTotals(entries.filter(entry => entry.logged_on === item.logged_on)).kcal)) - 7700*slope;
  const adherence = active && daily.length ? {
    calorie: daily.filter(day => Math.abs(day.kcal - active.kcal) <= active.kcal * .1).length,
    protein: daily.filter(day => day.protein_g >= active.protein_g * .9).length,
  } : null;
  const symptom = checkins.some(item => item.symptoms?.trim());
  const hunger = checkins.filter(item => Number(item.hunger) >= 4).length;
  const recovery = checkins.filter(item => Number(item.recovery) <= 2).length;
  const low = daily.filter(day => day.kcal < 1500).length;
  const weeklyRate = slope === null || !weightCenter ? null : 100 * 7 * slope / weightCenter;
  let message;
  if (symptom || low >= 2 || weeklyRate < -1) {
    message = 'Hold changes and request licensed clinical or dietetic review. Recent symptoms, repeated low intake, or rapid weight loss make an automated adjustment unsuitable.';
  } else if (daily.length < 7 || slope === null) {
    message = 'Collect more complete food logs and weight measurements before proposing a calorie change.';
  } else if (hunger >= 3 || recovery >= 3) {
    message = 'Discuss persistent hunger or low recovery with your consultant before changing targets.';
  } else if (active && average.protein_g < active.protein_g * .9) {
    message = 'Review meal composition and protein logging with your consultant before changing the calorie target.';
  } else if (active && average && Math.abs(average.kcal - active.kcal) > active.kcal * .1) {
    message = 'Review the difference between recorded intake and the approved target before proposing an adjustment.';
  } else if (active && goal === 'fat_loss' && weeklyRate > -.15 && average?.kcal >= 1700 && active.kcal >= 1700) {
    message = 'Discuss a small adjustment of up to 100 kcal with your consultant if the trend persists. This suggestion requires review and does not change the plan.';
  } else message = 'Continue monitoring the current pattern. The available observations do not support a change yet.';
  return { complete: daily.length, average, weeklyRate, observed, adherence, message, symptoms: symptom, hunger, recovery, low };
}

export function foodCandidate({ provider, externalId, label, serving, nutrients }) {
  if (![provider,externalId,label,serving].every(value => typeof value === 'string' && value.trim()) || !nutrients) {
    throw new Error('Food candidates need a provider, identifier, serving and nutrient values.');
  }
  const values = {};
  for (const [field,,max] of metrics) {
    if (nutrients[field] == null) continue;
    const value = Number(nutrients[field]);
    if (!Number.isFinite(value) || value < 0 || value > max) throw new Error(`Invalid ${field}.`);
    values[field] = value;
  }
  if (!Object.keys(values).length) throw new Error('Provide at least one nutrient value.');
  return { provider, externalId, label, serving, values };
}

export function planState(plan) {
  const decisions = plan.fuel_plan_decisions ?? [];
  if (decisions.some(item => item.decision === 'decline')) return 'Declined';
  const roles = new Set(decisions.filter(item => item.decision === 'approve').map(item => item.actor_role));
  if (roles.has('client') && roles.has('consultant')) return 'Approved';
  if (roles.has('client')) return 'Awaiting consultant approval';
  if (roles.has('consultant')) return 'Awaiting client approval';
  return 'Proposed';
}
