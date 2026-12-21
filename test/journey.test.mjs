import test from 'node:test';
import assert from 'node:assert/strict';
import { journeyPhase, planDay } from '../app/journey/model.mjs';

test('calendar age cannot move an assessment into plan design',()=>{
  assert.equal(journeyPhase([],{action:'start',ends_on:'2020-01-01'},false)[0],'establish');
  assert.equal(journeyPhase([],{action:'review'},true)[0],'establish');
  assert.equal(journeyPhase([],{action:'waive'},false)[0],'design');
  assert.equal(journeyPhase([],{action:'approve'},true)[0],'execute');
  assert.equal(journeyPhase([{phase:'evolve'}],{action:'approve'},true)[0],'evolve');
});

test('a coach task takes precedence over a duplicate daily activity and tracks its recorded status',()=>{
  const day='2026-01-08';
  const inputs={day,phase:'execute',assignments:[{id:'coach-task',destination:'fuel',due_on:day,priority:'focus'}],
    events:[{action_key:'coach-task',action_day:day,status:'completed'}],tracked:new Set(['wellness']),weekDone:true};
  const actions=planDay(inputs);
  assert.deepEqual(actions.map(action=>[action.key,action.status]),[['coach-task','completed'],['wellness','completed']]);
});

test('rescheduled system actions carry their original identity',()=>{
  const day='2026-01-08';
  const inputs={day,phase:'design',assignments:[],tracked:new Set(),
    events:[{action_key:'nutrition',action_day:'2026-01-07',status:'rescheduled',rescheduled_for:day}]};
  const [action]=planDay(inputs).filter(item=>item.key==='nutrition');
  assert.equal(action.due_on,'2026-01-07');
  assert.equal(action.status,'pending');
  inputs.events.unshift({action_key:'nutrition',action_day:'2026-01-07',status:'completed'});
  assert.equal(planDay(inputs).some(item=>item.key==='nutrition'),false);
});
