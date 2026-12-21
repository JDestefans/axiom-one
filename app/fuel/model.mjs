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

export function estimate(settings, options = {}) {
  if (!settings || settings.review_hold) return { hold: 'Planning is paused. Seek licensed clinical or dietetic review before changing intake.' };
  const weight = Number(settings.weight_kg);
  const height = Number(settings.height_cm);
  const age = Number(settings.age);
  if (!Object.hasOwn(goals, settings.goal) || !["current","lean","goal"].includes(settings.protein_basis) ||
    !["male_constant","female_constant"].includes(settings.formula_input) || age < 18 || age > 100 || !Number.isFinite(age) || weight < 35 || weight > 400 || height < 120 || height > 230 ||
    !Number.isFinite(weight) || !Number.isFinite(height) || !activityFactors[settings.activity]) return { hold: 'Enter valid adult planning measurements.' };

  const fatPercent = Number(settings.body_fat_pct);
  const lean = settings.body_fat_reliable && fatPercent >= 4 && fatPercent <= 70 ? weight * (1 - fatPercent / 100) : null;
  const mifflin = 10 * weight + 6.25 * height - 5 * age + (settings.formula_input === 'male_constant' ? 5 : -161);
  const katch = lean === null ? null : 370 + 21.6 * lean;
  const basal = katch ?? mifflin;
  const exercise = Number(settings.exercise_kcal);
  if (!Number.isFinite(exercise) || exercise < 0 || exercise > 1000) return { hold: "Enter valid exercise energy." };
  const tdee = basal * activityFactors[settings.activity] + exercise;
  const bmi = weight / ((height / 100) ** 2);
  const goalBMI = settings.goal_weight_kg ? Number(settings.goal_weight_kg) / ((height / 100) ** 2) : null;
  const energy = { mifflin: round(mifflin), katch: katch === null ? null : round(katch), basal: round(basal),
    tdee: round(tdee), low: round(tdee * .85), high: round(tdee * 1.15), exercise };
  if (bmi < 18.5 || (goalBMI !== null && goalBMI < 18.5)) {
    return { ...energy, hold: 'The current or goal weight needs licensed clinical or dietetic review before changing intake.' };
  }
  const calibrated = options.observed;
  const useCalibration = Number.isFinite(calibrated) && calibrated >= tdee * .8 && calibrated <= tdee * 1.2;
  const maintenance = useCalibration ? (calibrated + tdee) / 2 : tdee;
  const adjustment = settings.goal === 'fat_loss' ? -Math.min(250, maintenance * .1)
    : settings.goal === 'muscle' ? Math.min(200, maintenance * .08) : settings.goal === 'endurance' ? Math.min(150, maintenance * .06) : 0;
  const basis = settings.protein_basis === 'lean' ? lean : settings.protein_basis === 'goal' ? Number(settings.goal_weight_kg) : weight;
  if (!Number.isFinite(basis) || basis <= 0 || basis > 400) return { ...energy, hold: 'Enter the measurement required for the selected calculation weight.' };
  const pounds = kgToPounds(basis);
  const proteinRate = options.proteinRate ?? 1;
  const dayAdjustment = options.dayAdjustment ?? 0;
  if (!Number.isFinite(proteinRate) || proteinRate < .7 || proteinRate > 1.2 ||
    !Number.isFinite(dayAdjustment) || Math.abs(dayAdjustment) > 150) {
    return { ...energy, hold: 'Choose an appropriate protein multiplier and day adjustment.' };
  }

  const target = maintenance + adjustment + dayAdjustment;
  if (target < Math.max(1500, basal, maintenance * .85) || target > Math.min(5000, maintenance * 1.15)) {
    return { ...energy, hold: 'The energy target requires licensed clinical or dietetic review.' };
  }
  const protein_g = round(pounds * proteinRate);
  const protectedFat = Math.max(bounds.fat_g[0], Math.ceil(pounds * .3), Math.ceil(target * .2 / 9));
  const preferredCarbs = [round(pounds * .5), round(pounds * 1.5)];
  const carbRate = options.carbRate;
  if (carbRate != null && (!Number.isFinite(carbRate) || carbRate < 0 || carbRate > 5)) {
    return { ...energy, hold: 'Enter a valid carbohydrate multiplier.' };
  }
  // Allocate carbohydrate from the energy remainder. An explicit carbohydrate choice may
  // shift energy to fat, subject to the protected fat amount and existing plan constraints.
  const carbs_g = carbRate == null
    ? round((target - 4 * protein_g - 9 * protectedFat) / 4)
    : round(pounds * carbRate);
  const fat_g = carbRate == null ? protectedFat : Math.max(protectedFat, round((target - 4 * (protein_g + carbs_g)) / 9));
  const kcal = protein_g * 4 + carbs_g * 4 + fat_g * 9;
  if (Math.abs(kcal - target) > 10) return { ...energy, hold: 'That carbohydrate target cannot fit the energy target and protected fat intake.' };
  const candidate = { kcal, protein_g, fat_g, carbs_g, fiber_g: round(14 * kcal / 1000),
    water_ml: round(clamp(weight * 30, 1500, 3500) / 50) * 50 };
  const protein = `${pounds.toFixed(1)} lb (${settings.protein_basis} weight × ${proteinRate} g/lb)`;
  try { validatePlan(candidate); } catch (error) { return { ...energy, hold: error.message }; }
  return { ...energy, plan: candidate, protein, protectedFat, preferredCarbs, maintenance: round(maintenance),
    calibrated: useCalibration, adjustment: round(adjustment + dayAdjustment),
    rationale: `APEX · ${useCalibration ? 'blended observed and equation' : 'equation'} maintenance ${round(maintenance)} kcal; ${round(adjustment + dayAdjustment)} kcal adjustment; protein based on ${protein}; protected fat ${protectedFat} g; carbohydrate balances energy.` };
}

