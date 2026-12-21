import { nutritionAnalysis } from './model.mjs';

const dayMs = 86_400_000;
export const offsetDate = (day, offset) => new Date(Date.parse(day) + offset * dayMs).toISOString().slice(0, 10);

export function baselineReport(window, today, { totals, checkins, weights, wellness }) {
  const { starts_on: start, ends_on: end } = window;
  const duration = (Date.parse(end) - Date.parse(start)) / dayMs + 1;
  const elapsed = Math.max(0, Math.min(duration, (Date.parse(today) - Date.parse(start)) / dayMs + 1));
  const within = (records, field) => records.filter(row => row[field] >= start && row[field] <= end && row[field] <= today);
  const food = within(totals, 'logged_on');
  const intake = within(checkins, 'logged_on');
  const measurements = within(weights, 'measured_on');
  const recovery = within(wellness, 'recorded_on');
  const analysis = nutritionAnalysis(food, intake, measurements, null, null);
  const visits = {
    'Complete food logs': new Set(intake.filter(row => row.complete_log &&
      food.some(day => day.logged_on === row.logged_on && Number(day.kcal) > 0)).map(row => row.logged_on)),
    'Weight measurements': new Set(measurements.filter(row => Number(row.weight_kg) > 0).map(row => row.measured_on)),
    'Nutrition and activity check-ins': new Set(intake.map(row => row.logged_on)),
    'Sleep and wellness records': new Set(recovery.map(row => row.recorded_on)),
  };
  const missing = Array.from({ length: elapsed }, (_, index) => offsetDate(start, index))
    .map(date => ({ date, fields: Object.keys(visits).filter(label => !visits[label].has(date)) }))
    .filter(row => row.fields.length);
  const complete = Object.values(visits).reduce((sum, dates) => sum + dates.size, 0);
  const average = (rows, field) => {
    const values = rows.map(row => row[field]).filter(value => value != null && value !== '').map(Number).filter(Number.isFinite);
    return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
  };
  return {
    ...analysis, elapsed, duration, remaining: duration - elapsed, missing,
    completion: Math.round(100 * complete / (4 * duration)),
    activity: average(intake, 'activity_minutes'), hunger: average(intake, 'hunger'),
    sleep: average(recovery, 'sleep_hours'), energy: average(recovery, 'energy'),
    latestWeight: measurements.find(row => row.weight_kg != null)?.weight_kg ?? null,
    latestWaist: measurements.find(row => row.waist_cm != null)?.waist_cm ?? null,
    concerns: intake.filter(row => row.symptoms?.trim()).length,
  };
}

const nutrientKeys = ['kcal', 'protein_g', 'fat_g', 'carbs_g', 'fiber_g'];
const targetsMet = (totals, target) =>
  Math.abs(totals.kcal - target.kcal) <= target.kcal * .05 &&
  totals.protein_g >= target.protein_g && totals.protein_g <= target.protein_g * 1.15 &&
  totals.fat_g >= target.fat_g && totals.fat_g <= target.fat_g * 1.15 &&
  Math.abs(totals.carbs_g - target.carbs_g) <= target.carbs_g * .1 &&
  totals.fiber_g >= target.fiber_g;

export function buildWeeklyMenu({ menus, approved, portions, avoid, budget }) {
  if (!approved || !nutrientKeys.every(key => Number.isFinite(approved[key]) && approved[key] > 0)) {
    throw new Error('Select an approved plan before planning meals.');
  }
  if (!Number.isInteger(portions) || portions < 1 || portions > 12 ||
    !Array.isArray(menus) || !menus.length || menus.length > 100 ||
    (budget != null && (!Number.isFinite(budget) || budget < 0))) throw new Error('Check menus, household portions and budget.');
  const excluded = new Set(avoid.map(item => item.trim().toLowerCase()).filter(Boolean));
  const candidates = [];
  for (const menu of menus) {
    if (!menu || typeof menu.name !== 'string' || !menu.name.trim() ||
      !Array.isArray(menu.meals) || !menu.meals.length || menu.meals.length > 20) throw new Error('Each daily menu needs a name and meals.');
    const totals = Object.fromEntries(nutrientKeys.map(key=>[key,0]));
    let suitable = true;
    let cost = 0;
    for (const meal of menu.meals) {
      if (!meal || typeof meal.name !== 'string' || typeof meal.preparation !== 'string' ||
        typeof meal.source !== 'string' || !/^https:\/\/\S+$/.test(meal.source) ||
        !Array.isArray(meal.allergens) || !meal.allergens.every(item => typeof item === 'string' && item.trim()) ||
        meal.allergensReviewed !== true || !meal.nutrients ||
        !nutrientKeys.every(key => Number.isFinite(meal.nutrients[key]) && meal.nutrients[key] >= 0) ||
        !Number.isFinite(meal.cost) || meal.cost < 0 || !Array.isArray(meal.ingredients) ||
        !meal.ingredients.length || !meal.ingredients.every(item => item && typeof item.name === 'string' &&
          item.name.trim() && typeof item.unit === 'string' && item.unit.trim() &&
          Number.isFinite(item.quantity) && item.quantity > 0)) throw new Error('Every meal needs source data, reviewed allergens, serving cost and measured ingredients.');
      const terms = [...meal.allergens, ...meal.ingredients.map(item => item.name)].map(item => item.trim().toLowerCase());
      if (terms.some(term => [...excluded].some(item => term.includes(item)))) suitable = false;
      for (const key of nutrientKeys) totals[key] += meal.nutrients[key];
      cost += meal.cost;
    }
    if (suitable && targetsMet(totals,approved)) candidates.push({ ...menu, totals, cost });
  }
  candidates.sort((a,b)=>a.cost-b.cost || a.name.localeCompare(b.name));
  if (!candidates.length || (budget != null && candidates[0].cost * portions * 7 > budget)) {
    throw new Error('No seven-day plan satisfies the recorded exclusions, approved nutrient targets and budget.');
  }
  const groceries = new Map();
  let totalCost = 0;
  const days = Array.from({length:7},(_,index) => {
    const cheapest = candidates[0];
    const preferred = candidates[index % candidates.length];
    const remaining = 6 - index;
    const menu = budget == null || totalCost + (preferred.cost + remaining * cheapest.cost) * portions <= budget
      ? preferred : cheapest;
    totalCost += menu.cost * portions;
    for (const meal of menu.meals) for (const ingredient of meal.ingredients) {
      const key = JSON.stringify([ingredient.name.trim().toLowerCase(), ingredient.unit.trim().toLowerCase()]);
      const row = groceries.get(key) ?? { ...ingredient, quantity:0 };
      row.quantity += ingredient.quantity * portions;
      groceries.set(key,row);
    }
    return menu;
  });
  return {days, groceries:[...groceries.values()], totalCost, portions};
}
