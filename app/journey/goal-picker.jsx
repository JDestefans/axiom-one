import { useState } from 'react';
import { db, unwrap } from '../supabase';
import { Feedback, useSave } from '../intelligence/records';
import { goalPaths } from './goal-paths.mjs';

export default function GoalPicker({clientId,onSaved}) {
  const [choice,setChoice]=useState(null);
  const {busy,save,status}=useSave();
  if(choice) return <section className="goal-picker">
    <button className="client-back" disabled={busy} onClick={()=>setChoice(null)}>← Change goal</button>
    <h2>{choice.title}</h2>
    <p>{choice.description}</p>
    <h3>Your first step</h3><p>{choice.action}.</p>
    <h3>What you’ll review with your coach</h3><p>{choice.measure}</p>
    <Feedback status={status}/>
    <button disabled={busy} onClick={()=>void save(async()=>{
      const existing=unwrap(await db.from('vector_goals').select('id').eq('client_id',clientId)
        .eq('title',choice.title).in('status',['active','proposed']).limit(1));
      if(!existing.length) unwrap(await db.from('vector_goals').insert({
        client_id:clientId,title:choice.title,success_measure:choice.measure,
      }));
      onSaved();
    })}>Confirm goal</button>
  </section>;
  return <section className="goal-picker">
    <h2>What do you want to work on?</h2>
    <p>Pick a starting goal. You’ll review it and see your first step before saving.</p>
    <div className="client-tool-list">
      {goalPaths.map(path=><button key={path.id} onClick={()=>setChoice(path)}>
        <strong>{path.title}</strong><span>{path.description}</span><span aria-hidden="true">→</span>
      </button>)}
    </div>
  </section>;
}