export function dayTotals(entries) {
  return Object.fromEntries(metrics.map(([key]) => [key, entries.reduce((sum, row) => sum + Number(row[key] ?? 0), 0)]));
}

export function nutritionAnalysis(entries, checkins, weights, active, goal) {
  const complete = checkins.filter(item => item.complete_log && entries.some(entry =>
    entry.logged_on === item.logged_on && Number(entry.kcal) > 0));
  const daily = complete.map(item => {
    const records = entries.filter(entry => entry.logged_on === item.logged_on);
    const totals = dayTotals(records);
    return Object.fromEntries(Object.entries(totals).map(([key,value]) => [key, records.some(row => row[key] != null) ? value : null]));
  });
  const average = daily.length ? Object.fromEntries(['kcal','protein_g','fat_g','carbs_g','fiber_g','water_ml'].map(key => {
    const values = daily.map(item => item[key]).filter(Number.isFinite);
    return [key, values.length ? mean(values) : null];
  })) : null;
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
    protein: daily.filter(day => day.protein_g != null && day.protein_g >= active.protein_g * .9).length,
    fat: daily.filter(day => day.fat_g != null && day.fat_g >= active.fat_g).length,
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
  } else if (active && (average.protein_g == null || average.protein_g < active.protein_g * .9)) {
    message = 'Review meal composition and protein logging with your consultant before changing the calorie target.';
  } else if (active && (average.fat_g == null || average.fat_g < active.fat_g)) {
    message = 'Review whether the logs cover the approved fat target before changing energy or carbohydrate.';
  } else if (active && average && Math.abs(average.kcal - active.kcal) > active.kcal * .1) {
    message = 'Review the difference between recorded intake and the approved target before proposing an adjustment.';
  } else if (active && goal === 'fat_loss' && weeklyRate > -.15 && average?.kcal >= 1700 && active.kcal >= 1700) {
    message = 'Discuss a small adjustment of up to 100 kcal from carbohydrate if the trend persists and the protected targets still fit. Any change requires consultant and client approval.';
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
