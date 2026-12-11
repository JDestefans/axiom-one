import { db,owned,unwrap } from './backend';
import { localDate } from '../../../app/intelligence/model.mjs';
import { planState } from '../../../app/fuel/model.mjs';
export { localDate };

export function daysAgo(days:number) {
  const date=new Date();
  date.setDate(date.getDate()-days);
  return localDate(date);
}
export function asNumber(value:string,label:string,min:number,max:number,whole=false) {
  const number=Number(value);
  if(!value.trim()||!Number.isFinite(number)||number<min||number>max||(whole&&!Number.isInteger(number))) {
    throw new Error(`Check ${label}: enter ${min}–${max}.`);
  }
  return number;
}
export async function approvedPlan(id:string) {
  const rows=await owned('fuel_plans',id,'id,kcal,protein_g,carbs_g,fat_g,fiber_g,water_ml,goal,created_at,fuel_plan_decisions(actor_role,decision)',
    q=>q.order('created_at',{ascending:false}).limit(20));
  return rows.find(row=>planState(row)==='Approved')??null;
}
export async function hourStatus(id:string) {
  const rows=await owned('guide_turns',id,'id,response,created_at',q=>q.order('created_at',{ascending:false}).limit(1));
  return rows[0]??null;
}
export async function dailyTotals(id:string,since:string,through=localDate()) {
  return (unwrap(await db.rpc('fuel_daily_totals',{target:id,since,through}))??[]) as Record<string,any>[];
}
