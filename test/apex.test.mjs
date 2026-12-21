import assert from 'node:assert/strict';
import test from 'node:test';
import { baselineReport, buildWeeklyMenu } from '../app/fuel/apex.mjs';
import { estimate } from '../app/fuel/model.mjs';

const settings = {weight_kg:80,goal_weight_kg:75,height_cm:180,age:40,formula_input:'male_constant',
  activity:'light',exercise_kcal:50,goal:'maintenance',protein_basis:'current',body_fat_reliable:false};

test('APEX calculates protein priority, protects fat, and reconciles energy',()=>{
  const {plan,protectedFat}=estimate(settings);
  assert.equal(plan.protein_g,176);
  assert.ok(protectedFat >= 53 && plan.fat_g >= protectedFat);
  assert.equal(plan.kcal,4*(plan.protein_g+plan.carbs_g)+9*plan.fat_g);
  assert.equal(estimate({...settings,protein_basis:'goal'}).plan.protein_g,165);
  assert.equal(estimate({...settings,protein_basis:'lean',body_fat_reliable:true,body_fat_pct:20}).plan.protein_g,141);
  assert.match(estimate({...settings,protein_basis:'lean'}).hold,/measurement/);
  assert.match(estimate(settings,{carbRate:5}).hold,/cannot fit/);
  assert.equal(estimate(settings,{observed:2500}).maintenance,2443);
  assert.equal(estimate(settings,{observed:6000}).calibrated,false);
});

test('baseline distinguishes zero from missing and ignores rows outside its window',()=>{
  const report=baselineReport({starts_on:'2026-01-01',ends_on:'2026-01-14'},'2026-01-03',{
    totals:[{logged_on:'2026-01-01',kcal:2000,fiber_g:0},{logged_on:'2026-01-02',kcal:2100}],
    checkins:[{logged_on:'2026-01-01',complete_log:true,hunger:2,activity_minutes:0}],
    weights:[{measured_on:'2025-12-31',weight_kg:80}],
    wellness:[],
  });
  assert.equal(report.elapsed,3);
  assert.equal(report.remaining,11);
  assert.equal(report.completion,4);
  assert.equal(report.average.fiber_g,0);
  assert.equal(report.average.fat_g,null);
  assert.equal(report.activity,0);
  assert.equal(report.latestWeight,null);
  assert.equal(report.observed,null);
  assert.equal(report.missing.length,3);
});

test('weekly menus enforce approved nutrients, exclusions, portions and budget',()=>{
  const approved={kcal:2000,protein_g:150,fat_g:60,carbs_g:215,fiber_g:28};
  const meal={name:'Fictional daily menu',preparation:'Prepare and portion chilled components.',source:'https://example.test/fixture',
    nutrients:approved,allergens:['milk'],allergensReviewed:true,cost:5,ingredients:[{name:'Test ingredient',quantity:100,unit:'g'}]};
  const inputs={menus:[{name:'Synthetic',meals:[meal]}],approved,portions:3,avoid:[],budget:105};
  const result=buildWeeklyMenu(inputs);
  assert.equal(result.days.length,7);
  assert.equal(result.groceries[0].quantity,2100);
  assert.equal(result.totalCost,105);
  assert.throws(()=>buildWeeklyMenu({...inputs,avoid:['milk']}),/No seven-day/);
  assert.throws(()=>buildWeeklyMenu({...inputs,budget:104}),/No seven-day/);
  assert.throws(()=>buildWeeklyMenu({...inputs,approved:{...approved,protein_g:160}}),/No seven-day/);
});
