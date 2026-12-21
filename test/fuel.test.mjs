import assert from 'node:assert/strict';
import test from 'node:test';
import { estimate, foodCandidate, kgToPounds, nutritionAnalysis, poundsToKg, validatePlan } from '../app/fuel/model.mjs';
import { loadClientContext, prepareReviewOutput } from '../app/intelligence/services/context.mjs';

const base = { weight_kg:80,height_cm:180,age:40,formula_input:'male_constant',activity:'light',
  exercise_kcal:50,goal:'maintenance',protein_basis:'current',body_fat_reliable:false };

test('energy equations, optional reliable lean mass and measurement conversions',()=>{
  assert.equal(kgToPounds(poundsToKg(180)),180);
  const plain=estimate(base);
  assert.equal(plain.basal,1730);
  assert.equal(plain.tdee,2386);
  assert.equal(plain.katch,null);
  assert.equal(estimate({ ...base,body_fat_pct:20,body_fat_reliable:true }).katch,1752);
  assert(estimate({ ...base,goal:'fat_loss' }).plan.kcal < plain.plan.kcal);
  assert(estimate({ ...base,goal:'muscle' }).plan.kcal > plain.plan.kcal);
});

test('planning holds and validation reject unsafe or incoherent proposals',()=>{
  assert.match(estimate({ ...base,review_hold:true }).hold,/paused/);
  assert.match(estimate({ ...base,goal_weight_kg:50 }).hold,/licensed/);
  assert.throws(()=>validatePlan({ ...estimate(base).plan,kcal:900 }),/kcal limit/);
  assert.throws(()=>validatePlan({ ...estimate(base).plan,carbs_g:100 }),/Match macronutrients/);
  assert.equal(validatePlan(estimate(base).plan).protein_g,176);
});

test('analysis needs complete overlapping data and holds for reported symptoms',()=>{
  const dates=Array.from({length:14},(_,i)=>`2026-01-${String(i+1).padStart(2,'0')}`);
  const food=dates.map(logged_on=>({logged_on,kcal:2400,protein_g:110}));
  const settings=dates.map(logged_on=>({logged_on,complete_log:true,hunger:2,recovery:3}));
  const weights=[0,4,8,13].map((index)=>({measured_on:dates[index],weight_kg:80-index*.02}));
  const result=nutritionAnalysis(food,settings,weights,estimate(base).plan,'maintenance');
  assert.equal(result.complete,14);
  assert(Math.abs(result.observed-2554)<.01);
  assert.equal(nutritionAnalysis(food.slice(1),settings,weights,null,'maintenance').observed,null);
  assert.match(nutritionAnalysis(food,[{...settings[0],symptoms:'Synthetic'},...settings.slice(1)],weights,null,'maintenance').message,/licensed/);
});

test('food adapters validate inert source candidates',()=>{
  const item=foodCandidate({provider:'fixture',externalId:'food-1',label:'Sample',serving:'1 unit',nutrients:{protein_g:10}});
  assert.equal(item.values.protein_g,10);
  assert.throws(()=>foodCandidate({provider:'fixture',externalId:'x',label:'x',serving:'x',nutrients:{kcal:-1}}),/Invalid/);
});

test('GUIDE/CORE output has valid evidence provenance and no approval path',async()=>{
  let reads=0;
  const db={ auth:{ getUser:async()=>({data:{user:{id:'client'}}}) },
    rpc:async()=>({data:false}), from:()=>{reads++;} };
  await assert.rejects(loadClientContext(db,'client',['goals']),/unavailable/);
  assert.equal(reads,0);
  const context={clientId:'client',requestedBy:'client',retrievedAt:'now',sections:{goals:{source:'vector_goals',records:[{id:'goal'}]}}};
  const record=prepareReviewOutput('AXIOM//CORE',context,{summary:'Synthetic note',evidence:[{scope:'goals',index:0}]});
  assert.equal(record.status,'requires_human_review');
  assert.deepEqual(record.references,[{scope:'goals',table:'vector_goals',row:'goal'}]);
  assert.throws(()=>prepareReviewOutput('AXIOM//GUIDE',context,{summary:'Synthetic',evidence:[{scope:'biology',index:0}]}),/authorized context/);
});
