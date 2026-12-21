import { useState } from 'react';
import { buildWeeklyMenu } from './apex.mjs';

export function ApexMeals({ active }) {
  const [menu,setMenu] = useState(null);
  const [error,setError] = useState('');
  function generate(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setMenu(null);
    setError('');
    try {
      setMenu(buildWeeklyMenu({
        menus: JSON.parse(String(data.get('menus'))), approved: active,
        portions: Number(data.get('portions')), avoid: String(data.get('avoid')).split(','),
        budget: data.get('budget') === '' ? null : Number(data.get('budget')),
      }));
    } catch (failure) {
      setError(failure instanceof SyntaxError ? 'Choose a valid JSON menu catalog.' : failure.message);
    }
  }
  return <section>
    <h4>FUEL Weekly Meal Plan</h4>
    {!active ? <p>Approve nutrition targets before building a meal plan.</p> : <form onSubmit={generate} onChange={()=>{setMenu(null);setError('');}}>
      <p>Use a catalog with verified nutrition per serving. Check ingredient labels, dietary restrictions and cross-contact before use. This wizard uses the nutrient values and allergen review you supply.</p>
      <details><summary>Menu catalog format</summary><p>Provide a JSON array of named menus. Each menu has a meals array. Each meal contains name, source (HTTPS URL), nutrients (kcal, protein_g, fat_g, carbs_g, fiber_g), allergens (array), allergensReviewed (true), cost (per serving), preparation, and ingredients (name, quantity, unit).</p></details>
      <label>Reviewed menu catalog (JSON)<textarea required name="menus" maxLength="200000" /></label>
      <label>Ingredients and allergens to exclude (comma separated)<input name="avoid" maxLength="500" /></label>
      <label>Household portions<input name="portions" type="number" min="1" max="12" defaultValue="1" required /></label>
      <label>Optional weekly grocery budget<input name="budget" type="number" min="0" step=".01" /></label>
      <button>Generate seven-day meal plan</button>
    </form>}
    {error && <p role="alert">{error}</p>}
    {menu && <>
      <p>Estimated household grocery cost · {menu.totalCost.toFixed(2)} in catalog currency · {menu.portions} portions per meal.</p>
      <ol>{menu.days.map((day,index)=><li key={index}>{day.name} · {day.totals.kcal.toFixed(0)} kcal per person · {day.totals.protein_g.toFixed(0)} g protein · {day.totals.fat_g.toFixed(0)} g fat · {day.totals.carbs_g.toFixed(0)} g carbohydrate · {day.totals.fiber_g.toFixed(0)} g fiber</li>)}</ol>
      <h5>FUEL Grocery List</h5>
      <ul>{menu.groceries.map(item=><li key={JSON.stringify([item.name,item.unit])}>{item.name} · {Number(item.quantity.toFixed(2))} {item.unit}</li>)}</ul>
      <h5>FUEL Meal Preparation</h5>
      <ul>{Array.from(new Map(menu.days.flatMap(day=>day.meals.map(meal=>[JSON.stringify([meal.name,meal.source,meal.preparation]),meal]))).values())
        .map(meal=><li key={JSON.stringify([meal.name,meal.source,meal.preparation])}>{meal.name} · {meal.preparation} · <a href={meal.source} target="_blank" rel="noreferrer">Composition source</a></li>)}</ul>
    </>}
  </section>;
}
